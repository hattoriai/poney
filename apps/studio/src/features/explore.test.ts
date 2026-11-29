import { describe, expect, it } from 'vitest'
import { parseDocument } from '@hattoriai/poney-core'
import { explorePart, exploreRequest, isGitAddress, repositoryIdFor } from './explore'

const doc = parseDocument({
  poneyVersion: '0.3.0',
  project: { id: 's', name: 'Shop', repositories: [{ id: 'shop' }, { id: 'mobile', url: 'git@github.com:acme/mobile.git' }] },
  model: {
    entities: [
      { id: 'shop', kind: 'system', name: 'Shop', summary: '' },
      { id: 'app', kind: 'mobile-app', name: 'Shop app', summary: '', parent: 'shop', repository: 'mobile' },
      { id: 'pay', kind: 'external', name: 'Paystream', summary: '' },
    ],
    relationships: [],
  },
  views: [{ id: 'app-inside', type: 'map', title: 'Inside the app', description: '', category: 'overview', scope: 'app', entities: ['app'] }],
})

describe('exploring a part', () => {
  it('knows its repository, its address and the views of its inside', () => {
    expect(explorePart(doc, 'app')).toEqual({ entityId: 'app', name: 'Shop app', kind: 'mobile-app', repository: 'mobile', url: 'git@github.com:acme/mobile.git', inside: ['Inside the app'] })
    expect(explorePart(doc, 'pay')).toMatchObject({ repository: undefined, url: undefined, inside: [] })
    expect(explorePart(doc, 'nothing')).toBeUndefined()
  })

  it('tells a Git address from a folder', () => {
    expect(isGitAddress('https://github.com/acme/pay.git')).toBe(true)
    expect(isGitAddress('git@github.com:acme/pay.git')).toBe(true)
    expect(isGitAddress('/Users/me/code/pay')).toBe(false)
    expect(isGitAddress('~/code/pay')).toBe(false)
  })

  it('names a new repository after its address or folder', () => {
    expect(repositoryIdFor('https://github.com/acme/Pay-Stream.git')).toBe('pay-stream')
    expect(repositoryIdFor('git@github.com:acme/pay.git')).toBe('pay')
    expect(repositoryIdFor('/Users/me/code/billing/')).toBe('billing')
  })

  it('asks to add the repository, change an external part, and keep the ids', () => {
    const text = exploreRequest(explorePart(doc, 'pay')!, { given: 'https://github.com/acme/paystream.git', folder: '/home/me/.poney/workspaces/acme-paystream' })
    expect(text).toContain('Explore Paystream (entity:pay)')
    expect(text).toContain('in /home/me/.poney/workspaces/acme-paystream')
    expect(text).toContain('{ "id": "paystream", "url": "https://github.com/acme/paystream.git" }')
    expect(text).toContain('Change its kind')
    expect(text).toContain('Keep every id')
    expect(text).toContain('"scope": "pay"')
  })

  it('uses what the document knows already', () => {
    const text = exploreRequest(explorePart(doc, 'app')!, { given: '' })
    expect(text).toContain('Its code is already in the workspace.')
    expect(text).toContain('the repository "mobile" of the document')
    expect(text).toContain('"Inside the app"')
    expect(text).not.toContain('Change its kind')
  })
})
