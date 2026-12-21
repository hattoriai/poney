import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkDocument, parseDocument, validateDocument } from '@hattoriai/poney-core'
import { restartsWith, subtree, supervision } from './index'
import { layoutSupervisionTree, TREE } from './layout'

const example = () => JSON.parse(readFileSync(new URL('../examples/phoenix-chat.poney', import.meta.url), 'utf8'))
const check = (d: unknown) => checkDocument(d, { extensions: [supervision] })
const codes = (d: unknown) => check(d).warnings.filter((w) => w.code?.startsWith('supervision-')).map((w) => [w.code, w.path])
const entity = (d: any, id: string) => d.model.entities.find((e: any) => e.id === id)

describe('the supervision extension', () => {
  it('accepts the example with no warnings', () => {
    const r = check(example())
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
  })

  it('checks the facet and the root of a tree', () => {
    const bad = example()
    entity(bad, 'room').ext.supervision.restart = 'sometimes'
    expect(validateDocument(bad, { extensions: [supervision] }).issues.map((i) => i.path)).toContain('model.entities.8.ext.supervision.restart')
    const d = example()
    d.views[0].data.root = 'repo'
    const r = validateDocument(d, { extensions: [supervision] })
    expect(r.ok).toBe(false)
    expect(r.issues.find((i) => i.path === 'views.0.data.root')?.message).toBe('"repo" is not a supervisor (kind "supervision/supervisor")')
  })

  it('warns about a supervisor with no children, and a strategy on a part that is not a supervisor', () => {
    const d = example()
    d.model.entities = d.model.entities.filter((e: any) => e.id !== 'push')
    d.views[0].entities = d.views[0].entities.filter((id: string) => id !== 'push')
    entity(d, 'repo').ext.supervision.strategy = 'one-for-all'
    expect(codes(d)).toEqual([
      ['supervision-not-supervisor', 'model.entities.3.ext.supervision'],
      ['supervision-no-children', 'model.entities.9'],
    ])
  })

  it('warns about a dynamic supervisor that is not one for one, a restart type with no supervisor, and a view entity outside the tree', () => {
    const d = example()
    entity(d, 'tasks').ext.supervision.strategy = 'one-for-all'
    // The repo leaves the tree, before the change and after it.
    entity(d, 'repo').parent = undefined
    entity({ model: d.walkthroughs[0].before }, 'repo').parent = undefined
    d.views[1].entities.push('endpoint')
    expect(codes(d)).toEqual([
      ['supervision-unsupervised', 'model.entities.3.ext.supervision'],
      ['supervision-dynamic-strategy', 'model.entities.9.ext.supervision.strategy'],
      // The first view lists the repo in vain.
      ['supervision-not-in-tree', 'views.0.entities.3'],
      ['supervision-not-in-tree', `views.1.entities.${d.views[1].entities.length - 1}`],
    ])
  })

  it('does not warn that scenes on the tree draw no focus or callouts', () => {
    expect(check(example()).warnings.map((w) => w.code)).not.toContain('view-not-drawn')
  })

  it('knows what restarts together, by strategy', () => {
    const d = parseDocument(example(), { extensions: [supervision] })
    expect(restartsWith(d, 'registry').map((e) => e.id)).toEqual(['registry', 'room-sup'])
    expect(restartsWith(d, 'room-sup').map((e) => e.id)).toEqual(['room-sup'])
    expect(restartsWith(d, 'repo').map((e) => e.id)).toEqual(['repo'])
    expect(subtree(d, 'rooms-sup').map((e) => e.id)).toEqual(['rooms-sup', 'registry', 'room-sup', 'room'])
  })
})

describe('the supervision tree layout', () => {
  const d = parseDocument(example(), { extensions: [supervision] })
  const view = (id: string) => d.views.find((v) => v.id === id) as Extract<(typeof d.views)[number], { type: 'extension' }>

  it('puts the root on top and children below, left to right in start order', () => {
    const s = layoutSupervisionTree(d, view('processes'))
    const node = (id: string) => s.nodes.find((n) => n.entityId === id)!
    expect(node('app-sup').depth).toBe(0)
    const kids = ['telemetry', 'repo', 'pubsub', 'rooms-sup', 'tasks', 'endpoint'].map(node)
    for (const k of kids) expect(k.y).toBeGreaterThan(node('app-sup').y + node('app-sup').h)
    expect(kids.map((k) => k.x)).toEqual([...kids.map((k) => k.x)].sort((a, b) => a - b))
    // Siblings never overlap.
    for (let i = 1; i < kids.length; i++) expect(kids[i].x).toBeGreaterThanOrEqual(kids[i - 1].x + kids[i - 1].w)
    expect(node('registry').x + node('registry').w).toBeLessThanOrEqual(node('room-sup').x)
    expect(node('room').stacked).toBe(true)
    expect(node('rooms-sup').strategy).toBe('rest-for-one')
    expect(node('room-sup').intensity).toBe('max 10 in 60 s')
    expect(s.links.filter((l) => l.parent === 'app-sup').map((l) => l.child)).toEqual(['telemetry', 'repo', 'pubsub', 'rooms-sup', 'tasks', 'endpoint'])
  })

  it('anchors every node by its entity, so scenes can frame it', () => {
    const s = layoutSupervisionTree(d, view('processes'))
    expect(Object.keys(s.anchors).sort()).toEqual(d.model.entities.map((e) => `entity:${e.id}`).sort())
    expect(s.anchors['entity:room'].h).toBe(TREE.worker.h + TREE.stack)
    for (const r of Object.values(s.anchors)) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(s.width)
      expect(r.y + r.h).toBeLessThanOrEqual(s.height)
    }
  })

  it('draws only the part of the tree a view lists, and what the model before a change had', () => {
    expect(layoutSupervisionTree(d, view('rooms')).nodes.map((n) => n.entityId)).toEqual(['rooms-sup', 'registry', 'room-sup', 'room'])
    const before = { ...d, model: d.walkthroughs[0].before! }
    expect(layoutSupervisionTree(before, view('rooms')).nodes.map((n) => n.entityId)).toEqual(['rooms-sup', 'registry', 'room-sup', 'janitor', 'room'])
  })
})
