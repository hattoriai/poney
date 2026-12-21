import type { ChangeState, SemanticModel, Step } from '../schema/document'

/** What changed for one element, by its ref key. */
export interface Change {
  ref: string
  state: ChangeState
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The items of `after` that are new or changed from `before`, by id, and the items only in `before`. */
function byId<T extends { id: string }>(before: T[], after: T[], comparable: (t: T) => unknown = (t) => t) {
  const old = new Map(before.map((t) => [t.id, t]))
  const now = new Set(after.map((t) => t.id))
  const changes: { item: T; state: 'new' | 'changed' }[] = []
  for (const item of after) {
    const was = old.get(item.id)
    if (!was) changes.push({ item, state: 'new' })
    else if (!same(comparable(was), comparable(item))) changes.push({ item, state: 'changed' })
  }
  return { changes, gone: before.filter((t) => !now.has(t.id)) }
}

type Fragment = Extract<Step, { type: 'fragment' }>
type Message = Extract<Step, { type: 'message' }>

/** A fragment without the steps inside it: a message that changes inside does not change the fragment. */
const fragmentShape = (f: Fragment) => ({ ...f, branches: f.branches.map((b) => ({ guard: b.guard })) })

/** Every fragment of an interaction, with nested ones. */
export function fragmentsOf(steps: Step[]): Fragment[] {
  return steps.flatMap((s) => (s.type === 'fragment' ? [s, ...s.branches.flatMap((b) => fragmentsOf(b.steps))] : []))
}

/** Every message of an interaction, with those inside fragments, in order. */
export function messagesOf(steps: Step[]): Message[] {
  return steps.flatMap((s) => (s.type === 'message' ? [s] : s.branches.flatMap((b) => messagesOf(b.steps))))
}

/**
 * What changed from `before` to `after`, by id: each element only in
 * `after` is new, each element only in `before` is removed, and each element
 * in both that is not the same is changed. A field is compared by its name.
 *
 * Ids tell two versions of an element apart: an element with a new id is
 * new, and the old one is removed. A walkthrough of a change gets its states
 * from this, with `before` and the document's model (marksOf).
 */
export function compareModels(before: SemanticModel, after: SemanticModel): Change[] {
  const out: Change[] = []
  const mark = (ref: string, state: ChangeState) => out.push({ ref, state })
  const all = <T extends { id: string }>(prefix: string, b: T[], a: T[], comparable?: (t: T) => unknown) => {
    const found = byId(b, a, comparable)
    found.changes.forEach((c) => mark(`${prefix}${c.item.id}`, c.state))
    found.gone.forEach((t) => mark(`${prefix}${t.id}`, 'removed'))
  }

  all('entity:', before.entities, after.entities)
  all('relationship:', before.relationships, after.relationships)

  // Tables: a field gets its own mark; the table is changed when the rest of it changes.
  const oldTables = new Map(before.dataTypes.map((t) => [t.id, t]))
  for (const t of after.dataTypes) {
    const was = oldTables.get(t.id)
    if (!was) {
      mark(`dataType:${t.id}`, 'new')
      continue
    }
    const { fields: _f, ...rest } = t
    const { fields: _g, ...restWas } = was
    if (!same(rest, restWas)) mark(`dataType:${t.id}`, 'changed')
    const fieldsWere = new Map(was.fields.map((f) => [f.name, f]))
    for (const f of t.fields) {
      const old = fieldsWere.get(f.name)
      if (!old) mark(`dataType:${t.id}#${f.name}`, 'new')
      else if (!same(old, f)) mark(`dataType:${t.id}#${f.name}`, 'changed')
    }
    for (const f of was.fields) if (!t.fields.some((g) => g.name === f.name)) mark(`dataType:${t.id}#${f.name}`, 'removed')
  }
  const tables = new Set(after.dataTypes.map((t) => t.id))
  before.dataTypes.filter((t) => !tables.has(t.id)).forEach((t) => mark(`dataType:${t.id}`, 'removed'))

  all('dataRelation:', before.dataRelations, after.dataRelations)
  all('dataFlow:', before.dataFlows, after.dataFlows)
  all('useCase:', before.useCases, after.useCases)

  // Behaviors: their steps, states and transitions, by id within each behavior. A behavior that is gone takes them all.
  const ids = [...new Set([...after.behaviors, ...before.behaviors].map((b) => b.id))]
  for (const id of ids) {
    const a = after.behaviors.find((x) => x.id === id)
    const kind = (a ?? before.behaviors.find((x) => x.id === id))!.kind
    const b = before.behaviors.find((x) => x.id === id && x.kind === kind)
    if (kind === 'interaction') {
      const was = b?.kind === 'interaction' ? b.steps : []
      const now = a?.kind === 'interaction' ? a.steps : []
      all(`message:${id}:`, messagesOf(was), messagesOf(now))
      all(`fragment:${id}:`, fragmentsOf(was), fragmentsOf(now), fragmentShape)
    } else if (kind === 'state-machine') {
      all(`state:${id}:`, b?.kind === 'state-machine' ? b.states : [], a?.kind === 'state-machine' ? a.states : [])
      all(`transition:${id}:`, b?.kind === 'state-machine' ? b.transitions : [], a?.kind === 'state-machine' ? a.transitions : [])
    } else if (kind === 'activity') {
      all(`activityNode:${id}:`, b?.kind === 'activity' ? b.nodes : [], a?.kind === 'activity' ? a.nodes : [])
      all(`activityFlow:${id}:`, b?.kind === 'activity' ? b.flows : [], a?.kind === 'activity' ? a.flows : [])
    }
  }
  return out
}
