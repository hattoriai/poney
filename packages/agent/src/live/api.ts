/**
 * What an agent's tools need from the live link, whether the hub runs in this
 * process or in another one (a Studio started with `poney studio`, or another
 * agent's MCP server). The MCP server uses only this.
 */
import type { LiveState } from './state'
import type { DocumentFiles } from './files'
import type { Message, Place } from './types'
import type { Version } from './history'
import type { HubRoute, LiveRead, Opened, Questions, RouteInput, RouteReply } from './protocol'
import { hubAuthorization } from './token'

export type { LiveRead, Opened }

export interface LiveApi {
  /** Where the person opens the Studio. */
  readonly studioUrl: string
  /** `file`: the target document (a path, relative to the folder). Default: the shown one. */
  open(document: unknown, file?: string): Promise<Opened>
  read(): Promise<LiveRead>
  /** `answeredInStudio`: an agent the Studio started takes the questions, so there is nothing to wait for. */
  waitForQuestions(timeoutMs: number): Promise<Questions>
  reply(text: string, extra?: Place & { inReplyTo?: number }): Promise<Message>
  /** The versions of a document (a path; default: the shown one). */
  versions(file?: string): Promise<{ file: string | null; versions: Version[] }>
  /** A version of a document, by number or name; the latest without one. Undefined when there is none. */
  version(ref?: string, file?: string): Promise<{ version: Version; document: unknown } | undefined>
}

/** The hub in this process. */
export class LocalLive implements LiveApi {
  constructor(
    private readonly state: LiveState,
    private readonly server: { studioUrl: string; viewers: number },
    private readonly files?: DocumentFiles,
  ) {}
  get studioUrl() {
    return this.server.studioUrl
  }
  async open(document: unknown, file?: string): Promise<Opened> {
    if (!this.files) return { revision: this.state.open(document), viewers: this.server.viewers }
    const { revision, saved, refused } = this.files.agentOpen(document, { file })
    return { revision: revision ?? this.state.shown()?.revision ?? 0, viewers: this.server.viewers, ...(saved ? { saved } : {}), ...(refused ? { refused } : {}) }
  }
  async read(): Promise<LiveRead> {
    const folder = this.state.project?.cwd
    return { viewers: this.server.viewers, studio: this.state.studio, current: this.state.current(), thread: this.state.thread(), ...(folder ? { workspace: { folder, folders: this.state.workspace!.folders.map((f) => f.cwd), ...this.state.documents } } : {}) }
  }
  async waitForQuestions(timeoutMs: number) {
    const questions = await this.state.waitForQuestions(timeoutMs)
    return { questions, viewers: this.server.viewers, place: { walkthrough: this.state.studio?.walkthrough, scene: this.state.studio?.scene }, answeredInStudio: !!this.state.status().session }
  }
  async reply(text: string, extra: Place & { inReplyTo?: number } = {}) {
    return this.state.reply(text, extra)
  }
  async versions(file?: string) {
    const path = file ?? this.state.file ?? null
    return { file: path, versions: path && this.files ? this.files.versions(path) : [] }
  }
  async version(ref?: string, file?: string) {
    return this.files?.version(ref, file ?? this.state.file)
  }
}

/** A hub in another process, reached over HTTP on this machine. */
export class RemoteLive implements LiveApi {
  constructor(readonly url: string) {}
  get studioUrl() {
    return `${this.url}/`
  }
  private async call<R extends HubRoute>(route: R, input: RouteInput<R>, timeoutMs = 30_000): Promise<RouteReply<R>> {
    const [method, path] = route.split(' ')
    const query = method === 'GET' && input ? new URLSearchParams(input as Record<string, string>).toString() : ''
    const res = await fetch(`${this.url}${path}${query ? `?${query}` : ''}`, {
      method,
      headers: { ...hubAuthorization(this.url), ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
      body: method === 'POST' ? JSON.stringify(input) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) throw new Error(`The Poney hub at ${this.url} answered ${res.status}: ${await res.text()}`)
    return (await res.json()) as RouteReply<R>
  }
  open(document: unknown, file?: string) {
    // An agent the Studio started names its project: the hub shows the document only when that project is open.
    const project = process.env.PONEY_PROJECT
    return this.call('POST /api/live/open', { document, ...(project ? { project } : {}), ...(file ? { file } : {}) })
  }
  read() {
    const project = process.env.PONEY_PROJECT
    return this.call('GET /api/live/read', project ? { project } : {})
  }
  waitForQuestions(timeoutMs: number) {
    return this.call('GET /api/live/wait', { timeout: String(timeoutMs) }, timeoutMs + 10_000)
  }
  reply(text: string, extra: Place & { inReplyTo?: number } = {}) {
    return this.call('POST /api/live/reply', { text, ...extra })
  }
  versions(file?: string) {
    return this.call('GET /api/versions', file ? { file } : {})
  }
  async version(ref?: string, file?: string) {
    try {
      return await this.call('GET /api/versions/read', { ...(ref ? { version: ref } : {}), ...(file ? { file } : {}) })
    } catch (e) {
      if (e instanceof Error && / 404: /.test(e.message)) return undefined
      throw e
    }
  }
}

/** True when a Poney hub answers at this address. */
export async function isPoneyHub(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/live`, { signal: AbortSignal.timeout(800) })
    if (!res.ok) return false
    const body = (await res.json()) as { poney?: boolean }
    return body.poney === true
  } catch {
    return false
  }
}
