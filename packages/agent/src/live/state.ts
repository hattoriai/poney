/**
 * The live state of one Studio session: the document on show, what the
 * person reports, and the conversation with an agent.
 *
 * It knows no transport. The HTTP server shows it to the Studio; an MCP
 * server reads and writes it (in this process, or over HTTP from another);
 * the project agents (ACP) answer the person's questions through it.
 */
import { EventEmitter } from 'node:events'
import type { OverlayResult } from '../plugins/types'
import type { AgentStatus, Message, MessageInput, Place, StudioState, WorkspaceDocuments } from './types'
import { withIdentity, type Folder } from './folder'
import { folderWorkspace, type Workspace } from './workspace-file'
import { libraryFolder } from './library'

/** Answers the person's questions: an agent the Studio started. */
export type Responder = (question: Extract<Message, { from: 'person' }>) => void

export type { Source } from './protocol'
import type { Source } from './protocol'

interface Events {
  document: [revision: number, document: unknown, source: Source]
  /** The person changed the open document in the Studio. */
  edited: [document: unknown]
  /** The file the open document is saved to, if any. */
  file: [path: string | undefined]
  workspace: [workspace: Workspace | undefined]
  /** The documents of the open folder, and the one shown. */
  documents: [documents: WorkspaceDocuments]
  message: [message: Message]
  /** The open project changed: its conversation. */
  thread: [messages: Message[]]
  agent: [status: AgentStatus]
  /** Overlay results the Studio shows, by overlay id. */
  overlays: [overlays: Record<string, OverlayResult>]
}

export class LiveState extends EventEmitter<Events> {
  private document?: unknown
  private source: Source = 'agent'
  private revision = 0
  /** One conversation for each project, by folder. The empty key is the thread before any project opens. */
  private threads = new Map<string, Message[]>()
  private lastId = 0
  /** For each project, the last question an agent took over MCP (poney_wait). */
  private delivered = new Map<string, number>()
  private waiters = new Set<() => void>()
  private responder: Responder | null = null
  private session: AgentStatus['session'] = null
  private space?: Workspace
  private path?: string
  studio?: StudioState
  private shownOverlays: Record<string, OverlayResult> = {}
  private list: WorkspaceDocuments = { documents: [], shown: null }

  /* ─── The document ──────────────────────────────────────────────────── */

  /** Shows a document in every open Studio. Returns its revision. While an agent works in a folder, the document joins that folder's project. */
  open(document: unknown, source: Source = 'agent'): number {
    // What an agent opens joins the open project when that project belongs to the agent's folder (its file is there, or it has none);
    // otherwise it is the folder's own project. A file opens as it is.
    const first = this.project
    const joins = !this.path || (first && this.inWorkspace(this.path))
    this.document = first && source === 'agent' ? withIdentity(document, { id: (joins ? this.openProjectId : undefined) ?? first.id, name: first.name }) : document
    this.source = source
    this.revision++
    this.studio = undefined
    this.emit('document', this.revision, this.document, source)
    return this.revision
  }

  /** Shows no document: the folder has several, and the person selects one. */
  clear(): void {
    if (this.document === undefined) return
    this.document = undefined
    this.revision++
    this.studio = undefined
    this.emit('document', this.revision, null, 'workspace')
  }

  /** The documents of the open folder, and the one shown. */
  get documents(): WorkspaceDocuments {
    return this.list
  }
  setDocuments(list: WorkspaceDocuments) {
    if (JSON.stringify(list) === JSON.stringify(this.list)) return
    this.list = list
    this.emit('documents', list)
  }

  /** Overlay results shown in the Studio, by id. */
  get overlays() {
    return this.shownOverlays
  }
  /** Shows an overlay's result, or with null, stops showing it. */
  setOverlay(id: string, result: OverlayResult | null) {
    const { [id]: _, ...rest } = this.shownOverlays
    this.shownOverlays = result ? { ...rest, [id]: result } : rest
    this.emit('overlays', this.shownOverlays)
  }

  /** The file the open document is saved to. */
  get file() {
    return this.path
  }
  setFile(path: string | undefined) {
    this.path = path
    this.emit('file', path)
  }

  /** The open document and its revision, if any. */
  shown(): { revision: number; document: unknown; source: Source } | undefined {
    return this.document === undefined ? undefined : { revision: this.revision, document: this.document, source: this.source }
  }

  /** The document the person is looking at: their edits if any, else what was opened. */
  current(): unknown {
    return this.studio?.document ?? this.document
  }

  report(state: Omit<StudioState, 'receivedAt'>) {
    this.studio = { ...state, receivedAt: new Date().toISOString() }
    if (state.document !== undefined) {
      // The person's edits are the document now: a reload, another window or an agent sees them.
      this.document = state.document
      this.emit('edited', state.document)
    }
  }

  /* ─── The conversation ──────────────────────────────────────────────── */

  /** The key of the open project's thread. */
  projectKey(): string {
    return this.space?.key ?? ''
  }

  thread(project = this.projectKey()): Message[] {
    return [...(this.threads.get(project) ?? [])]
  }

  /** Adds a message to a project's thread (the open project's by default), or replaces the one with the same id. Only the open project's messages are sent on. */
  put(input: MessageInput | Message, project = this.projectKey()): Message {
    let messages = this.threads.get(project)
    if (!messages) this.threads.set(project, (messages = []))
    const existing = 'id' in input ? messages.findIndex((m) => m.id === input.id) : -1
    // One counter for all threads: an id names one message in the hub.
    const message = (existing >= 0 ? input : { ...input, id: ++this.lastId, at: new Date().toISOString() }) as Message
    if (existing >= 0) messages[existing] = message
    else messages.push(message)
    if (project === this.projectKey()) this.emit('message', message)
    return message
  }

