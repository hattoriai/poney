/**
 * The Poney MCP App: a page that a chat app shows next to the conversation
 * (MCP Apps, the "io.modelcontextprotocol/ui" extension). It draws the
 * walkthrough that poney_open opened, with <poney-diagram>, the same drawing
 * as Studio. The person reads the scenes, switches before and after, and
 * answers a question; the answer goes back into the conversation as their
 * message, so the agent reads it and revises.
 *
 * The page is one HTML file with everything inside it: hosts load it in a
 * sandboxed frame that may not reach other addresses.
 */
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

export const APP_URI = 'ui://poney/walkthrough'

/** The files the page is made of. */
export interface AppSources {
  /** @hattoriai/poney-element's poney.min.js: the drawing, as one ES module. */
  element?: string
  /** Its poney.css. */
  css?: string
  /** @modelcontextprotocol/ext-apps' app-with-deps.js: talks to the host. */
  bridge?: string
}

const require = createRequire(import.meta.url)
const read = (spec: string) => {
  try {
    const path = require.resolve(spec)
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined
  } catch {
    return undefined
  }
}

/** The page's files, from the installed packages. The drawing exists once @hattoriai/poney-element is built. */
export function appSources(): AppSources {
  return {
    element: read('@hattoriai/poney-element/poney.min.js'),
    css: read('@hattoriai/poney-element/poney.css'),
    bridge: read('@modelcontextprotocol/ext-apps/app-with-deps'),
  }
}

/** A module's last `export{a as b, c}` becomes `globalThis[name] = { b: a, c }`, so a script in the same page can use it. */
export function exportsToGlobal(code: string, name: string): string {
  const at = code.lastIndexOf('export{')
  if (at < 0) return code
  const end = code.indexOf('}', at)
  const pairs = code
    .slice(at + 'export{'.length, end)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [local, exported = local] = p.split(/\s+as\s+/)
      return `${JSON.stringify(exported)}:${local}`
    })
  return `${code.slice(0, at)}globalThis[${JSON.stringify(name)}]={${pairs.join(',')}};${code.slice(end + 1).replace(/^;/, '')}`
}

const inline = (code: string) => code.replace(/<\/script/gi, '<\\/script')

