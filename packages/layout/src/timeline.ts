import { indexOf, refKey, type PoneyDocument, type Timeline, type ViewOf } from '@hattoriai/poney-core'
import { measure } from './text'
import type { Rect, SceneBase } from './types'

/**
 * Timeline layout: a Gantt chart or a trace. One row for each item, in tree
 * order (an item, then the items inside it). The label column shows the
 * nesting by indent, an optional column shows where each item comes from,
 * and the bars share one axis.
 */
export interface TimelineSceneRow {
  itemId: string
  label: string
  depth: number
  source?: string
  entity?: string
  /** The middle of the row. */
  y: number
  /** The bar; for a milestone, a square around its mark. */
  bar: Rect
  milestone: boolean
  /** Text after the end of the bar, with its mark. */
  note?: { x: number; y: number; text: string }
}

export interface TimelineScene extends SceneBase {
  timelineId: string
  rows: TimelineSceneRow[]
  labelX: number
  /** The left of the source column, when an item has a source. */
  sourceX?: number
  /** The axis: from x to x + w, at y. */
  axis: { x: number; y: number; w: number; text?: string }
}

export const TIMELINE = { pad: 40, row: 30, bar: 20, indent: 14, chart: 600, label: 13, source: 10.5 } as const

export function layoutTimeline(doc: PoneyDocument, view: ViewOf<'timeline'>): TimelineScene {
  const b = indexOf(doc).behaviors.get(view.timeline)
  if (!b || b.kind !== 'timeline') throw new Error(`Unknown timeline "${view.timeline}"`)
  const items = treeOrder(b)

  const labelW = Math.max(...items.map(({ item, depth }) => measure(item.label, TIMELINE.label, 600) + depth * TIMELINE.indent))
  const sources = items.some(({ item }) => item.source)
  const sourceW = sources ? Math.max(...items.map(({ item }) => (item.source ? measure(item.source.toUpperCase(), TIMELINE.source, 400, 'mono') : 0))) : 0
  const labelX = TIMELINE.pad
  const sourceX = sources ? labelX + labelW + 28 : undefined
  const chartX = Math.ceil((sourceX !== undefined ? sourceX + sourceW : labelX + labelW) + 28)

  const min = Math.min(...b.items.map((i) => i.start))
  const max = Math.max(...b.items.map((i) => i.end ?? i.start))
  const span = max - min || 1
  const x = (t: number) => chartX + ((t - min) / span) * TIMELINE.chart

  let right = chartX + TIMELINE.chart
  const rows: TimelineSceneRow[] = items.map(({ item, depth }, i) => {
    const y = TIMELINE.pad + i * TIMELINE.row + TIMELINE.row / 2
    const milestone = item.end === undefined
    const x0 = x(item.start)
    const bar = milestone ? { x: x0 - 7, y: y - 7, w: 14, h: 14 } : { x: x0, y: y - TIMELINE.bar / 2, w: Math.max(6, x(item.end!) - x0), h: TIMELINE.bar }
    const note = item.milestone ? { x: bar.x + bar.w + 12, y, text: item.milestone } : undefined
    if (note) right = Math.max(right, note.x + 18 + measure(note.text, 12, 500))
    return { itemId: item.id, label: item.label, depth, source: item.source, entity: item.entity, y, bar, milestone, note }
  })

  const axisY = TIMELINE.pad + items.length * TIMELINE.row + 22
  const text = view.axis ?? b.unit
  const width = Math.ceil(right + TIMELINE.pad)
  const height = Math.ceil(axisY + (text ? 26 : 8) + TIMELINE.pad)

  const anchors: Record<string, Rect> = { [refKey({ kind: 'behavior', id: b.id })]: { x: 0, y: 0, w: width, h: height } }
  for (const r of rows) if (r.entity) anchors[refKey({ kind: 'entity', id: r.entity })] ??= r.bar
  return { width, height, anchors, timelineId: b.id, rows, labelX, sourceX, axis: { x: chartX, y: axisY, w: TIMELINE.chart, text } }
}

/** Each item, then the items inside it, in the order the document lists them. */
function treeOrder(t: Timeline) {
  const ids = new Set(t.items.map((i) => i.id))
  const children = new Map<string | undefined, Timeline['items']>()
  for (const i of t.items) {
    const p = i.parent && ids.has(i.parent) ? i.parent : undefined
    children.set(p, [...(children.get(p) ?? []), i])
  }
  const out: { item: Timeline['items'][number]; depth: number }[] = []
  const seen = new Set<string>()
  const walk = (parent: string | undefined, depth: number) => {
    for (const item of children.get(parent) ?? []) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      out.push({ item, depth })
      walk(item.id, depth + 1)
    }
  }
  walk(undefined, 0)
  // Items in a cycle are not reached from the top; draw them at the end.
  for (const item of t.items) if (!seen.has(item.id)) out.push({ item, depth: 0 })
  return out
}
