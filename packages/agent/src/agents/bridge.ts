/**
 * The agent of one project: starts an agent for the Studio in the project's
 * folder and carries the conversation both ways.
 *
 * The agent runs with the Poney MCP server attached to this hub, so what it
 * opens shows in the Studio at once. The person's questions go to it as
 * prompts; its words, its tool calls and its requests for permission come
 * back as messages in the project's thread, also while another project is
 * open. It continues the project's earlier session when the agent can. The
 * agent pool (pool.ts) decides which agent answers the person.
 */
import { methods, type ClientConnection, type RequestPermissionRequest, type RequestPermissionResponse, type SessionNotification } from '@agentclientprotocol/sdk'
import { startAgent, type RunningAgent } from './acp'
import type { LiveState } from '../live/state'
import type { AgentSession, Message, MessageInput, SessionSetting } from '../live/types'
import { applySetting, fromConfigOptions, fromLists } from './settings'
import type { ProviderSpec } from './providers'
import { agentKey, type AgentChoice, type SessionStore } from './sessions'

/** How the agent starts the Poney MCP server, attached to this hub. */
export interface McpLaunch {
  command: string
  args: string[]
  hubUrl: string
  /** The hub's token (see live/token.ts). */
  hubToken?: string
}

export type Question = Extract<Message, { from: 'person' }>

export class ProjectAgent {
  private agent?: RunningAgent
  private connection?: ClientConnection
  /** The session whose updates this agent shows: the running one, or the one it resumes. */
  private sessionId?: string
  private spec?: ProviderSpec
  private key = ''
  private cwd = ''
  private others: string[] = []
  /** Counts starts and stops, so a start that a stop overtook does not keep its agent. */
  private run = 0
  private queue: Question[] = []
  private working = false
  private settings: SessionSetting[] = []
  private briefed = false
  /** The agent took the briefing as system instructions; else each request carries a short reminder. */
  private systemPrompt = false
  /** The agent message being written in this turn, and tool calls by their ACP id. */
  private writing?: Extract<Message, { from: 'agent' }>
  /** In a replayed history, the person's message being written, and the prompt it was as sent. */
  private asking?: Question
  private asked = ''
  /** True while the agent replays a loaded session. */
  private replaying = false
  /** The thread already has the session's history: a replay of it is not shown again. */
  private keepThread = false
  /** The messages the agent replayed from its earlier session: they are not new questions. */
  readonly history = new Set<number>()
  private tools = new Map<string, Extract<Message, { from: 'tool' }>>()
  private choices = new Map<number, (optionId: string | null) => void>()
  /** Called when the status changes: started, busy or not, settings, stopped. */
  onChange?: () => void

  constructor(
    private readonly state: LiveState,
    /** The project's key: its folder (see LiveState.projectKey). */
    readonly project: string,
    /** Known once the hub listens. */
    private readonly mcp: () => McpLaunch,
    private readonly store: SessionStore,
  ) {}

  /** The agent's name in the session store. */
  get agentKey() {
    return this.key
  }

  get connected() {
    return !!this.agent
  }

  /** True while the agent works on a request. */
  get busy() {
    return this.working
  }

  /** Permission requests that wait for the person. */
  get pendingChoices() {
    return this.choices.size
  }

  /** The folders the agent was started with: where it runs, then the others it may read. */
  get folders(): string[] {
    return [this.cwd, ...this.others]
  }

