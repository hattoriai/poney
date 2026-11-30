/**
 * The hub's HTTP protocol: each route with what it takes and what it answers,
 * and each server-sent event with its data. The hub, the MCP server's link
 * (RemoteLive) and Poney Studio use these types, so a change to a route shows
 * in all three. Plain JSON only.
 */
import type { AgentStatus, ContextItem, Message, OverlayResult, Place, PluginItem, Provider, SignInStatus, StudioState, WorkspaceDocuments } from './types'
import type { Version } from './history'

/** Where a document came from: an agent or the Studio, its file on disk, or a workspace that starts empty. */
export type Source = 'agent' | 'file' | 'workspace'

/** An agent as the Studio names it: a known one, or one the person added by command. */
export type AgentChoice = { providerId: string } | { custom: { name: string; command: string } }

/** What GET /api/live answers: a hub runs here, and what it shows. */
export interface HubInfo {
  poney: true
  /** The revision of the shown document; 0 when the hub shows none yet. */
  revision: number
  viewers: number
  /** The code the hub runs. */
  build: string
  /** Who started the hub ("dev" for the Studio's dev server). */
  owner: string
}

/** The open workspace, as the Studio shows it. */
export interface WorkspaceInfo {
  key: string
  name: string
  /** Its .poney-workspace file; null when it is not saved. */
  file: string | null
  folders: { path: string; name: string; missing?: boolean }[]
}

/** A folder and what is in it, for a folder picker. */
export interface FolderListing {
  path: string
  parent?: string
  /** True when the folder is a Git repository. */
  git: boolean
  folders: { name: string; path: string; git: boolean }[]
  /** Poney documents in the folder. */
  files: { name: string; path: string }[]
}

/** What the Studio reports: what the person sees and does. */
export type StudioReport = Omit<StudioState, 'receivedAt'>

export interface LiveRead {
  viewers: number
  studio?: StudioState
  /** The document the person is looking at. */
  current?: unknown
  thread: Message[]
  /** The project's file exists but is not a valid document. */
  invalid?: string
  /** The open folder: its documents, and the one shown (its path). */
  workspace?: WorkspaceDocuments & { folder: string; folders?: string[] }
}

/** What opening a document did. `saved`: kept in its project, not shown. `refused`: why nothing was saved. */
export interface Opened {
  revision: number
  viewers: number
  saved?: boolean
  refused?: string
}

/** The questions an agent waits for over MCP (poney_wait). */
export interface Questions {
  questions: Extract<Message, { from: 'person' }>[]
  viewers: number
  place?: Place
  /** An agent the Studio started takes the questions, so there is nothing to wait for. */
  answeredInStudio?: boolean
}

/** What a picture shows: a view, or a scene of a walkthrough ("overview" for its overview). */
export interface RenderTarget {
  view?: string
  walkthrough?: string
  scene?: string
  mode?: 'before' | 'change' | 'after'
}

/** Importers and overlays, with what each would read in the project's folder. */
export interface PluginList {
  root: string | null
  importers: PluginItem[]
  overlays: PluginItem[]
  problems: string[]
}

/**
 * Each route, by method and path. `query`: the URL's search parameters.
 * `body`: the JSON a POST sends. `reply`: the JSON the hub answers with
 * (`Blob` for a picture, `void` for no content). An error answers
 * `{ error: string }` with a 4xx status.
 */
export interface HubRoutes {
  /* Live document and conversation */
  'GET /api/live': { reply: HubInfo }
  'POST /api/live/stop': { body: Record<string, never>; reply: { stopping: true } }
  'POST /api/live/state': { body: StudioReport; reply: void }
  'POST /api/live/open': { body: { document: unknown; project?: string; file?: string }; reply: Opened }
  'GET /api/live/read': { query: { project?: string }; reply: LiveRead }
  'GET /api/live/wait': { query: { timeout?: string }; reply: Questions }
  'POST /api/live/ask': { body: Place & { text: string; context?: ContextItem[] }; reply: Message }
  'POST /api/live/reply': { body: { text: string; inReplyTo?: number; walkthrough?: string; scene?: string }; reply: Message }

