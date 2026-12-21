import type { PoneyDocument, SemanticModel, Step, View, Walkthrough } from '../schema/document'
import { indexOf } from './query'

/**
 * How a reader shows a change.
 *
 * - "before": the system before the change, from the walkthrough's `before`.
 * - "change": the two together: what stays, what is new and what is removed.
 * - "after": the system after the change, from the document's model.
 */
export type Mode = 'before' | 'change' | 'after'

/**
 * The items of `after`, with each item only in `before` put after the item
 * that comes before it in `before`, so the two orders stay close.
 */
function mergeById<T>(before: T[], after: T[], key: (t: T) => string, both: (was: T, now: T) => T = (_was, now) => now): T[] {
  const old = new Map(before.map((t) => [key(t), t]))
  const out = after.map((t) => (old.has(key(t)) ? both(old.get(key(t))!, t) : t))
  const at = new Set(after.map(key))
  let previous: string | undefined
  for (const t of before) {
    const k = key(t)
    if (!at.has(k)) {
      const i = previous === undefined ? -1 : out.findIndex((x) => key(x) === previous)
      out.splice(i + 1, 0, t)
      at.add(k)
    }
    previous = k
  }
  return out
}

const byId = (t: { id: string }) => t.id

/** The steps of two versions of an interaction: a fragment in both has the steps of both, branch by branch. */
function mergeSteps(before: Step[], after: Step[]): Step[] {
  return mergeById(before, after, byId, (was, now) => {
    if (was.type !== 'fragment' || now.type !== 'fragment') return now
    return { ...now, branches: now.branches.map((b, i) => ({ ...b, steps: mergeSteps(was.branches[i]?.steps ?? [], b.steps) })) }
  })
}

/**
 * The model of the change: every element of `after`, and every element of
 * `before` that the change removed, each where it was. An element in both
 * is drawn as it is after the change.
 */
export function mergeModels(before: SemanticModel, after: SemanticModel): SemanticModel {
  return {
    entities: mergeById(before.entities, after.entities, byId),
    relationships: mergeById(before.relationships, after.relationships, byId),
    dataTypes: mergeById(before.dataTypes, after.dataTypes, byId, (was, now) => ({ ...now, fields: mergeById(was.fields, now.fields, (f) => f.name) })),
    dataRelations: mergeById(before.dataRelations, after.dataRelations, byId),
    dataFlows: mergeById(before.dataFlows, after.dataFlows, byId),
    useCases: mergeById(before.useCases, after.useCases, byId),
    behaviors: mergeById(before.behaviors, after.behaviors, byId, (was, now) => {
      if (was.kind === 'interaction' && now.kind === 'interaction')
        return { ...now, participants: mergeById(was.participants, now.participants, (p) => p), steps: mergeSteps(was.steps, now.steps) }
      if (was.kind === 'activity' && now.kind === 'activity') return { ...now, nodes: mergeById(was.nodes, now.nodes, byId), flows: mergeById(was.flows, now.flows, byId) }
      if (was.kind === 'state-machine' && now.kind === 'state-machine')
        return { ...now, states: mergeById(was.states, now.states, byId), transitions: mergeById(was.transitions, now.transitions, byId) }
      return now
    }),
  }
}

const cache = new WeakMap<Walkthrough, Map<Mode, PoneyDocument>>()

/**
 * The document to draw a walkthrough's view in a mode: its model is the
 * system before the change, the change, or the system after it. A
 * walkthrough with no `before` (a tour, a design of a new system) has one
 * model for every mode. The same walkthrough and mode give the same object,
 * so its index is built once.
 */
export function modeDocument(doc: PoneyDocument, walkthrough: Walkthrough | undefined, mode: Mode): PoneyDocument {
  const before = walkthrough?.before
  if (!walkthrough || !before || mode === 'after') return doc
  let modes = cache.get(walkthrough)
  if (!modes) cache.set(walkthrough, (modes = new Map()))
  let found = modes.get(mode)
  if (!found || found.views !== doc.views) {
    found = { ...doc, model: mode === 'before' ? before : mergeModels(before, doc.model) }
    modes.set(mode, found)
  }
  return found
}

/**
 * Has this view something to draw in the document's model? In a mode, a
 * view can show what is not there: a sequence the change adds has nothing
 * before it, and a map of what the change removes has nothing after it.
 */
export function viewHasModel(doc: PoneyDocument, view: View): boolean {
  const idx = indexOf(doc)
  const behavior = (id: string, kind: string) => idx.behaviors.get(id)?.kind === kind
  switch (view.type) {
    case 'sequence':
      return behavior(view.interaction, 'interaction')
    case 'activity':
      return behavior(view.activity, 'activity')
    case 'state':
      return behavior(view.stateMachine, 'state-machine')
    case 'timeline':
      return behavior(view.timeline, 'timeline')
    case 'erd':
      return view.dataTypes.some((id) => idx.dataTypes.has(id))
    case 'deployment':
      return view.nodes.some((id) => idx.entities.has(id))
    case 'usecase':
      return view.useCases.some((id) => idx.useCases.has(id))
    case 'dataflow':
      return view.flows.some((id) => idx.dataFlows.has(id))
    case 'extension':
      return !view.entities.length || view.entities.some((id) => idx.entities.has(id))
    default:
      return view.entities.some((id) => idx.entities.has(id))
  }
}
