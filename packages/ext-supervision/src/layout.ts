import { refKey, type Entity, type PoneyDocument, type View } from '@hattoriai/poney-core'
import { clip, type Point, type Rect, type SceneBase, type ViewLayoutOptions } from '@hattoriai/poney-layout'
import { intensityText, supervision, supervisionOf, SUPERVISOR_KIND, TreeData, type Restart, type Strategy } from './index'

/**
 * Supervision tree layout: the root supervisor at the top, each child below
 * its supervisor, children left to right in start order (the order of the
 * document). Plain data, like every Poney scene.
 */
export interface TreeNode extends Rect {
  entityId: string
  supervisor: boolean
  depth: number
  name: string
  /** The technology, clipped to the box. */
  detail?: string
  strategy?: Strategy
  dynamic?: boolean
  /** "max 3 in 5 s". */
  intensity?: string
  restart?: Restart
  /** A child of a dynamic supervisor: it stands for the many started at run time. */
  stacked: boolean
}

export interface TreeLink {
  parent: string
  child: string
  /** From the bottom of the supervisor, across, and down to the top of the child. */
  points: Point[]
}

export interface SupervisionTreeScene extends SceneBase {
  rootId: string
  nodes: TreeNode[]
  links: TreeLink[]
}

export const TREE = {
  supervisor: { w: 236, h: 74 },
  worker: { w: 184, h: 58 },
  gapX: 20,
  gapY: 56,
  margin: 24,
  /** Room for the stacked cards behind a dynamic supervisor's child. */
  stack: 8,
}

interface Item {
  entity: Entity
  children: Item[]
  width: number
}

export function layoutSupervisionTree(doc: PoneyDocument, view: Extract<View, { type: 'extension' }>, options: ViewLayoutOptions = {}): SupervisionTreeScene {
  const parsed = TreeData.safeParse(view.data)
  if (!parsed.success) throw new Error(`The ${supervision.name} tree "${view.id}" has invalid data`)
  const rootId = parsed.data.root
  const all = [...doc.model.entities, ...(options.extraEntities ?? []).filter((e) => !doc.model.entities.some((x) => x.id === e.id))]
  const root = all.find((e) => e.id === rootId)
  if (!root) throw new Error(`The ${supervision.name} tree "${view.id}" names an unknown root "${rootId}"`)
  // A view that lists its entities draws only those (and always its root).
  const listed = view.entities.length ? new Set([...view.entities, rootId]) : null
  const removed = new Set((options.extraEntities ?? []).map((e) => e.id))
  const byParent = new Map<string, Entity[]>()
  for (const e of all) if (e.parent && (!listed || listed.has(e.id) || removed.has(e.id))) byParent.set(e.parent, [...(byParent.get(e.parent) ?? []), e])

  const size = (e: Entity) => (e.kind === SUPERVISOR_KIND ? TREE.supervisor : TREE.worker)
  const seen = new Set<string>()
  const build = (e: Entity): Item => {
    seen.add(e.id)
    const kids = e.kind === SUPERVISOR_KIND ? (byParent.get(e.id) ?? []).filter((c) => !seen.has(c.id)).map(build) : []
    const stacked = e.kind === SUPERVISOR_KIND && !!supervisionOf(e)?.dynamic
    const own = size(e).w + (stacked ? TREE.stack : 0)
    const span = kids.reduce((s, k) => s + k.width, 0) + Math.max(0, kids.length - 1) * TREE.gapX
    return { entity: e, children: kids, width: Math.max(own, span) }
  }
  const tree = build(root)

  const nodes: TreeNode[] = []
  const links: TreeLink[] = []
  const rowY = (depth: number) => TREE.margin + depth * (TREE.supervisor.h + TREE.gapY)
  let maxDepth = 0
  const place = (item: Item, left: number, depth: number, stacked: boolean): TreeNode => {
    maxDepth = Math.max(maxDepth, depth)
    const e = item.entity
    const supervisor = e.kind === SUPERVISOR_KIND
    const facet = supervisionOf(e)
    const { w, h } = size(e)
    // Children first, so the supervisor can sit over their middle. When the supervisor is wider than its children, they sit in the middle of its slot.
    const span = item.children.reduce((sum, c) => sum + c.width, 0) + Math.max(0, item.children.length - 1) * TREE.gapX
    let x = left + Math.max(0, (item.width - span) / 2)
    const placed = item.children.map((c) => {
      const n = place(c, x, depth + 1, supervisor && !!facet?.dynamic)
      x += c.width + TREE.gapX
      return n
    })
    const centre = placed.length ? (placed[0].x + placed[0].w / 2 + placed[placed.length - 1].x + placed[placed.length - 1].w / 2) / 2 : left + item.width / 2
    const node: TreeNode = {
      entityId: e.id,
      supervisor,
      depth,
      x: centre - w / 2,
      y: rowY(depth),
      w,
      h,
      name: clip(e.name, w - 48, 13.5, 650),
      detail: e.technology ? clip(e.technology, w - 24 - (!supervisor && facet?.restart ? 78 : 0), 11.5) : undefined,
      strategy: supervisor ? (facet?.strategy ?? (facet?.dynamic ? 'one-for-one' : undefined)) : undefined,
      dynamic: supervisor ? facet?.dynamic : undefined,
      intensity: supervisor ? intensityText(facet) : undefined,
      restart: supervisor ? undefined : facet?.restart,
      stacked,
    }
    nodes.push(node)
    const bottom = node.y + node.h
    for (const c of placed) {
      const bus = bottom + (c.y - bottom) / 2
      const cx = c.x + c.w / 2
      links.push({ parent: e.id, child: c.entityId, points: [{ x: centre, y: bottom }, { x: centre, y: bus }, { x: cx, y: bus }, { x: cx, y: c.y - (c.stacked ? TREE.stack : 0) }] })
    }
    return node
  }
  place(tree, TREE.margin, 0, false)
  // Children before parents in `nodes`; draw order does not matter, but keep the document's order for readers of the scene.
  const order = new Map(all.map((e, i) => [e.id, i]))
  nodes.sort((a, b) => a.depth - b.depth || order.get(a.entityId)! - order.get(b.entityId)!)

  const anchors: Record<string, Rect> = {}
  for (const n of nodes) {
    const r = n.stacked ? { x: n.x, y: n.y - TREE.stack, w: n.w + TREE.stack, h: n.h + TREE.stack } : { x: n.x, y: n.y, w: n.w, h: n.h }
    anchors[refKey({ kind: 'entity', id: n.entityId })] = r
  }
  const height = rowY(maxDepth) + Math.max(...nodes.filter((n) => n.depth === maxDepth).map((n) => n.h)) + TREE.margin
  return { width: tree.width + TREE.margin * 2, height, rootId, nodes, links, anchors }
}
