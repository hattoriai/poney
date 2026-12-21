import { describe, expect, it } from 'vitest'
import { commerce, giftCards } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { parseDocument } from '../validation/validate'
import { compareModels } from './compare'
import { mergeModels, modeDocument } from './modes'
import { marksOf } from './walkthrough'

const parse = (d: unknown) => parseDocument(d as never, { extensions: [ownership] })

describe('comparing two models', () => {
  it('finds nothing between a model and itself', () => {
    const doc = parse(commerce)
    expect(compareModels(doc.model, doc.model)).toEqual([])
  })

  it('finds what the gift card design adds and changes', () => {
    const doc = parse(giftCards)
    const found = new Map(compareModels(doc.walkthroughs[0].before!, doc.model).map((m) => [m.ref, m.state]))
    expect(found.get('entity:gift-card-service')).toBe('new')
    expect(found.get('fragment:checkout:c-gift')).toBe('new')
    expect(found.get('dataType:orders#gift_card_cents')).toBe('new')
    expect(found.get('state:gift-card-lifecycle:gc-held')).toBe('new')
    // The entities that the design changes only in what they do, not in the model, are not found.
    expect(found.has('entity:storefront')).toBe(false)
  })

  it('finds what the retry change removes, of every kind', () => {
    const doc = parse(commerce)
    const found = new Map(compareModels(doc.walkthroughs[0].before!, doc.model).map((m) => [m.ref, m.state]))
    expect(found.get('transition:order-lifecycle:t-decline-cancel')).toBe('removed')
    expect(found.get('message:checkout:c21-cancel')).toBe('removed')
    expect(found.get('message:checkout:c21')).toBe('new')
    expect(found.get('message:checkout:c22')).toBe('changed')
    expect(found.get('message:payment-retry:r1')).toBe('new')
    expect(found.get('entity:retry-worker')).toBe('new')
  })

  it('marks a changed and a removed field, and leaves the table alone', () => {
    const before = parse(commerce).model
    const doc = structuredClone(commerce) as typeof commerce
    const orders = doc.model!.dataTypes!.find((t) => t.id === 'orders')!
    orders.fields = orders.fields!.filter((f) => f.name !== 'retry_until').map((f) => (f.name === 'currency' ? { ...f, type: 'text' } : f))
    expect(compareModels(before, parse(doc).model)).toEqual([
      { ref: 'dataType:orders#currency', state: 'changed' },
      { ref: 'dataType:orders#retry_until', state: 'removed' },
    ])
  })
})

describe('the model of each mode', () => {
  it('draws the model before, the model after, and the two together', () => {
    const doc = parse(commerce)
    const w = doc.walkthroughs[0]
    expect(modeDocument(doc, w, 'after')).toBe(doc)
    expect(modeDocument(doc, w, 'before').model).toBe(w.before)
    const change = modeDocument(doc, w, 'change').model
    const lifecycle = change.behaviors.find((b) => b.id === 'order-lifecycle')
    expect(lifecycle?.kind === 'state-machine' && lifecycle.transitions.map((t) => t.id)).toEqual(expect.arrayContaining(['t-declined', 't-decline-cancel']))
    // The same walkthrough and mode give the same document, so its index is built once.
    expect(modeDocument(doc, w, 'change')).toBe(modeDocument(doc, w, 'change'))
    // A tour has one model.
    expect(modeDocument(doc, doc.walkthroughs[1], 'before')).toBe(doc)
  })

  it('puts a removed step where it was', () => {
    const doc = parse(commerce)
    const merged = mergeModels(doc.walkthroughs[0].before!, doc.model)
    const checkout = merged.behaviors.find((b) => b.id === 'checkout')!
    const ids = JSON.stringify(checkout).match(/"id":"c2[0-4][^"]*"/g)
    expect(ids).toEqual(['"id":"c20"', '"id":"c21-cancel"', '"id":"c21"', '"id":"c22"', '"id":"c23"', '"id":"c24"'])
  })

  it('gives a walkthrough the states of its two models, and the marks it writes', () => {
    const doc = parse(commerce)
    const marks = marksOf(doc, doc.walkthroughs[0])
    expect(marks.get('entity:retry-worker')).toBe('new')
    expect(marks.get('transition:order-lifecycle:t-decline-cancel')).toBe('removed')
    // Its description did not change, but its mark says the code did.
    expect(marks.get('entity:storefront')).toBe('changed')
  })
})
