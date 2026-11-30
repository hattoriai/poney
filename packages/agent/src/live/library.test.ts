import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { libraryDir, libraryFolder, newDocumentPath } from './library'
import { memoryStore } from './store'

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

describe('the library', () => {
  it('is in the Poney home, by its real path', () => {
    expect(libraryDir()).toBe(join(realpathSync(home), 'library'))
  })

  it('gives each workspace its own folder: two workspaces with one name do not share it', () => {
    const a = libraryFolder('/code/shop', 'shop')
    const b = libraryFolder('/other/shop', 'shop')
    expect(a).not.toBe(b)
    expect(a).toMatch(/\/library\/shop-[0-9a-f]{8}$/)
    expect(libraryFolder('/code/shop', 'shop')).toBe(a)
  })

  it('names a new document after its title, with a number when the name is taken', () => {
    const dir = libraryFolder('/code/shop', 'shop')
    const store = memoryStore({ [join(dir, 'checkout.poney')]: '{}' })
    expect(newDocumentPath(dir, 'Checkout', store)).toEqual({ id: 'checkout-2', path: join(dir, 'checkout-2.poney') })
    expect(newDocumentPath(dir, 'Checkout', store, new Set(['checkout-2'])).id).toBe('checkout-3')
    expect(newDocumentPath(dir, 'Data model', store).id).toBe('data-model')
  })
})
