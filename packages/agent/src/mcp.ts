/**
 * Poney MCP server.
 *
 * Gives an agent everything it needs to write walkthroughs and diagrams that
 * people read in Poney Studio: the guide and schema, a checker that explains
 * how to fix problems, a renderer so the agent can see its own pictures, and a
 * live link to the Studio — open a document for a person, read back what
 * they looked at, answered and wrote, and answer the questions they ask.
 *
 * Run: poney-mcp (stdio), or npm run mcp in the Poney repository. Logs go to stderr.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { renderScenePng } from '@hattoriai/poney-render'
import { registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { APP_URI, appHtml } from './app'
import { brief, check, compare, example, excerpt, outline, schema, type GuidesRead, type Input, type Topic } from './ops'
import { findLanguage, LANGUAGES, languageGuide, ownGuides, repositoryGuide } from './guides'
import { attachOrStart } from './live/hub'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, resolve } from 'node:path'

// The live link: this process's own hub, or one already running (a Studio started with `poney studio`).
const { live, hub } = await attachOrStart()
const log = (...args: unknown[]) => console.error('[poney]', ...args)

const server = new McpServer(
  { name: 'poney', version: '0.1.0' },
  {
    instructions:
      'Poney turns a JSON document into walkthroughs and diagrams that explain software to people: a "change" walkthrough explains one change; a "tour" teaches a codebase as it is; a "design" proposes a change, or a new system, before its code exists. Call poney_guide once (topic "change", "tour" or "design") to learn the format. Write a document, run poney_check with the repository until it is clean, look at each scene with poney_render, then poney_open to show it to the person. Use poney_read to see what they looked at, answered or wrote. To teach, loop: poney_wait for the person\'s next question, answer it with poney_reply (and, when a picture helps, a new scene opened with poney_open first), then wait again. In a chat app that shows MCP Apps, poney_open also draws the walkthrough in the chat; what the person answers there comes back as their message.',
  },
)

const documentInput = {
  document: z.any().optional().describe('The Poney document, as a JSON object or JSON text. Mermaid text is converted.'),
  path: z.string().optional().describe('Path of a .json (or Mermaid) file to read instead of `document`.'),
}

const text = (t: string, isError = false) => ({ content: [{ type: 'text' as const, text: t }], isError })

/** The document to work on: the one given, else what is open in the Studio. */
async function inputOrLive(args: Input): Promise<Input | undefined> {
  if (args.document !== undefined || args.path) return args
  const { current } = await live.read()
  return current == null ? undefined : { document: current }
}

const fileInput = z
  .string()
  .optional()
  .describe('The document to write to: a .poney path, relative to the folder. Default: the document the person sees. A path that does not exist makes a new document there (use docs/poney/<name>.poney).')

/** The document an agent writes to: the shown one, another document of the folder (read from its file), or none (a new file). */
async function target(file?: string): Promise<unknown> {
  const r = await live.read()
  if (!file) return r.current
  const path = isAbsolute(file) ? file : resolve(r.workspace?.folder ?? process.cwd(), file)
  if (!existsSync(path)) return undefined
  const real = realpathSync(path)
  if (r.workspace?.shown && existsSync(r.workspace.shown) && realpathSync(r.workspace.shown) === real) return r.current
  try {
    return JSON.parse(readFileSync(real, 'utf8'))
  } catch {
    return undefined
  }
}

/** The walkthroughs and diagrams of the target document that `next` leaves out. */
async function dropped(next: { walkthroughs: { id: string }[]; views: { id: string }[] }, file?: string): Promise<string[]> {
  const current = await target(file)
  const open = current as { walkthroughs?: { id: string; title?: string }[]; views?: { id: string; title?: string }[] } | undefined
  if (!open) return []
  const keep = new Set([...next.walkthroughs.map((w) => `w:${w.id}`), ...next.views.map((v) => `v:${v.id}`)])
  return [
    ...(open.walkthroughs ?? []).filter((w) => !keep.has(`w:${w.id}`)).map((w) => `the walkthrough "${w.title ?? w.id}"`),
    ...(open.views ?? []).filter((v) => !keep.has(`v:${v.id}`)).map((v) => `the diagram "${v.title ?? v.id}"`),
  ]
}

const SAVED = 'Saved in its workspace. It shows when the person opens that workspace.'
const noWindow = () => `No Studio window is open. Ask the person to open ${live.studioUrl}.`

/** The guides this session has read, so a check does not ask for them again. */
const guidesRead: GuidesRead = { languages: new Set(), repos: new Set() }

