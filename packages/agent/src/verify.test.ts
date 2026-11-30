import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseDocument } from '@hattoriai/poney-core'
import { check } from './ops'
import { sourcesOf, verifyCode, verifyExcerpts, verifySources, type FileSource } from './verify'

const diff = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -10,4 +10,5 @@ function f()
 const x = 1
-return x
+if (x) return x
+return 0
 }
`
const doc = (lines: unknown[]) =>
  parseDocument({
    poneyVersion: '0.1.0',
    project: { id: 'p', name: 'P' },
    walkthroughs: [{ id: 'w', title: 'T', summary: 'S', story: { text: 't', before: 'b', after: 'a' }, scenes: [{ id: 's', title: 'S', text: 'T', code: [{ path: 'src/a.ts', hunks: [{ lines }] }] }] }],
  })

describe('verifyCode', () => {
  it('accepts lines that are in the diff as numbered', () => {
    const d = doc([
      { kind: 'ctx', old: 10, new: 10, text: 'const x = 1' },
      { kind: 'del', old: 11, text: 'return x' },
      { kind: 'add', new: 11, text: 'if (x) return x' },
    ])
    expect(verifyCode(d, diff)).toEqual([])
  })

  it('says where a misnumbered line really is', () => {
    const issues = verifyCode(doc([{ kind: 'add', new: 12, text: 'if (x) return x' }]), diff)
    expect(issues[0]).toMatchObject({ message: 'Added line 12 is not "if (x) return x"', hint: 'That text is added at line 11.' })
  })

  it('refuses a file that the change does not touch', () => {
    const issues = verifyCode(doc([{ kind: 'add', new: 11, text: 'if (x) return x' }]), diff.replace(/src\/a.ts/g, 'src/b.ts'))
    expect(issues[0].message).toBe('"src/a.ts" is not in the diff')
  })
})

describe('tour excerpts', () => {
  const files: Record<string, string> = { 'src/save.ts': 'export function save() {\n  check()\n  write()\n}\n', 'test/save.test.ts': "it('saves once')\n" }
  const source: FileSource = { label: 'test files', read: (p) => files[p], files: () => Object.keys(files) }
  const tour = (code: unknown, extra: Record<string, unknown> = {}) =>
    parseDocument({
      poneyVersion: '0.1.0',
      project: { id: 't', name: 'T' },
      model: { entities: [{ id: 'a', kind: 'module', name: 'A', summary: 'A', sourceRefs: [{ path: 'src/save.ts', symbol: 'save' }], ...extra }] },
      walkthroughs: [{ id: 'w', kind: 'tour', title: 'T', summary: 'S', story: { text: 'A tour.' }, scenes: [{ id: 's', title: 'S', text: 'S', code: [code] }] }],
    })

  it('accepts an excerpt that is in the file at its lines', () => {
    expect(verifyExcerpts(tour({ path: 'src/save.ts', start: 2, text: '  check()\n  write()' }), source)).toEqual([])
  })

  it('says where a shifted excerpt really is', () => {
    const issues = verifyExcerpts(tour({ path: 'src/save.ts', start: 1, text: '  check()' }), source)
    expect(issues[0]).toMatchObject({ code: 'code-not-in-file', hint: expect.stringContaining('at line 2') })
  })

  it('suggests a path for a file that is not there', () => {
    const issues = verifyExcerpts(tour({ path: 'save.ts', start: 1, text: 'x' }), source)
    expect(issues[0].hint).toContain('"src/save.ts"')
  })

  it('checks source references', () => {
    expect(verifySources(tour({ path: 'src/save.ts', start: 1, text: 'export function save() {' }), source)).toEqual([])
    const bad = tour({ path: 'src/save.ts', start: 1, text: 'export function save() {' }, { sourceRefs: [{ path: 'src/save.ts', symbol: 'load' }, { path: 'src/gone.ts' }] })
    expect(verifySources(bad, source).map((i) => i.code)).toEqual(['source-not-found', 'source-not-found'])
  })

  it('finds the last part of a qualified name: after ".", "#", ":" or a backslash', () => {
    for (const symbol of ['Store.save', 'Store#save', 'store::save', 'App\\Store\\save']) {
      const doc = tour({ path: 'src/save.ts', start: 1, text: 'export function save() {' }, { sourceRefs: [{ path: 'src/save.ts', symbol }] })
      expect(verifySources(doc, source), symbol).toEqual([])
    }
  })
})

describe('code in several repositories', () => {
  const main: Record<string, string> = { 'src/save.ts': 'export function save() {\n}\n' }
  const billing: Record<string, string> = { 'lib/invoice.ex': 'defmodule Invoice do\n  def total(lines), do: lines\nend\n' }
  const src = (files: Record<string, string>, label: string): FileSource => ({ label, read: (p) => files[p], files: () => Object.keys(files) })
  const doc = () =>
    parseDocument({
      poneyVersion: '0.3.0',
      project: { id: 't', name: 'T', repositories: [{ id: 'app' }, { id: 'billing', url: 'https://example.com/billing.git' }] },
      model: {
        entities: [
          { id: 'app', kind: 'service', name: 'App', summary: 'A', sourceRefs: [{ path: 'src/save.ts', symbol: 'save' }] },
          { id: 'billing', kind: 'system', name: 'Billing', summary: 'B', repository: 'billing' },
          { id: 'invoice', kind: 'component', name: 'Invoice', summary: 'I', parent: 'billing', sourceRefs: [{ path: 'lib/invoice.ex', symbol: 'Invoice.total' }] },
        ],
        relationships: [],
      },
      walkthroughs: [{ id: 'w', kind: 'tour', title: 'T', summary: 'S', story: { text: 'A tour.' }, scenes: [{ id: 's', title: 'S', text: 'S', code: [{ path: 'lib/invoice.ex', repository: 'billing', start: 2, text: '  def total(lines), do: lines' }] }] }],
    })

  it('checks each reference in its own repository, and an entity takes its parent\'s', () => {
    const sources = sourcesOf(src(main, 'app'), { billing: src(billing, 'billing') }, ['app', 'billing'])
    expect([...verifySources(doc(), sources), ...verifyExcerpts(doc(), sources)]).toEqual([])
    expect(sources.missed.size).toBe(0)
  })

  it('counts what it could not check when a repository has no folder', () => {
    const sources = sourcesOf(src(main, 'app'), {}, ['app', 'billing'])
    expect([...verifySources(doc(), sources), ...verifyExcerpts(doc(), sources)]).toEqual([])
    expect(sources.missed.get('billing')).toBe(2)
  })

  it('finds a wrong path in the other repository', () => {
    const d = doc()
    d.model.entities[2].sourceRefs[0].path = 'lib/invoices.ex'
    const issues = verifySources(d, sourcesOf(src(main, 'app'), { billing: src(billing, 'billing') }, ['app', 'billing']))
    expect(issues).toMatchObject([{ path: 'model.entities.2.sourceRefs.0.path', message: 'No file or folder "lib/invoices.ex" in billing' }])
  })

  it('reads a document with one repository from the main folder', () => {
    const sources = sourcesOf(src(billing, 'one'), {}, ['billing'])
    expect(sources.get('billing')?.label).toBe('one')
  })
})

describe('designs', () => {
  const files: Record<string, string> = { 'src/save.ts': 'export function save() {\n  write()\n}\n' }
  const source: FileSource = { label: 'test files', read: (p) => files[p], files: () => Object.keys(files) }
  const design = (base: string | undefined, code: unknown[] = []) =>
    parseDocument({
      poneyVersion: '0.4.0',
      project: { id: 't', name: 'T' },
      model: {
        entities: [
          { id: 'save', kind: 'component', name: 'Save', summary: 'Saves.', sourceRefs: [{ path: 'src/save.ts', symbol: 'save' }] },
          { id: 'undo', kind: 'component', name: 'Undo', summary: 'Will undo.', sourceRefs: [{ path: 'src/undo.ts', symbol: 'undo' }] },
        ],
        relationships: [],
      },
      walkthroughs: [{
        id: 'd', kind: 'design', title: 'Undo', summary: 'S', source: { kind: 'Request', ...(base ? { base } : {}) },
        story: { text: 'People can undo a save.', ...(base ? { before: 'b', after: 'a' } : {}) },
        marks: base ? [{ ref: 'entity:undo', state: 'new' }, { ref: 'entity:save', state: 'changed' }] : [],
        scenes: [{ id: 's', title: 'S', text: 'S', code }],
      }],
    })

  it('checks excerpts against the file as it is', () => {
    expect(verifyExcerpts(design('abc', [{ path: 'src/save.ts', start: 2, text: '  write()' }]), source)).toEqual([])
    expect(verifyExcerpts(design('abc', [{ path: 'src/save.ts', start: 1, text: '  write()' }]), source)[0]).toMatchObject({ code: 'code-not-in-file' })
  })

  it('does not look for the code of a part it adds, but checks the parts it changes', () => {
    expect(verifySources(design('abc'), source)).toEqual([])
    const d = design('abc')
    d.model.entities[0].sourceRefs[0].path = 'src/saves.ts'
    expect(verifySources(d, source)).toMatchObject([{ path: 'model.entities.0.sourceRefs.0.path', code: 'source-not-found' }])
  })

  it('does not look for any code of a new system', () => {
    const d = design(undefined)
    d.model.entities[0].sourceRefs[0].path = 'src/saves.ts'
    expect(verifySources(d, source)).toEqual([])
  })
})

describe('checking a design in a repository', () => {
  const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim()

  it('reads the files at the commit the design starts from', () => {
    const repo = mkdtempSync(join(tmpdir(), 'poney-design-'))
    git(repo, 'init', '-q')
    git(repo, 'config', 'user.email', 'test@example.com')
    git(repo, 'config', 'user.name', 'Test')
    mkdirSync(join(repo, 'src'))
    writeFileSync(join(repo, 'src/save.ts'), 'export function save() {\n  write()\n}\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'one')
    const base = git(repo, 'rev-parse', 'HEAD')
    writeFileSync(join(repo, 'src/save.ts'), 'export function save() {\n  check()\n  write()\n}\n')
    git(repo, 'commit', '-q', '-am', 'two')
    const doc = {
      poneyVersion: '0.4.0',
      project: { id: 't', name: 'T' },
      model: { entities: [{ id: 'save', kind: 'component', name: 'Save', summary: 'Saves.', sourceRefs: [{ path: 'src/save.ts' }] }], relationships: [] },
      walkthroughs: [{
        id: 'd', kind: 'design', title: 'Undo', summary: 'S', source: { kind: 'Request', base },
        story: { text: 'People can undo a save.', before: 'b', after: 'a' },
        marks: [{ ref: 'entity:save', state: 'changed' }],
        scenes: [{ id: 's', title: 'S', text: 'S', code: [{ path: 'src/save.ts', start: 2, text: '  write()' }] }],
      }],
    }
    const atBase = check({ text: JSON.stringify(doc) }, { repo })
    expect(atBase.result?.ok).toBe(true)
    expect(atBase.report).toContain(`The design starts from ${base}.`)
    expect(check({ text: JSON.stringify(doc) }, { repo, rev: 'HEAD' }).result?.errors[0]).toMatchObject({ code: 'code-not-in-file' })
  })
})
