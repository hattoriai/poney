import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LiveState } from './state'
import { DocumentFiles } from './files'
import { memoryStore } from './store'
import { folderAt } from './folder'
import { libraryFolder } from './library'

const tour = JSON.parse(readFileSync(new URL('../../examples/tour.poney', import.meta.url), 'utf8'))
let home: string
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

const text = (id: string, name: string) => `${JSON.stringify({ ...tour, project: { ...tour.project, id, name } }, null, 2)}\n`

describe('documents in a store other than the disk', () => {
  it('lists, opens, saves, makes and deletes documents only through the store', async () => {
    const root = '/nowhere/repo'
    const store = memoryStore({ [`${root}/docs/poney/orders.poney`]: text('orders', 'Orders'), [`${root}/docs/poney/search.poney`]: text('search', 'Search') })
    const state = new LiveState()
    const files = new DocumentFiles(state, store)

    files.open(`${root}/docs/poney/search.poney`)
    expect(state.shown()?.document).toMatchObject({ project: { id: 'search' } })
    expect(state.documents.documents.map((d) => d.id)).toEqual(['orders', 'search'])

    // An edit in the Studio is saved to the store.
    const edited = { ...JSON.parse(store.read(`${root}/docs/poney/search.poney`)), views: [] }
    state.report({ document: edited })
    expect(JSON.parse(store.files.get(`${root}/docs/poney/search.poney`)!).views).toEqual([])

    // A change in the store shows, as a change on disk does.
    store.write(`${root}/docs/poney/search.poney`, text('search', 'Search, renamed'))
    await new Promise((r) => setTimeout(r, 200))
    expect(state.shown()?.document).toMatchObject({ project: { name: 'Search, renamed' } })

    const made = files.create('Payments')
    // In the library, through the same store.
    expect(made).toBe(join(libraryFolder(root, folderAt(root).name), 'payments.poney'))
    expect(store.exists(made)).toBe(true)

    files.delete(`${root}/docs/poney/orders.poney`, 'orders')
    expect(store.exists(`${root}/docs/poney/orders.poney`)).toBe(false)
    expect(state.documents.documents.map((d) => d.id)).toEqual(['search', 'payments'])
    files.close()
  })
})
