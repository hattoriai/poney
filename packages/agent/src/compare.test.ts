import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseDocument } from '@hattoriai/poney-core'
import { compareMarks, findWalkthrough, matches, progress } from './compare'
import { compare } from './ops'
import type { FileSource } from './verify'

const entities = [
  { id: 'app', kind: 'web-app', name: 'App', summary: 'The app.', sourceRefs: [{ path: 'src/app.ts', symbol: 'App' }] },
  { id: 'api', kind: 'service', name: 'API', summary: 'The API.', sourceRefs: [{ path: 'src/api.ts', symbol: 'serve' }] },
  { id: 'cache', kind: 'cache', name: 'Cache', summary: 'A cache.' },
]
const relationships = [{ id: 'r-app-api', kind: 'calls', source: 'app', target: 'api', label: 'Calls' }]
const scene = { id: 's', title: 'S', text: 'S' }
const story = { text: 'The app gets an API.', before: 'b', after: 'a' }
const design = (base?: string) => ({
  id: 'd', kind: 'design', title: 'An API', summary: 'S', source: { kind: 'Request', ...(base ? { base } : {}) },
  story: base ? story : { text: story.text },
  marks: base ? [{ ref: 'entity:api', state: 'new' }, { ref: 'relationship:r-app-api', state: 'new' }, { ref: 'entity:app', state: 'changed' }] : [],
  scenes: [scene],
})
const change = (marks: { ref: string; state: string }[]) => ({ id: 'c', kind: 'change', title: 'An API', summary: 'S', source: { kind: 'Pull request', design: 'd' }, story, marks, scenes: [scene] })
const doc = (walkthroughs: unknown[]) => parseDocument({ poneyVersion: '0.4.0', project: { id: 'p', name: 'P' }, model: { entities, relationships }, walkthroughs })

describe('a design against a change', () => {
  it('finds what was built as planned, not built, not planned, and built differently', () => {
    const d = doc([design('abc'), change([{ ref: 'entity:api', state: 'new' }, { ref: 'entity:app', state: 'new' }, { ref: 'entity:cache', state: 'new' }])])
    const c = compareMarks(d, findWalkthrough(d, 'design')!, findWalkthrough(d, 'change')!)
    expect(c.asPlanned).toEqual(['entity:api'])
    expect(c.notBuilt).toEqual([{ ref: 'relationship:r-app-api', state: 'new' }])
    expect(c.notPlanned).toEqual([{ ref: 'entity:cache', state: 'new' }])
    expect(c.different).toEqual([{ ref: 'entity:app', planned: 'changed', built: 'new' }])
    expect(matches(c, false)).toBe(false)
  })

  it('matches when the change marks what the design marks', () => {
    const d = doc([design('abc'), change(design('abc').marks)])
    expect(matches(compareMarks(d, d.walkthroughs[0], d.walkthroughs[1]), false)).toBe(true)
  })

  it('plans everything in a new system, and lets one change build part of it', () => {
    const d = doc([design(), change([{ ref: 'entity:api', state: 'new' }])])
    const c = compareMarks(d, d.walkthroughs[0], d.walkthroughs[1])
    expect(c.notBuilt.map((m) => m.ref)).toEqual(['entity:app', 'entity:cache', 'relationship:r-app-api'])
    expect(matches(c, true)).toBe(true)
  })
})

describe('how much of a design has code', () => {
  const files: Record<string, string> = { 'src/app.ts': 'export function App() {}\n' }
  const source: FileSource = { label: 'test files', read: (p) => files[p], files: () => Object.keys(files) }

  it('counts the parts a new system plans', () => {
    const d = doc([design()])
    expect(progress(d, d.walkthroughs[0], source)).toMatchObject({ built: ['app'], notBuilt: ['api'], unknown: ['cache'] })
  })

  it('counts only the parts a design of a change adds', () => {
    const d = doc([design('abc')])
    expect(progress(d, d.walkthroughs[0], source)).toMatchObject({ built: [], notBuilt: ['api'], unknown: [] })
  })
})

describe('poney compare', () => {
  const write = (name: string, walkthroughs: unknown[]) => {
    const path = join(mkdtempSync(join(tmpdir(), 'poney-compare-')), name)
    writeFileSync(path, JSON.stringify({ poneyVersion: '0.4.0', project: { id: 'p', name: 'P' }, model: { entities, relationships }, walkthroughs }))
    return path
  }

  it('finds the change that builds the design in the same document', () => {
    const r = compare(write('both.poney', [design('abc'), change(design('abc').marks)]))
    expect(r.ok).toBe(true)
    expect(r.report).toContain('the change does what the design planned')
  })

  it('reads the change from another document, and fails when it differs', () => {
    const d = write('design.poney', [design('abc')])
    const c = write('change.poney', [{ ...change([{ ref: 'entity:api', state: 'new' }]), source: { kind: 'Pull request', design: `${d}#d` } }])
    const r = compare(d, { change: c })
    expect(r.ok).toBe(false)
    expect(r.report).toContain('Planned, not built: 2')
  })

  it('says what to give when nothing builds the design', () => {
    const r = compare(write('design.poney', [design('abc')]))
    expect(r.ok).toBe(false)
    expect(r.report).toContain('No change in')
  })
})
