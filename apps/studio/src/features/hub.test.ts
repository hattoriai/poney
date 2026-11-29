import { afterEach, describe, expect, it, vi } from 'vitest'
import { httpHub } from './hub'

type Sent = { url: string; init?: RequestInit }

/** A fetch that answers each request with `answer`, and keeps what was sent. */
function serve(answer: (sent: Sent) => Response) {
  const sent: Sent[] = []
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    sent.push({ url, init })
    return answer({ url, init })
  })
  return sent
}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('a hub over HTTP', () => {
  it('sends a GET with its query, and a POST with its JSON body and the headers it is given', async () => {
    const sent = serve(() => json({ path: '/a', git: false, folders: [], files: [] }))
    const hub = httpHub('http://hub.test', () => ({ authorization: 'Bearer x' }))
    expect(await hub.call('GET /api/workspace/folders', { path: '/a b' })).toMatchObject({ path: '/a' })
    expect(sent[0].url).toBe('http://hub.test/api/workspace/folders?path=%2Fa+b')
    expect(sent[0].init?.method).toBe('GET')
    await hub.call('POST /api/files/open', { path: '/a/docs/poney/x.poney' })
    expect(sent[1].url).toBe('http://hub.test/api/files/open')
    expect(sent[1].init?.headers).toEqual({ authorization: 'Bearer x', 'content-type': 'application/json' })
    expect(JSON.parse(String(sent[1].init?.body))).toEqual({ path: '/a/docs/poney/x.poney' })
  })

  it("throws with the server's own words, and gives a picture as a Blob", async () => {
    serve(({ url }) => (url.endsWith('/render') ? new Response('png', { headers: { 'content-type': 'image/png' } }) : json({ error: 'Give a path' }, 400)))
    const hub = httpHub('http://hub.test')
    await expect(hub.call('POST /api/files/delete', { path: '' })).rejects.toThrow('Give a path')
    const picture = await hub.call('POST /api/render', { document: {}, format: 'png' })
    expect(picture).toBeInstanceOf(Blob)
  })

  it('answers no info when no hub answers', async () => {
    serve(() => new Response('no', { status: 404 }))
    expect(await httpHub('http://hub.test').info()).toBeUndefined()
  })
})
