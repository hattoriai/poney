import { describe, expect, it } from 'vitest'
import { commerce } from '@hattoriai/poney-examples'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { validateDocument } from './validate'
import { indexOf } from '../model/query'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

describe('validateDocument', () => {
  it('accepts the sample commerce model', () => {
    const result = validateDocument(commerce, { extensions: [ownership] })
    expect(result.issues).toEqual([])
    expect(result.ok).toBe(true)
  })

  it('survives a JSON round trip unchanged', () => {
    const first = validateDocument(commerce, { extensions: [ownership] })
    if (!first.ok) throw new Error('invalid')
    const second = validateDocument(JSON.parse(JSON.stringify(first.document)), { extensions: [ownership] })
    expect(second.ok).toBe(true)
    if (second.ok) expect(second.document).toEqual(first.document)
  })

  it('reports a relationship to an unknown entity', () => {
    const doc = clone(commerce)
    doc.model.relationships[0].target = 'nowhere'
    const result = validateDocument(doc)
    expect(result.ok).toBe(false)
    expect(result.issues).toContainEqual(expect.objectContaining({ path: 'model.relationships.0.target', message: 'Unknown entity "nowhere"', severity: 'error' }))
  })

  it('reports duplicate ids', () => {
    const doc = clone(commerce)
    doc.model.entities.push(clone(doc.model.entities[0]))
    const result = validateDocument(doc)
    expect(result.issues.some((i) => i.message === 'Duplicate id "customer"')).toBe(true)
  })

  it('reports a sequence message from a non-participant', () => {
    const doc = clone(commerce)
    const login = doc.model.behaviors!.find((b) => b.id === 'customer-login')!
    if (login.kind !== 'interaction') throw new Error('expected interaction')
    const first = login.steps[0]
    if (first.type !== 'message') throw new Error('expected message')
    first.from = 'paystream'
    const result = validateDocument(doc)
    expect(result.issues.some((i) => i.message === '"paystream" is not a participant')).toBe(true)
  })

  it('reports a foreign key to a missing field', () => {
    const doc = clone(commerce)
    const sessions = doc.model.dataTypes!.find((t) => t.id === 'sessions')!
    sessions.fields!.find((f) => f.name === 'user_id')!.references = { dataType: 'users', field: 'uuid' }
    const result = validateDocument(doc)
    expect(result.issues.some((i) => i.message === '"users" has no field "uuid"')).toBe(true)
  })

  it('rejects a malformed id', () => {
    const doc = clone(commerce)
    doc.model.entities[0].id = 'Not Valid'
    const result = validateDocument(doc)
    expect(result.ok).toBe(false)
  })

  it('says how to fix a shape error', () => {
    const doc = clone(commerce) as Record<string, any>
    delete doc.project.name
    doc.project.colour = 'red'
    doc.model.entities[0].id = 'Not Valid'
    doc.views[0].type = 'nope'
    doc.views[1].layout = { direction: 'sideways' }
    const issues = validateDocument(doc).issues
    const at = (path: string) => issues.find((i) => i.path === path)
    expect(at('project.name')).toMatchObject({ message: 'Missing member "name"', hint: 'Add "name".' })
    expect(at('project.colour')).toMatchObject({ message: 'Unknown member "colour"' })
    expect(at('model.entities.0.id')?.hint).toMatch(/^Ids are lowercase/)
    expect(at('views.0.type')?.hint).toMatch(/^Use one of: architecture, map,/)
    expect(at('views.1.layout.direction')?.hint).toBe('Use one of: right, down.')
  })
})

