/**
 * Where the hub keeps documents. DocumentFiles reads and writes .poney files
 * only through a DocumentStore, so a store other than the disk (memory, in
 * the tests) can hold them. Paths are absolute, with "/" between folders.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export interface DocumentStore {
  exists(path: string): boolean
  read(path: string): string
  /** Writes the text, and makes the folders it needs. */
  write(path: string, text: string): void
  remove(path: string): void
  /** The names in a folder; none when it does not exist. */
  list(dir: string): string[]
  /** The one path of a file that several paths can name (links); the path itself when there is no such file. */
  real(path: string): string
  /** Calls `change` when the file or folder changes; undefined when the store cannot watch it. */
  watch(path: string, change: () => void): { close(): void } | undefined
}

/** The files on this computer. */
export const diskStore: DocumentStore = {
  exists: (path) => existsSync(path),
  read: (path) => readFileSync(path, 'utf8'),
  write(path, text) {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  },
  remove: (path) => unlinkSync(path),
  list: (dir) => (existsSync(dir) ? readdirSync(dir) : []),
  real: (path) => (existsSync(path) ? realpathSync(path) : path),
  watch(path, change) {
    try {
      return watch(path, change)
    } catch {
      return undefined
    }
  },
}

/** Files in memory, by path. A folder exists while a file is in it. Changes call the watchers at once. */
export function memoryStore(files: Record<string, string> = {}): DocumentStore & { files: Map<string, string> } {
  const all = new Map(Object.entries(files))
  const watchers = new Set<{ path: string; change: () => void }>()
  const isIn = (path: string, dir: string) => path.startsWith(`${dir.replace(/\/+$/, '')}/`)
  const changed = (path: string) => {
    for (const w of [...watchers]) if (w.path === path || w.path === dirname(path)) w.change()
  }
  return {
    files: all,
    exists: (path) => all.has(path) || [...all.keys()].some((f) => isIn(f, path)),
    read(path) {
      const text = all.get(path)
      if (text === undefined) throw new Error(`ENOENT: no such file, open '${path}'`)
      return text
    },
    write(path, text) {
      all.set(path, text)
      changed(path)
    },
    remove(path) {
      if (!all.delete(path)) throw new Error(`ENOENT: no such file, unlink '${path}'`)
      changed(path)
    },
    list: (dir) => [...new Set([...all.keys()].filter((f) => isIn(f, dir)).map((f) => f.slice(dir.replace(/\/+$/, '').length + 1).split('/')[0]))].sort(),
    real: (path) => path,
    watch(path, change) {
      const w = { path, change }
      watchers.add(w)
      return { close: () => void watchers.delete(w) }
    },
  }
}