  /* Agents the Studio starts */
  'GET /api/agent': { reply: { providers: Provider[]; status: AgentStatus; defaultAgent: AgentChoice | null; canStart: boolean; mcpServer?: { command: string; args: string[] } } }
  'POST /api/agent/check': { body: AgentChoice & { fresh?: boolean }; reply: SignInStatus }
  'POST /api/agent/connect': { body: AgentChoice & { folder?: string }; reply: AgentStatus & { choose?: string[] } }
  'POST /api/agent/disconnect': { body: Record<string, never>; reply: AgentStatus }
  'POST /api/agent/cancel': { body: Record<string, never>; reply: AgentStatus }
  'POST /api/agent/setting': { body: { id: string; value: string | boolean }; reply: AgentStatus }
  'POST /api/agent/permission': { body: { messageId: number; optionId: string }; reply: { ok: true } }

  /* Pictures, importers and overlays */
  'POST /api/render': { body: RenderTarget & { document: unknown; theme?: 'light' | 'dark'; format?: 'png' | 'svg' }; reply: Blob }
  'GET /api/plugins': { query: { folder?: string }; reply: PluginList }
  'POST /api/import': { body: { importer: string; path?: string; store?: string; folder?: string }; reply: { summary: string } }
  'POST /api/overlays/run': { body: { id: string; folder?: string }; reply: OverlayResult }
  'POST /api/overlays/clear': { body: { id: string }; reply: Record<string, never> }

  /* Workspaces and files */
  'POST /api/project/open': { body: { path: string }; reply: { choose?: string[]; root?: string; key?: string; revision?: number | null } }
  'POST /api/workspace/new': { body: Record<string, never>; reply: WorkspaceInfo | null }
  'POST /api/workspace/save': { body: { file: string; name?: string }; reply: { key: string } }
  'POST /api/workspace/folders': { body: { add?: string; remove?: string }; reply: WorkspaceInfo | null }
  'POST /api/workspace/documents/remove': { body: { path: string }; reply: Record<string, never> }
  'POST /api/files/open': { body: { path: string; document?: unknown }; reply: { path?: string; revision: number | null } }
  'POST /api/documents/new': { body: { name: string }; reply: { path: string } }
  'POST /api/files/delete': { body: { path: string; project?: string }; reply: Record<string, never> }
  /** The versions of a document (`file`, default: the shown one), oldest first. */
  'GET /api/versions': { query: { file?: string }; reply: { file: string | null; versions: Version[] } }
  /** One version and its document: by number or name (`version`), the latest without one. */
  'GET /api/versions/read': { query: { version?: string; file?: string }; reply: { version: Version; document: unknown } }
  /** Names a version of the shown document; an empty name takes the name away. */
  'POST /api/versions/name': { body: { number: number; name: string }; reply: { versions: Version[] } }
  /** Makes a version of the shown document the document again: a new version by the person. */
  'POST /api/versions/restore': { body: { number: number }; reply: { versions: Version[] } }
  'GET /api/workspace/folders': { query: { path?: string }; reply: FolderListing }
  'GET /api/workspace/files': { query: { q?: string }; reply: { root?: string; files: string[] } }
  'POST /api/workspace/clone': { body: { url: string }; reply: { path: string } }
}

export type HubRoute = keyof HubRoutes
/** The JSON a route takes: its query for a GET, its body for a POST. */
export type RouteInput<R extends HubRoute> = HubRoutes[R] extends { body: infer B } ? B : HubRoutes[R] extends { query: infer Q } ? Q : undefined
export type RouteReply<R extends HubRoute> = HubRoutes[R]['reply']

/** Each server-sent event of GET /api/live/events, with its data. On connecting, the hub sends each one once with what it holds now. */
export interface HubEvents {
  /** The shown document. `document` is null when the workspace has several documents and none is shown. */
  document: { revision: number; document: unknown; source?: Source }
  /** The open project's conversation. */
  thread: { messages: Message[] }
  /** One new or changed item of the conversation. */
  message: Message
  agent: AgentStatus
  /** The open project's first folder. */
  project: { root: string | null; name: string | null }
  /** Overlay results shown, by overlay id. */
  overlays: Record<string, OverlayResult>
  /** The file the shown document is saved to. */
  file: { path: string | null }
  workspace: WorkspaceInfo | null
  documents: WorkspaceDocuments
}

export type HubEvent = keyof HubEvents
