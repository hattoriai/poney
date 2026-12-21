import { describe, expect, it } from 'vitest'
import { parseDocument, type ViewOf } from '@hattoriai/poney-core'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { CLASS, layoutClass, operationText } from './class'

const doc = parseDocument(commerce, { extensions: [ownership] })
const view = doc.views.find((v) => v.id === 'order-classes') as ViewOf<'class'>
const inside = (a: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }) => p.x >= a.x - 1 && p.x <= a.x + a.w + 1 && p.y >= a.y - 1 && p.y <= a.y + a.h + 1

describe('class layout', () => {
  it('draws classes in compartments, and other parts as a name box', async () => {
    const s = await layoutClass(doc, view)
    const order = s.classes.find((c) => c.entityId === 'order-class')!
    expect(order.attributes?.map((a) => a.text)).toContain('- lines: []LineItem')
    expect(order.operations?.map((o) => o.text)).toContain('+ Total(): money.Amount')
    const port = s.classes.find((c) => c.entityId === 'payment-port')!
    expect(port.stereotype).toBe('«interface»')
    expect(port.operations?.every((o) => o.abstract)).toBe(true)
    const client = s.classes.find((c) => c.entityId === 'payment-client')!
    expect(client.attributes).toBeUndefined()
    expect(client.h).toBe(CLASS.header)
  })

  it('puts a parent above what extends it, and a whole above its parts', async () => {
    const s = await layoutClass(doc, view)
    const box = (id: string) => s.classes.find((c) => c.entityId === id)!
    expect(box('outbox-reader').y).toBeLessThan(box('order-repository').y)
    expect(box('order-class').y).toBeLessThan(box('line-item-class').y)
  })

  it('runs each line from its source to its target, with multiplicities at the ends', async () => {
    const s = await layoutClass(doc, view)
    const lines = s.lines.find((l) => l.id === 'c-order-lines')!
    const box = (id: string) => s.classes.find((c) => c.entityId === id)!
    expect(inside(box('order-class'), lines.points[0])).toBe(true)
    expect(inside(box('line-item-class'), lines.points[lines.points.length - 1])).toBe(true)
    expect(lines.multiplicity.source?.text).toBe('1')
    expect(lines.multiplicity.target?.text).toBe('1..*')
    expect(s.anchors['relationship:c-order-lines']).toBeDefined()
    expect(s.anchors['entity:order-class']).toBeDefined()
  })

  it('shows only names when the view hides members, and cuts long member lists', async () => {
    const plain = await layoutClass(doc, { ...view, showMembers: false })
    expect(plain.classes.every((c) => !c.attributes && !c.operations)).toBe(true)
    const many = structuredClone(doc)
    many.model.entities.find((e) => e.id === 'order-class')!.operations = Array.from({ length: 12 }, (_, i) => ({ name: `Op${i}` }))
    const s = await layoutClass(many, view)
    const order = s.classes.find((c) => c.entityId === 'order-class')!
    expect(order.operations).toHaveLength(CLASS.maxMembers)
    expect(order.moreOperations).toBe(4)
  })

  it('draws only the members a view chooses, and counts the rest', async () => {
    const s = await layoutClass(doc, { ...view, members: { 'order-class': ['MarkPaid', 'attempts'] } })
    const order = s.classes.find((c) => c.entityId === 'order-class')!
    expect(order.attributes?.map((a) => a.text)).toEqual(['- attempts: int'])
    expect(order.operations?.map((o) => o.text)).toEqual(['+ MarkPaid(auth: Authorization): error'])
    expect([order.moreAttributes, order.moreOperations]).toEqual([3, 3])
  })

  it('draws only what its model has, so the model before a change draws a class that the change removed', async () => {
    const gone = { id: 'old-class', kind: 'class', name: 'Legacy', summary: '', tags: [], sourceRefs: [], metadata: {}, ext: {} }
    const listed = { ...view, entities: [...view.entities, 'old-class'] }
    expect((await layoutClass(doc, listed)).classes.some((c) => c.entityId === 'old-class')).toBe(false)
    const before = { ...doc, model: { ...doc.model, entities: [...doc.model.entities, gone], relationships: [...doc.model.relationships, { id: 'r-gone', kind: 'association', source: 'old-class', target: 'order-class', label: 'Used', data: [], metadata: {}, ext: {} }] } }
    const s = await layoutClass(before as typeof doc, listed)
    expect(s.classes.some((c) => c.entityId === 'old-class')).toBe(true)
    expect(s.lines.some((l) => l.id === 'r-gone')).toBe(true)
  })

  it('writes operations as UML does', () => {
    expect(operationText({ name: 'Save', parameters: 'order: Order', returns: 'error', visibility: 'protected' })).toBe('# Save(order: Order): error')
  })
})
