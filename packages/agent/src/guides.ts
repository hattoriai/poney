/**
 * Guides beyond the main one. A language guide maps one language and its
 * frameworks onto Poney; an agent reads it when it starts to read code in
 * that language, so the main guide stays short. Own guides add the rules of
 * a person (~/.poney/guide.md) and of a repository (.poney/guide.md).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { PoneyDocument } from '@hattoriai/poney-core'
import { poneyHome } from './home'
import { packagePath } from './paths'

export interface Language {
  id: string
  name: string
  /** Files at the root of a project in this language: exact names, or "*.ext". */
  markers: string[]
  /** Extensions of its source files. */
  extensions: string[]
  /** Words in an entity's `technology` that name this language or its frameworks. */
  words: string[]
}

export const LANGUAGES: Language[] = [
  { id: 'typescript', name: 'TypeScript and JavaScript', markers: ['package.json', 'tsconfig.json', 'deno.json'], extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts'], words: ['typescript', 'javascript', 'node', 'node.js', 'nodejs', 'react', 'next.js', 'nextjs', 'nestjs', 'express', 'fastify', 'deno', 'bun', 'vue', 'svelte', 'angular'] },
  { id: 'python', name: 'Python', markers: ['pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile'], extensions: ['.py'], words: ['python', 'django', 'fastapi', 'flask', 'celery', 'sqlalchemy', 'pydantic'] },
  { id: 'java', name: 'Java', markers: ['pom.xml', 'build.gradle'], extensions: ['.java'], words: ['java', 'spring', 'spring boot', 'jpa', 'hibernate'] },
  { id: 'kotlin', name: 'Kotlin', markers: ['build.gradle.kts', 'settings.gradle.kts'], extensions: ['.kt', '.kts'], words: ['kotlin', 'ktor', 'jetpack compose', 'android'] },
  { id: 'csharp', name: 'C# and .NET', markers: ['*.csproj', '*.sln', 'global.json'], extensions: ['.cs'], words: ['c#', 'csharp', '.net', 'dotnet', 'asp.net', 'asp.net core', 'ef core', 'blazor'] },
  { id: 'go', name: 'Go', markers: ['go.mod'], extensions: ['.go'], words: ['go', 'golang', 'gin', 'chi', 'sqlc', 'gorm'] },
  { id: 'rust', name: 'Rust', markers: ['Cargo.toml'], extensions: ['.rs'], words: ['rust', 'axum', 'actix', 'actix-web', 'tokio', 'diesel', 'sqlx'] },
  { id: 'php', name: 'PHP', markers: ['composer.json'], extensions: ['.php'], words: ['php', 'laravel', 'symfony', 'eloquent', 'doctrine'] },
  { id: 'ruby', name: 'Ruby', markers: ['Gemfile', '*.gemspec'], extensions: ['.rb', '.rake'], words: ['ruby', 'rails', 'ruby on rails', 'sidekiq', 'sinatra', 'hanami', 'activerecord'] },
  { id: 'elixir', name: 'Elixir and Erlang', markers: ['mix.exs', 'rebar.config'], extensions: ['.ex', '.exs', '.erl', '.hrl', '.heex'], words: ['elixir', 'erlang', 'phoenix', 'ecto', 'oban', 'liveview', 'otp', 'genserver'] },
  { id: 'swift', name: 'Swift', markers: ['Package.swift', '*.xcodeproj', '*.xcworkspace'], extensions: ['.swift'], words: ['swift', 'swiftui', 'uikit', 'vapor', 'swiftdata'] },
  { id: 'cpp', name: 'C and C++', markers: ['CMakeLists.txt', 'meson.build', 'Makefile', 'configure.ac'], extensions: ['.c', '.h', '.cc', '.cpp', '.cxx', '.hpp', '.hh', '.hxx'], words: ['c', 'c++', 'cpp', 'cmake', 'qt'] },
]

const byId = new Map(LANGUAGES.map((l) => [l.id, l]))

/** A language by id or by a common name ("ts", "golang", "c#"). */
export function findLanguage(name: string): Language | undefined {
  const n = name.trim().toLowerCase()
  const alias: Record<string, string> = { ts: 'typescript', js: 'typescript', javascript: 'typescript', node: 'typescript', py: 'python', golang: 'go', 'c#': 'csharp', cs: 'csharp', dotnet: 'csharp', '.net': 'csharp', rb: 'ruby', rails: 'ruby', erlang: 'elixir', ex: 'elixir', c: 'cpp', 'c++': 'cpp', kt: 'kotlin', rs: 'rust' }
  return byId.get(alias[n] ?? n)
}

/** The guide for one language. */
export function languageGuide(id: string): string | undefined {
  const lang = findLanguage(id)
  if (!lang) return undefined
  return readFileSync(packagePath(`guides/${lang.id}.md`), 'utf8')
}

/** One line per language guide, for the end of the main guide. */
export function guideIndex(): string {
  return [
    '## Guides for each language',
    '',
    'The guide above is the same for every language. When you start to read code in one of these languages, read its guide first: it says what a component, an interface and a class are there, where the data and the entry points are, and what the code hides. Run `poney brief --lang <id>`, or call `poney_guide` with `language`.',
    '',
    ...LANGUAGES.map((l) => `- \`${l.id}\`: ${l.name}`),
    '',
    'A repository can add its own rules in `.poney/guide.md`: run `poney brief --repo <path>`, or call `poney_guide` with `repo`.',
  ].join('\n')
}

const SKIP = new Set(['node_modules', '.git', 'vendor', 'deps', '_build', 'target', 'dist', 'build', '.venv', 'venv', '__pycache__', 'Pods', '.next', 'out', 'bin', 'obj'])

/** The languages of a repository, from the files at its root and up to two folders down (monorepos). */
export function languagesIn(dir: string, depth = 2): Language[] {
  const found = new Set<string>()
  const visit = (d: string, level: number) => {
    let names: { name: string; isDirectory(): boolean }[]
    try {
      names = readdirSync(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of names) {
      for (const l of LANGUAGES)
        if (l.markers.some((m) => (m.startsWith('*.') ? entry.name.endsWith(m.slice(1)) : entry.name === m))) found.add(l.id)
      if (entry.isDirectory() && level < depth && !SKIP.has(entry.name) && !entry.name.startsWith('.')) visit(join(d, entry.name), level + 1)
    }
  }
  visit(dir, 0)
  return LANGUAGES.filter((l) => found.has(l.id))
}

/** The languages a document describes: from its entities' `technology` and the files it points at. */
export function languagesOf(doc: PoneyDocument): Language[] {
  const found = new Set<string>()
  const tokens = (s: string) => s.split(/[\s,/()|;]+/).filter(Boolean)
  for (const e of doc.model.entities) {
    if (e.technology) {
      const tech = e.technology.toLowerCase()
      const words = new Set(tokens(tech))
      for (const l of LANGUAGES) if (l.words.some((w) => (w.includes(' ') ? tech.includes(w) : words.has(w)))) found.add(l.id)
    }
    for (const r of e.sourceRefs) addByPath(r.path, found)
  }
  for (const w of doc.walkthroughs)
    for (const s of w.scenes) {
      for (const c of s.code) addByPath(c.path, found)
      for (const p of s.proof) if (p.source) addByPath(p.source, found)
    }
  return LANGUAGES.filter((l) => found.has(l.id))
}

function addByPath(path: string, found: Set<string>) {
  const ext = extname(path).toLowerCase()
  if (!ext) return
  for (const l of LANGUAGES) if (l.extensions.includes(ext)) found.add(l.id)
}

export interface OwnGuide {
  /** Where it was read, for the reader. */
  label: string
  text: string
}

/** The person's own guide (~/.poney/guide.md) and the repository's (.poney/guide.md), when they exist. */
export function ownGuides(repo?: string): OwnGuide[] {
  const out: OwnGuide[] = []
  const read = (path: string, label: string) => {
    if (!existsSync(path)) return
    const text = readFileSync(path, 'utf8').trim()
    if (text) out.push({ label, text })
  }
  read(join(poneyHome(), 'guide.md'), 'your guide (~/.poney/guide.md)')
  if (repo) read(join(repo, '.poney', 'guide.md'), "this repository's guide (.poney/guide.md)")
  return out
}

/** What a repository adds to the guide: its languages, and the guides people wrote for it. */
export function repositoryGuide(repo: string): string {
  const langs = languagesIn(repo)
  const parts = ['## This repository', '']
  parts.push(langs.length ? `It has code in: ${langs.map((l) => `${l.name} (\`poney brief --lang ${l.id}\`)`).join(', ')}. Read the guide of each language before you model its code.` : 'Poney found no language it has a guide for.')
  for (const g of ownGuides(repo)) parts.push('', `### From ${g.label}`, '', g.text)
  return parts.join('\n')
}

/**
 * Notes for a check: the language guides of what the document describes,
 * and the repository's own guide, unless the reader already read them.
 */
export function guideNotes(doc: PoneyDocument, repo: string | undefined, read: { languages: Set<string>; repos: Set<string> } = { languages: new Set(), repos: new Set() }): string[] {
  const notes: string[] = []
  const unread = languagesOf(doc).filter((l) => !read.languages.has(l.id))
  if (unread.length)
    notes.push(`This document describes ${unread.map((l) => l.name).join(', ')} code. If you have not read ${unread.length > 1 ? 'their guides' : 'its guide'}, read ${unread.length > 1 ? 'them' : 'it'}: ${unread.map((l) => `poney brief --lang ${l.id}`).join(', ')} (or poney_guide with "language").`)
  if (repo && !read.repos.has(repo) && ownGuides(repo).some((g) => g.label.startsWith('this repository')))
    notes.push(`This repository has its own guide in .poney/guide.md. If you have not read it: poney brief --repo ${repo} (or poney_guide with "repo").`)
  return notes
}
