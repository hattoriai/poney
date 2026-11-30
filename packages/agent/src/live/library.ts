/**
 * The library: where Poney keeps the documents it makes, outside every
 * repository, in the Poney home (~/.poney/library/). A repository gets no
 * file it did not ask for; a document already in a repository's docs/poney/
 * stays there and works as before.
 *
 * Each workspace has a folder in the library. Its name comes from the
 * workspace's key when the folder is made (a folder's path, a workspace
 * file, an untitled workspace's id), so it never changes for a folder opened
 * alone. A saved or untitled workspace lists its documents by path, so a
 * document stays where it is when the workspace gets another key.
 *
 * Poney names the files. A document's title stays inside it
 * (project.name): two documents can have the same title.
 */
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { poneyHome } from '../home'
import { slug } from './folder'
import type { DocumentStore } from './store'

/** The library's folder in the Poney home, as a real path, so a document's path is the same however the home is named. */
export function libraryDir(): string {
  const home = poneyHome()
  return join(existsSync(home) ? realpathSync(home) : home, 'library')
}

/** The library folder of a workspace, by its key: a readable name and a short hash, so two names never collide. */
export function libraryFolder(key: string, name: string): string {
  const hash = createHash('sha256').update(key).digest('hex').slice(0, 8)
  return join(libraryDir(), `${slug(name) || 'workspace'}-${hash}`)
}

/** A path for a new document in a library folder: its title's slug, with a number when the slug is taken. */
export function newDocumentPath(folder: string, title: string, store: DocumentStore, taken: Set<string> = new Set()): { id: string; path: string } {
  const base = slug(title) || 'document'
  let id = base
  for (let n = 2; taken.has(id) || store.exists(join(folder, `${id}.poney`)); n++) id = `${base}-${n}`
  return { id, path: join(folder, `${id}.poney`) }
}
