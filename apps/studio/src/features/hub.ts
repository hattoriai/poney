import type { HubEvent, HubEvents, HubInfo, HubRoute, RouteInput, RouteReply } from '@hattoriai/poney/live'

/**
 * The server the Studio works with. The Studio reaches it only through this
 * interface: the Poney hub on this computer (see httpHub), or any server that
 * answers the hub's protocol (HubRoutes and HubEvents in @hattoriai/poney/live).
 */
export interface HubConnection {
  /** Where the server is, as the Studio shows it. */
  readonly url: string
  /** What the server is; undefined when none answers. */
  info(): Promise<HubInfo | undefined>
  /** Sends a request. Throws with the server's own words when it refuses. */
  call<R extends HubRoute>(route: R, input: RouteInput<R>): Promise<RouteReply<R>>
  /** Receives the server's events until `close`. */
  subscribe(handlers: HubHandlers): { close(): void }
}

export interface HubHandlers {
  /** The stream is open: each event follows once with what the server holds now. */
  open(): void
  /** The stream dropped. `closed`: it does not come back by itself, so subscribe again. */
  lost(closed: boolean): void
  events: { [E in HubEvent]?: (data: HubEvents[E]) => void }
}

/** A server over HTTP, with server-sent events: by default, the one that serves this page. */
export function httpHub(base: string, headers: () => Record<string, string> = () => ({})): HubConnection {
  return {
    url: base,
    async info() {
      try {
        const res = await fetch(`${base}/api/live`, { headers: headers() })
        const info = res.ok ? ((await res.json()) as HubInfo) : undefined
        return info?.poney ? info : undefined
      } catch {
        return undefined
      }
    },
    async call(route, input) {
      const [method, path] = route.split(' ')
      const query = method === 'GET' && input ? new URLSearchParams(input as Record<string, string>).toString() : ''
      const res = await fetch(`${base}${path}${query ? `?${query}` : ''}`, {
        method,
        headers: { ...headers(), ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) },
        body: method === 'POST' ? JSON.stringify(input ?? {}) : undefined,
      })
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Poney answered ${res.status}`)
      if (res.status === 204) return undefined as never
      // A picture comes as it is; everything else is JSON.
      return (res.headers.get('content-type')?.startsWith('application/json') ? res.json() : res.blob()) as never
    },
    subscribe(handlers) {
      // EventSource cannot send the headers.
      const source = new EventSource(`${base}/api/live/events`)
      source.onopen = () => handlers.open()
      source.onerror = () => handlers.lost(source.readyState === EventSource.CLOSED)
      for (const [name, handle] of Object.entries(handlers.events)) source.addEventListener(name, (e) => (handle as (data: unknown) => void)(JSON.parse((e as MessageEvent).data)))
      return { close: () => source.close() }
    },
  }
}

let connected: HubConnection | undefined

/** The server the Studio links to (see installLive); undefined before it links. */
export const currentHub = () => connected
export const setCurrentHub = (hub: HubConnection) => {
  connected = hub
}