server.registerTool(
  'poney_guide',
  {
    title: 'How to write a Poney walkthrough',
    description:
      'Returns the guide for writing a walkthrough (what each part is for, refs, limits, the check-and-render loop) and a complete valid example. Topic "change" explains one change (a commit, a pull request); topic "tour" teaches a codebase as it is; topic "design" proposes a change, or a new system, before its code exists, for the person to approve. Read it before writing a document. With `language`, returns only the guide for that language: call it when you start to read code in a language. With `repo`, adds the languages of the repository and its own guide (.poney/guide.md).',
    inputSchema: {
      topic: z.enum(['change', 'tour', 'design']).optional().describe('"change" (default), "tour" or "design".'),
      language: z.string().optional().describe(`A language guide instead of the main guide: ${LANGUAGES.map((l) => l.id).join(', ')}.`),
      repo: z.string().optional().describe('Path of the repository you explain: adds its languages and its own guide.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    if (args.language) {
      const lang = findLanguage(args.language)
      if (!lang) return text(`No guide for "${args.language}". Guides: ${LANGUAGES.map((l) => l.id).join(', ')}.`, true)
      guidesRead.languages.add(lang.id)
      return text(languageGuide(lang.id)!)
    }
    const topic: Topic = args.topic ?? 'change'
    let own = ownGuides().map((g) => `\n\n## From ${g.label}\n\n${g.text}`).join('')
    if (args.repo) {
      const repo = resolve(args.repo)
      guidesRead.repos.add(repo)
      own = `\n\n${repositoryGuide(repo)}`
    }
    return text(`${brief(topic)}${own}\n\n## Example\n\n\`\`\`json\n${example(topic)}\`\`\``)
  },
)

server.registerTool(
  'poney_schema',
  {
    title: 'Poney JSON Schema',
    description: 'Returns the JSON Schema (draft-07) of a Poney document, for structured output.',
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  async () => text(JSON.stringify(schema())),
)

server.registerTool(
  'poney_check',
  {
    title: 'Check a Poney document',
    description:
      'Validates a document and lints it for readability. Returns errors (the document is invalid) and warnings (it reads badly), each with its path and a hint for the fix, and the scenes it can render. Give `repo` (and `rev`, or `diff`) to also prove the code: in a change, every line shown is in the diff with the right number; in a tour or a design, every excerpt is in its file at those lines (a design: at its `source.base`, unless `rev` is given); cited tests, and the files in `sourceRefs`, exist, except the code a design plans. When the code is in several repositories, give the main one as `repo` and the others in `repos`, by their id in project.repositories. Run it after every edit until there are no errors.',
    inputSchema: {
      ...documentInput,
      repo: z.string().optional().describe('Path of the git repository the code is in.'),
      rev: z.string().optional().describe('The commit, a range "base..head", or "working" for the files on disk. Default: HEAD.'),
      diff: z.string().optional().describe('A unified diff to check the code against, instead of a repository.'),
      repos: z.record(z.string(), z.string()).optional().describe('Other repositories, by their id in project.repositories: { "<id>": "<folder>" or "<folder>@<commit or working>" }.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const input = await inputOrLive(args)
    if (!input) return text('Give a document or a path. Nothing is open in the Studio.', true)
    const { result, report } = check(input, { repo: args.repo ? resolve(args.repo) : undefined, rev: args.rev, diff: args.diff, repos: args.repos }, guidesRead)
    return text([report, result?.ok ? outline(result) : ''].filter(Boolean).join('\n\n'), !result?.ok)
  },
)

server.registerTool(
  'poney_excerpt',
  {
    title: 'Copy a code excerpt',
    description: 'Returns a code block for a scene\'s `code`: lines `from` to `to` of a file, copied exactly, with `start` set. Use it instead of retyping code, so the check finds every line where you say it is.',
    inputSchema: {
      repo: z.string().describe('Path of the git repository.'),
      path: z.string().describe('File path, relative to the repository root.'),
      from: z.number().int().min(1),
      to: z.number().int().min(1),
      rev: z.string().optional().describe('A commit, or "working" for the file on disk. Default: HEAD.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const r = excerpt(args.repo, args.path, args.from, args.to, args.rev)
    return r.error ? text(r.error, true) : text(JSON.stringify(r.block, null, 2))
  },
)

server.registerTool(
  'poney_compare',
  {
    title: 'Compare a design with what was built',
    description:
      'Sets a design walkthrough next to what was built. With a change walkthrough (in the design\'s document, or in `change`), lists what the change built as planned, what it did not build, what it built that the design did not plan, and what it built differently: an error when they differ. With `repo`, counts the planned parts whose sourceRefs resolve: how much of the design has code. Give the change the same ids as the design, and `source.design` with the design\'s id.',
    inputSchema: {
      design: z.string().describe('Path of the document with the design, with "#<walkthrough id>" when it has more than one.'),
      change: z.string().optional().describe('Path of the document with the change, with "#<walkthrough id>". Default: the change in the design\'s document that names it in source.design.'),
      repo: z.string().optional().describe('Path of the git repository: count the planned parts that have code there, instead.'),
      rev: z.string().optional().describe('With `repo`: a commit, or "working" for the files on disk. Default: HEAD.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const r = compare(args.design, { change: args.change, repo: args.repo ? resolve(args.repo) : undefined, rev: args.rev })
    return text(r.report, !r.ok)
  },
)

server.registerTool(
  'poney_render',
  {
    title: 'Render a scene',
    description:
      'Draws one scene of a walkthrough (or a view) as a PNG, exactly as Poney Studio shows it, so you can see whether it makes its point. Without a document, renders what is open in the Studio. Scenes are named by id; "overview" is the picture next to the story.',
    inputSchema: {
      ...documentInput,
      walkthrough: z.string().optional().describe('Walkthrough id. Default: the first.'),
      scene: z.string().optional().describe('Scene id, or "overview". Default: the overview, else the first scene with a view.'),
      view: z.string().optional().describe('Render a view by id instead of a scene.'),
      mode: z.enum(['before', 'change', 'after']).optional().describe('Before the change, the change marked (default), or after.'),
      theme: z.enum(['light', 'dark']).optional(),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const input = await inputOrLive(args)
    if (!input) return text('Give a document or a path. Nothing is open in the Studio.', true)
    const { result, report } = check(input)
    if (!result?.ok || !result.document) return text(`The document has errors; fix them first.\n\n${report}`, true)
    try {
      const r = await renderScenePng(result.document, { walkthrough: args.walkthrough, scene: args.scene, view: args.view, mode: args.mode, theme: args.theme })
      return {
        content: [
          { type: 'image' as const, data: r.png.toString('base64'), mimeType: 'image/png' },
          { type: 'text' as const, text: `${r.title} (${r.width}×${r.height} px).${result.warnings.length ? `\n\n${report}` : ''}` },
        ],
      }
    } catch (e) {
      return text(e instanceof Error ? e.message : String(e), true)
    }
  },
)

server.registerTool(
  'poney_open',
  {
    title: 'Open in Poney Studio',
    description:
      'Checks a document and shows it live in Poney Studio for the person. Every open Studio window updates at once. Returns the address to give the person if no window is open yet. Call it again after each revision. It replaces the open document: to add to it, get it with poney_read (includeDocument: true) and open it with your additions. A folder can have several documents (poney_read lists them): give `file` to write to another one, or to start a new one.',
    inputSchema: {
      ...documentInput,
      file: fileInput,
      replace: z.boolean().optional().describe('Set only when the person asked to remove walkthroughs or diagrams that are open now, or to start a new document.'),
    },
    // A chat app that shows MCP Apps draws the walkthrough next to the conversation.
    _meta: { ui: { resourceUri: APP_URI } },
  },
  async (args) => {
    if (args.document === undefined && !args.path) return text('Give a document or a path.', true)
    const { result, report } = check(args)
    if (!result?.ok || !result.document) return text(`Not opened: the document has errors.\n\n${report}`, true)
    // The person's work is not lost by accident: what is open stays unless they asked to remove it.
    if (!args.replace) {
      const lost = await dropped(result.document, args.file)
      if (lost.length)
        return text(
          `Not opened: the open document has ${lost.join(', ')}, and this one leaves them out. Get the open document with poney_read (includeDocument: true), add your work to it, and open that. Set replace: true only if the person asked to remove them.`,
          true,
        )
    }
    shown = JSON.parse(JSON.stringify(result.document))
    const { revision, viewers, saved, refused } = await live.open(JSON.parse(JSON.stringify(result.document)), args.file)
    if (refused) return text(refused, true)
    if (saved) return text(args.file ? `Saved to ${args.file}. The person sees it when they select it.` : SAVED)
    const where = viewers ? `Shown in ${viewers} open Studio window${viewers > 1 ? 's' : ''}.` : noWindow()
    return text(`Opened revision ${revision}: "${result.document.walkthroughs[0]?.title ?? result.document.project.name}". ${where}${result.warnings.length ? `\n\n${report}` : ''}`)
  },
)

/** The last document poney_open showed, for the MCP App. */
let shown: unknown

registerAppResource(
  server,
  'Poney walkthrough',
  APP_URI,
  { description: 'Draws the walkthrough that poney_open opened, in a chat app that shows MCP Apps. The person reads the scenes and answers the questions there.' },
  async () => ({ contents: [{ uri: APP_URI, mimeType: RESOURCE_MIME_TYPE, text: appHtml() }] }),
)

server.registerTool(
  'poney_view',
  {
    title: 'The open walkthrough, for the page',
    description: 'Returns the document that poney_open showed last. The Poney MCP App calls it to draw the walkthrough; agents do not need it.',
    inputSchema: {},
    _meta: { ui: { resourceUri: APP_URI, visibility: ['app'] } },
    annotations: { readOnlyHint: true },
  },
  async () => ({ content: [{ type: 'text' as const, text: shown ? 'The open document.' : 'Nothing is open yet: call poney_open.' }], structuredContent: { document: shown ?? null } }),
)

server.registerTool(
  'poney_import',
  {
    title: 'Import from the code',
    description:
      'Reads a source in a repository and adds what it finds to the document open in the Studio (or to a new one): "schema" reads the database schema (db/schema.rb, a .sql schema, schema.prisma) into tables, columns and foreign keys; "js-modules" reads JavaScript and TypeScript imports into modules and who imports whom. It only adds: what the document already has stays. Without an importer, lists the importers and what each would read in the repository. Use it to start from facts, then write the words and the walkthrough yourself.',
    inputSchema: {
      repo: z.string().describe('The repository folder.'),
      importer: z.string().optional().describe('"schema", "js-modules", or another installed importer. Leave out to list them.'),
      path: z.string().optional().describe('A file to read instead of the one the importer finds, relative to the repository.'),
      store: z.string().optional().describe('For "schema": the id of the database entity the tables are stored in.'),
      file: fileInput,
    },
  },
  async ({ repo, importer, path, store, file }) => {
    const p = await import('./plugins')
    if (!importer) {
      const { importers, problems } = await p.available(repo)
      return text([...importers.map((i) => `- ${i.id}: ${i.description} ${i.files.length ? `Would read ${i.files.join(', ')}.` : 'Nothing to read in this repository.'}`), ...problems].join('\n'))
    }
    try {
      const current = await target(file)
      const { document, summary } = await p.runImport(importer, repo, { into: current ?? undefined, path, store })
      const { result, report } = check({ document })
      if (!result?.ok) return text(`Not opened: the document has errors after the import.\n\n${report}`, true)
      const { revision, viewers, saved, refused } = await live.open(document, file)
      if (refused) return text(refused, true)
      if (saved) return text(`${summary}\n${file ? `Saved to ${file}.` : SAVED}`)
      return text(`${summary}\nOpened revision ${revision}${viewers ? '' : `. ${noWindow()}`}. Give the new parts and tables plain summaries, then group them into views that explain something.`)
    } catch (e) {
      return text(e instanceof Error ? e.message : String(e), true)
    }
  },
)

server.registerTool(
  'poney_overlay',
  {
    title: 'Live facts about the parts',
    description:
      'Reads live facts about the parts of the open document, through their source paths: "coverage" (the share of lines the tests run, from the last coverage report) or "churn" (commits in the last 90 days, from git). Without an overlay, lists them. Use the facts in your answers and as badges, e.g. a scene badge "34% tested", only as the overlay reports them.',
    inputSchema: {
      repo: z.string().describe('The repository folder.'),
      overlay: z.string().optional().describe('"coverage", "churn", or another installed overlay. Leave out to list them.'),
    },
  },
  async ({ repo, overlay }) => {
    const p = await import('./plugins')
    if (!overlay) {
      const { overlays } = await p.available(repo)
      return text(overlays.map((o) => `- ${o.id}: ${o.description} ${o.files.length ? `Would read ${o.files.join(', ')}.` : 'Nothing to read in this repository.'}`).join('\n'))
    }
    try {
      const { current } = await live.read()
      if (current == null) return text('No document is open in the Studio.', true)
      return text(p.describeOverlay(await p.runOverlay(overlay, repo, current)))
    } catch (e) {
      return text(e instanceof Error ? e.message : String(e), true)
    }
  },
)

server.registerTool(
  'poney_wait',
  {
    title: 'Wait for a question from the person',
    description:
      'Waits until the person asks a question in Poney Studio ("Ask the agent"), then returns it with where they were: the walkthrough, the scene, and what they selected. Returns questions you have not seen yet at once, if there are any. Returns an empty list when time runs out; call it again to keep listening. While you wait, the Studio tells the person you are listening.',
    inputSchema: { timeoutSeconds: z.number().int().min(1).max(900).optional().describe('How long to wait. Default: 300.') },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    const { questions, viewers, place, answeredInStudio } = await live.waitForQuestions((args.timeoutSeconds ?? 300) * 1000)
    if (answeredInStudio)
      return text('Nothing to wait for: an agent started by Poney Studio answers the person\'s questions, and each question reaches it as a new message. If that agent is you, end your turn now.')
    if (!questions.length) return text(viewers ? 'No question yet. Call poney_wait again to keep listening.' : `No question yet. ${noWindow()}`)
    return text(JSON.stringify({ questions, ...place }, null, 2))
  },
)

server.registerTool(
  'poney_reply',
  {
    title: 'Answer the person in Poney Studio',
    description:
      'Shows your answer in the thread in Poney Studio, under the person\'s question. Answer in plain words, short. When a picture helps, first add a scene to the document and open it with poney_open, then give its id in `scene`: the reply gets a link that takes the person there.',
    inputSchema: {
      text: z.string().min(1).describe('The answer. Plain text; blank lines separate paragraphs.'),
      inReplyTo: z.number().int().optional().describe('The id of the question it answers.'),
      walkthrough: z.string().optional().describe('The walkthrough of `scene`. Default: the one the person is reading.'),
      scene: z.string().optional().describe('A scene to show with the answer.'),
    },
  },
  async (args) => {
    const { studio, viewers } = await live.read()
    const m = await live.reply(args.text, { inReplyTo: args.inReplyTo, walkthrough: args.walkthrough ?? (args.scene ? studio?.walkthrough : undefined), scene: args.scene })
    return text(`Replied (message ${m.id}).${viewers ? '' : ' No Studio window is open; the person will see it when they open one.'}`)
  },
)

server.registerTool(
  'poney_read',
  {
    title: 'Read what the person sees',
    description:
      'Returns what the person is doing in Poney Studio: the view and scene they are on, what they selected, their answers to questions, the notes they wrote for you, which scenes they marked as read, the last messages of the question thread, the documents of the folder and the one shown, and the document itself if they changed it. Poney keeps every version of a document: give `version` (a number, or the name the person gave it, such as "Tables, first cut") to read that version instead, of the shown document or of `file`. With `version: "list"`, returns the versions. Poney keeps documents and their versions in ~/.poney/library/.',
    inputSchema: {
      includeDocument: z.boolean().optional().describe('Also return the full document. Default: only when the person changed it.'),
      version: z.string().optional().describe('A version to read: its number, or its name; "latest"; or "list" for the list of versions.'),
      file: z.string().optional().describe('With `version`: the path of the document. Default: the one shown.'),
    },
    annotations: { readOnlyHint: true },
  },
  async (args) => {
    if (args.version !== undefined) {
      const file = args.file ? resolve(args.file) : undefined
      if (args.version === 'list') {
        const { file: path, versions } = await live.versions(file)
        if (!path) return text('No document is shown. Give `file`.', true)
        return text(JSON.stringify({ file: path, versions }, null, 2))
      }
      const found = await live.version(args.version === 'latest' ? undefined : args.version, file)
      if (!found) return text(`No version "${args.version}". Call poney_read with version: "list" to see them.`, true)
      return text(JSON.stringify(found, null, 2))
    }
    const r = await live.read()
    const workspace = r.workspace ? { folders: r.workspace.folders ?? [r.workspace.folder], documents: r.workspace.documents, shown: r.workspace.shown } : undefined
    if (!r.studio && !args.includeDocument) return text(r.viewers ? `A Studio window is open but has reported nothing yet.${workspace ? `\n\n${JSON.stringify({ workspace }, null, 2)}` : ''}` : noWindow())
    const { document, ...rest } = r.studio ?? { document: undefined }
    const out: Record<string, unknown> = { viewers: r.viewers, ...rest, changedDocument: document !== undefined, thread: r.thread.slice(-20), ...(workspace ? { workspace } : {}), ...(r.invalid ? { problem: r.invalid } : {}) }
    if (document !== undefined || args.includeDocument) out.document = document ?? r.current
    return text(JSON.stringify(out, null, 2))
  },
)

log(hub ? `live hub on ${hub.server.url}; Studio at ${live.studioUrl}` : `attached to the live hub; Studio at ${live.studioUrl}`)
await server.connect(new StdioServerTransport())
process.on('SIGINT', () => {
  hub?.server.stop()
  process.exit(0)
})
