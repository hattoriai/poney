import { describe, expect, it } from 'vitest'
import { parseDocument, type ViewOf } from '@hattoriai/poney-core'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { layoutMap } from './map'
import { layoutTimeline } from './timeline'
import { layoutView } from './scenes'

const doc = parseDocument(commerce, { extensions: [ownership] })
const figure = doc.views.find((v) => v.id === 'payment-figure') as ViewOf<'map'>
const trace = doc.views.find((v) => v.id === 'checkout-trace') as ViewOf<'timeline'>
const history = doc.views.find((v) => v.id === 'order-history') as ViewOf<'timeline'>

const inside = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

describe('a map drawn as a figure', () => {
  it('puts the lanes in order, from left to right, with the boundary between them', async () => {
    const scene = await layoutMap(doc, figure)
    const [ours, theirs] = scene.lanes!
    expect([ours.id, theirs.id]).toEqual(['kestrel', 'provider'])
    expect(ours.x + ours.w).toBeLessThan(theirs.x)
    expect(ours.boundary!.x1).toBeGreaterThan(ours.x + ours.w)
    expect(ours.boundary!.x1).toBeLessThan(theirs.x)
    const box = (id: string) => scene.nodes.find((n) => n.entityId === id)!
    for (const id of ['order-service', 'payment-service', 'payment-db']) expect(box(id).x + box(id).w).toBeLessThan(box('paystream').x)
  })

  it('draws a frame around the members of a group', async () => {
    const scene = await layoutMap(doc, figure)
    const frame = scene.frames!.find((f) => f.id === 'payments')!
    for (const id of ['payment-service', 'payment-db']) expect(inside(scene.nodes.find((n) => n.entityId === id)!, frame)).toBe(true)
    expect(inside(scene.nodes.find((n) => n.entityId === 'order-service')!, frame)).toBe(false)
  })

  it('numbers the steps, routes orthogonal lines and keeps the lines of a box', async () => {
    const scene = await layoutMap(doc, figure)
    expect(scene.lines).toBe('orthogonal')
    const step = (r: string) => scene.edges.find((e) => e.relationships.includes(r))!
    expect(step('r-order-payment').label.text).toBe('1 · Asks for payment')
    expect(step('r-payment-paymentdb').step).toBe(4)
    for (const e of scene.edges) {
      expect(e.points!.length).toBeGreaterThan(1)
      e.points!.slice(1).forEach((p, i) => expect(p.x === e.points![i].x || p.y === e.points![i].y).toBe(true))
    }
    const service = scene.nodes.find((n) => n.entityId === 'payment-service')!
    expect(service.details).toEqual(['one attempt for each charge', 'retries with the same key'])
    expect(service.h).toBeGreaterThan(72)
  })
})

describe('timeline', () => {
  it('draws items in tree order, indented under their parent, on one axis', () => {
    const scene = layoutTimeline(doc, trace)
    expect(scene.rows.map((r) => [r.itemId, r.depth])).toEqual([
      ['sp-checkout', 0],
      ['sp-place', 1],
      ['sp-cart', 2],
      ['sp-reserve', 2],
      ['sp-insert', 2],
      ['sp-charge', 2],
      ['sp-paystream', 3],
      ['sp-confirm', 2],
      ['sp-event', 1],
    ])
    const row = (id: string) => scene.rows.find((r) => r.itemId === id)!
    expect(row('sp-checkout').bar.x).toBe(scene.axis.x)
    expect(row('sp-checkout').bar.x + row('sp-checkout').bar.w).toBeCloseTo(scene.axis.x + scene.axis.w)
    expect(row('sp-event').milestone).toBe(true)
    expect(row('sp-paystream').note?.text).toBe('The slowest span')
    expect(scene.axis.text).toBe('milliseconds from the request')
  })
})

describe('notes and legend', () => {
  it('go under the diagram and make the scene taller', async () => {
    const bare = await layoutMap(doc, figure)
    const scene = await layoutView(doc, figure)
    expect(scene.footer!.y).toBeGreaterThanOrEqual(bare.height - 40)
    expect(scene.height).toBeGreaterThan(bare.height)
    expect(scene.footer!.legend.map((l) => l.label)).toEqual(['Decides', 'Records'])
    expect(scene.footer!.notes.length).toBeGreaterThan(0)
  })

  it('leave a view without them as it was', async () => {
    const view = doc.views.find((v) => v.id === 'retry-map')!
    expect((await layoutView(doc, view)).footer).toBeUndefined()
  })
})

describe('a history as a timeline', () => {
  it('gives each change an equal step on an ordinal scale, and labels the axis', () => {
    const scene = layoutTimeline(doc, history)
    const ticks = scene.axis.ticks
    expect(ticks.map((t) => t.label)).toEqual(['!12', '!57', '!128'])
    expect(ticks[1].x - ticks[0].x).toBeCloseTo(ticks[2].x - ticks[1].x)
  })

  it('runs an ongoing bar to the end of the axis, and ends a removed member at its change', () => {
    const scene = layoutTimeline(doc, history)
    const row = (id: string) => scene.rows.find((r) => r.itemId === id)!
    expect(row('h-total').ongoing).toBe(true)
    expect(row('h-total').bar.x + row('h-total').bar.w).toBeCloseTo(scene.axis.x + scene.axis.w)
    const removed = row('h-decline').events.find((e) => e.state === 'removed')!
    expect(removed.x).toBeCloseTo(row('h-decline').bar.x + row('h-decline').bar.w)
    expect(removed).toMatchObject({ walkthrough: 'payment-retry', scene: 'lifecycle' })
  })

  it('draws an event label only when it fits before the next event on the row', () => {
    const scene = layoutTimeline(doc, history)
    const order = scene.rows.find((r) => r.itemId === 'h-order')!
    expect(order.events.map((e) => e.label?.text)).toEqual(['Created', 'Counts attempts'])
    const tight = { ...history, id: 'tight' }
    const crowded = { ...doc, model: { ...doc.model, behaviors: doc.model.behaviors.map((b) => (b.id === 'order-history' && b.kind === 'timeline' ? { ...b, scale: 'linear' as const, ticks: [{ at: 100, label: 'Later' }], items: [{ ...b.items[0], events: [{ at: 1, label: 'A long label that cannot fit' }, { at: 2, label: 'Next' }] }] } : b)) } }
    const row = layoutTimeline(crowded, tight).rows[0]
    expect(row.events[0].label).toBeUndefined()
    expect(row.events[0].text).toBe('A long label that cannot fit')
  })
})
