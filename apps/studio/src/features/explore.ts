import { indexOf, type PoneyDocument } from '@hattoriai/poney-core'

/**
 * Exploring a part: its code joins the workspace, and the agent makes the
 * open document deeper there. These are the plain parts of it, with no UI.
 */

/** A Git address that the hub can clone: https://, ssh:// or git@host:path. */
export const isGitAddress = (s: string) => /^(https:\/\/[\w.@:/~-]+|git@[\w.-]+:[\w./~-]+|ssh:\/\/[\w.@:/~-]+)$/.test(s.trim())

export interface ExplorePart {
  entityId: string
  name: string
  kind: string
  /** The repository the document says its code is in, by id, and that repository's address. */
  repository?: string
  url?: string
  /** Views of its inside that the document has already. */
  inside: string[]
}

/** What the document already knows about a part to explore. */
export function explorePart(doc: PoneyDocument, entityId: string): ExplorePart | undefined {
  const idx = indexOf(doc)
  const e = idx.entities.get(entityId)
  if (!e) return undefined
  const repository = idx.repositoryOf(entityId)
  const url = repository ? doc.project.repositories.find((r) => r.id === repository)?.url : undefined
  return { entityId, name: e.name, kind: e.kind, repository, url, inside: idx.viewsInside(entityId).map((v) => v.title) }
}

/** An id for a repository from its address or folder: its last name, in the form ids take. */
export function repositoryIdFor(source: string): string {
  const last = source.trim().replace(/\/+$/, '').replace(/\.git$/, '').split(/[/:]/).pop() ?? ''
  return last.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+|-+$/g, '') || 'code'
}

/**
 * The request that asks the agent to explore a part. `source` is the Git
 * address or folder the person gave (empty: the code is in the workspace
 * already); `folder` is where it is on this computer, once added.
 */
export function exploreRequest(part: ExplorePart, source: { given: string; folder?: string }): string {
  const ref = `entity:${part.entityId}`
  const given = source.given.trim()
  const where = source.folder ? `Its code is now in the workspace, in ${source.folder}.` : given ? `Its code is in ${given}.` : 'Its code is already in the workspace.'
  const repoId = part.repository ?? (given ? repositoryIdFor(given) : undefined)
  const steps = [
    `Read the code of ${part.name}. When it is in a language you have not read yet, call poney_guide with "language" first.`,
    'Add to the open document; do not start a new one. Keep every id it already uses, so its scenes stay correct.',
    part.repository
      ? `Its code is in the repository "${part.repository}" of the document.`
      : repoId
        ? `Add the repository to "project.repositories" as { "id": "${repoId}"${isGitAddress(given) ? `, "url": "${given}"` : ''} } and set "repository": "${repoId}" on ${part.name}.`
        : undefined,
    part.kind === 'external' ? `${part.name} is "external" now. Change its kind to what the code shows it is: a system, a service or an app.` : undefined,
    `Add the parts it is made of, with "parent": "${part.entityId}" and their sourceRefs.`,
    part.inside.length ? `Add to the views of its inside (${part.inside.map((t) => `"${t}"`).join(', ')}), or add one more with "scope": "${part.entityId}".` : `Add a view of its inside, with "scope": "${part.entityId}".`,
    'Add scenes about it to the walkthrough or the tour I am reading.',
    `Check the document with poney_check, with this repository in "repos", until it has no errors. Then open it again.`,
  ].filter(Boolean)
  return [`Explore ${part.name} (${ref}) and show what is inside it. ${where}`, '', ...steps.map((s) => `- ${s}`)].join('\n')
}