  /** Starts the agent in a folder with the Poney tools, in the project's earlier session when it can. `others`: more folders of the workspace. */
  async start(spec: ProviderSpec, choice: AgentChoice, cwd: string, others: string[] = []): Promise<void> {
    this.stop()
    const run = this.run
    this.spec = spec
    this.key = agentKey(choice)
    this.cwd = cwd
    this.others = others
    const saved = this.store.session(this.project)
    // A thread with messages shows the session already; an empty one gets its history from the agent.
    const resume = saved?.agentKey === this.key ? { sessionId: saved.sessionId, how: this.state.thread(this.project).length ? ('resume' as const) : ('load' as const) } : undefined
    // A loaded session replays its history before the agent answers.
    this.sessionId = resume?.sessionId
    this.keepThread = resume?.how === 'resume'
    const mcp = this.mcp()
    let agent: RunningAgent
    this.replaying = true
    try {
      agent = await startAgent(spec, cwd, {
        mcpServers: [{ name: 'poney', command: mcp.command, args: mcp.args, env: [{ name: 'PONEY_HUB_URL', value: mcp.hubUrl }, ...(mcp.hubToken ? [{ name: 'PONEY_HUB_TOKEN', value: mcp.hubToken }] : []), { name: 'PONEY_PROJECT', value: this.project }] }],
        additionalDirectories: others,
        systemPrompt: briefing(cwd, others),
        resume,
        onUpdate: (n) => this.onUpdate(n),
        onPermission: (p) => this.onPermission(p),
      })
    } catch (e) {
      if (run === this.run) {
        this.replaying = false
        this.sessionId = undefined
        this.writing = undefined
        this.asking = undefined
      }
      throw e
    }
    if (run !== this.run) return agent.stop()
    this.replaying = false
    this.asking = undefined
    const lost = !!resume && agent.how === 'new'
    // What a failed load replayed is not the conversation; else the replayed answer is complete.
    if (lost && resume.how === 'load') this.state.remove(this.project, this.history)
    else if (this.writing) this.put({ ...this.writing, done: true })
    this.writing = undefined
    this.tools.clear()
    this.agent = agent
    this.sessionId = agent.sessionId
    this.connection = agent.connection
    const offered = fromConfigOptions(agent.session.configOptions ?? [])
    const raw = agent.session as { models?: unknown; modes?: unknown }
    // What each setting was at the start is the agent's own choice.
    this.settings = [...offered, ...fromLists(raw.models as never, raw.modes as never, offered)].map((s) => ({ ...s, initial: s.current }))
    agent.child.once('exit', () => {
      if (this.agent !== agent) return
      this.put({ from: 'notice', text: `${spec.name} stopped. ${agent.stderr().slice(-2).join(' ')}`.trim(), tone: 'error' })
      this.stop()
    })
    // An agent that took the briefing as system instructions, or a session that had it, needs no briefing in the next prompt.
    this.briefed = agent.systemPromptApplied || agent.how !== 'new'
    this.systemPrompt = agent.systemPromptApplied
    this.store.setSession(this.project, { agentKey: this.key, sessionId: agent.sessionId, at: new Date().toISOString() })
    if (lost) this.put({ from: 'notice', text: 'The earlier session did not resume. This is a new session.', tone: 'info' })
    await this.applyDefaults()
    this.onChange?.()
  }

  /** Stops the agent. Its permission requests are cancelled. */
  stop() {
    this.run++
    const agent = this.agent
    for (const choose of this.choices.values()) choose(null)
    this.agent = undefined
    this.connection = undefined
    this.sessionId = undefined
    this.queue = []
    this.working = false
    this.writing = undefined
    this.tools.clear()
    this.choices.clear()
    agent?.stop()
    if (agent) this.onChange?.()
  }

  /** Stops the current request; the session stays. */
  async cancel() {
    if (!this.sessionId || !this.connection) return
    this.queue = []
    for (const choose of this.choices.values()) choose(null)
    await this.connection.agent.notify(methods.agent.session.cancel, { sessionId: this.sessionId })
  }

  /** Changes one of the session's settings (model, effort, mode…). The person's choice is the new default for this agent. */
  async setSetting(id: string, value: string | boolean) {
    if (!this.sessionId || !this.connection) throw new Error('No agent is connected.')
    this.settings = keepInitial(await applySetting(this.connection, this.sessionId, this.settings, id, value), this.settings)
    const d = this.store.defaultAgent()
    if (d && agentKey(d.agent) === this.key) this.store.setDefaultAgent({ ...d, settings: { ...d.settings, [id]: value } })
    this.onChange?.()
  }

  /** The person's answer to a permission request. False when no request has this id. */
  choose(messageId: number, optionId: string): boolean {
    const choose = this.choices.get(messageId)
    choose?.(optionId)
    return !!choose
  }

  status(): AgentSession {
    return { providerId: this.spec?.id ?? '', name: this.spec?.name ?? '', cwd: this.cwd, busy: this.working, settings: this.settings }
  }

  /** A question from the person. */
  ask(q: Question) {
    this.queue.push(q)
    void this.drain()
  }

  /** Puts a message in the project's thread. */
  private put(m: MessageInput | Message): Message {
    const out = this.state.put(m, this.project)
    if (this.replaying) this.history.add(out.id)
    return out
  }

  /** The default agent's settings, where the session's differ. A setting the agent does not offer, or refuses, stays as it is. */
  private async applyDefaults() {
    const d = this.store.defaultAgent()
    if (!d || agentKey(d.agent) !== this.key) return
    for (const [id, value] of Object.entries(d.settings)) {
      const s = this.settings.find((x) => x.id === id)
      if (!s || s.current === value || !this.sessionId || !this.connection) continue
      try {
        this.settings = keepInitial(await applySetting(this.connection, this.sessionId, this.settings, id, value), this.settings)
      } catch {
        /* the agent's own value stays */
      }
    }
  }

