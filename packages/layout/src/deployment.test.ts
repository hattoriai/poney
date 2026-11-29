import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { deploymentAsMap, indexOf, parseDocument, type ViewOf } from '@hattoriai/poney-core'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import type { MapScene } from './map'
import { layoutView } from './scenes'

const doc = parseDocument(commerce, { extensions: [ownership] })
const view = doc.views.find((v) => v.id === 'deployment') as ViewOf<'deployment'>
const inside = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h

describe('a deployment view', () => {
  it('draws each part inside the node it runs on, and each node inside its parent node', async () => {
    const scene = (await layoutView(doc, view)) as MapScene
    const group = (id: string) => scene.groups.find((g) => g.entityId === id)!
    const box = (id: string) => scene.nodes.find((n) => n.entityId === id)!
    expect(inside(box('order-service'), group('eks'))).toBe(true)
    expect(inside(box('order-db'), group('rds'))).toBe(true)
    expect(inside(group('eks'), group('aws-eu-west-1'))).toBe(true)
    expect(inside(group('aws-eu-west-1'), group('aws'))).toBe(true)
    expect(inside(box('storefront'), group('vercel'))).toBe(true)
  })

  it('draws the lines between running parts, and none for deployed-on', async () => {
    const scene = (await layoutView(doc, view)) as MapScene
    const rels = scene.edges.flatMap((e) => e.relationships)
    expect(rels).toContain('r-order-orderdb')
    expect(rels.some((r) => indexOf(doc).relationships.get(r)?.kind === 'deployed-on')).toBe(false)
  })

  it('leaves out a node inside a listed node when nothing shown runs in it', () => {
    const m = deploymentAsMap(doc, view)
    expect(m.view.entities).not.toContain('elasticache')
    expect(m.view.entities).not.toContain('redis')
    expect(deploymentAsMap(doc, { ...view, entities: undefined }).view.entities).toEqual(expect.arrayContaining(['elasticache', 'redis', 'auth-service']))
  })

  it('shows a deployed-on relationship, and what runs there, to a walkthrough', () => {
    const idx = indexOf(doc)
    expect(idx.viewShows(view, { kind: 'relationship', id: 'dep-order-service' })).toBe(true)
    expect(idx.viewShows(view, { kind: 'entity', id: 'eks' })).toBe(true)
    expect(idx.viewShows(view, { kind: 'entity', id: 'auth-service' })).toBe(false)
  })
})

describe('frames in a map that goes down', () => {
  it('fit what they hold, and are wide enough for their name', async () => {
    const small = parseDocument(JSON.parse(readFileSync('spec/conformance/valid/deployment.poney', 'utf8')))
    const v = small.views.find((x) => x.id === 'deploy') as ViewOf<'deployment'>
    const right = (await layoutView(small, v)) as MapScene
    const down = (await layoutView(small, { ...v, layout: { direction: 'down', lines: 'orthogonal' } })) as MapScene
    const size = (s: MapScene, id: string) => s.groups.find((g) => g.entityId === id)!
    // The same frame has the same size whichever way the map goes.
    for (const id of ['cdn', 'cluster', 'managed-db']) {
      expect(size(down, id).w).toBeCloseTo(size(right, id).w)
      expect(size(down, id).h).toBeCloseTo(size(right, id).h)
    }
  })
})
