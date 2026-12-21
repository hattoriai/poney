/**
 * The operations behind the CLI and the MCP server: read a document, check
 * it, render a scene, convert Mermaid. Both front ends stay thin.
 */
import { readFileSync } from 'node:fs'
import { checkDocument, detectMermaid, documentJsonSchema, formatCheck, fromMermaid, toJSON, type CheckResult, type Walkthrough } from '@hattoriai/poney-core'
import { ownership } from '@hattoriai/poney-ext-ownership'
import { security } from '@hattoriai/poney-ext-security'
import { supervision } from '@hattoriai/poney-ext-supervision'
import { teamMap } from '@hattoriai/poney-ext-ownership/diagram'
import { layoutTeamMap } from '@hattoriai/poney-ext-ownership/layout'
import { tree as supervisionTree } from '@hattoriai/poney-ext-supervision/diagram'
import { layoutSupervisionTree } from '@hattoriai/poney-ext-supervision/layout'
import { registerDiagram } from '@hattoriai/poney-diagrams'
import { registerExtensionLayout } from '@hattoriai/poney-layout'
import { diffFromGit, filesAt, sourcesOf, verifyCode, verifyExcerpts, verifySources, type FileSource } from './verify'
import { compareMarks, findWalkthrough, formatComparison, formatProgress, matches, progress, type MarkComparison, type Progress } from './compare'
import { packagePath } from './paths'
import { guideIndex, guideNotes } from './guides'

export const EXTENSIONS = [ownership, security, supervision]

// The extensions' own diagrams, so headless renders draw their views too.
registerDiagram(teamMap)
registerExtensionLayout('ownership/team-map', layoutTeamMap)
registerDiagram(supervisionTree)
registerExtensionLayout('supervision/tree', layoutSupervisionTree)