/** The page. Without the drawing or the bridge, it says what to build or install. */
export function appHtml(sources: AppSources = appSources()): string {
  const missing = !sources.element ? 'The drawing is not built. In the Poney repository, run: npm run build -w @hattoriai/poney-element' : !sources.bridge ? 'The package @modelcontextprotocol/ext-apps is missing.' : undefined
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Poney</title>
<style>${sources.css ?? ''}</style>
<style>${PAGE_CSS}</style>
</head>
<body>
<main id="app"><p class="note">${missing ?? 'Waiting for a walkthrough…'}</p></main>
${missing ? '' : `<script type="module">${inline(sources.element!)}</script>
<script type="module">${inline(exportsToGlobal(sources.bridge!, '__poneyMcpApps'))}</script>
<script type="module">${PAGE_JS}</script>`}
</body>
</html>
`
}

const PAGE_CSS = `
:root { color-scheme: light dark; --ink: #1d1d1f; --ink-2: #4a4a50; --ink-3: #7a7a82; --rule: #e3e1dc; --paper: #fbfaf8; --raised: #fff; --accent: #c2410c; --new: #15803d; --changed: #b45309; }
:root.dark { --ink: #ececef; --ink-2: #c4c4ca; --ink-3: #8d8d96; --rule: #34343a; --paper: #17171a; --raised: #202024; }
* { box-sizing: border-box; }
body { margin: 0; font: 15px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); background: var(--paper); }
main { max-width: 980px; margin: 0 auto; padding: 16px; }
.note { color: var(--ink-3); }
.kind { font-size: 12.5px; color: var(--ink-3); margin: 0; }
h1 { font-size: 24px; line-height: 1.2; margin: 6px 0 6px; letter-spacing: -0.01em; }
h2 { font-size: 18px; margin: 0 0 6px; }
h3 { font-size: 13px; color: var(--ink-3); margin: 14px 0 6px; font-weight: 600; }
p { margin: 0 0 8px; }
.summary { color: var(--ink-2); }
.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px 16px; margin: 10px 0; }
.facts dt { font-size: 12px; color: var(--ink-3); } .facts dd { margin: 0; font-size: 14px; }
.card { border: 1px solid var(--rule); background: var(--raised); border-radius: 12px; padding: 10px 12px; }
.row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 12px 0 8px; }
button { font: inherit; font-size: 13px; border: 1px solid var(--rule); background: var(--raised); color: var(--ink); border-radius: 8px; padding: 4px 10px; cursor: pointer; }
button[aria-pressed="true"] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
button.primary { background: var(--ink); color: var(--paper); border-color: var(--ink); }
button:disabled { opacity: .4; cursor: default; }
.spacer { flex: 1; }
.stage { height: min(62vh, 560px); border: 1px solid var(--rule); border-radius: 12px; overflow: hidden; background: var(--raised); }
poney-diagram { display: block; width: 100%; height: 100%; }
ol.callouts { padding-left: 20px; margin: 8px 0; } ol.callouts li { margin: 2px 0; }
.question { border: 1px solid color-mix(in srgb, var(--changed) 40%, transparent); background: color-mix(in srgb, var(--changed) 8%, var(--raised)); border-radius: 12px; padding: 10px 12px; margin: 10px 0; }
textarea { width: 100%; font: inherit; font-size: 14px; border: 1px solid var(--rule); border-radius: 8px; padding: 6px 8px; background: var(--paper); color: var(--ink); resize: vertical; margin: 6px 0; }
.sent { font-size: 12.5px; color: var(--new); }
code { font: 12.5px ui-monospace, SFMono-Regular, Menlo, monospace; }
`

const PAGE_JS = `
const { App, applyDocumentTheme } = globalThis.__poneyMcpApps
const app = new App({ name: 'Poney', version: '1.0.0' })
const root = document.getElementById('app')
const state = { doc: null, w: null, scene: 'overview', mode: 'change', sent: {} }

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** The inline Markdown of the format: bold, italic, code, links; paragraphs. */
const prose = (t) => esc(t).split(/\\n\\s*\\n/).map((p) => '<p>' + p
  .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
  .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\\*([^*]+)\\*/g, '$1<em>$2</em>')
  .replace(/\\[([^\\]]+)\\]\\((https?:[^)]+)\\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>') + '</p>').join('')
const theme = () => app.getHostContext()?.theme === 'dark' ? 'dark' : 'light'

function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }

