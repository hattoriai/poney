/**
 * The hub's token. A program on this machine (an MCP server, the Studio's dev
 * server) sends it in the Authorization header; a browser page of the hub
 * does not need it. The hub writes it to a file that only this user can read,
 * one for each port, and removes the file when it stops.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { poneyHome } from '../home'

export const newHubToken = () => randomBytes(32).toString('base64url')

export const hubTokenFile = (port: number) => join(poneyHome(), 'hubs', `${port}.token`)

export function writeHubToken(port: number, token: string) {
  const file = hubTokenFile(port)
  mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 })
  writeFileSync(file, token, { mode: 0o600 })
}

/** Removes the file only if it still holds this token: a newer hub on the same port keeps its own. */
export function removeHubToken(port: number, token: string) {
  if (readFile(hubTokenFile(port)) === token) rmSync(hubTokenFile(port), { force: true })
}

/** The token for the hub at this address: PONEY_HUB_TOKEN, else the hub's file. */
export function readHubToken(url: string): string | undefined {
  if (process.env.PONEY_HUB_TOKEN) return process.env.PONEY_HUB_TOKEN
  const port = Number(new URL(url).port)
  return port ? readFile(hubTokenFile(port)) : undefined
}

/** The Authorization header for the hub at this address, if its token is known. */
export function hubAuthorization(url: string): Record<string, string> {
  const token = readHubToken(url)
  return token ? { authorization: `Bearer ${token}` } : {}
}

export function sameToken(header: string | undefined, token: string) {
  const given = Buffer.from(header?.replace(/^Bearer /, '') ?? '')
  const wanted = Buffer.from(token)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

function readFile(file: string) {
  try {
    return readFileSync(file, 'utf8').trim() || undefined
  } catch {
    return undefined
  }
}
