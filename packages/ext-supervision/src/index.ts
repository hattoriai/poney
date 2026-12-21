import { z } from 'zod'
import { Id, defineExtension, readFacet, readViewData, type Entity, type PoneyDocument } from '@hattoriai/poney-core'

/**
 * The supervision extension: supervision trees, as in Erlang/OTP, Elixir and
 * actor systems such as Akka.
 *
 * It adds:
 * - an entity kind, "supervision/supervisor". Its children are ordinary
 *   entities (workers, usually of kind "component", or other supervisors)
 *   with `parent` set to it, so the tree is the containment tree;
 * - an entity facet, `ext.supervision`: on a supervisor, its restart
 *   strategy and restart intensity; on a child, its restart type and how it
 *   shuts down;
 * - a view type, "supervision/tree", that draws a supervisor and everything
 *   under it, top down, children in start order;
 * - lints in the extension's own terms.
 */

/** How a supervisor restarts its children when one of them stops. */
export const Strategy = z.enum(['one-for-one', 'one-for-all', 'rest-for-one'])
export type Strategy = z.infer<typeof Strategy>

/** When a supervisor restarts a child: always, only after a crash, or never. */
export const Restart = z.enum(['permanent', 'transient', 'temporary'])
export type Restart = z.infer<typeof Restart>

export const STRATEGY_TEXT: Record<Strategy, string> = {
  'one-for-one': 'Restarts only the child that stopped.',
  'one-for-all': 'Restarts every child when one stops.',
  'rest-for-one': 'Restarts the child that stopped and the children started after it.',
}

export const RESTART_TEXT: Record<Restart, string> = {
  permanent: 'Always restarted.',
  transient: 'Restarted only if it crashes.',
  temporary: 'Never restarted.',
}

export const SupervisionFacet = z
  .object({
    /** For supervisors: the restart strategy. OTP's default is "one-for-one". */
    strategy: Strategy.optional(),
    /** For supervisors: children start at run time, not when the supervisor starts (Elixir's DynamicSupervisor, a simple_one_for_one supervisor). */
    dynamic: z.boolean().optional(),
    /** For supervisors: restart intensity, the most restarts allowed in `maxSeconds`. Above it, the supervisor stops too. */
    maxRestarts: z.number().int().min(0).optional(),
    /** For supervisors: the period of `maxRestarts`, in seconds. */
    maxSeconds: z.number().int().min(1).optional(),
    /** For children: when the supervisor restarts it. OTP's default is "permanent". */
    restart: Restart.optional(),
    /** For children: how long the supervisor waits for it to stop, in milliseconds, or "brutal-kill" (no wait) or "infinity". */
    shutdown: z.union([z.number().int().min(0), z.enum(['brutal-kill', 'infinity'])]).optional(),
  })
  .strict()
export type SupervisionFacet = z.infer<typeof SupervisionFacet>

export const TreeData = z
  .object({
    /** The supervisor at the top of the tree. */
    root: Id,
  })
  .strict()
export type TreeData = z.infer<typeof TreeData>

export const SUPERVISOR_KIND = 'supervision/supervisor'
export const TREE_VIEW = 'supervision/tree'

/** Facet members that only a supervisor has. */
const SUPERVISOR_ONLY = ['strategy', 'dynamic', 'maxRestarts', 'maxSeconds'] as const

