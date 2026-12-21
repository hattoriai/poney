import { describe, expect, it } from 'vitest'
import { commerce } from '@hattoriai/poney-examples'
import { modeDocument, parseDocument, type ViewOf } from '@hattoriai/poney-core'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { layoutSequence } from './sequence'

const doc = parseDocument(commerce, { extensions: [ownership] })
const view = doc.views.find((v) => v.id === 'checkout-sequence') as ViewOf<'sequence'>
const ids = (d: typeof doc, only: string[], between?: string[]) => layoutSequence(d, view, { only, between }).messages.map((m) => m.id)

describe('a sequence in a scene', () => {
  const before = modeDocument(doc, doc.walkthroughs[0], 'before')
  const change = modeDocument(doc, doc.walkthroughs[0], 'change')
  const focus = ['c20', 'c21', 'c22', 'c23', 'c24']

  it('draws a removed step where it was, among the steps it keeps', () => {
    expect(ids(before, focus, ['c21-cancel'])).toEqual(['c20', 'c21-cancel', 'c22', 'c23', 'c24'])
    expect(ids(change, focus, ['c21-cancel'])).toEqual(['c20', 'c21-cancel', 'c21', 'c22', 'c23', 'c24'])
    expect(ids(doc, focus, ['c21-cancel'])).toEqual(focus)
  })

  it('leaves out a removed step far from the steps it keeps, and draws it alone when it has nothing else', () => {
    expect(ids(before, ['c1', 'c2'], ['c21-cancel'])).toEqual(['c1', 'c2'])
    expect(ids(before, ['c21'], ['c21-cancel'])).toEqual(['c21-cancel'])
  })
})
