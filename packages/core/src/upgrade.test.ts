import { describe, expect, it } from 'vitest'
import { validateDocument } from './validation/validate'
import { upgradeDocument } from './upgrade'

/** A 0.1.0 document that uses every name 0.2.0 changed. */
const old = () => ({
  poneyVersion: '0.1.0',
  project: { id: 'shop', name: 'Shop', description: '' },
  model: {
    entities: [
      { id: 'customer', kind: 'person', name: 'Customer', summary: '' },
      { id: 'orders', kind: 'module', name: 'Orders', summary: '' },
      { id: 'bus', kind: 'queue', name: 'Bus', summary: '' },
    ],
    dataTypes: [
      { id: 'order', kind: 'table', name: 'order', summary: '', fields: [{ name: 'id', type: 'uuid', primaryKey: true }] },
      { id: 'line', kind: 'table', name: 'line', summary: '', fields: [{ name: 'order_id', type: 'uuid', references: { dataType: 'order', field: 'id' } }] },
    ],
    dataRelations: [{ id: 'r', from: 'line', to: 'order', fromCardinality: 'many', toCardinality: 'one', label: 'belongs to' }],
    behaviors: [
      { kind: 'process', id: 'checkout', name: 'Checkout', summary: '', nodes: [{ id: 'a', kind: 'start', label: 'Start' }, { id: 'b', kind: 'action', label: 'Pay' }, { id: 'c', kind: 'end', label: 'Done' }], flows: [{ id: 'f1', from: 'a', to: 'b' }, { id: 'f2', from: 'b', to: 'c' }] },
      { kind: 'state-machine', id: 'life', name: 'Life', summary: '', states: [{ id: 's0', kind: 'initial', name: 'New' }, { id: 's1', kind: 'normal', name: 'Paid' }, { id: 's2', kind: 'final', name: 'Done' }], transitions: [{ id: 't1', from: 's0', to: 's1', event: 'pay' }, { id: 't2', from: 's1', to: 's2', event: 'ship' }] },
    ],
    capabilities: [{ id: 'buy', name: 'Buy', summary: '', area: 'Shop', actors: ['customer'] }],
  },
  views: [
    { id: 'uc', type: 'usecase', title: 'Use cases', description: '', category: 'capabilities', capabilities: ['buy'] },
    { id: 'act', type: 'activity', title: 'Checkout', description: '', category: 'behavior', process: 'checkout' },
  ],
  walkthroughs: [
    {
      id: 'w', kind: 'tour', title: 'Tour', summary: '', story: { text: 'x' },
      scenes: [{ id: 's', title: 'Buying', text: 'x', view: 'uc', focus: ['capability:buy'], badges: [{ target: 'entity:orders', text: '3 tries', tone: 'poney' }] }],
    },
  ],
  presentation: { kinds: { module: { shape: 'chip', tone: 'poney', icon: 'box', label: 'Module' }, queue: { shape: 'stack', tone: 'ochre', icon: 'waypoints', label: 'Our bus' } }, relationships: {} },
})

describe('upgrading a 0.1.0 document', () => {
  it('opens it with the 0.2.0 names, in the current version', () => {
    const r = validateDocument(old())
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([])
    const d = r.document!
    expect(d.poneyVersion).toBe('0.5.0')
    expect(d.model.entities.map((e) => e.kind)).toEqual(['person', 'component', 'message-broker'])
    expect([d.model.dataRelations[0].fromCardinality, d.model.dataRelations[0].toCardinality]).toEqual(['zero-or-many', 'exactly-one'])
    expect(d.model.useCases.map((u) => u.id)).toEqual(['buy'])
    const [activity, life] = d.model.behaviors as any[]
    expect(activity.kind).toBe('activity')
    expect(activity.nodes.map((n: { kind: string }) => n.kind)).toEqual(['initial', 'action', 'final'])
    expect(life.states.map((s: { kind: string }) => s.kind)).toEqual(['initial', 'state', 'final'])
    expect(d.views.find((v) => v.id === 'uc')).toMatchObject({ category: 'use-cases', useCases: ['buy'] })
    expect(d.views.find((v) => v.id === 'act')).toMatchObject({ activity: 'checkout' })
    const scene = d.walkthroughs[0].scenes[0]
    expect(scene.focus).toEqual(['useCase:buy'])
    expect(scene.badges[0].tone).toBe('accent')
    // Styles move with their kind; an old default label follows, a label someone wrote stays.
    expect(d.presentation.kinds.component).toMatchObject({ label: 'Component', tone: 'accent' })
    expect(d.presentation.kinds['message-broker']).toMatchObject({ label: 'Our bus' })
  })

  it('leaves a current document as it is, and rejects old names in it', () => {
    const current = { ...old(), poneyVersion: '0.5.0' }
    expect(upgradeDocument(current)).toBe(current)
    const r = validateDocument(current)
    expect(r.ok).toBe(false)
    expect(r.issues.some((i) => i.path === 'model.entities.1.kind')).toBe(true)
  })

  it('does not change the document it was given', () => {
    const input = old()
    upgradeDocument(input)
    expect(input.poneyVersion).toBe('0.1.0')
    expect(input.model.entities[1].kind).toBe('module')
  })
})