  /** Sends questions one at a time: an agent answers one prompt per turn. */
  private async drain() {
    if (this.working || !this.sessionId || !this.connection) return
    const q = this.queue.shift()
    if (!q) return
    const run = this.run
    this.working = true
    this.onChange?.()
    this.writing = undefined
    try {
      await this.connection.agent.request(methods.agent.session.prompt, { sessionId: this.sessionId, prompt: [{ type: 'text', text: this.promptFor(q) }] })
    } catch (e) {
      if (run === this.run) this.put({ from: 'notice', text: `The request failed: ${e instanceof Error ? e.message : String(e)}`, tone: 'error' })
    } finally {
      if (run === this.run) {
        // Updates arrive while the prompt runs, so TypeScript cannot see that `writing` changed.
        const last = this.writing as Extract<Message, { from: 'agent' }> | undefined
        if (last) this.put({ ...last, done: true })
        this.writing = undefined
        this.working = false
        this.onChange?.()
        void this.drain()
      }
    }
  }

  /** The person's words, with where they are, and the first time, how to work with Poney. */
  private promptFor(q: Question): string {
    const where = [
      q.walkthrough && `They are reading the walkthrough "${q.walkthrough}"${q.scene ? `, scene "${q.scene}"` : ''}.`,
      q.selection && !q.context?.length && `They selected ${q.selection.kind} "${q.selection.title}" (${q.selection.ref}).`,
    ].filter(Boolean)
    // What the person pointed at: elements by name and ref, text as a quote.
    const about = (q.context ?? []).map((c) => (c.quote ? `- this text from the page: "${c.quote}"` : `- ${c.kind} "${c.title}" (${c.ref})`))
    if (about.length) where.push(`The question is about:\n${about.join('\n')}`)
    const parts = [where.length ? `[${where.join(' ')}]` : '', q.text].filter(Boolean)
    if (!this.briefed) {
      this.briefed = true
      parts.unshift(briefing(this.cwd, this.others))
    } else if (!this.systemPrompt) parts.unshift(reminder(this.cwd, this.others))
    return parts.join('\n\n')
  }

  private onUpdate(n: SessionNotification) {
    if (n.sessionId !== this.sessionId) return
    const u = n.update
    // An agent that loads a session it could not resume replays what the thread already shows.
    if (this.replaying && this.keepThread && ['user_message_chunk', 'agent_message_chunk', 'tool_call', 'tool_call_update'].includes(u.sessionUpdate)) return
    switch (u.sessionUpdate) {
      case 'user_message_chunk': {
        // Only a replayed history has the person's words: each turn starts a new answer.
        if (!this.replaying || u.content.type !== 'text') return
        if (this.writing) this.put({ ...this.writing, done: true })
        this.writing = undefined
        // The agent replays the prompt as sent: the person sees their own words.
        this.asked = (this.asking ? this.asked : '') + u.content.text
        const text = personWords(this.asked, this.cwd, this.others)
        this.asking = this.put(this.asking ? { ...this.asking, text } : { from: 'person', text }) as Question
        return
      }
      case 'agent_message_chunk': {
        if (u.content.type !== 'text') return
        this.asking = undefined
        const text = (this.writing?.text ?? '') + u.content.text
        this.writing = this.put(this.writing ? { ...this.writing, text } : { from: 'agent', text }) as Extract<Message, { from: 'agent' }>
        return
      }
      case 'tool_call': {
        this.asking = undefined
        // Words after a tool call start a new message, so the order reads true.
        if (this.writing) this.put({ ...this.writing, done: true })
        this.writing = undefined
        const m = this.put({ from: 'tool', title: u.title, status: u.status ?? 'pending', kind: u.kind }) as Extract<Message, { from: 'tool' }>
        this.tools.set(u.toolCallId, m)
        return
      }
      case 'config_option_update': {
        this.settings = keepInitial([...fromConfigOptions(u.configOptions), ...this.settings.filter((s) => s.via !== 'config')], this.settings)
        this.onChange?.()
        return
      }
      case 'current_mode_update': {
        this.settings = this.settings.map((s) => (s.via === 'mode' ? { ...s, current: u.currentModeId } : s))
        this.onChange?.()
        return
      }
      case 'tool_call_update': {
        const m = this.tools.get(u.toolCallId)
        if (!m) return
        this.tools.set(u.toolCallId, this.put({ ...m, title: u.title ?? m.title, status: u.status ?? m.status }) as Extract<Message, { from: 'tool' }>)
        return
      }
      default:
        return
    }
  }

