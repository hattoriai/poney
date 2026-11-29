import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseDocument, type PoneyDocumentInput, type ViewOf } from '@hattoriai/poney-core'
import { layoutState } from './state'

const input = (): PoneyDocumentInput => JSON.parse(readFileSync('spec/conformance/valid/state-machine-composite.poney', 'utf8'))
const layout = (raw: PoneyDocumentInput) => {
  const doc = parseDocument(raw)
  return layoutState(doc, doc.views.find((v) => v.id === 'payment') as ViewOf<'state'>)
}

describe('a composite state', () => {
  it('starts at its initial state, above the states inside it', async () => {
    const scene = await layout(input())
    const at = (id: string) => scene.states.find((s) => s.id === id)!
    expect(at('paying-start').y + at('paying-start').h).toBeLessThanOrEqual(at('authorizing').y)
    expect(at('authorizing').y + at('authorizing').h).toBeLessThanOrEqual(at('declined').y)
  })

  it('is wide enough for its name and actions, and no taller than what it holds', async () => {
    const raw = input()
    const sm = raw.model!.behaviors![0] as { states: { id: string; exitActions?: string[] }[] }
    sm.states.find((s) => s.id === 'paying')!.exitActions = ['Stop the payment timer and release every hold on the stock']
    const scene = await layout(raw)
    const paying = scene.states.find((s) => s.id === 'paying')!
    const inside = scene.states.filter((s) => s.parent === 'paying')
    expect(paying.w).toBeGreaterThan(400)
    expect(paying.y + paying.h - Math.max(...inside.map((s) => s.y + s.h))).toBeLessThan(40)
  })
})
