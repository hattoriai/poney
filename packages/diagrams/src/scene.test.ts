import { describe, expect, it } from 'vitest'
import { indexOf, parseDocument } from '@hattoriai/poney-core'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { expandFocus, sceneLayoutOptions, storyState, STORY_TYPES } from './scene'

const doc = parseDocument(commerce, { extensions: [ownership] })
const idx = indexOf(doc)
const view = (id: string) => doc.views.find((v) => v.id === id)!

describe('scenes on activity, ERD and class views', () => {
  it('draws them as stories', () => {
    expect(STORY_TYPES).toEqual(expect.arrayContaining(['activity', 'erd', 'class']))
  })

  it('keeps both ends of a focused line bright, and the table of a focused field', () => {
    expect(expandFocus(['dataRelation:rel-order-items'], idx)).toEqual(expect.arrayContaining(['dataType:orders', 'dataType:order-items']))
    expect(expandFocus(['dataType:orders#status'], idx)).toContain('dataType:orders')
    const flow = idx.activity('checkout-process')!.flows[0]
    expect(expandFocus([`activityFlow:checkout-process:${flow.id}`], idx)).toEqual(expect.arrayContaining([`activityNode:checkout-process:${flow.from}`, `activityNode:checkout-process:${flow.to}`]))
  })

  it('opens a table when the scene points at one of its fields', () => {
    expect(sceneLayoutOptions(view('data-model'), undefined, []).expanded).toBeUndefined()
    expect(sceneLayoutOptions(view('data-model'), undefined, [], ['dataType:orders#retry_until']).expanded).toEqual(['orders'])
  })

  it('lays out classes a change removed', () => {
    const w = structuredClone(doc.walkthroughs[0])
    w.removed.entities = [{ id: 'gone', kind: 'class', name: 'Gone', summary: '', tags: [], sourceRefs: [], metadata: {}, ext: {} }]
    expect(sceneLayoutOptions(view('order-classes'), w, []).extraEntities?.map((e) => e.id)).toEqual(['gone'])
  })
})

describe('extension views as stories', () => {
  it('draw as stories when their diagram module sets story', async () => {
    const { drawsAsStory, registerDiagram } = await import('./diagrams/registry')
    const v = { id: 'x', type: 'extension', extension: 'demo/tree', title: 'X', category: 'structure', entities: [], data: {} } as unknown as Parameters<typeof drawsAsStory>[0]
    expect(drawsAsStory(v)).toBe(false)
    registerDiagram({ key: 'demo/tree', label: 'Demo', icon: { name: 'x', node: [] }, howToRead: '', Renderer: () => null, story: true })
    expect(drawsAsStory(v)).toBe(true)
    expect(drawsAsStory(view('data-model'))).toBe(true)
    expect(drawsAsStory(doc.views.find((x) => x.type === 'architecture')!)).toBe(false)
  })
})

describe('the labels of a picture with nothing marked', () => {
  const state = (w: Record<string, unknown>) => storyState({ marks: new Map(), mode: 'after', view: view('system-map'), focus: [], callouts: [], walkthrough: { ...structuredClone(doc.walkthroughs[0]), ...w } as never })

  it('names every line in a tour and in a design of a new system, not in a change or a design of a change', () => {
    expect(state({ kind: 'tour' }).allLabels).toBe(true)
    expect(state({ kind: 'design', source: { kind: 'Request' } }).allLabels).toBe(true)
    expect(state({ kind: 'design', source: { kind: 'Request', base: 'abc' } }).allLabels).toBe(false)
    expect(state({ kind: 'change' }).allLabels).toBe(false)
  })
})