describe('walkthroughs (R13)', () => {
  const withExt = (doc: unknown) => validateDocument(doc, { extensions: [ownership] })

  it('reports a callout on an element that does not exist', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes[0].callouts![0].target = 'state:order-lifecycle:s-limbo'
    const result = withExt(doc)
    expect(result.issues).toContainEqual(expect.objectContaining({ path: 'walkthroughs.0.scenes.0.callouts.0.target', message: 'Nothing in the model matches "state:order-lifecycle:s-limbo"', severity: 'error' }))
  })

  it('requires a mark to agree with the model before the change', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].marks!.push({ ref: 'entity:order-db', state: 'new' }, { ref: 'entity:retry-worker', state: 'changed' }, { ref: 'state:order-lifecycle:s-failed', state: 'removed' })
    const messages = withExt(doc).issues.map((i) => i.message)
    expect(messages).toContain('"entity:order-db" is marked new but is in "before"')
    expect(messages).toContain('"entity:retry-worker" is marked changed but is not in "before"')
    expect(messages).toContain('"state:order-lifecycle:s-failed" is marked removed but is in the model')
  })

  it('needs the model before a change, and checks it as a model', () => {
    const doc = clone(commerce)
    const w = doc.walkthroughs![0] as Record<string, any>
    const before = w.before
    delete w.before
    expect(withExt(doc).issues.map((i) => i.message)).toContain('A change walkthrough needs "before"')
    w.before = { ...before, relationships: [...before.relationships, { id: 'r-x', kind: 'calls', source: 'nobody', target: 'order-service', label: 'x' }] }
    expect(withExt(doc).issues.some((i) => i.path === `walkthroughs.0.before.relationships.${before.relationships.length}.source`)).toBe(true)
  })

  it('names an element in both models once in a hint', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes[0].callouts![0].target = 'entity:order-servic'
    const issue = withExt(doc).issues.find((i) => i.path === 'walkthroughs.0.scenes.0.callouts.0.target')
    expect(issue?.hint).toBe('Did you mean "entity:order-service"?')
  })

  it('refuses a line that joins other elements before the change under the same id', () => {
    const doc = clone(commerce)
    const w = doc.walkthroughs![0] as Record<string, any>
    const lifecycle = w.before.behaviors.find((b: { id: string }) => b.id === 'order-lifecycle')
    lifecycle.transitions.push({ id: 't-declined', from: 's-awaiting', to: 's-cancelled', event: 'Payment declined' })
    const issue = withExt(doc).issues.find((i) => i.message.startsWith('"t-declined" joins'))
    expect(issue?.message).toBe('"t-declined" joins "s-awaiting" to "s-cancelled" before the change, and "s-awaiting" to "s-failed" after it')
  })

  it('reports a scene that shows an unknown view', () => {
    const doc = clone(commerce)
    doc.walkthroughs![0].scenes[1].view = 'nowhere'
    expect(withExt(doc).issues.some((i) => i.path === 'walkthroughs.0.scenes.1.view')).toBe(true)
  })
})

describe('systems across repositories', () => {
  const doc = () =>
    validateDocument({
      poneyVersion: '0.3.0',
      project: { id: 's', name: 'S', repositories: [{ id: 'api' }, { id: 'mobile' }] },
      model: {
        entities: [
          { id: 'shop', kind: 'system', name: 'Shop', summary: '', repository: 'api' },
          { id: 'api', kind: 'service', name: 'API', summary: '', parent: 'shop' },
          { id: 'app', kind: 'mobile-app', name: 'App', summary: '', parent: 'shop', repository: 'mobile' },
          { id: 'screen', kind: 'component', name: 'Screen', summary: '', parent: 'app' },
          { id: 'lone', kind: 'desktop-app', name: 'Till', summary: '' },
        ],
        relationships: [],
      },
      views: [{ id: 'inside', type: 'map', title: 'Inside', description: '', category: 'overview', scope: 'shop', entities: ['api', 'app'] }],
    })

  it("gives an entity its own repository, else its parent's", () => {
    const r = doc()
    expect(r.ok).toBe(true)
    const idx = indexOf(r.document!)
    expect(['shop', 'api', 'app', 'screen', 'lone'].map((id) => idx.repositoryOf(id))).toEqual(['api', 'api', 'mobile', 'mobile', undefined])
  })

  it('finds the views inside an entity by their scope', () => {
    const idx = indexOf(doc().document!)
    expect(idx.viewsInside('shop').map((v) => v.id)).toEqual(['inside'])
    expect(idx.viewsInside('api')).toEqual([])
  })

  it('styles the app kinds by default', () => {
    const idx = indexOf(doc().document!)
    expect(idx.style('app')).toMatchObject({ icon: 'smartphone', label: 'Mobile app' })
    expect(idx.style('lone')).toMatchObject({ icon: 'monitor', label: 'Desktop app' })
  })
})
