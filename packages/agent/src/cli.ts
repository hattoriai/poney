/**
 * poney — check, render and convert Poney documents. The commands and their
 * options are in COMMANDS: `poney --help` prints them.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { toJSON } from '@hattoriai/poney-core'
import { renderScene, renderScenePng } from '@hattoriai/poney-render'
import { brief, check, compare, example, excerpt, folderAt, outline, readInput, schema } from './ops'
import { findLanguage, LANGUAGES, languageGuide, ownGuides, repositoryGuide } from './guides'

/** Each command's usage, and what it does. */
const COMMANDS: Record<string, string> = {
  check: `poney check <file> [--json] [--git <repo>[@<commit, a..b, or working>]] [--git <id>=<repo>[@<commit or working>]…] [--diff <file>]
  Checks a document. With --git or --diff, also checks its code blocks against the change.
  A design is checked at the commit it starts from (source.base), unless --git gives one.
  When the code is in several repositories, give each other one by its id in project.repositories.`,
  compare: `poney compare <design.poney>[#id] [<change.poney>[#id]] [--git <repo>[@<commit or working>]] [--json]
  Sets a design next to what was built. With a change (in the design's document, or another one), lists what the change built as planned,
  what it did not build, what it built that the design did not plan, and what it built differently. Exits 1 when the change differs.
  With --git, counts the planned parts that have code: a part has code when its sourceRefs point at files and symbols that exist.`,
  render: `poney render <file> [--walkthrough id] [--scene id|overview] [--view id] [--mode before|change|after] [--theme light|dark] [--format png|svg] [--out path]
  Draws a view or a walkthrough scene as a PNG or an SVG. Default: the first walkthrough's overview, as a PNG next to the file.`,
  brief: `poney brief [--tour | --design] [--repo <folder>]
poney brief --lang <language>
  Prints the guide for agents, with a complete example. With --repo, adds the repository's languages and its own guide (.poney/guide.md).
  With --lang, prints the guide for one language instead: ${LANGUAGES.map((l) => l.id).join(', ')}.`,
  schema: `poney schema
  Prints the JSON Schema of a document.`,
  import: `poney import <file.mmd> [--out path]
poney import [<importer> [folder]] [--into file.poney] [--path file] [--store id] [--out path]
  Converts Mermaid to Poney JSON, or adds what an importer reads (a database schema, a module graph) to a document.
  With no importer, lists the importers and what each would read here.`,
  overlay: `poney overlay [<overlay> <file.poney> [folder]] [--json]
  Shows live facts on a document's parts (test coverage, recent changes). With no overlay, lists the overlays.`,
  excerpt: `poney excerpt <repo> <path> <from>-<to> [--rev <commit|working>]
  Prints a code block, copied from the file.`,
  studio: `poney studio [--port n]
  Runs Poney Studio here: open folders, start agents, and let MCP agents attach.`,
}

const [command, ...rest] = process.argv.slice(2)
const wantsHelp = command === 'help' || command === '--help' || command === '-h' || rest.includes('--help') || rest.includes('-h')
let parsed: ReturnType<typeof parse> | undefined
try {
  parsed = parse()
} catch (e) {
  // An unknown or incomplete option: say which; main() shows the command's usage.
  if (!wantsHelp) console.error(e instanceof Error ? e.message.split('. To specify')[0] : String(e))
}
const values = parsed?.values ?? ({} as NonNullable<typeof parsed>['values'])
const positionals = parsed?.positionals ?? []

function parse() {
  return parseArgs({
    args: rest.filter((a) => a !== '--help' && a !== '-h'),
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      walkthrough: { type: 'string' },
      scene: { type: 'string' },
      view: { type: 'string' },
      mode: { type: 'string' },
      theme: { type: 'string' },
      format: { type: 'string' },
      out: { type: 'string', short: 'o' },
      git: { type: 'string', multiple: true },
      diff: { type: 'string' },
      tour: { type: 'boolean' },
      design: { type: 'boolean' },
      lang: { type: 'string' },
      repo: { type: 'string' },
      rev: { type: 'string' },
      port: { type: 'string' },
      into: { type: 'string' },
      path: { type: 'string' },
      store: { type: 'string' },
    },
  })
}
const file = positionals[0]

