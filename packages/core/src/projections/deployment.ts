import type { Entity, PoneyDocument, Relationship, ViewOf } from '../schema/document'
import { indexOf } from '../model/query'

/**
 * A deployment view, drawn as a map: each deployment node is a frame, nested
 * by its `parent`, and each entity is drawn inside the node it is deployed
 * on, in place of its own parent. The map then draws lines between what runs
 * on the nodes, and none between a node and what runs on it.
 *
 * An entity deployed on several shown nodes is drawn once, on the first one
 * in the document; give it a badge such as "×3" to say it runs in more places.
 * A node inside a listed node is shown when something shown runs in it.
 */
export interface DeploymentMap {
  /** The document, with each shown entity's parent set to its node. */
  doc: PoneyDocument
  view: ViewOf<'map'>
  /** Entities a change removed, with the same parents. */
  extraEntities: Entity[]
}

export function deploymentAsMap(doc: PoneyDocument, view: ViewOf<'deployment'>, extra: { entities?: Entity[]; relationships?: Relationship[] } = {}): DeploymentMap {
  const idx = indexOf(doc)
  const entityOf = (id: string) => idx.entities.get(id) ?? extra.entities?.find((e) => e.id === id)
  const isNode = (id: string) => entityOf(id)?.kind === 'deployment-node'

  // The listed nodes and every node inside them.
  const nodes: string[] = []
  const add = (id: string) => {
    if (nodes.includes(id) || !isNode(id)) return
    nodes.push(id)
    for (const e of [...doc.model.entities, ...(extra.entities ?? [])]) if (e.parent === id) add(e.id)
  }
  view.nodes.forEach(add)
  const shownNodes = new Set(nodes)

  // What runs where: the first node in the view each entity is deployed on.
  const nodeOf = new Map<string, string>()
  for (const r of [...doc.model.relationships, ...(extra.relationships ?? [])])
    if (r.kind === 'deployed-on' && shownNodes.has(r.target) && !isNode(r.source) && !nodeOf.has(r.source)) nodeOf.set(r.source, r.target)
  const wanted = view.entities ? new Set(view.entities) : undefined
  const deployed = [...nodeOf.keys()].filter((id) => idx.entities.has(id) && (!wanted || wanted.has(id)))
  const extraIds = new Set((extra.entities ?? []).map((e) => e.id))

  // A node the view did not list, with nothing shown inside it, is left out.
  const holds = (id: string): boolean => deployed.some((d) => nodeOf.get(d) === id) || nodes.some((n) => entityOf(n)?.parent === id && holds(n))
  const kept = nodes.filter((n) => view.nodes.includes(n) || holds(n))
  nodes.length = 0
  nodes.push(...kept)

  const place = (e: Entity): Entity => (nodeOf.has(e.id) ? { ...e, parent: nodeOf.get(e.id) } : shownNodes.has(e.id) ? e : { ...e, parent: undefined })
  const shown = new Set([...nodes, ...deployed])
  return {
    doc: { ...doc, model: { ...doc.model, entities: doc.model.entities.map((e) => (shown.has(e.id) ? place(e) : e)) } },
    view: {
      id: view.id,
      type: 'map',
      title: view.title,
      description: view.description,
      category: view.category,
      positions: view.positions,
      scope: view.scope,
      notes: view.notes,
      legend: view.legend,
      ext: view.ext,
      entities: [...nodes.filter((n) => idx.entities.has(n)), ...deployed],
      relationships: view.relationships,
      passThrough: [],
      collapsed: view.collapsed,
      lanes: [],
      groups: [],
      steps: [],
      details: {},
      layout: view.layout,
    },
    extraEntities: (extra.entities ?? []).filter((e) => extraIds.has(e.id)).map(place),
  }
}
