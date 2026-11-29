import { indexOf, refKey, type Attribute, type Entity, type Operation, type PoneyDocument, type Relationship, type ViewOf } from '@hattoriai/poney-core'
import { BASE_OPTIONS, runElk } from './elk'
import { union } from './geometry'
import { clip, measure } from './text'
import type { Point, Rect, SceneBase } from './types'

/**
 * Class diagram layout (UML): one box per class or interface, in three
 * compartments (name, attributes, operations). A parent class sits above
 * the classes that extend it, and a whole above its parts.
 */
export const CLASS = { header: 36, stereotype: 14, row: 20, pad: 6, empty: 10, maxMembers: 8, minW: 176, maxW: 380 } as const

const VISIBILITY = { public: '+', protected: '#', private: '-', package: '~' } as const

export interface ClassMember {
  text: string
  static: boolean
  abstract: boolean
}

export interface ClassSceneBox extends Rect {
  entityId: string
  name: string
  /** «interface», or none. */
  stereotype?: string
  abstract: boolean
  /** Without members: the view hides them. */
  attributes?: ClassMember[]
  operations?: ClassMember[]
  /** Members not drawn, past the limit. */
  moreAttributes: number
  moreOperations: number
  /** Where the operations compartment starts, from the top of the box. */
  operationsY: number
}

export interface ClassSceneLine {
  id: string
  kind: Relationship['kind']
  source: string
  target: string
  /** From the source to the target. */
  points: Point[]
  label?: Rect & { text: string }
  /** UML multiplicity at each end, placed next to it. */
  multiplicity: { source?: Point & { text: string }; target?: Point & { text: string } }
}

export interface ClassScene extends SceneBase {
  classes: ClassSceneBox[]
  lines: ClassSceneLine[]
}

const memberFont = [12, 450, 'sans'] as const

export function attributeText(a: Attribute): string {
  const vis = a.visibility ? `${VISIBILITY[a.visibility]} ` : ''
  return `${vis}${a.name}${a.type ? `: ${a.type}` : ''}`
}

export function operationText(o: Operation): string {
  const vis = o.visibility ? `${VISIBILITY[o.visibility]} ` : ''
  return `${vis}${o.name}(${o.parameters ?? ''})${o.returns ? `: ${o.returns}` : ''}`
}

/** Kinds that draw their label on the line; the others say it with their arrowhead. */
const LABELLED = (kind: string) => kind !== 'extends' && kind !== 'implements'
/** A whole sits above its parts: these lines are laid out from the target up to the source. */
const WHOLE_FIRST = new Set(['association', 'aggregation', 'composition'])

function box(e: Entity, showAll: boolean, only?: string[]): Omit<ClassSceneBox, keyof Rect> & { w: number; h: number } {
  // Only classes, interfaces and enumerations have compartments; another part of the code is a name box.
  // An enumeration's values take the place of its attributes.
  const enumeration = e.kind === 'enumeration'
  const showMembers = showAll && (e.kind === 'class' || e.kind === 'interface' || enumeration)
  const stereotype = e.kind === 'interface' ? '«interface»' : enumeration ? '«enumeration»' : undefined
  const abstract = e.kind === 'class' && !!e.abstract
  // The view may choose members by name; the rest count as "N more".
  const chosen = <T extends { name: string }>(list: T[] | undefined) => (list ?? []).filter((m) => !only || only.includes(m.name))
  const take = <T extends { name: string }>(list: T[] | undefined) => chosen(list).slice(0, CLASS.maxMembers)
  const values = enumeration ? (e.literals ?? []).map((name) => ({ name })) : e.attributes
  const attributes = showMembers ? take(values).map((a) => ({ text: enumeration ? a.name : attributeText(a as Attribute), static: !enumeration && !!(a as Attribute).static, abstract: false })) : undefined
  // An enumeration draws its operations only when it has some.
  const operations = showMembers && (!enumeration || e.operations?.length) ? take(e.operations).map((o) => ({ text: operationText(o), static: !!o.static, abstract: !!o.abstract || e.kind === 'interface' })) : undefined
  const moreAttributes = showMembers ? (values?.length ?? 0) - (attributes?.length ?? 0) : 0
  const moreOperations = operations ? (e.operations?.length ?? 0) - operations.length : 0
  const nameW = measure(e.name, 14, 650) + 56
  const memberW = Math.max(0, ...[...(attributes ?? []), ...(operations ?? [])].map((m) => measure(m.text, ...memberFont) + 28))
  const w = Math.ceil(Math.min(CLASS.maxW, Math.max(CLASS.minW, nameW, memberW, stereotype ? measure(stereotype, 11, 500) + 40 : 0)))
  const header = CLASS.header + (stereotype ? CLASS.stereotype : 0)
  const section = (rows: number) => (rows ? rows * CLASS.row + CLASS.pad * 2 : CLASS.empty)
  const attrH = showMembers ? section((attributes?.length ?? 0) + (moreAttributes ? 1 : 0)) : 0
  const opH = operations ? section((operations?.length ?? 0) + (moreOperations ? 1 : 0)) : 0
  const clipAll = (list?: ClassMember[]) => list?.map((m) => ({ ...m, text: clip(m.text, w - 24, ...memberFont) }))
  return {
    entityId: e.id,
    name: e.name,
    stereotype,
    abstract,
    attributes: clipAll(attributes),
    operations: clipAll(operations),
    moreAttributes,
    moreOperations,
    operationsY: header + attrH,
    w,
    h: header + attrH + opH,
  }
}