  private async onPermission(p: RequestPermissionRequest): Promise<RequestPermissionResponse> {
    const m = this.put({ from: 'permission', title: p.toolCall.title ?? 'The agent asks to continue', options: p.options.map((o) => ({ id: o.optionId, name: o.name, kind: o.kind })) })
    const optionId = await new Promise<string | null>((resolve) => this.choices.set(m.id, resolve))
    this.choices.delete(m.id)
    this.put({ ...(m as Extract<Message, { from: 'permission' }>), chosen: optionId ?? 'cancelled' })
    return { outcome: optionId ? { outcome: 'selected', optionId } : { outcome: 'cancelled' } }
  }
}

/** Settings read again from the agent keep what each was at the start. */
const keepInitial = (next: SessionSetting[], before: SessionSetting[]) => next.map((s) => ({ ...s, initial: before.find((b) => b.id === s.id)?.initial ?? s.initial }))

/** What each request starts with when the agent did not take the briefing as system instructions. */
const reminder = (cwd: string, others: string[] = []) => `[Poney Studio: explain the code in ${[cwd, ...others].join(', ')}, with Poney documents when a picture helps. Say so briefly if the request is about something else.]`

/** How the blocks start that say where the person is (see promptFor). */
const WHERE = ['[They are reading ', '[They selected ', '[The question is about:']

/** The person's words in a prompt that promptFor built: without the briefing, the reminder, or where they were. */
export function personWords(sent: string, cwd: string, others: string[] = []): string {
  let text = sent
  for (const head of [briefing(cwd, others), reminder(cwd, others)]) if (text.startsWith(`${head}\n\n`)) text = text.slice(head.length + 2)
  const end = text.indexOf(']\n\n')
  if (WHERE.some((w) => text.startsWith(w)) && end >= 0) text = text.slice(end + 3)
  return text
}

/**
 * What an agent started by the Studio is told: its system prompt when it
 * accepts one, otherwise the start of its first request.
 */
export function briefing(cwd: string, others: string[] = []): string {
  // A workspace's folders are equal: none of them is "the code" and the others extra.
  const folders = [cwd, ...others]
  const code = others.length
    ? `the code in this workspace. Its folders are: ${folders.join(', ')}. They are one system: a tour or an answer covers every folder that has code for it. Search each folder before you answer, and show how the folders work together when they do`
    : `the code in ${cwd}`
  return `You work for a person in Poney Studio. Poney Studio shows walkthroughs and tours of the code as diagrams and scenes. Your job is to help the person understand ${code}. The way you answer is with Poney documents.

How to work:
- Call poney_guide once before you write a document: topic "tour" to teach code as it is, topic "change" to explain a commit or a branch, topic "design" to propose a change or a new system before its code exists, with \`repo\` set to ${others.length ? 'each folder that has code' : `"${cwd}"`}. Follow it. When you start to read code in a language, call poney_guide with \`language\` once.
- Read the code before you claim anything about it. Never invent files, functions, tests or numbers.
- Copy code with poney_excerpt. Check every document with poney_check (rev "working") until it has no errors. Look at each scene with poney_render. ${others.length ? 'For poney_check, poney_excerpt, poney_import and poney_overlay, give as `repo` the folder that has the code.' : `Give "${cwd}" as \`repo\`.`}
- A document can list several repositories in project.repositories, with "repository" on the parts whose code is in each. For poney_check, give the main one as \`repo\` and each other one in \`repos\`, by its id: { "billing": "<folder>" }.
- When the person asks you to explore a part, add to the open document: keep the ids it uses, nest the new parts with "parent", and add a view of the part's inside with "scope".
- Show the document with poney_open: the person sees it at once, and Poney saves it to docs/poney/ in ${cwd}. Pass documents inline to these tools. Do not write or change other files in the repository.
- That folder can have several documents. poney_read lists them and says which one the person sees. A document opened alone has only one: then write to it. Write to the one the person sees, unless they ask for another one: then give its path in \`file\`. For a new document, give a new path in \`file\`, such as docs/poney/<name>.poney.
- Never lose what is in a document. To add to one, get it with poney_read (includeDocument: true), add walkthroughs, diagrams or scenes, and open it again. Remove things only when the person asks.

How to answer questions:
- Each question from the person comes to you as a new message. When you have answered or opened the document, end your turn. Do not call poney_wait or poney_reply: they are for agents in their own session.
- The person may ask about a scene or an element; the request says which.
- Answer in plain, short words. When a picture helps, add a scene to the open document, open it again, and name the scene in your answer.
- If the person asks for something outside ${others.length ? 'the code in these folders' : 'this code'}, say so briefly.`
}
