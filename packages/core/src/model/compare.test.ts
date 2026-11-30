import { describe, expect, it } from 'vitest'
import { commerce, giftCards } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { parseDocument } from '../validation/validate'
import { compareModels } from './compare'

const parse = (d: unknown) => parseDocument(d as never, { extensions: [ownership] })

describe('comparing two models', () => {
  it('finds nothing between a model and itself', () => {
    const doc = parse(commerce)
    expect(compareModels(doc, doc)).toEqual({ marks: [], removed: { entities: [], relationships: [], transitions: [] } })
  })

  it('finds what the gift card design adds and changes, as its author marked it', () => {
    const before = parse(commerce)
    const after = parse(giftCards)
    const found = new Map(compareModels(before, after).marks.map((m) => [m.ref, m.state]))
    // Each mark the design's author wrote is found, with the same state, except what changed only in words.
    const written = after.walkthroughs[0].marks.filter((m) => !['entity:order-service', 'entity:storefront', 'entity:back-office'].includes(m.ref))
    for (const m of written) expect(found.get(m.ref), m.ref).toBe(m.state)
    // The entities that the design changes only in what they do, not in the model, are not marked.
    expect(found.has('entity:storefront')).toBe(false)
  })

  it('puts what was removed in `removed`, to draw it as it was', () => {
    const after = parse(commerce)
    const before = parse({
      ...commerce,
      model: {
        ...commerce.model,
        entities: [...commerce.model!.entities!, { id: 'old-cron', kind: 'service', name: 'Old cron', summary: 'Gone.' }],
        relationships: [...commerce.model!.relationships!, { id: 'r-old', kind: 'calls', source: 'old-cron', target: 'order-service', label: 'Pokes' }],
      },
    })
    const { marks, removed } = compareModels(before, after)
    expect(removed.entities.map((e) => e.id)).toEqual(['old-cron'])
    expect(removed.relationships.map((r) => r.id)).toEqual(['r-old'])
    expect(marks).toEqual(expect.arrayContaining([{ ref: 'entity:old-cron', state: 'removed' }, { ref: 'relationship:r-old', state: 'removed' }]))
  })

  it('marks a changed field, and its table when a field goes', () => {
    const before = parse(commerce)
    const doc = structuredClone(commerce) as typeof commerce
    const orders = doc.model!.dataTypes!.find((t) => t.id === 'orders')!
    orders.fields = orders.fields!.filter((f) => f.name !== 'retry_until').map((f) => (f.name === 'currency' ? { ...f, type: 'text' } : f))
    const { marks } = compareModels(before, parse(doc))
    expect(marks).toEqual([
      { ref: 'dataType:orders', state: 'changed' },
      { ref: 'dataType:orders#currency', state: 'changed' },
    ])
  })
})