  /** Removes messages from a project's thread. */
  remove(project: string, ids: ReadonlySet<number>) {
    const messages = this.threads.get(project)
    if (!messages) return
    this.threads.set(project, messages.filter((m) => !ids.has(m.id)))
    if (project === this.projectKey()) this.emit('thread', this.thread())
  }

  /** The person's questions in a project that no agent took yet, except `skip`. They count as taken now. */
  takeQuestions(project: string, skip: ReadonlySet<number> = new Set()): Extract<Message, { from: 'person' }>[] {
    const after = this.delivered.get(project) ?? 0
    const asked = this.thread(project).filter((m): m is Extract<Message, { from: 'person' }> => m.from === 'person' && m.id > after)
    if (asked.length) this.delivered.set(project, Math.max(...asked.map((m) => m.id)))
    return asked.filter((m) => !skip.has(m.id))
  }

  /**
   * A question from the person. An agent the Studio started answers at once;
   * otherwise it waits for an agent that listens over MCP.
   */
  ask(text: string, place: Place = {}): Message {
    const m = this.put({ from: 'person', text, ...place }) as Extract<Message, { from: 'person' }>
    if (this.responder) {
      this.delivered.set(this.projectKey(), m.id)
      this.responder(m)
    } else for (const wake of this.waiters) wake()
    return m
  }

  /** An answer written by an agent in its own session (poney_reply). */
  reply(text: string, extra: Place & { inReplyTo?: number } = {}): Message {
    return this.put({ from: 'agent', text, done: true, ...extra })
  }

  /**
   * Questions no agent has taken yet. If there are none, waits up to
   * `timeoutMs` for the next one. Returns an empty list when time runs out.
   */
  async waitForQuestions(timeoutMs: number): Promise<Extract<Message, { from: 'person' }>[]> {
    // An agent the Studio started takes the questions; one that waits over MCP would only keep its turn open.
    if (this.responder) return []
    const project = this.projectKey()
    const pending = () => this.thread(project).filter((m): m is Extract<Message, { from: 'person' }> => m.from === 'person' && m.id > (this.delivered.get(project) ?? 0))
    if (!pending().length) {
      let wake = () => {}
      const woken = new Promise<void>((resolve) => (wake = resolve))
      this.waiters.add(wake)
      this.emitAgent()
      const timer = setTimeout(wake, timeoutMs)
      await woken
      clearTimeout(timer)
      this.waiters.delete(wake)
      this.emitAgent()
    }
    const out = pending()
    if (out.length) this.delivered.set(project, Math.max(this.delivered.get(project) ?? 0, ...out.map((m) => m.id)))
    return out
  }

  /* ─── The workspace ─────────────────────────────────────────────────── */

  /** The open workspace's first folder: where its agent runs, and where a folder's documents are. */
  get project(): Folder | undefined {
    return this.space?.folders.find((f) => !(f as { missing?: boolean }).missing) ?? this.space?.folders[0]
  }

  /** The open workspace: its key, its folders and, when saved, its file and documents. */
  get workspace(): Workspace | undefined {
    return this.space
  }

  /** True when a file is one of the open workspace's documents, or is in one of its folders. */
  inWorkspace(path: string): boolean {
    const w = this.space
    if (!w) return false
    return !!w.documents?.includes(path) || w.folders.some((f) => path.startsWith(`${f.cwd}/`)) || path.startsWith(`${libraryFolder(w.key, w.name)}/`)
  }

  /**
   * Opens a workspace (a folder opens as a workspace of its own), or, with a
   * document tied to it, records the workspace it belongs to. What opens for
   * it (its document, the document already open, or an empty one) is decided
   * where files are known.
   */
  setWorkspace(next: Workspace | Folder | undefined) {
    const w = next && 'cwd' in next ? folderWorkspace(next) : next
    if (w && w.key === this.space?.key) {
      const changed = JSON.stringify(w) !== JSON.stringify(this.space)
      this.space = w
      // The same workspace again. Nothing to do, unless it changed (its folders or documents) or the shown document is not its own: then it opens again. The thread and the agent stay.
      if (!changed && this.file && this.inWorkspace(this.file)) return
      return void this.emit('workspace', w)
    }
    if (!w && !this.space) return
    this.space = w
    this.emit('workspace', w)
    this.emit('thread', this.thread())
  }

  /** Moves a workspace's conversation to a new key, as when a folder is saved as a workspace file. */
  rekey(from: string, to: string) {
    if (from === to) return
    const messages = this.threads.get(from)
    if (messages) {
      this.threads.set(to, [...(this.threads.get(to) ?? []), ...messages])
      this.threads.delete(from)
    }
    const delivered = this.delivered.get(from)
    if (delivered !== undefined) {
      this.delivered.set(to, Math.max(delivered, this.delivered.get(to) ?? 0))
      this.delivered.delete(from)
    }
  }

  /** The id of the open document's project. */
  get openProjectId(): string | undefined {
    return (this.document as { project?: { id?: string } } | undefined)?.project?.id
  }

  /* ─── Who answers ───────────────────────────────────────────────────── */

  /** An agent the Studio started takes over the questions; null gives them back to MCP agents. */
  setSession(session: AgentStatus['session'], responder: Responder | null) {
    this.session = session
    this.responder = responder
    // Agents that wait over MCP stop waiting: the Studio's own agent answers now.
    if (responder) for (const wake of this.waiters) wake()
    this.emitAgent()
  }

  status(): AgentStatus {
    return { session: this.session, listening: this.waiters.size > 0 }
  }

  private emitAgent() {
    this.emit('agent', this.status())
  }

  /** Releases agents that wait for a question. */
  close() {
    for (const wake of this.waiters) wake()
  }
}
