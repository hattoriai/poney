/**
 * A design against what was built. Two questions:
 *
 * - Against a change: did the change do what the design planned? Each side
 *   adds, changes and removes elements by the same ids (from its model
 *   before and its marks), so the two can be set side by side.
 * - Against the code: how much of the design has code yet? A part has code
 *   when its source references point at files and symbols that exist.
 */
import type { PoneyDocument, Walkthrough } from '@hattoriai/poney-core'
import { marksOf, parseRef, refKey } from '@hattoriai/poney-core'
import type { FileSource } from './verify'

type State = 'new' | 'changed' | 'removed'

export interface MarkComparison {
  design: string
  change: string
  /** In both, with the same state. */
  asPlanned: string[]
  /** In the design, not in the change. */
  notBuilt: { ref: string; state: State }[]
  /** In the change, not in the design. */
  notPlanned: { ref: string; state: State }[]
  /** In both, with another state. */
  different: { ref: string; planned: State; built: State }[]
}

export interface Progress {
  design: string
  /** Where the code was read, e.g. "~/shop at HEAD". */
  at: string
  /** The planned parts with code. */
  built: string[]
  /** The planned parts whose source references do not resolve yet. */
  notBuilt: string[]
  /** The planned parts with no source references: nothing to look for. */
  unknown: string[]
}

/** A walkthrough of a kind, by id or the first one. */
export function findWalkthrough(doc: PoneyDocument, kind: Walkthrough['kind'], id?: string): Walkthrough | undefined {
  return doc.walkthroughs.find((w) => w.kind === kind && (id === undefined || w.id === id))
}

/**
 * What a design plans, as ref keys and states. A design of a new system
 * marks nothing: everything in its model is new.
 */
export function plannedMarks(doc: PoneyDocument, design: Walkthrough): Map<string, State> {
  if (design.source?.base) return new Map([...marksOf(doc, design)].map(([ref, state]) => [canonical(ref), state]))
  return new Map([...doc.model.entities.map((e) => `entity:${e.id}`), ...doc.model.relationships.map((r) => `relationship:${r.id}`)].map((k) => [k, 'new' as const]))
}

const canonical = (key: string) => {
  const ref = parseRef(key)
  return ref ? refKey(ref) : key
}

/**
 * The marks of a change against the marks of the design it builds. A design
 * of a new system is built over many changes, so what one change does not
 * build yet is not a difference: only `notPlanned` and `different` count.
 */
export function compareMarks(designDoc: PoneyDocument, design: Walkthrough, change: Walkthrough, changeDoc = designDoc): MarkComparison {
  const planned = plannedMarks(designDoc, design)
  const built = new Map([...marksOf(changeDoc, change)].map(([ref, state]) => [canonical(ref), state]))
  const out: MarkComparison = { design: design.id, change: change.id, asPlanned: [], notBuilt: [], notPlanned: [], different: [] }
  for (const [ref, state] of planned) {
    const b = built.get(ref)
    if (b === undefined) out.notBuilt.push({ ref, state })
    else if (b === state) out.asPlanned.push(ref)
    else out.different.push({ ref, planned: state, built: b })
  }
  for (const [ref, state] of built) if (!planned.has(ref)) out.notPlanned.push({ ref, state })
  return out
}

/** True when the change did what the design planned, and nothing else. */
export function matches(c: MarkComparison, newSystem: boolean): boolean {
  return c.notPlanned.length === 0 && c.different.length === 0 && (newSystem || c.notBuilt.length === 0)
}

/**
 * How much of a design has code. The planned parts are the entities it
 * marks new, or every entity of a new system; each one is built when all its
 * source references resolve in `source`.
 */
export function progress(doc: PoneyDocument, design: Walkthrough, source: FileSource): Progress {
  const ids = design.source?.base
    ? [...marksOf(doc, design)].flatMap(([key, state]) => {
        const ref = parseRef(key)
        return state === 'new' && ref?.kind === 'entity' ? [ref.id] : []
      })
    : doc.model.entities.map((e) => e.id)
  const out: Progress = { design: design.id, at: source.label, built: [], notBuilt: [], unknown: [] }
  for (const id of ids) {
    const e = doc.model.entities.find((x) => x.id === id)
    if (!e) continue
    if (e.sourceRefs.length === 0) out.unknown.push(id)
    else if (e.sourceRefs.every((r) => resolves(source, r.path, r.symbol))) out.built.push(id)
    else out.notBuilt.push(id)
  }
  return out
}

function resolves(source: FileSource, path: string, symbol?: string): boolean {
  const content = source.read(path)
  if (content === undefined) {
    const dir = path.replace(/\/$/, '')
    return source.files().some((f) => f.startsWith(`${dir}/`))
  }
  return !symbol || content.includes(symbol.split(/[.#:\\]/).pop()!)
}

const list = (items: string[]) => items.map((i) => `    ${i}`).join('\n')

export function formatComparison(c: MarkComparison, newSystem: boolean): string {
  const lines = [`Design "${c.design}" against change "${c.change}": ${matches(c, newSystem) ? 'the change does what the design planned.' : 'the change differs from the design.'}`]
  lines.push(`  As planned: ${c.asPlanned.length}`)
  if (c.notBuilt.length) lines.push(`  ${newSystem ? 'Planned, not in this change' : 'Planned, not built'}: ${c.notBuilt.length}`, list(c.notBuilt.map((m) => `${m.ref} (${m.state})`)))
  if (c.notPlanned.length) lines.push(`  Built, not planned: ${c.notPlanned.length}`, list(c.notPlanned.map((m) => `${m.ref} (${m.state})`)))
  if (c.different.length) lines.push(`  Built differently: ${c.different.length}`, list(c.different.map((d) => `${d.ref} (planned ${d.planned}, built ${d.built})`)))
  return lines.join('\n')
}

export function formatProgress(p: Progress): string {
  const total = p.built.length + p.notBuilt.length + p.unknown.length
  const lines = [`Design "${p.design}": ${p.built.length} of ${total} planned parts have code in ${p.at}.`]
  if (p.notBuilt.length) lines.push(`  No code yet: ${p.notBuilt.length}`, list(p.notBuilt))
  if (p.unknown.length) lines.push(`  No sourceRefs, so Poney cannot tell: ${p.unknown.length}`, list(p.unknown))
  return lines.join('\n')
}
