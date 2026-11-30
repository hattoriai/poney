import type { ChangeState, PoneyDocument, Walkthrough } from '../schema/document'
import type { Step } from '../schema/model'
import { indexOf } from './query'

type Mark = { ref: string; state: ChangeState }
type Removed = Walkthrough['removed']

/** What changed from one model to another: marks by ref, and what was removed, as a change walkthrough holds them. */
export interface ModelChanges {
  marks: Mark[]
  removed: Removed
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Items in `after` that are new or changed from `before`, by id; and the ids only in `before`. */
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

/** A fragment without the steps inside it: a message that changes inside does not change the fragment. */
const fragmentShape = (f: Extract<Step, { type: 'fragment' }>) => ({ ...f, branches: f.branches.map((b) => ({ guard: b.guard })) })

/** Every fragment of an interaction, with nested ones. */
function fragmentsOf(steps: Step[]): Extract<Step, { type: 'fragment' }>[] {
  return steps.flatMap((s) => (s.type === 'fragment' ? [s, ...s.branches.flatMap((b) => fragmentsOf(b.steps))] : []))
}

/**
 * What changed from `before` to `after`, by id: each element of `after`
 * that is new or changed gets a mark, and each entity, relationship or
 * transition only in `before` goes into `removed` with a `removed` mark.
 * With these, any view of `after` can show Before, Change and After, as a
 * change walkthrough does.
 *
 * Ids are what tell two versions of an element apart: an element with a new
 * id is new, and the old one is removed. A walkthrough's `removed` holds
 * only entities, relationships and transitions, so a removed field marks its
 * table changed, and a removed table, message, state or activity step has
 * no mark.
 */
export function compareModels(before: PoneyDocument, after: PoneyDocument): ModelChanges {
  const marks: Mark[] = []
  const removed: Removed = { entities: [], relationships: [], transitions: [] }
  const mark = (ref: string, state: ChangeState) => marks.push({ ref, state })
  const b = before.model
  const a = after.model

  const entities = byId(b.entities, a.entities)
  entities.changes.forEach((c) => mark(`entity:${c.item.id}`, c.state))
  entities.gone.forEach((e) => {
    removed.entities.push(e)
    mark(`entity:${e.id}`, 'removed')
  })
  const relationships = byId(b.relationships, a.relationships)
  relationships.changes.forEach((c) => mark(`relationship:${c.item.id}`, c.state))
  relationships.gone.forEach((r) => {
    removed.relationships.push(r)
    mark(`relationship:${r.id}`, 'removed')
  })

  // Tables: a field gets its own mark; the table is changed when the rest of it changes, or a field goes.
  const tables = byId(b.dataTypes, a.dataTypes, ({ fields: _f, ...rest }) => rest)
  const oldTables = new Map(b.dataTypes.map((t) => [t.id, t]))
  for (const t of a.dataTypes) {
    const was = oldTables.get(t.id)
    if (!was) {
      mark(`dataType:${t.id}`, 'new')
      continue
    }
    const fieldsWere = new Map(was.fields.map((f) => [f.name, f]))
    const lostField = was.fields.some((f) => !t.fields.some((g) => g.name === f.name))
    if (tables.changes.some((c) => c.item.id === t.id) || lostField) mark(`dataType:${t.id}`, 'changed')
    for (const f of t.fields) {
      const old = fieldsWere.get(f.name)
      if (!old) mark(`dataType:${t.id}#${f.name}`, 'new')
      else if (!same(old, f)) mark(`dataType:${t.id}#${f.name}`, 'changed')
    }
  }
  byId(b.dataRelations, a.dataRelations).changes.forEach((c) => mark(`dataRelation:${c.item.id}`, c.state))
  byId(b.dataFlows, a.dataFlows).changes.forEach((c) => mark(`dataFlow:${c.item.id}`, c.state))
  byId(b.useCases, a.useCases).changes.forEach((c) => mark(`useCase:${c.item.id}`, c.state))

  // Behaviors: their steps, states and transitions, by id within each behavior.
  const was = indexOf(before)
  const now = indexOf(after)
  for (const behavior of a.behaviors) {
    const old = b.behaviors.find((x) => x.id === behavior.id && x.kind === behavior.kind)
    if (behavior.kind === 'interaction') {
      const oldMessages = old ? was.messages(old.id).map((m) => m.message) : []
      const messages = byId(oldMessages, now.messages(behavior.id).map((m) => m.message))
      messages.changes.forEach((c) => mark(`message:${behavior.id}:${c.item.id}`, c.state))
      const fragments = byId(old?.kind === 'interaction' ? fragmentsOf(old.steps) : [], fragmentsOf(behavior.steps), fragmentShape)
      fragments.changes.forEach((c) => mark(`fragment:${behavior.id}:${c.item.id}`, c.state))
    } else if (behavior.kind === 'state-machine') {
      const before = old?.kind === 'state-machine' ? old : undefined
      byId(before?.states ?? [], behavior.states).changes.forEach((c) => mark(`state:${behavior.id}:${c.item.id}`, c.state))
      const transitions = byId(before?.transitions ?? [], behavior.transitions)
      transitions.changes.forEach((c) => mark(`transition:${behavior.id}:${c.item.id}`, c.state))
      transitions.gone.forEach((t) => {
        removed.transitions.push({ stateMachine: behavior.id, transition: t })
        mark(`transition:${behavior.id}:${t.id}`, 'removed')
      })
    } else if (behavior.kind === 'activity') {
      const before = old?.kind === 'activity' ? old : undefined
      byId(before?.nodes ?? [], behavior.nodes).changes.forEach((c) => mark(`activityNode:${behavior.id}:${c.item.id}`, c.state))
      byId(before?.flows ?? [], behavior.flows).changes.forEach((c) => mark(`activityFlow:${behavior.id}:${c.item.id}`, c.state))
    }
  }
  return { marks, removed }
}
