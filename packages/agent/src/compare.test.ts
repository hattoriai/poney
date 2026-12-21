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
const model = { entities, relationships }
/** Before the change: the app and the cache, and no API. */
const appAndCache = { entities: [entities[0], entities[2]] }
/** The design adds the API and its line, and changes the app's code (a mark: its description stays). */
const design = (base?: string) => ({
  id: 'd', kind: 'design', title: 'An API', summary: 'S', source: { kind: 'Request', ...(base ? { base } : {}) },
  story: base ? story : { text: story.text },
  ...(base ? { before: appAndCache, marks: [{ ref: 'entity:app', state: 'changed' }] } : {}),
  scenes: [scene],
})
const change = (before: unknown, marks: { ref: string; state: string }[] = []) => ({ id: 'c', kind: 'change', title: 'An API', summary: 'S', source: { kind: 'Pull request', design: 'd' }, story, before, marks, scenes: [scene] })
const parse = (m: unknown, walkthroughs: unknown[]) => parseDocument({ poneyVersion: '0.5.0', project: { id: 'p', name: 'P' }, model: m, walkthroughs })
const doc = (walkthroughs: unknown[]) => parse(model, walkthroughs)

describe('a design against a change', () => {
  it('finds what was built as planned, not built, not planned, and built differently', () => {
    const d = doc([design('abc')])
    // The change starts from nothing and builds the three parts, with no line between them.
    const built = parse({ entities, relationships: [] }, [{ ...change({ entities: [] }), source: { kind: 'Pull request', design: 'design.poney#d' } }])
    const c = compareMarks(d, findWalkthrough(d, 'design')!, findWalkthrough(built, 'change')!, built)
    expect(c.asPlanned).toEqual(['entity:api'])
    expect(c.notBuilt).toEqual([{ ref: 'relationship:r-app-api', state: 'new' }])
    expect(c.notPlanned).toEqual([{ ref: 'entity:cache', state: 'new' }])
    expect(c.different).toEqual([{ ref: 'entity:app', planned: 'changed', built: 'new' }])
    expect(matches(c, false)).toBe(false)
  })

  it('matches when the change marks what the design marks', () => {
    const d = doc([design('abc'), change(appAndCache, [{ ref: 'entity:app', state: 'changed' }])])
    expect(matches(compareMarks(d, d.walkthroughs[0], d.walkthroughs[1]), false)).toBe(true)
  })

  it('plans everything in a new system, and lets one change build part of it', () => {
    const d = doc([design(), change(appAndCache)])
    const c = compareMarks(d, d.walkthroughs[0], d.walkthroughs[1])
    expect(c.notBuilt.map((m) => m.ref)).toEqual(['entity:app', 'entity:cache'])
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
  const write = (name: string, walkthroughs: unknown[], m: unknown = model) => {
    const path = join(mkdtempSync(join(tmpdir(), 'poney-compare-')), name)
    writeFileSync(path, JSON.stringify({ poneyVersion: '0.5.0', project: { id: 'p', name: 'P' }, model: m, walkthroughs }))
    return path
  }

  it('finds the change that builds the design in the same document', () => {
    const r = compare(write('both.poney', [design('abc'), change(appAndCache, [{ ref: 'entity:app', state: 'changed' }])]))
    expect(r.ok).toBe(true)
    expect(r.report).toContain('the change does what the design planned')
  })

  it('reads the change from another document, and fails when it differs', () => {
    const d = write('design.poney', [design('abc')])
    // The change adds only the API: no line, and the app as it was.
    const c = write('change.poney', [{ ...change(appAndCache), source: { kind: 'Pull request', design: `${d}#d` } }], { entities, relationships: [] })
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
