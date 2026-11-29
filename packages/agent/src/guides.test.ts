import { mkdirSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseDocument } from '@hattoriai/poney-core'
import { findLanguage, guideIndex, guideNotes, LANGUAGES, languageGuide, languagesIn, languagesOf, ownGuides, repositoryGuide } from './guides'
import { packagePath } from './paths'

const temp = () => mkdtempSync(join(tmpdir(), 'poney-guides-'))
const doc = (entities: unknown[], extra: Record<string, unknown> = {}) =>
  parseDocument({ poneyVersion: '0.3.0', project: { id: 'p', name: 'P' }, model: { entities, relationships: [] }, ...extra })

describe('language guides', () => {
  it('has a guide file for every language, with the same headings', () => {
    for (const l of LANGUAGES) {
      expect(existsSync(packagePath(`guides/${l.id}.md`)), l.id).toBe(true)
      const text = languageGuide(l.id)!
      for (const h of ['## Parts of the code', '## Contracts', '## Classes', '## Data', '## Where things start', '## Behaviour', '## Traps', '## Tests and proof', '## A first tour']) expect(text, `${l.id}: ${h}`).toContain(h)
    }
  })

  it('finds a language by its id or a common name', () => {
    expect(findLanguage('golang')?.id).toBe('go')
    expect(findLanguage('C#')?.id).toBe('csharp')
    expect(findLanguage('JavaScript')?.id).toBe('typescript')
    expect(findLanguage('erlang')?.id).toBe('elixir')
    expect(findLanguage('cobol')).toBeUndefined()
  })

  it('lists every guide in the main guide, but not their text', () => {
    const index = guideIndex()
    for (const l of LANGUAGES) expect(index).toContain(`\`${l.id}\``)
    expect(index.length).toBeLessThan(1500)
  })
})

describe('the languages of a repository', () => {
  it('reads the files at the root and in the folders of a monorepo', () => {
    const dir = temp()
    writeFileSync(join(dir, 'Gemfile'), '')
    mkdirSync(join(dir, 'services', 'billing'), { recursive: true })
    writeFileSync(join(dir, 'services', 'billing', 'mix.exs'), '')
    mkdirSync(join(dir, 'node_modules', 'x'), { recursive: true })
    writeFileSync(join(dir, 'node_modules', 'x', 'Cargo.toml'), '')
    mkdirSync(join(dir, 'App.xcodeproj'))
    expect(languagesIn(dir).map((l) => l.id)).toEqual(['ruby', 'elixir', 'swift'])
  })
})

describe('the languages of a document', () => {
  it('reads technology words and the files it points at', () => {
    const d = doc([
      { id: 'a', kind: 'component', name: 'Accounts', summary: '', technology: 'Phoenix context' },
      { id: 'b', kind: 'service', name: 'API', summary: '', technology: 'ASP.NET Core' },
      { id: 'c', kind: 'component', name: 'Engine', summary: '', sourceRefs: [{ path: 'src/engine.rs' }] },
      { id: 'd', kind: 'database', name: 'DB', summary: '', technology: 'PostgreSQL 16' },
    ])
    expect(languagesOf(d).map((l) => l.id)).toEqual(['csharp', 'rust', 'elixir'])
  })

  it('reads Spring as neither Java nor Kotlin: both use it', () => {
    expect(languagesOf(doc([{ id: 'a', kind: 'service', name: 'A', summary: '', technology: 'Kotlin · Spring Boot' }])).map((l) => l.id)).toEqual(['kotlin'])
  })

  it('does not read a language into a word that only contains its name', () => {
    expect(languagesOf(doc([{ id: 'a', kind: 'service', name: 'A', summary: '', technology: 'connect-go' }]))).toEqual([])
  })
})

describe('own guides', () => {
  let home: string
  let before: string | undefined
  beforeEach(() => {
    before = process.env.PONEY_HOME
    home = temp()
    process.env.PONEY_HOME = home
  })
  afterEach(() => {
    if (before === undefined) delete process.env.PONEY_HOME
    else process.env.PONEY_HOME = before
  })

  it("reads the person's guide and the repository's guide", () => {
    writeFileSync(join(home, 'guide.md'), 'Name services as the team does.\n')
    const repo = temp()
    mkdirSync(join(repo, '.poney'))
    writeFileSync(join(repo, '.poney', 'guide.md'), 'We call them contexts.\n')
    writeFileSync(join(repo, 'mix.exs'), '')
    expect(ownGuides(repo).map((g) => g.text)).toEqual(['Name services as the team does.', 'We call them contexts.'])
    const text = repositoryGuide(repo)
    expect(text).toContain('Elixir and Erlang (`poney brief --lang elixir`)')
    expect(text).toContain('We call them contexts.')
  })

  it('asks for the guides a check finds, until they are read', () => {
    const repo = temp()
    mkdirSync(join(repo, '.poney'))
    writeFileSync(join(repo, '.poney', 'guide.md'), 'Rules.')
    const d = doc([{ id: 'a', kind: 'class', name: 'Order', summary: '', technology: 'Rails model' }])
    const notes = guideNotes(d, repo)
    expect(notes[0]).toContain('describes Ruby code')
    expect(notes[0]).toContain('poney brief --lang ruby')
    expect(notes[1]).toContain('.poney/guide.md')
    expect(guideNotes(d, repo, { languages: new Set(['ruby']), repos: new Set([repo]) })).toEqual([])
  })
})