/** A multiplicity next to the end of a line: a little along it, and to one side. */
function endLabel(end: Point, next: Point, text: string | undefined): (Point & { text: string }) | undefined {
  if (!text) return undefined
  const len = Math.hypot(next.x - end.x, next.y - end.y) || 1
  const d = { x: (next.x - end.x) / len, y: (next.y - end.y) / len }
  return { text, x: end.x + d.x * 16 - d.y * 12, y: end.y + d.y * 16 + d.x * 12 + 4 }
}

export async function layoutClass(
  doc: PoneyDocument,
  view: ViewOf<'class'>,
  options: { extraEntities?: Entity[]; extraRelationships?: Relationship[] } = {},
): Promise<ClassScene> {
  const idx = indexOf(doc)
  // Classes and lines a change removed are laid out with the others, so before and after share one picture.
  const extra = new Map((options.extraEntities ?? []).map((e) => [e.id, e]))
  const entities = [...view.entities.map((id) => idx.entities.get(id)).filter((e): e is Entity => !!e), ...[...extra.values()].filter((e) => !view.entities.includes(e.id))]
  const shown = new Set(entities.map((e) => e.id))
  const all = [...doc.model.relationships, ...(options.extraRelationships ?? [])]
  const rels = all.filter((r) => shown.has(r.source) && shown.has(r.target) && r.source !== r.target && (!view.relationships || view.relationships.includes(r.id) || options.extraRelationships?.includes(r)))

  const boxes = new Map(entities.map((e) => [e.id, box(e, view.showMembers, view.members[e.id])]))
  const out = await runElk({
    id: 'root',
    layoutOptions: {
      ...BASE_OPTIONS,
      'elk.direction': 'UP',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '72',
      'elk.spacing.edgeNode': '24',
      'elk.spacing.edgeEdge': '16',
      'elk.spacing.edgeLabel': '6',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.padding': '[top=40,left=40,bottom=40,right=40]',
    },
    children: entities.map((e) => ({ id: e.id, width: boxes.get(e.id)!.w, height: boxes.get(e.id)!.h, ...view.positions[e.id] })),
    edges: rels.map((r) => {
      const [from, to] = WHOLE_FIRST.has(r.kind) ? [r.target, r.source] : [r.source, r.target]
      const labels = LABELLED(r.kind) && r.label ? [{ text: r.label, width: Math.ceil(measure(r.label, 11.5, 600) + 16), height: 22 }] : []
      return { id: r.id, sources: [from], targets: [to], labels }
    }),
  })

  const classes: ClassSceneBox[] = entities.map((e) => ({ ...boxes.get(e.id)!, ...out.nodes.get(e.id)! }))
  const lines: ClassSceneLine[] = rels
    .map((r) => {
      const e = out.edges.get(r.id)
      const points = e ? (WHOLE_FIRST.has(r.kind) ? [...e.points].reverse() : e.points) : []
      const n = points.length
      return {
        id: r.id,
        kind: r.kind,
        source: r.source,
        target: r.target,
        points,
        label: e?.labels[0],
        multiplicity: n >= 2 ? { source: endLabel(points[0], points[1], r.multiplicity?.source), target: endLabel(points[n - 1], points[n - 2], r.multiplicity?.target) } : {},
      }
    })
    .filter((l) => l.points.length >= 2)

  const anchors: Record<string, Rect> = {}
  for (const c of classes) anchors[refKey({ kind: 'entity', id: c.entityId })] = { x: c.x, y: c.y, w: c.w, h: c.h }
  for (const l of lines) anchors[refKey({ kind: 'relationship', id: l.id })] = union([...l.points.map((p) => ({ ...p, w: 1, h: 1 })), ...(l.label ? [l.label] : [])])
  return { width: out.width, height: out.height, classes, lines, anchors }
}
