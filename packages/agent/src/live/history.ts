/**
 * The history of a document: every version of it, as Lightroom keeps every
 * step. Each save keeps the whole document, with its number, its author and
 * the time. A version with a name is a step the person wants to come back
 * to, to compare, or to build from.
 *
 * Versions live in the library (~/.poney/library/versions/), never next to
 * the document: a document in a repository's docs/poney/ gets a history too,
 * and the repository gets no file. They go through the DocumentStore, as
 * documents do.
 */
import { createHash } from 'node:crypto'
import { basename, join } from 'node:path'
import { libraryDir } from './library'
import { slug } from './folder'
import type { DocumentStore } from './store'

/** Who made a version: the person in Studio, an agent, or a change to the file from outside (an editor, git). */
export type VersionAuthor = 'person' | 'agent' | 'file'

export interface Version {
  number: number
  /** Given by the person: "Tables, first cut". */
  name?: string
  author: VersionAuthor
  /** ISO time. */
  at: string
}

interface Index {
  /** The document these are the versions of. */
  document: string
  versions: Version[]
}

/** The folder of a document's versions, by its path: a readable name and a hash. */
export function versionsDir(path: string): string {
  const hash = createHash('sha256').update(path).digest('hex').slice(0, 12)
  return join(libraryDir(), 'versions', `${slug(basename(path, '.poney'))}-${hash}`)
}

const indexOf = (store: DocumentStore, path: string): Index => {
  const file = join(versionsDir(path), 'versions.json')
  return store.exists(file) ? (JSON.parse(store.read(file)) as Index) : { document: path, versions: [] }
}
const writeIndex = (store: DocumentStore, path: string, index: Index) => store.write(join(versionsDir(path), 'versions.json'), `${JSON.stringify(index, null, 2)}\n`)
const versionFile = (path: string, n: number) => join(versionsDir(path), `${n}.poney`)

/** The versions of a document, oldest first. */
export function versionsOf(store: DocumentStore, path: string): Version[] {
  return indexOf(store, path).versions
}

/** Keeps the document's text as its next version. Nothing when it is the same as the last one. */
export function keepVersion(store: DocumentStore, path: string, text: string, author: VersionAuthor, at = new Date()): Version | undefined {
  const index = indexOf(store, path)
  const last = index.versions.at(-1)
  if (last && store.exists(versionFile(path, last.number)) && store.read(versionFile(path, last.number)) === text) return undefined
  const version: Version = { number: (last?.number ?? 0) + 1, author, at: at.toISOString() }
  store.write(versionFile(path, version.number), text)
  writeIndex(store, path, { document: path, versions: [...index.versions, version] })
  return version
}

/**
 * A version and its document: by number, by name (the last version with that
 * name), or the latest. Undefined when there is no such version.
 */
export function readVersion(store: DocumentStore, path: string, ref?: number | string): { version: Version; document: unknown } | undefined {
  const versions = versionsOf(store, path)
  const n = typeof ref === 'string' && /^\d+$/.test(ref) ? Number(ref) : ref
  const version =
    n === undefined ? versions.at(-1) : typeof n === 'number' ? versions.find((v) => v.number === n) : [...versions].reverse().find((v) => v.name?.toLowerCase() === n.trim().toLowerCase())
  if (!version || !store.exists(versionFile(path, version.number))) return undefined
  return { version, document: JSON.parse(store.read(versionFile(path, version.number))) }
}

/** Gives a version a name, or with an empty name, takes it away. */
export function nameVersion(store: DocumentStore, path: string, number: number, name: string): Version[] {
  const index = indexOf(store, path)
  if (!index.versions.some((v) => v.number === number)) throw new Error(`There is no version ${number}.`)
  const versions = index.versions.map((v) => {
    if (v.number !== number) return v
    const { name: _old, ...rest } = v
    return name.trim() ? { ...rest, name: name.trim() } : rest
  })
  writeIndex(store, path, { ...index, versions })
  return versions
}