function render() {
  const { doc, w } = state
  if (!doc || !w) { root.innerHTML = '<p class="note">No walkthrough is open.</p>'; return }
  const design = w.kind === 'design'
  const marked = w.kind === 'change' || (design && w.source?.base)
  const scene = w.scenes.find((s) => s.id === state.scene)
  const kind = w.kind === 'tour' ? 'Tour' : design ? (w.source?.base ? 'Design' : 'Design of a new system') : 'Change'
  root.innerHTML = ''
  root.append(el('<header><p class="kind">' + kind + '</p><h1>' + esc(w.title) + '</h1><p class="summary">' + esc(w.summary) + '</p></header>'))

  const nav = el('<div class="row"></div>')
  const pick = (id, label) => { const b = el('<button type="button"></button>'); b.textContent = label; b.setAttribute('aria-pressed', String(state.scene === id)); b.onclick = () => { state.scene = id; render() }; nav.append(b) }
  if (w.overview) pick('overview', 'Overview')
  w.scenes.forEach((s, i) => s.view && pick(s.id, String(i + 1)))
  if (marked) {
    nav.append(el('<span class="spacer"></span>'))
    for (const [m, label] of [['before', 'Before'], ['change', 'Change'], ['after', 'After']]) {
      const b = el('<button type="button"></button>'); b.textContent = label; b.setAttribute('aria-pressed', String(state.mode === m)); b.onclick = () => { state.mode = m; render() }; nav.append(b)
    }
  }
  root.append(nav)

  const stage = el('<div class="stage"></div>')
  const d = document.createElement('poney-diagram')
  d.setAttribute('walkthrough', w.id)
  d.setAttribute('scene', state.scene)
  d.setAttribute('mode', marked ? state.mode : 'after')
  d.setAttribute('theme', theme())
  d.setAttribute('fill', '')
  d.document = doc
  stage.append(d)
  root.append(stage)

  if (!scene) {
    root.append(el('<section><h3>The story</h3>' + prose(w.story.text) + '</section>'))
    if (w.verdict?.facts?.length) root.append(el('<dl class="facts">' + w.verdict.facts.map((f) => '<div><dt>' + esc(f.label) + '</dt><dd>' + esc(f.value) + '</dd></div>').join('') + '</dl>'))
    if (design && w.options?.length) root.append(el('<section><h3>Options considered</h3>' + w.options.map((o) => '<div class="card"><strong>' + esc(o.title) + '</strong>' + prose(o.text) + '</div>').join('') + '</section>'))
  } else {
    const i = w.scenes.indexOf(scene)
    const box = el('<section><h3>' + (i + 1) + ' of ' + w.scenes.length + '</h3><h2>' + esc(scene.title) + '</h2>' + prose(scene.text) + '</section>')
    if (scene.callouts.length) box.append(el('<ol class="callouts">' + scene.callouts.map((c) => '<li>' + esc(c.text) + '</li>').join('') + '</ol>'))
    if (scene.proof.length) box.append(el('<div><h3>' + (design ? 'Tests to write' : 'Proof') + '</h3><ul>' + scene.proof.map((p) => '<li>' + esc(p.text) + '</li>').join('') + '</ul></div>'))
    for (const q of [scene.question, ...scene.questions].filter(Boolean)) box.append(question(scene, q, design))
    box.append(question(scene, null, design))
    root.append(box)
  }
}

/** A question, or with none, a request for a change. The answer goes into the conversation. */
function question(scene, q, design) {
  const key = scene.id + '|' + (q ?? '')
  const box = el('<div class="question"></div>')
  box.append(el('<p><strong>' + esc(q ?? 'Ask for a change to this scene') + '</strong></p>'))
  const text = el('<textarea rows="2"></textarea>')
  text.placeholder = q ? (design ? 'Your decision' : 'Your answer') : 'What should change?'
  const send = el('<button type="button" class="primary">Send</button>')
  const sent = el('<span class="sent"></span>')
  if (state.sent[key]) sent.textContent = 'Sent to the agent.'
  send.onclick = async () => {
    const answer = text.value.trim()
    if (!answer) return
    send.disabled = true
    const about = 'In "' + state.w.title + '", scene "' + scene.title + '" (' + scene.id + '):'
    const body = q ? about + '\\n' + q + '\\n' + answer : about + '\\n' + answer
    try {
      await app.sendMessage({ role: 'user', content: [{ type: 'text', text: body }] })
      state.sent[key] = true
      text.value = ''
      sent.textContent = 'Sent to the agent.'
    } catch (e) {
      sent.textContent = 'Not sent: ' + (e?.message ?? e)
    } finally {
      send.disabled = false
    }
  }
  box.append(text, el('<div class="row"></div>'))
  box.lastChild.append(send, sent)
  return box
}

async function load() {
  const r = await app.callServerTool({ name: 'poney_view', arguments: {} })
  const doc = r.structuredContent?.document
  if (!doc) return
  const first = state.doc === null || state.doc.project.id !== doc.project.id
  state.doc = doc
  state.w = doc.walkthroughs[0] ?? null
  if (first || !state.w?.scenes.some((s) => s.id === state.scene)) state.scene = state.w?.overview ? 'overview' : state.w?.scenes[0]?.id
  state.mode = 'change'
  render()
}

app.ontoolresult = () => { load().catch((e) => { root.innerHTML = '<p class="note">' + esc(e?.message ?? e) + '</p>' }) }
app.onhostcontextchanged = () => { applyDocumentTheme(theme()); document.documentElement.classList.toggle('dark', theme() === 'dark'); render() }
await app.connect()
applyDocumentTheme(theme())
document.documentElement.classList.toggle('dark', theme() === 'dark')
`