/** A file of this package, by its path from src/ (the same from dist/). */
const here = (p: string) => packagePath(p.replace(/^\.\.\//, ''))

/** What a walkthrough explains: one change, a codebase as it is, or a change before its code exists. */
export type Topic = 'change' | 'tour' | 'design'

/** The brief that teaches an agent to write a walkthrough: the common guide, the part for the topic, and the list of language guides. */
export const brief = (topic: Topic = 'change') => `${readFileSync(here('../brief.md'), 'utf8')}\n\n${readFileSync(here(`../brief-${topic}.md`), 'utf8')}\n\n${guideIndex()}`
/** A complete, valid example document for the topic. */
export const example = (topic: Topic = 'change') => readFileSync(here(`../examples/${topic === 'change' ? 'walkthrough' : topic}.poney`), 'utf8')

/** The JSON Schema of the authoring form: what an agent may write. */
export function schema(): object {
  return documentJsonSchema()
}

export type Input = { document?: unknown; path?: string; text?: string }

/** Reads a document given as an object, as JSON text, or as a file path. Mermaid text is converted. */
export function readInput(input: Input): { value?: unknown; error?: string; converted?: string } {
  try {
    let text = input.text
    if (input.path) text = readFileSync(input.path, 'utf8')
    if (input.document !== undefined && typeof input.document !== 'string') return { value: input.document }
    if (typeof input.document === 'string') text = input.document
    if (text === undefined) return { error: 'Give a document, JSON text, or a file path.' }
    const kind = detectMermaid(text)
    if (kind) return { value: fromMermaid(text).document, converted: `Converted from a Mermaid ${kind} diagram.` }
    return { value: JSON.parse(text) }
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * Where to prove the code and tests: the main git repository and revision
 * ("working" for files on disk), or a diff; and other repositories by their
 * id in project.repositories, each as "folder" or "folder@revision".
 */
export type Against = { repo?: string; rev?: string; diff?: string; repos?: Record<string, string> }

/** "folder@rev" → folder and revision (HEAD by default). */
export function folderAt(spec: string): { folder: string; rev: string } {
  const at = spec.lastIndexOf('@')
  return at > 0 ? { folder: spec.slice(0, at), rev: spec.slice(at + 1) || 'HEAD' } : { folder: spec, rev: 'HEAD' }
}

/** Guides the reader has read in this session, so a check does not ask again. */
export type GuidesRead = { languages: Set<string>; repos: Set<string> }

export function check(input: Input, against: Against = {}, guidesRead?: GuidesRead): { result?: CheckResult; report: string } {
  const read = readInput(input)
  if (read.error) return { report: `Cannot read the document: ${read.error}` }
  const result = checkDocument(read.value, { extensions: EXTENSIONS })
  const notes: string[] = []
  const named = Object.entries(against.repos ?? {})
  if (result.ok && result.document && (against.repo || against.diff || named.length)) {
    try {
      const doc = result.document
      // A design is checked against the commit it starts from, unless the check names another.
      const bases = [...new Set(doc.walkthroughs.flatMap((w) => (w.kind === 'design' && w.source?.base ? [w.source.base] : [])))]
      const fromBase = against.rev === undefined && !against.diff && bases.length === 1 && doc.walkthroughs.every((w) => w.kind === 'design')
      const rev = against.rev ?? (fromBase ? bases[0] : 'HEAD')
      const files = against.repo ? filesAt(against.repo, rev) : undefined
      const others: Record<string, FileSource> = Object.fromEntries(named.map(([id, spec]) => [id, filesAt(folderAt(spec).folder, folderAt(spec).rev)]))
      const sources = sourcesOf(files, others, doc.project.repositories.map((r) => r.id))
      const showsChange = doc.walkthroughs.some((w) => w.kind === 'change' && w.scenes.some((s) => s.code.length))
      const found = [
        ...(showsChange && (against.diff || against.repo) ? verifyCode(doc, against.diff ?? diffFromGit(against.repo!, rev), sources) : []),
        ...(files || named.length ? [...verifyExcerpts(doc, sources), ...verifySources(doc, sources)] : []),
      ]
      if (found.length) {
        result.errors.push(...found)
        result.ok = false
      } else notes.push(`${fromBase ? `The design starts from ${rev}. ` : ''}Code, sources and proof match ${[files ? files.label : against.diff ? 'the diff' : undefined, ...Object.values(others).map((o) => o.label)].filter(Boolean).join(', ')}.`)
      // A repository with no folder given is not checked: say so, and how to check it.
      for (const [id, n] of sources.missed)
        notes.push(`Not checked: ${n} reference${n > 1 ? 's' : ''} to code in the repository "${id}". Give its folder: --git ${id}=<folder> (or "repos" in poney_check).`)
    } catch (e) {
      notes.push(`Could not read the change: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
    }
  }
  // The guides for what the document describes: a language guide, the repository's own.
  if (result.document) notes.push(...guideNotes(result.document, against.repo, guidesRead))
  return { result, report: [read.converted, formatCheck(result), ...notes].filter(Boolean).join('\n') }
}

/** Short summary of a valid document: what can be rendered. */
export function outline(result: CheckResult): string {
  const doc = result.document
  if (!doc) return ''
  return doc.walkthroughs
    .map((w) => {
      const scenes = [w.overview ? 'overview' : undefined, ...w.scenes.map((s) => (s.view ? s.id : `${s.id} (code only)`))].filter(Boolean)
      return `Walkthrough "${w.id}": ${w.title}\n  Scenes: ${scenes.join(', ')}`
    })
    .join('\n')
}

export { toJSON }

/**
 * A code excerpt, copied from the file: what a scene's `code` takes. Lines
 * "from" to "to" (1-based, inclusive) of `path` in `repo` at `rev`.
 */
export function excerpt(repo: string, path: string, from: number, to: number, rev = 'HEAD'): { block?: { path: string; start: number; text: string }; error?: string } {
  const files = filesAt(repo, rev)
  const content = files.read(path)
  if (content === undefined) return { error: `No file "${path}" in ${files.label}.` }
  const lines = content.split('\n')
  if (from < 1 || to < from) return { error: 'Give a range like 12-30, first line first.' }
  if (from > lines.length) return { error: `"${path}" has ${lines.length} lines.` }
  return { block: { path, start: from, text: lines.slice(from - 1, Math.min(to, lines.length)).join('\n') } }
}

/** "file.poney#id" → the file and the walkthrough id. */
const fileAndId = (spec: string) => {
  const at = spec.lastIndexOf('#')
  return at > 0 ? { path: spec.slice(0, at), id: spec.slice(at + 1) || undefined } : { path: spec, id: undefined }
}

/**
 * A design against what was built: a change walkthrough (in the design's
 * document, or in `change`), or the code in `repo` at `rev`. `ok` is false
 * when the change differs from the design, or a document cannot be read.
 */
export function compare(design: string, against: { change?: string; repo?: string; rev?: string } = {}): { ok: boolean; report: string; comparison?: MarkComparison; progress?: Progress } {
  const d = fileAndId(design)
  const read = (path: string) => {
    const { result, report } = check({ path })
    return result?.ok && result.document ? { doc: result.document } : { error: `${path} is not a valid document.\n${report}` }
  }
  const dr = read(d.path)
  if (!dr.doc) return { ok: false, report: dr.error! }
  const w = findWalkthrough(dr.doc, 'design', d.id)
  if (!w) return { ok: false, report: d.id ? `${d.path} has no design "${d.id}".` : `${d.path} has no design walkthrough.` }
  const newSystem = !w.source?.base

  if (against.repo) {
    const files = filesAt(against.repo, against.rev ?? 'HEAD')
    const p = progress(dr.doc, w, files)
    return { ok: true, report: formatProgress(p), progress: p }
  }

  // The change: named, else the one that says it builds this design.
  const c = against.change ? fileAndId(against.change) : undefined
  const cr = c ? read(c.path) : dr
  if (!cr.doc) return { ok: false, report: cr.error! }
  const builds = (x: Walkthrough) => x.kind === 'change' && (x.source?.design === w.id || x.source?.design?.endsWith(`#${w.id}`))
  const change = c?.id ? findWalkthrough(cr.doc, 'change', c.id) : (cr.doc.walkthroughs.find(builds) ?? (c ? findWalkthrough(cr.doc, 'change') : undefined))
  if (!change)
    return { ok: false, report: c ? `${c.path} has no change walkthrough${c.id ? ` "${c.id}"` : ''}.` : `No change in ${d.path} builds the design "${w.id}". Give the change's document, or --git to see how much of the design has code.` }
  const comparison = compareMarks(dr.doc, w, change, cr.doc)
  return { ok: matches(comparison, newSystem), report: formatComparison(comparison, newSystem), comparison }
}