export const supervision = defineExtension({
  name: 'supervision',
  version: '0.1.0',
  description: 'Supervision trees: supervisors, their restart strategies, and how each child restarts.',
  entityKinds: {
    supervisor: { label: 'Supervisor', description: 'A process that starts its children and restarts them by its strategy when they stop.' },
  },
  facets: { entity: SupervisionFacet },
  views: {
    tree: { label: 'Supervision tree', description: 'A supervisor and everything under it, top down, children in start order.', schema: TreeData, story: true },
  },
  validate(doc, { index, report }) {
    doc.views.forEach((v, i) => {
      if (v.type !== 'extension' || v.extension !== TREE_VIEW) return
      const data = TreeData.safeParse(v.data)
      if (!data.success) return
      const root = index.entities.get(data.data.root)
      if (!root) report(`views.${i}.data.root`, `Unknown entity "${data.data.root}"`)
      else if (root.kind !== SUPERVISOR_KIND) report(`views.${i}.data.root`, `"${data.data.root}" is not a supervisor (kind "${SUPERVISOR_KIND}")`)
    })
  },
  lint(doc, { warn }) {
    const children = childrenByParent(doc)
    doc.model.entities.forEach((e, i) => {
      const facet = supervisionOf(e)
      const path = `model.entities.${i}`
      if (e.kind === SUPERVISOR_KIND) {
        if (!children.get(e.id)?.length)
          warn(path, 'supervision-no-children', `The supervisor ${e.name} has no children.`, `Add the processes it starts as entities with "parent": "${e.id}", in the order it starts them. For a dynamic supervisor, add one child that stands for the ones it starts at run time.`)
        if (facet?.dynamic && facet.strategy && facet.strategy !== 'one-for-one')
          warn(`${path}.ext.supervision.strategy`, 'supervision-dynamic-strategy', `${e.name} starts its children at run time with the strategy ${facet.strategy}.`, 'A dynamic supervisor restarts one for one. Set the strategy to "one-for-one", or leave it out.')
        return
      }
      const misplaced = SUPERVISOR_ONLY.filter((k) => facet?.[k] !== undefined)
      if (misplaced.length)
        warn(`${path}.ext.supervision`, 'supervision-not-supervisor', `${e.name} has ${misplaced.map((k) => `ext.supervision.${k}`).join(', ')}, but it is not a supervisor.`, `Give it the kind "${SUPERVISOR_KIND}", or move these to its supervisor.`)
      const parent = e.parent ? doc.model.entities.find((x) => x.id === e.parent) : undefined
      if ((facet?.restart || facet?.shutdown !== undefined) && parent?.kind !== SUPERVISOR_KIND)
        warn(`${path}.ext.supervision`, 'supervision-unsupervised', `${e.name} has a restart type or a shutdown, but its parent is not a supervisor.`, `Set "parent" to the supervisor that starts it (kind "${SUPERVISOR_KIND}").`)
    })
    doc.views.forEach((v, i) => {
      const data = readViewData(supervision, 'tree', v)
      if (!data || v.type !== 'extension') return
      // A walkthrough's model before the change can hold parts that the model no longer has: the tree of that model draws them.
      const models = [doc, ...doc.walkthroughs.flatMap((w) => (w.before ? [{ ...doc, model: w.before }] : []))]
      const inTree = new Set(models.flatMap((m) => subtree(m, data.root).map((e) => e.id)))
      v.entities.forEach((id, j) => {
        if (!inTree.has(id)) warn(`views.${i}.entities.${j}`, 'supervision-not-in-tree', `"${id}" is not under the supervisor "${data.root}", so the tree does not draw it.`, 'List the root and the entities under it, or remove this one.')
      })
    })
  },
})

/** The facet of an element, if it has one. */
export const supervisionOf = (entity: Entity | undefined) => readFacet(supervision, 'entity', entity)

export const isSupervisor = (entity: Entity | undefined) => entity?.kind === SUPERVISOR_KIND

function childrenByParent(doc: PoneyDocument, extra: Entity[] = []): Map<string, Entity[]> {
  const out = new Map<string, Entity[]>()
  for (const e of [...doc.model.entities, ...extra]) if (e.parent) out.set(e.parent, [...(out.get(e.parent) ?? []), e])
  return out
}

/** The children of a supervisor, in start order (the order of the document). */
export function childrenOf(doc: PoneyDocument, id: string): Entity[] {
  return doc.model.entities.filter((e) => e.parent === id)
}

/** A supervisor and every process under it, depth first, children in start order. */
export function subtree(doc: PoneyDocument, rootId: string, extra: Entity[] = []): Entity[] {
  const byParent = childrenByParent(doc, extra)
  const root = doc.model.entities.find((e) => e.id === rootId)
  if (!root) return []
  const out: Entity[] = []
  const seen = new Set<string>()
  const walk = (e: Entity) => {
    if (seen.has(e.id)) return
    seen.add(e.id)
    out.push(e)
    // Only a supervisor's children are supervised; what a worker contains is not part of the tree.
    if (e.kind === SUPERVISOR_KIND) for (const c of byParent.get(e.id) ?? []) walk(c)
  }
  walk(root)
  return out
}

/** The siblings that restart with a child when it stops, by its supervisor's strategy. */
export function restartsWith(doc: PoneyDocument, childId: string): Entity[] {
  const child = doc.model.entities.find((e) => e.id === childId)
  const parent = child?.parent ? doc.model.entities.find((e) => e.id === child.parent) : undefined
  if (!child || !isSupervisor(parent)) return []
  const siblings = childrenOf(doc, parent!.id)
  const strategy = supervisionOf(parent)?.strategy ?? 'one-for-one'
  if (strategy === 'one-for-all') return siblings
  if (strategy === 'rest-for-one') return siblings.slice(siblings.findIndex((s) => s.id === childId))
  return [child]
}

/** "max 3 in 5 s": a supervisor's restart intensity, as the document gives it. */
export function intensityText(facet: SupervisionFacet | undefined): string | undefined {
  if (facet?.maxRestarts === undefined) return undefined
  return facet.maxSeconds === undefined ? `max ${facet.maxRestarts} restarts` : `max ${facet.maxRestarts} in ${facet.maxSeconds} s`
}