describe.each(['0.2.0', '0.3.0'])('upgrading a %s document', (version) => {
  it('opens it as 0.5.0 with nothing else changed, and keeps the input as it was', () => {
    const input = { poneyVersion: version, project: { id: 'shop', name: 'Shop', description: '' }, model: { entities: [{ id: 'orders', kind: 'component', name: 'Orders', summary: '' }], relationships: [] } }
    const up = upgradeDocument(input) as typeof input
    expect(up.poneyVersion).toBe('0.5.0')
    expect(up.model).toEqual(input.model)
    expect(input.poneyVersion).toBe(version)
    expect(validateDocument(input).ok).toBe(true)
  })
})

/** A 0.4.0 change: a new question in an activity, a removed cache on a map, and a flow marked changed that now ends at the new question. */
const change040 = () => ({
  poneyVersion: '0.4.0',
  project: { id: 'imports', name: 'Imports', description: '' },
  model: {
    entities: [
      { id: 'job', kind: 'component', name: 'Import job', summary: '' },
      { id: 'dispatcher', kind: 'component', name: 'Dispatcher', summary: '' },
    ],
    relationships: [{ id: 'r-job-disp', kind: 'calls', source: 'job', target: 'dispatcher', label: 'Advances the chain' }],
    behaviors: [
      {
        kind: 'activity', id: 'run', name: 'One attempt', summary: '',
        nodes: [
          { id: 'start', kind: 'initial', label: 'Start', performedBy: 'job' },
          { id: 'ready', kind: 'decision', label: 'Import ready?', performedBy: 'job' },
          { id: 'work', kind: 'action', label: 'Import it', performedBy: 'job' },
          { id: 'waited', kind: 'decision', label: 'Only waited for the lock?', performedBy: 'job' },
          { id: 'stop', kind: 'final', label: 'Return', performedBy: 'job' },
          { id: 'adv', kind: 'action', label: 'Queue the next import', performedBy: 'dispatcher' },
        ],
        flows: [
          { id: 'f1', from: 'start', to: 'ready' },
          { id: 'f2', from: 'ready', to: 'work', guard: 'yes' },
          { id: 'f3', from: 'ready', to: 'waited', guard: 'no' },
          { id: 'f4', from: 'waited', to: 'stop', guard: 'yes' },
          { id: 'f5', from: 'waited', to: 'adv', guard: 'no' },
          { id: 'f6', from: 'work', to: 'adv' },
        ],
      },
    ],
  },
  views: [{ id: 'parts', type: 'map', title: 'Parts', description: '', category: 'overview', entities: ['job', 'dispatcher'] }],
  walkthroughs: [
    {
      id: 'w', title: 'Stop a duplicate', summary: '', story: { text: 'x', before: 'a', after: 'b' },
      marks: [
        { ref: 'activityNode:run:waited', state: 'new' },
        { ref: 'activityNode:run:stop', state: 'new' },
        { ref: 'activityFlow:run:f3', state: 'changed' },
        { ref: 'activityFlow:run:f4', state: 'new' },
        { ref: 'activityFlow:run:f5', state: 'new' },
        { ref: 'entity:throttle', state: 'removed' },
        { ref: 'relationship:r-disp-thr', state: 'removed' },
        { ref: 'entity:job', state: 'changed', note: 'Can return early.' },
      ],
      removed: {
        entities: [{ id: 'throttle', kind: 'cache', name: 'Throttle', summary: '' }],
        relationships: [{ id: 'r-disp-thr', kind: 'calls', source: 'dispatcher', target: 'throttle', label: 'Checks the key' }],
      },
      scenes: [
        { id: 'flow', title: 'Flow', text: 'x', view: { type: 'activity', activity: 'run' } },
        { id: 'parts', title: 'Parts', text: 'x', view: 'parts' },
      ],
    },
  ],
})

describe('upgrading a 0.4.0 change', () => {
  it('writes the model before the change from the marks and what was removed, and drops a line that loses an end', () => {
    const r = validateDocument(change040())
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([])
    const w = r.document!.walkthroughs[0]
    expect(w.before!.entities.map((e) => e.id)).toEqual(['job', 'dispatcher', 'throttle'])
    expect(w.before!.relationships.map((x) => x.id)).toEqual(['r-job-disp', 'r-disp-thr'])
    const run = w.before!.behaviors[0] as { nodes: { id: string }[]; flows: { id: string }[] }
    expect(run.nodes.map((n) => n.id)).toEqual(['start', 'ready', 'work', 'adv'])
    // f3 ended at the new question: the model before cannot hold it.
    expect(run.flows.map((f) => f.id)).toEqual(['f1', 'f2', 'f6'])
    expect('removed' in w).toBe(false)
  })

  it('gives each mark the state of the two models, and lists the removed entities in the maps it shows', () => {
    const d = validateDocument(change040()).document!
    const w = d.walkthroughs[0]
    expect(Object.fromEntries(w.marks.map((m) => [m.ref, m.state]))).toMatchObject({ 'activityFlow:run:f3': 'new', 'entity:throttle': 'removed', 'entity:job': 'changed' })
    expect(d.views.find((v) => v.id === 'parts')).toMatchObject({ entities: ['job', 'dispatcher', 'throttle'] })
  })

  it('keeps a tour without a model before it', () => {
    const doc = change040()
    Object.assign(doc.walkthroughs[0], { kind: 'tour', marks: [], removed: {} })
    const w = validateDocument(doc).document!.walkthroughs[0]
    expect(w.before).toBeUndefined()
  })
})