async function main(): Promise<number> {
  if (wantsHelp) return help(command === 'help' ? positionals[0] : command)
  if (!parsed) return usage(command)
  switch (command) {
    case 'check': {
      if (!file) return usage()
      // --git <folder>[@rev] is the main repository; --git <id>=<folder>[@rev] is another one, by its id.
      const named = (values.git ?? []).filter((g) => /^[a-z0-9][a-z0-9-_.]*=/.test(g))
      const main = (values.git ?? []).find((g) => !named.includes(g))
      const { folder: repo, rev } = main ? folderAt(main) : { folder: undefined, rev: undefined }
      const repos = Object.fromEntries(named.map((g) => [g.slice(0, g.indexOf('=')), g.slice(g.indexOf('=') + 1)]))
      const { result, report } = check({ path: file }, { repo, rev, repos, diff: values.diff ? readFileSync(values.diff, 'utf8') : undefined })
      if (values.json) console.log(JSON.stringify({ ok: result?.ok ?? false, errors: result?.errors ?? [], warnings: result?.warnings ?? [] }, null, 2))
      else console.log([report, result?.ok ? outline(result) : ''].filter(Boolean).join('\n'))
      return result?.ok ? 0 : 1
    }
    case 'compare': {
      if (!file) return usage()
      const at = values.git?.[0] ? folderAt(values.git[0]) : undefined
      const r = compare(file, { change: positionals[1], repo: at?.folder, rev: at?.rev })
      if (values.json) console.log(JSON.stringify({ ok: r.ok, ...(r.comparison ? { comparison: r.comparison } : {}), ...(r.progress ? { progress: r.progress } : {}), ...(r.comparison || r.progress ? {} : { error: r.report }) }, null, 2))
      else (r.ok ? console.log : console.error)(r.report)
      return r.ok ? 0 : 1
    }
    case 'render': {
      if (!file) return usage()
      const { result, report } = check({ path: file })
      if (!result?.ok || !result.document) {
        console.error(report)
        return 1
      }
      const options = {
        walkthrough: values.walkthrough,
        scene: values.scene,
        view: values.view,
        mode: values.mode as 'before' | 'change' | 'after' | undefined,
        theme: values.theme as 'light' | 'dark' | undefined,
      }
      const format = values.format ?? (values.out?.endsWith('.svg') ? 'svg' : 'png')
      const name = values.scene ?? values.view ?? 'scene'
      const out = values.out ?? `${file.replace(/\.(poney|json)$/, '')}.${name}.${format}`
      if (format === 'svg') writeFileSync(out, (await renderScene(result.document, { ...options, embedFonts: true })).svg)
      else writeFileSync(out, (await renderScenePng(result.document, options)).png)
      console.log(`Wrote ${out}`)
      return 0
    }
    case 'brief': {
      if (values.lang) {
        const names = values.lang.split(',')
        const unknown = names.filter((n) => !findLanguage(n))
        if (unknown.length) {
          console.error(`No guide for ${unknown.map((n) => `"${n}"`).join(', ')}. Guides: ${LANGUAGES.map((l) => l.id).join(', ')}.`)
          return 1
        }
        console.log(names.map((n) => languageGuide(n)).join('\n\n'))
        return 0
      }
      const own = values.repo ? `\n\n${repositoryGuide(resolve(values.repo))}` : ownGuides().map((g) => `\n\n## From ${g.label}\n\n${g.text}`).join('')
      const topic = values.design ? 'design' : values.tour ? 'tour' : 'change'
      console.log(`${brief(topic)}${own}\n\n## Example\n\n\`\`\`json\n${example(topic)}\`\`\``)
      return 0
    }
    case 'schema':
      console.log(JSON.stringify(schema(), null, 2))
      return 0
    case 'import': {
      const p = await import('./plugins')
      const ids = (await p.plugins()).importers.map((i) => i.id)
      if (!file || ids.includes(file)) {
        const dir = resolve(positionals[1] ?? '.')
        if (!file) {
          const { importers, problems } = await p.available(dir)
          for (const i of importers) console.log(`${i.id.padEnd(12)} ${i.name}: ${i.description}\n${''.padEnd(13)}${i.files.length ? `reads ${i.files.join(', ')}` : 'nothing to read here'}`)
          problems.forEach((x) => console.error(x))
          return 0
        }
        const into = values.into ? JSON.parse(readFileSync(values.into, 'utf8')) : undefined
        const { document, summary } = await p.runImport(file, dir, { into, path: values.path, store: values.store })
        const checked = check({ document })
        if (!checked.result?.ok) {
          console.error(`The document has errors after the import:\n${checked.report}`)
          return 1
        }
        const json = `${JSON.stringify(document, null, 2)}\n`
        const out = values.out ?? values.into
        if (out) writeFileSync(out, json)
        else process.stdout.write(json)
        console.error(summary)
        return 0
      }
      const read = readInput({ path: file })
      if (read.error || !read.converted) {
        console.error(read.error ?? 'Not a Mermaid diagram.')
        return 1
      }
      const json = toJSON(read.value as Parameters<typeof toJSON>[0])
      if (values.out) writeFileSync(values.out, json)
      else process.stdout.write(json)
      return 0
    }
    case 'studio': {
      const { startHub } = await import('./live/hub')
      const hub = await startHub(values.port ? Number(values.port) : undefined, { autoStart: true })
      console.log(`Poney Studio: ${hub.server.studioUrl}`)
      if (!hub.server.servesStudio) console.log('The Studio is not built: run "npm run build" first, or "npm run dev" and open the address above.')
      console.log('Agents in their own session (Claude Code, Codex…) with the Poney MCP server attach to this Studio by themselves.')
      const stop = () => {
        hub.server.stop()
        process.exit(0)
      }
      hub.server.onStopRequest = stop
      process.on('SIGINT', stop)
      process.on('SIGTERM', stop)
      return new Promise<number>(() => {})
    }
    case 'overlay': {
      const p = await import('./plugins')
      const dir = resolve(positionals[2] ?? '.')
      if (!file) {
        const { overlays } = await p.available(dir)
        for (const o of overlays) console.log(`${o.id.padEnd(12)} ${o.name}: ${o.description}\n${''.padEnd(13)}${o.files.length ? `reads ${o.files.join(', ')}` : 'nothing to read here'}`)
        return 0
      }
      const docPath = positionals[1]
      if (!docPath) return usage()
      const result = await p.runOverlay(file, dir, JSON.parse(readFileSync(docPath, 'utf8')))
      console.log(values.json ? JSON.stringify(result, null, 2) : p.describeOverlay(result))
      return 0
    }
    case 'excerpt': {
      const [repo, path, range] = positionals
      const m = range ? /^(\d+)(?:-(\d+))?$/.exec(range) : null
      if (!repo || !path || !m) return usage()
      const r = excerpt(repo, path, Number(m[1]), Number(m[2] ?? m[1]), values.rev ?? 'HEAD')
      if (r.error) {
        console.error(r.error)
        return 1
      }
      console.log(JSON.stringify(r.block, null, 2))
      return 0
    }
    default:
      if (command) console.error(`Unknown command: ${command}`)
      return usage()
  }
}

const usageText = (name?: string) => (name && COMMANDS[name] ? `Usage:\n${COMMANDS[name]}` : `Usage:\n${Object.values(COMMANDS).join('\n\n')}\n\nRun "poney <command> --help" for one command.`)

/** Asked for: the usage on standard output. */
function help(name?: string) {
  console.log(usageText(name))
  return 0
}

/** A wrong command line: the usage on standard error. */
function usage(name: string | undefined = command) {
  console.error(usageText(name))
  return 2
}

/**
 * Exits once everything written has gone out. On a pipe, stdout is written
 * later: an exit right away cut a long output, such as the guide, at 8 KB.
 */
const exit = (code: number) => process.stdout.write('', () => process.stderr.write('', () => process.exit(code)))

main().then(exit, (e) => {
  console.error(e instanceof Error ? e.message : String(e))
  exit(1)
})
