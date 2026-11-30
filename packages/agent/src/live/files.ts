/**
 * Documents as files, like notebooks in Livebook.
 *
 * The open document can be tied to a .poney file. Every change, from an
 * agent or from the person in the Studio, is saved to it; a change to the
 * file on disk (an agent, git pull, an editor) shows in the Studio. A folder
 * an agent works in gets its file in the library (see library.ts), made
 * when there is something to keep; a document already in a folder's
 * docs/poney/ stays there. Documents are read and written through a
 * DocumentStore: the disk, unless the hub gives another one.
 */
// Workspace files (.poney-workspace) and Git stay on this computer; documents go through the store.
import { existsSync, mkdirSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { diskStore, type DocumentStore } from './store'
import { libraryFolder, newDocumentPath } from './library'
import { keepVersion, nameVersion, readVersion, versionsOf, type Version, type VersionAuthor } from './history'
import { check } from '../ops'
import { changeMemory, readMemory } from './memory'
import { checkFolder } from '../agents/workspace'
import type { LiveState } from './state'
import type { WorkspaceDocument } from './types'
import { emptyDocument, folderAt, folderDocument, slug, withIdentity, type Folder } from './folder'
import { attachedTo, documentWorkspace, DOCUMENT_KEY, isUntitled, keepUntitled, newUntitled, readWorkspace, setAttached, untitledName, workspaceFilesIn, workspaceFor, writeWorkspace, type Workspace } from './workspace-file'
import { execFileSync } from 'node:child_process'

/** The top folder of the git repository a folder is in, if any, as a real path. */
function repositoryOf(dir: string): string | undefined {
  try {
    const top = execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return top ? realpathSync(top) : undefined
  } catch {
    return undefined
  }
}

/**
 * The project of a .poney file, and the file, as real paths, so one folder is
 * one project whatever path names it: for <root>/docs/poney/<name>.poney the
 * project is <root>; else the git repository the file is in; else none.
 */
export function projectOf(path: string, store: DocumentStore = diskStore): { root?: string; file: string } {
  const inDocs = /^(.*)\/docs\/poney\/([^/]+\.poney)$/
  if (!store.exists(path)) {
    // A file not written yet: its folder is the project when that folder exists.
    const m = inDocs.exec(path)
    const root = m && store.exists(m[1]) ? store.real(m[1]) : undefined
    return { root, file: root ? join(root, 'docs', 'poney', m![2]) : path }
  }
  const file = store.real(path)
  return { root: inDocs.exec(file)?.[1] ?? repositoryOf(dirname(file)), file }
}

/** Where a folder's Poney file goes when it has none: the folder's place in the library. */
export const workspaceFile = (w: Folder) => join(libraryFolder(w.cwd, w.name), `${w.id}.poney`)

/** The library folder of a workspace. */
const libraryOf = (w: Workspace) => libraryFolder(w.key, w.name)

/** A document's entry in a list: its id and name, or why it is not a valid document. */
function entryFor(path: string, store: DocumentStore): WorkspaceDocument {
  const fallback = { path, id: basename(path, '.poney'), name: basename(path, '.poney') }
  if (!store.exists(path)) return { ...fallback, invalid: 'The file is missing.' }
  try {
    const text = store.read(path)
    const { result, report } = check({ text })
    const project = (JSON.parse(text) as { project?: { id?: string; name?: string } }).project
    const entry = { path, id: project?.id ?? fallback.id, name: project?.name ?? fallback.name }
    return result?.ok ? entry : { ...entry, invalid: report.split('\n')[0] || 'Not a valid document.' }
  } catch {
    return { ...fallback, invalid: 'Not a valid document.' }
  }
}

/** The documents of a folder: the .poney files in its docs/poney/, by name. */
export function documentsIn(cwd: string, store: DocumentStore = diskStore): WorkspaceDocument[] {
  const dir = join(cwd, 'docs', 'poney')
  const names = store.list(dir).filter((f) => f.endsWith('.poney')).sort()
  return names.map((f) => entryFor(join(dir, f), store))
}

/** The documents of a workspace: a saved one's list, else its folder's docs/poney/ and its place in the library. */
export function documentsOf(w: Workspace, store: DocumentStore = diskStore): WorkspaceDocument[] {
  // A saved workspace lists its documents; a document opened alone has only itself; a folder has its docs/poney/, and the library.
  if (w.documents) return w.documents.map((d) => entryFor(d, store))
  if (!w.folders[0]) return []
  const dir = libraryOf(w)
  const kept = store.list(dir).filter((f) => f.endsWith('.poney')).sort().map((f) => entryFor(join(dir, f), store))
  return [...documentsIn(w.folders[0].cwd, store), ...kept]
}

/** The id and empty document a workspace starts with when it has no document. */
function starter(w: Workspace): { id: string; document: unknown } {
  if (!w.file && !isUntitled(w) && w.folders[0]) return { id: w.folders[0].id, document: folderDocument(w.folders[0]) }
  const id = slug(w.name)
  return { id, document: emptyDocument(id, w.name, '') }
}

/** The same file, whatever path names it. */
function sameFile(a: string, b: string, store: DocumentStore): boolean {
  return a === b || (store.exists(a) && store.exists(b) && store.real(a) === store.real(b))
}

/** The document shown last in each workspace, kept in the Poney home, so a workspace with several documents opens the one the person was reading. */
const readLast = () => new Map(Object.entries(readMemory().last))
const writeLast = (last: Map<string, string>) => changeMemory((m) => (m.last = Object.fromEntries(last)))

/** What an agent's document did: shown (`revision`), saved to a document not shown, or refused. */
export interface AgentOpened {
  revision?: number
  saved?: boolean
  refused?: string
}

/** Why a file that exists is not a valid document (a merge conflict, a bad edit); undefined when it is missing or valid. */
function invalidFile(path: string, store: DocumentStore): string | undefined {
  if (!store.exists(path)) return undefined
  const { result, report } = check({ text: store.read(path) })
  return result?.ok ? undefined : report.split('\n')[0] || 'Not a valid document.'
}

/** Why nothing was saved over a file that is not a valid document. */
export const NOT_SAVED = "The project's file is not a valid document. Not saved."

/** Why a document opened alone gets no second document. */
const ALONE = 'This is a document opened alone, with one document. To add documents, save it as a workspace (Save the workspace… in the document menu).'

/** The refusal when a workspace has several documents and none is shown. */
function chooseOne(w: Workspace, store: DocumentStore): string {
  const list = documentsOf(w, store).map((d) => `${d.path} (${d.name})`)
  return `Not opened: the workspace "${w.name}" has several documents, and none is shown. Give \`file\`: one of ${list.join(', ')}.`
}

const isEmpty = (doc: unknown) => {
  const d = doc as { views?: unknown[]; walkthroughs?: unknown[] } | undefined
  return !d?.views?.length && !d?.walkthroughs?.length
}

export class DocumentFiles {
  private watcher?: { close(): void }
  /** What this process wrote last, so its own writes are not read back as changes. */
  private written?: string
  private timer?: ReturnType<typeof setTimeout>
  /** The project the file holds. A document of another project releases the file; it never overwrites it. */
  private project?: string
  /** The file a save was refused for, so the person is told once. */
  private refused?: string
  /** The file each workspace showed last, by workspace key. */
  private tied = readLast()
  /** Watches what lists the open workspace's documents (its file, or its folder's docs/poney/), so the list stays true. */
  private dirWatcher?: { dir: string; watcher?: { close(): void } }
  private listTimer?: ReturnType<typeof setTimeout>

  constructor(
    private readonly state: LiveState,
    readonly store: DocumentStore = diskStore,
  ) {
    state.on('document', (_rev, doc, source) => {
      if (source === 'agent') this.save(doc, 'agent')
    })
    state.on('edited', (doc) => this.save(doc, 'person'))
    state.on('workspace', (w) => {
      if (w) this.openWorkspace(w)
      else this.refresh()
    })
    state.on('file', () => this.refresh())
  }

  private remember(root: string, path: string) {
    if (this.tied.get(root) === path) return
    this.tied.set(root, path)
    writeLast(this.tied)
  }

  /** Keeps what was just written to a document as its next version. */
  private keep(path: string, text: string, author: VersionAuthor) {
    keepVersion(this.store, this.store.real(path), text, author)
  }

  /** The versions of a document (default: the shown one), oldest first. */
  versions(path = this.state.file): Version[] {
    return path && this.store.exists(path) ? versionsOf(this.store, this.store.real(path)) : []
  }

  /** A version of a document (default: the shown one), by number or name; the latest without one. */
  version(ref?: number | string, path = this.state.file): { version: Version; document: unknown } | undefined {
    return path && this.store.exists(path) ? readVersion(this.store, this.store.real(path), ref) : undefined
  }

  /** Names a version of the shown document, or with an empty name, takes its name away. */
  nameVersion(number: number, name: string): Version[] {
    const path = this.state.file
    if (!path || !this.store.exists(path)) throw new Error('No document is open, or it is not saved yet.')
    return nameVersion(this.store, this.store.real(path), number, name)
  }

  /** Makes a version of the shown document the document again, as a new version by the person. The versions after it stay. */
  restore(ref: number | string): void {
    const found = this.version(ref)
    if (!found) throw new Error(`There is no version ${ref}.`)
    this.state.open(found.document, 'file')
    // The person chose it: an empty document (a new document's start) is saved too.
    this.save(found.document, 'person', true)
  }

  /** The documents of a workspace, as this store holds them. */
  documentsOf(w: Workspace): WorkspaceDocument[] {
    return documentsOf(w, this.store)
  }

  /** Sends the open workspace's documents, and the one shown, to the Studio. */
  refresh(): void {
    const w = this.state.workspace
    this.state.setDocuments({ documents: w ? this.documentsOf(w) : [], shown: this.state.file ?? null })
    const dir = w?.file ?? (w && !w.documents && w.folders[0] ? join(w.folders[0].cwd, 'docs', 'poney') : undefined)
    if (this.dirWatcher?.dir === dir && (this.dirWatcher?.watcher || !dir || !this.store.exists(dir))) return
    this.dirWatcher?.watcher?.close()
    this.dirWatcher = dir ? { dir } : undefined
    if (!dir || !this.store.exists(dir)) return
    // When the store cannot watch, the list is read again on the next change here.
    this.dirWatcher!.watcher = this.store.watch(dir, () => {
      clearTimeout(this.listTimer)
      this.listTimer = setTimeout(() => this.reread(), 150)
    })
  }

  /** A change on disk: a saved workspace's file is read again (an editor, git pull); then the list. */
  private reread() {
    const w = this.state.workspace
    if (w?.file && existsSync(w.file)) {
      try {
        const next = readWorkspace(w.file)
        if (JSON.stringify(next) !== JSON.stringify(w)) return this.state.setWorkspace(next)
      } catch (e) {
        this.state.put({ from: 'notice', text: e instanceof Error ? e.message : String(e), tone: 'error' })
      }
    }
    this.refresh()
  }

  /** Writes a workspace that lists its own folders and documents: a saved one to its file, an untitled one to the server's memory. */
  private persist(w: Workspace) {
    if (w.file) writeWorkspace({ ...w, file: w.file })
    else if (isUntitled(w)) keepUntitled(w)
  }

  /** Adds a document to the open workspace's list (a saved or untitled one), when it does not list it yet. */
  private adopt(path: string) {
    const w = this.state.workspace
    if (!w || !(w.file || isUntitled(w)) || w.documents?.includes(path)) return
    const next = { ...w, documents: [...(w.documents ?? []), path] }
    this.persist(next)
    this.state.setWorkspace(next)
  }

  /**
   * A new, empty document of the open workspace, in its place in the library, shown at once.
   * Its id comes from its name, and is not one another document of the workspace has.
   */
  create(name: string): string {
    const w = this.state.workspace
    if (!w) throw new Error('Open a workspace first.')
    if (w.key.startsWith(DOCUMENT_KEY)) throw new Error(ALONE)
    const title = name.trim()
    if (!title) throw new Error('Give the document a name.')
    const { id, path } = newDocumentPath(libraryOf(w), title, this.store, new Set(this.documentsOf(w).map((d) => d.id)))
    const text = `${JSON.stringify(emptyDocument(id, title, ''), null, 2)}\n`
    this.store.write(path, text)
    this.keep(path, text, 'person')
    const file = this.store.real(path)
    this.adopt(file)
    this.load(file, this.state.project?.cwd)
    return file
  }

  /** Removes a document from a workspace's list (a saved or untitled one). The file stays. */
  removeDocument(path: string): void {
    const w = this.state.workspace
    if (!w || !(w.file || isUntitled(w))) throw new Error('A folder lists the documents in its docs/poney/. Delete the file instead.')
    if (!w.documents?.includes(path)) throw new Error(`"${path}" is not in this workspace.`)
    if (this.state.file === path) {
      this.tie(undefined)
      this.state.clear()
    }
    const next = { ...w, documents: w.documents.filter((d) => d !== path) }
    this.persist(next)
    this.state.setWorkspace(next)
  }

  /** A new, empty untitled workspace, shown at once with no document. */
  newWorkspace(): Workspace {
    this.tie(undefined)
    this.state.clear()
    return newUntitled()
  }

  /**
   * Saves the open workspace as a .poney-workspace file, to share it. Returns the old and the new key: the
   * conversation and the agent session move to the new one.
   */
  saveWorkspace(file: string, name?: string): { from: string; to: string; workspace: Workspace } {
    const w = this.state.workspace
    if (!w) throw new Error('Open a workspace first.')
    if (!file.endsWith('.poney-workspace')) throw new Error('The file must end in .poney-workspace.')
    if (!w.folders.length) throw new Error('Add a folder first.')
    if (existsSync(file) && !sameFile(file, w.file ?? '', diskStore)) throw new Error(`"${file}" exists already.`)
    const documents = this.documentsOf(w).map((d) => d.path)
    const shown = this.state.file
    if (shown && !documents.includes(shown) && this.store.exists(shown)) documents.push(shown)
    mkdirSync(dirname(file), { recursive: true })
    writeWorkspace({ ...w, name: name?.trim() || w.name, file, documents })
    // A document opened alone, or an untitled workspace, is in the saved file now.
    if (w.key.startsWith(DOCUMENT_KEY) && w.documents?.[0]) setAttached(w.documents[0], [])
    if (isUntitled(w)) keepUntitled(w, true)
    const saved = readWorkspace(file)
    this.rekey(w.key, saved.key)
    return { from: w.key, to: saved.key, workspace: saved }
  }

  /**
   * Adds a folder to the open workspace. Its documents in docs/poney/ join the list. A folder opened alone
   * (or a document with a folder) becomes an untitled workspace with both folders: `from` is its old key,
   * so its conversation and agent session move with it. A document opened alone, with no workspace, gets
   * the folder attached.
   */
  addFolder(path: string): { workspace: Workspace; from?: string } {
    const w = this.state.workspace
    const doc = this.state.file
    if (!w) {
      if (!doc || !this.store.exists(doc)) throw new Error('Open a document or a workspace first.')
      const cwd = checkFolder(path)
      setAttached(doc, [cwd])
      return { workspace: documentWorkspace(doc, [cwd]) }
    }
    const folder = folderAt(checkFolder(path))
    if (w.folders.some((f) => f.cwd === folder.cwd)) return { workspace: w }
    const documents = this.documentsOf(w).map((d) => d.path)
    for (const d of documentsIn(folder.cwd, this.store)) if (!documents.includes(d.path)) documents.push(d.path)
    if (w.file || isUntitled(w)) {
      const folders = [...w.folders, folder]
      const next = { ...w, name: w.file ? w.name : untitledName(w, folders), folders, documents }
      this.persist(next)
      return { workspace: next }
    }
    // A folder or a document opened alone: a workspace now, not saved yet.
    const folders = [...w.folders, folder]
    const next = { ...newUntitled(folders.map((f) => f.name).join(' + ')), folders, documents }
    keepUntitled(next)
    if (w.key.startsWith(DOCUMENT_KEY) && w.documents?.[0]) setAttached(w.documents[0], [])
    this.rekey(w.key, next.key)
    return { workspace: next, from: w.key }
  }

  /**
   * Removes a folder from the open workspace. Its documents stay listed. A saved workspace keeps one folder;
   * an untitled one may have none. A document opened alone gets its folder detached: it is alone again.
   */
  removeFolder(path: string): Workspace | undefined {
    const w = this.state.workspace
    if (w?.key.startsWith(DOCUMENT_KEY) && w.documents?.[0]) {
      setAttached(w.documents[0], [])
      return undefined
    }
    if (!w || !(w.file || isUntitled(w))) throw new Error('A folder opened alone is its own workspace. Open another workspace instead.')
    if (w.file && w.folders.length < 2) throw new Error('A saved workspace keeps at least one folder.')
    const folders = w.folders.filter((f) => f.cwd !== path)
    const next = { ...w, name: w.file ? w.name : untitledName(w, folders), folders }
    this.persist(next)
    return next
  }

  /** The document a workspace showed last moves with it to its new key. */
  private rekey(from: string, to: string) {
    const last = this.tied.get(from)
    if (last === undefined || from === to) return
    this.tied.delete(from)
    this.tied.set(to, last)
    writeLast(this.tied)
  }

  /**
   * A document from an agent. Without `file`, it goes into the shown document (or, for an agent of a
   * folder that is not shown, `project`, into that folder's document). With `file`: into that document
   * (shown at once when it is the shown one, else saved and listed), or, when the file does not exist, a
   * new document there, shown at once. A document never changes the id of the file it goes into.
   */
  agentOpen(document: unknown, options: { project?: string; file?: string } = {}): AgentOpened {
    const background = !!options.project && options.project !== this.state.projectKey()
    const space = background ? workspaceFor(options.project!) : this.state.workspace
    const folder = space?.folders.find((f) => !f.missing) ?? space?.folders[0]
    const target = options.file ? (isAbsolute(options.file) ? options.file : resolve(folder?.cwd ?? process.cwd(), options.file)) : undefined
    if (target && !target.endsWith('.poney')) return { refused: 'Not opened: `file` must end in .poney.' }
    const name = (document as { project?: { name?: string } } | null)?.project?.name ?? (target ? basename(target, '.poney') : folder?.name ?? 'the document')
    if (background) {
      const saved = this.saveFor(space!, document, target)
      if (saved === 'invalid') return { refused: NOT_SAVED }
      if (saved === 'nofile') return { refused: chooseOne(space!, this.store) }
      if (saved === 'saved') this.state.put({ from: 'notice', text: `The agent saved “${name}”. It shows when you open this workspace.`, tone: 'info' }, options.project)
      return { saved: true }
    }
    if (!target || (this.state.file && sameFile(target, this.state.file, this.store))) {
      if (space && !this.state.shown()) return { refused: chooseOne(space, this.store) }
      return { revision: this.state.open(document) }
    }
    // A document opened alone is one document: another one needs a saved workspace.
    if (space?.key.startsWith(DOCUMENT_KEY)) return { refused: `Not opened: ${ALONE}` }
    if (this.store.exists(target)) {
      const saved = this.saveInto(target, document)
      if (saved === 'invalid') return { refused: NOT_SAVED }
      if (saved === 'saved') this.state.put({ from: 'notice', text: `The agent saved “${name}”. Select it in the document menu to see it.`, tone: 'info' })
      return { saved: true }
    }
    // A new document: it keeps its own id, unless another document of the workspace has it.
    const root = projectOf(target, this.store).root
    const taken = new Set([...(space ? this.documentsOf(space) : []), ...(root ? documentsIn(root, this.store) : [])].map((d) => d.id))
    const own = (document as { project?: { id?: string } } | null)?.project?.id
    const id = own && !taken.has(own) ? own : slug(basename(target, '.poney'))
    const text = `${JSON.stringify(withIdentity(document, { id }), null, 2)}\n`
    this.store.write(target, text)
    this.keep(target, text, 'agent')
    this.adopt(this.store.real(target))
    this.load(this.store.real(target), root)
    return { revision: this.state.shown()?.revision }
  }

  /** Writes a document into an existing document's file, keeping that file's id. Nothing over a file that is not a valid document. */
  private saveInto(path: string, doc: unknown): 'saved' | 'unchanged' | 'invalid' {
    if (invalidFile(path, this.store)) return 'invalid'
    const id = (JSON.parse(this.store.read(path)) as { project?: { id?: string } }).project?.id
    const text = `${JSON.stringify(id ? withIdentity(doc, { id }) : doc, null, 2)}\n`
    if (this.store.read(path) === text) return 'unchanged'
    this.store.write(path, text)
    this.keep(path, text, 'agent')
    this.refresh()
    return 'saved'
  }

  /**
   * Opens a .poney file and ties the document to it, and its project (see projectOf) opens. Throws with the check report when it is not a valid document.
   * A file in docs/poney/ that was never written, with the document it holds (`given`, as a Studio gives it back to a hub that restarted), opens its project with that document.
   */
  open(path: string, given?: unknown): void {
    const { root, file } = projectOf(path, this.store)
    if (!this.store.exists(file) && root && given !== undefined) {
      // Nothing is saved over another file meanwhile; the project then ties its own file, and the document stays.
      this.tie(undefined)
      this.state.open(given, 'file')
      return this.state.setWorkspace(this.workspaceOfFile(file, root))
    }
    this.load(file, root)
  }

  /**
   * Deletes a .poney file for good. Only a valid Poney document is deleted.
   * With `project`, only a file that holds that project is deleted.
   * When it is the open file, the document is untied first, so no later save writes it again.
   */
  delete(path: string, project?: string): void {
    if (!path.endsWith('.poney')) throw new Error('Only a .poney file can be deleted.')
    if (!this.store.exists(path)) throw new Error(`"${path}" does not exist.`)
    const file = this.store.real(path)
    const invalid = invalidFile(file, this.store)
    if (invalid) throw new Error(`"${path}" is not a valid Poney document. It was not deleted.`)
    if (project !== undefined && (JSON.parse(this.store.read(file)) as { project?: { id?: string } }).project?.id !== project) throw new Error(`"${path}" holds another document. It was not deleted.`)
    if (this.state.file && this.store.exists(this.state.file) && this.store.real(this.state.file) === file) this.tie(undefined)
    let forgot = false
    for (const [root, tied] of this.tied)
      if (tied === file || tied === path) {
        this.tied.delete(root)
        forgot = true
      }
    if (forgot) writeLast(this.tied)
    this.store.remove(file)
    this.refresh()
  }

  /**
   * The document of a folder: the one it showed last, else its only document, else (none) the folder's own
   * name in docs/poney/. Undefined when it has several and none was shown yet: the person selects one.
   */
  fileOf(w: Workspace): string | undefined {
    const tied = this.tied.get(w.key)
    if (tied && this.store.exists(tied) && (!w.file || w.documents?.includes(tied))) return tied
    if (!w.file && w.documents?.length) return w.documents[0]
    const found = this.documentsOf(w).filter((d) => this.store.exists(d.path))
    if (found.length === 1) return found[0].path
    if (found.length === 0) {
      // An untitled workspace with no document shows none; a folder starts its own, in the library.
      if (isUntitled(w) || !w.folders[0]) return undefined
      return (!w.file && tied) || join(libraryOf(w), `${starter(w).id}.poney`)
    }
    return undefined
  }

  /**
   * The workspace a file opens in: a .poney-workspace file at the top of its project folder that lists it,
   * else its project folder, else none.
   */
  private workspaceOfFile(file: string, root: string | undefined): Workspace | Folder | undefined {
    const attached = attachedTo(file)
    if (attached?.length) return documentWorkspace(file, attached)
    for (const candidate of [...new Set([...workspaceFilesIn(dirname(file)), ...(root ? workspaceFilesIn(root) : [])])]) {
      try {
        const w = readWorkspace(candidate)
        if (w.documents?.includes(file)) return w
      } catch {
        /* not a workspace this file opens in */
      }
    }
    return root ? folderAt(root) : undefined
  }

  private load(path: string, root: string | undefined) {
    const text = this.store.read(path)
    const { result, report } = check({ text })
    if (!result?.ok) throw new Error(`"${path}" is not a valid Poney document.\n${report}`)
    const doc = JSON.parse(text) as { project?: { id?: string } }
    this.tie(path, doc.project?.id, text)
    this.state.open(doc, 'file')
    // Agents work in the file's workspace; a file of no project leaves none open.
    if (!this.state.inWorkspace(path)) this.state.setWorkspace(this.workspaceOfFile(path, root))
    const key = this.state.projectKey()
    if (key) this.remember(key, path)
  }

  /**
   * A project folder. The document already open stays when it belongs here,
   * or when it has no file yet (it is saved to the workspace's place in the library). Otherwise
   * the folder's document opens (see fileOf), or an empty project that becomes
   * a file when there is something to keep, or, when the folder has several
   * documents and none was shown yet, none: the person selects one.
   */
  private openWorkspace(w: Workspace) {
    const open = this.state.shown()?.document
    const file = this.state.file
    const first = w.folders.find((f) => !f.missing) ?? w.folders[0]
    const start = starter(w)
    if (file && this.state.inWorkspace(file)) return this.refresh()
    if (open && !file && !isEmpty(open) && first) {
      const id = this.state.openProjectId ?? start.id
      const path = join(libraryOf(w), `${id}.poney`)
      this.tie(path, id)
      this.remember(w.key, path)
      this.save(open)
      return this.refresh()
    }
    // An untitled workspace shows the document the person read last in it, else none: adding folders opens nothing.
    const path = isUntitled(w) ? (this.tied.get(w.key) && this.store.exists(this.tied.get(w.key)!) ? this.tied.get(w.key) : undefined) : this.fileOf(w)
    if (!path) {
      this.tie(undefined)
      this.state.clear()
      return this.refresh()
    }
    if (this.store.exists(path)) {
      try {
        return this.load(path, first?.cwd)
      } catch (e) {
        this.state.put({ from: 'notice', text: e instanceof Error ? e.message.split('\n')[0] : String(e), tone: 'error' })
        // The file is the person's to fix: nothing is saved over it.
        this.tie(undefined)
        if (this.state.openProjectId !== start.id) this.state.open(start.document, 'workspace')
        return
      }
    }
    this.tie(path, start.id)
    if (this.state.openProjectId !== start.id) this.state.open(start.document, 'workspace')
  }

  private tie(path: string | undefined, project?: string, text?: string) {
    this.watcher?.close()
    this.watcher = undefined
    this.written = text
    this.project = project
    this.state.setFile(path)
    if (!path) return
    if (this.store.exists(path)) this.watch(path)
  }

  /**
   * Saves a document into another project's file, whether or not that project is open.
   * Nothing for an empty document or when unchanged, and never over a file that is not a valid document.
   */
  saveFor(w: Workspace, doc: unknown, file?: string): 'saved' | 'unchanged' | 'invalid' | 'nofile' {
    const path = file ?? this.fileOf(w)
    if (!path) return 'nofile'
    if (invalidFile(path, this.store)) return 'invalid'
    // Into an existing document, with its id; a new one keeps its own id when it names the file, else takes the workspace's.
    const existing = this.store.exists(path) ? (JSON.parse(this.store.read(path)) as { project?: { id?: string } }).project?.id : undefined
    const own = (doc as { project?: { id?: string } } | null)?.project?.id
    const into = withIdentity(doc, { id: existing ?? (file && own ? own : starter(w).id), name: w.name })
    if (isEmpty(into)) return 'unchanged'
    const text = `${JSON.stringify(into, null, 2)}\n`
    if (this.store.exists(path) && this.store.read(path) === text) return 'unchanged'
    this.store.write(path, text)
    this.keep(path, text, 'agent')
    // A new document of a saved workspace joins its list.
    if (w.file && !w.documents?.includes(path)) writeWorkspace({ ...w, file: w.file, documents: [...(w.documents ?? []), path] })
    return 'saved'
  }

  /** The document saved in a project's file: none when the file is missing, `invalid` when it is not a valid document. */
  savedFor(w: Workspace): { document?: unknown; invalid?: string } {
    const path = this.fileOf(w)
    if (!path || !this.store.exists(path)) return {}
    const invalid = invalidFile(path, this.store)
    return invalid ? { invalid } : { document: JSON.parse(this.store.read(path)) }
  }

  /** Writes the document to its file, unless it is unchanged or (without `evenEmpty`) empty, and keeps it as a version by `author`. */
  private save(doc: unknown, author: VersionAuthor = 'person', evenEmpty = false): void {
    const path = this.state.file
    if (!path || (isEmpty(doc) && !evenEmpty)) return
    const id = (doc as { project?: { id?: string } }).project?.id
    if (this.project && id !== this.project) {
      // Another project: never over this file. The agent's folder's own project goes to that folder's file.
      const w = this.state.project
      if (!w || id !== w.id) return this.tie(undefined)
      this.tie(workspaceFile(w), w.id)
      return this.save(doc, author, evenEmpty)
    }
    const first = !this.store.exists(path)
    const text = `${JSON.stringify(doc, null, 2)}\n`
    if (text === this.written) return
    // A file that changed on disk into something that is not a document (a merge conflict, a bad edit) is the person's to fix.
    if (this.store.exists(path) && this.store.read(path) !== this.written && invalidFile(path, this.store)) {
      if (this.refused !== path) this.state.put({ from: 'notice', text: `${path} is not a valid document. Not saved.`, tone: 'error' })
      this.refused = path
      return
    }
    this.refused = undefined
    this.written = text
    this.store.write(path, text)
    this.keep(path, text, author)
    if (first) this.adopt(path)
    if (!this.watcher) {
      this.watch(path)
      this.refresh()
    }
  }

  /** Changes on disk show in the Studio; a file that no longer reads as a document is reported, not opened. */
  private watch(path: string) {
    this.watcher = this.store.watch(path, () => {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        if (this.state.file !== path || !this.store.exists(path)) return
        const text = this.store.read(path)
        if (text === this.written) return
        const { result, report } = check({ text })
        if (!result?.ok) return void this.state.put({ from: 'notice', text: `${path} changed on disk but is not a valid document: ${report.split('\n')[0]}`, tone: 'error' })
        this.written = text
        this.keep(path, text, 'file')
        this.state.open(JSON.parse(text), 'file')
      }, 150)
    })
  }

  close() {
    this.watcher?.close()
    this.dirWatcher?.watcher?.close()
  }
}
