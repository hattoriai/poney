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
  /** Not ended: the bar runs to the end of the axis. */
  ongoing: boolean
  /** Moments on the row. `label` is set when there is room to draw it after the mark. */
  events: TimelineSceneEvent[]
  /** Text after the end of the bar, with its mark. */
  note?: { x: number; y: number; text: string }
}

export interface TimelineSceneEvent {
  x: number
  y: number
  /** Its index in the item's `events`. */
  index: number
  text?: string
  /** Drawn after the mark when there is room before the next one. */
  label?: { x: number; text: string }
  state?: 'new' | 'changed' | 'removed'
  walkthrough?: string
  scene?: string
}

export interface TimelineScene extends SceneBase {
  timelineId: string
  rows: TimelineSceneRow[]
  labelX: number
  /** The left of the source column, when an item has a source. */
  sourceX?: number
  /** The axis: from x to x + w, at y. `ticks` are its labels; a label without room is left out. */
  axis: { x: number; y: number; w: number; text?: string; ticks: { x: number; label?: string }[] }
}

export const TIMELINE = { pad: 40, row: 30, bar: 20, indent: 14, chart: 600, label: 13, source: 10.5, event: 11, tick: 10.5, open: 64 } as const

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

  // Every time the chart draws. On an ordinal scale each one gets an equal step.
  const times = [...new Set(b.items.flatMap((i) => [i.start, ...(i.end !== undefined ? [i.end] : []), ...i.events.map((e) => e.at)]).concat(b.ticks.map((t) => t.at)))].sort((p, q) => p - q)
  const min = times[0]
  const max = times[times.length - 1]
  const span = max - min || 1
  const step = new Map(times.map((t, k) => [t, times.length > 1 ? k / (times.length - 1) : 0]))
  // An ongoing bar runs past the last time, to the end of the axis.
  const chartW = b.items.some((i) => i.ongoing) ? TIMELINE.chart - TIMELINE.open : TIMELINE.chart
  const x = (t: number) => chartX + (b.scale === 'ordinal' ? (step.get(t) ?? 0) : (t - min) / span) * chartW

  let right = chartX + TIMELINE.chart
  const rows: TimelineSceneRow[] = items.map(({ item, depth }, i) => {
    const y = TIMELINE.pad + i * TIMELINE.row + TIMELINE.row / 2
    const ongoing = !!item.ongoing
    const milestone = item.end === undefined && !ongoing
    const x0 = x(item.start)
    const x1 = ongoing ? chartX + TIMELINE.chart : item.end !== undefined ? x(item.end) : x0
    const bar = milestone ? { x: x0 - 7, y: y - 7, w: 14, h: 14 } : { x: x0, y: y - TIMELINE.bar / 2, w: Math.max(6, x1 - x0), h: TIMELINE.bar }
    const note = item.milestone ? { x: bar.x + bar.w + 12, y, text: item.milestone } : undefined
    if (note) right = Math.max(right, note.x + 18 + measure(note.text, 12, 500))
    // A label sits after its mark when it fits before the next mark on the row.
    const marks = item.events.map((e, index) => ({ e, index, x: x(e.at) })).sort((p, q) => p.x - q.x)
    const events: TimelineSceneEvent[] = marks.map(({ e, index, x: ex }, k) => {
      const room = (k + 1 < marks.length ? marks[k + 1].x : (note?.x ?? chartX + TIMELINE.chart + 120)) - ex - 18
      const fits = !!e.label && measure(e.label, TIMELINE.event, 500) <= room
      if (fits) right = Math.max(right, ex + 11 + measure(e.label!, TIMELINE.event, 500))
      return { x: ex, y, index, text: e.label, ...(fits ? { label: { x: ex + 11, text: e.label! } } : {}), state: e.state, walkthrough: e.walkthrough, scene: e.scene }
    })
    return { itemId: item.id, label: item.label, depth, source: item.source, entity: item.entity, y, bar, milestone, ongoing, events, note }
  })

  const axisY = TIMELINE.pad + items.length * TIMELINE.row + 22
  const text = view.axis ?? b.unit
  // Tick labels, left to right; one that would touch the label before it is left out.
  let last = -Infinity
  const ticks = [...b.ticks]
    .sort((p, q) => p.at - q.at)
    .map((t) => {
      const tx = x(t.at)
      const w = measure(t.label, TIMELINE.tick, 500)
      const fits = tx - w / 2 >= last + 8
      if (fits) last = tx + w / 2
      return { x: tx, ...(fits ? { label: t.label } : {}) }
    })
  const width = Math.ceil(right + TIMELINE.pad)
  const height = Math.ceil(axisY + (ticks.length ? 22 : 0) + (text ? 26 : 8) + TIMELINE.pad)

  const anchors: Record<string, Rect> = { [refKey({ kind: 'behavior', id: b.id })]: { x: 0, y: 0, w: width, h: height } }
  for (const r of rows) if (r.entity) anchors[refKey({ kind: 'entity', id: r.entity })] ??= r.bar
  return { width, height, anchors, timelineId: b.id, rows, labelX, sourceX, axis: { x: chartX, y: axisY, w: TIMELINE.chart, text, ticks } }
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
