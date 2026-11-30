import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { keepVersion, nameVersion, readVersion, versionsDir, versionsOf } from './history'
import { memoryStore } from './store'
import { LiveState } from './state'
import { DocumentFiles } from './files'
import { folderAt } from './folder'

let home = ''
let saved: string | undefined
beforeAll(() => {
  saved = process.env.PONEY_HOME
  home = mkdtempSync(join(tmpdir(), 'poney-home-'))
  process.env.PONEY_HOME = home
})
afterAll(() => {
  if (saved === undefined) delete process.env.PONEY_HOME
  else process.env.PONEY_HOME = saved
  rmSync(home, { recursive: true, force: true })
})

const tour = JSON.parse(readFileSync(new URL('../../examples/tour.poney', import.meta.url), 'utf8'))
const text = (name: string) => `${JSON.stringify({ ...tour, project: { ...tour.project, name } }, null, 2)}\n`

describe('the history of a document', () => {
  it('keeps each step as a numbered version, with its author and time, and skips a step that changes nothing', () => {
    const store = memoryStore()
    const doc = '/repo/docs/poney/shop.poney'
    expect(keepVersion(store, doc, text('One'), 'agent', new Date('2026-01-01T10:00:00Z'))).toEqual({ number: 1, author: 'agent', at: '2026-01-01T10:00:00.000Z' })
    expect(keepVersion(store, doc, text('One'), 'person')).toBeUndefined()
    keepVersion(store, doc, text('Two'), 'person')
    expect(versionsOf(store, doc).map((v) => [v.number, v.author])).toEqual([[1, 'agent'], [2, 'person']])
    // In the library, never next to the document.
    expect(versionsDir(doc)).toContain('/library/versions/shop-')
    expect([...store.files.keys()].some((k) => k.startsWith('/repo/'))).toBe(false)
  })

  it('reads a version by number, by name, or the latest', () => {
    const store = memoryStore()
    const doc = '/repo/docs/poney/shop.poney'
    keepVersion(store, doc, text('Tables'), 'agent')
    keepVersion(store, doc, text('Tables and orders'), 'agent')
    nameVersion(store, doc, 1, 'Tables, first cut')
    expect(readVersion(store, doc, 'tables, first cut')?.document).toMatchObject({ project: { name: 'Tables' } })
    expect(readVersion(store, doc, 2)?.document).toMatchObject({ project: { name: 'Tables and orders' } })
    expect(readVersion(store, doc, '2')?.version.number).toBe(2)
    expect(readVersion(store, doc)?.version.number).toBe(2)
    expect(readVersion(store, doc, 'nothing')).toBeUndefined()
    expect(nameVersion(store, doc, 1, '')[0]).not.toHaveProperty('name')
    expect(() => nameVersion(store, doc, 9, 'x')).toThrow(/no version 9/)
  })

  it('keeps a version on each save of a document: the person\'s, the agent\'s, and a change from outside', async () => {
    const store = memoryStore()
    const state = new LiveState()
    const files = new DocumentFiles(state, store)
    state.setWorkspace(folderAt('/nowhere/shop'))
    const path = files.create('Checkout')
    state.open({ ...tour, project: { ...tour.project, id: 'checkout', name: 'Checkout' } })
    state.report({ document: { ...tour, project: { ...tour.project, id: 'checkout', name: 'Checkout, edited' } } })
    store.write(path, text('Changed outside'))
    await new Promise((r) => setTimeout(r, 200))
    expect(files.versions().map((v) => v.author)).toEqual(['person', 'agent', 'person', 'file'])
    expect(files.version(3)?.document).toMatchObject({ project: { name: 'Checkout, edited' } })
    files.nameVersion(2, 'First tour')
    expect(files.version('First tour')?.version.number).toBe(2)
    files.close()
  })

  it('goes back to a version: the document is that version again, as a new version by the person', () => {
    const store = memoryStore()
    const state = new LiveState()
    const files = new DocumentFiles(state, store)
    state.setWorkspace(folderAt('/nowhere/shop'))
    files.create('Checkout')
    state.open({ ...tour, project: { ...tour.project, id: 'checkout', name: 'Tables' } })
    state.open({ ...tour, project: { ...tour.project, id: 'checkout', name: 'Tables and orders' } })
    files.restore(2)
    expect(state.shown()?.document).toMatchObject({ project: { name: 'Tables' } })
    expect(JSON.parse(store.read(state.file!))).toMatchObject({ project: { name: 'Tables' } })
    expect(files.versions().map((v) => [v.number, v.author])).toEqual([[1, 'person'], [2, 'agent'], [3, 'agent'], [4, 'person']])
    expect(() => files.restore(9)).toThrow(/no version 9/)
    files.close()
  })

  it('goes back to the empty document a new document starts as', () => {
    const store = memoryStore()
    const state = new LiveState()
    const files = new DocumentFiles(state, store)
    state.setWorkspace(folderAt('/nowhere/shop'))
    files.create('Checkout')
    const start = store.read(state.file!)
    state.open({ ...tour, project: { ...tour.project, id: 'checkout', name: 'Tables' } })
    files.restore(1)
    expect(store.read(state.file!)).toBe(start)
    expect(files.versions().map((v) => [v.number, v.author])).toEqual([[1, 'person'], [2, 'agent'], [3, 'person']])
    files.close()
  })
})
