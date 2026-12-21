import { useEffect, useMemo, useState } from 'react'
import { History, Pencil, RotateCcw, GitCompareArrows } from 'lucide-react'
import { compareModels, marksOf, parseRef, validateDocument, type PoneyDocument, type View, type Walkthrough } from '@hattoriai/poney-core'
import type { Mode } from '@hattoriai/poney-react'
import { useDoc, useIndex, useStudio } from '@/features/store'
import { listVersions, nameVersion, readVersion, restoreVersion } from '@/features/agent'
import { knownExtensions } from '@/features/extensions'
import { SceneView } from '@/story/Stage'
import { StudioRender } from '@/story/StudioRender'
import { Legend, ModeSwitch } from '@/story/WalkthroughPage'
import { Modal } from './Modal'

type Version = Awaited<ReturnType<typeof listVersions>>['versions'][number]

const AUTHOR: Record<Version['author'], string> = { person: 'You', agent: 'Agent', file: 'Changed outside' }
const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * The versions Poney kept of the open document, newest first, as Lightroom's
 * history: name a step to come back to it, compare a version with the
 * document now, or make a version the document again.
 */
export function VersionsDialog() {
  const open = useStudio((s) => s.versionsOpen)
  const file = useStudio((s) => s.liveFile)
  const [versions, setVersions] = useState<Version[]>([])
  const [naming, setNaming] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [compared, setCompared] = useState<{ version: Version; document: PoneyDocument } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const close = () => {
    setError(null)
    setNaming(null)
    setCompared(null)
    useStudio.getState().setVersionsOpen(false)
  }
  const fail = (e: unknown) => setError(e instanceof Error ? e.message.split('\n')[0] : String(e))
  useEffect(() => {
    if (!open) return
    listVersions()
      .then((r) => setVersions(r.versions))
      .catch(fail)
  }, [open, file])

  const compare = async (v: Version) => {
    setError(null)
    try {
      const { document } = await readVersion(v.number)
      const result = validateDocument(document, { extensions: knownExtensions() })
      if (!result.ok || !result.document) throw new Error(`Version ${v.number} is not a valid document.`)
      setCompared({ version: v, document: result.document })
    } catch (e) {
      fail(e)
    }
  }
  const saveName = async (number: number) => {
    try {
      setVersions((await nameVersion(number, name)).versions)
      setNaming(null)
    } catch (e) {
      fail(e)
    }
  }
  const restore = async (v: Version) => {
    try {
      setVersions((await restoreVersion(v.number)).versions)
      setCompared(null)
    } catch (e) {
      fail(e)
    }
  }

  const newest = [...versions].reverse()
  return (
    <Modal open={open} onOpenChange={(o) => !o && close()} title="Versions" description={compared ? `Version ${compared.version.number}${compared.version.name ? `, “${compared.version.name}”` : ''}, against the document now.` : 'Poney keeps each step of this document. Name a step to come back to it.'} width={compared ? 1100 : 560}>
      {compared ? (
        <Comparison before={compared.document} onBack={() => setCompared(null)} onRestore={() => void restore(compared.version)} />
      ) : (
        <div className="max-h-[60vh] space-y-1 overflow-y-auto px-3 py-3">
          {newest.length === 0 && <p className="px-3 py-2 text-[13.5px] text-ink-3">No versions yet. Each save keeps one.</p>}
          {newest.map((v, i) => (
            <div key={v.number} className="group flex items-start gap-2.5 rounded-lg px-3 py-2 hover:bg-sunken">
              <History size={15} className="mt-0.5 shrink-0 text-ink-3" />
              <div className="min-w-0 flex-1">
                {naming === v.number ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveName(v.number)
                    }}
                  >
                    <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Name of the version" placeholder="Such as Tables, first cut" className="h-7 min-w-0 flex-1 rounded-md border border-rule bg-paper px-2 text-[13px] outline-none focus:border-rule-strong" />
                    <button type="submit" className="h-7 rounded-md bg-ink px-2.5 text-[12.5px] font-semibold text-paper">
                      Save
                    </button>
                  </form>
                ) : (
                  <span className="block truncate text-[13.5px] font-medium">
                    {v.name ? `${v.name}` : `Version ${v.number}`}
                    {i === 0 && <span className="ml-2 text-[12px] font-normal text-ink-3">now</span>}
                  </span>
                )}
                <span className="block text-[12px] text-ink-3">
                  {v.name ? `Version ${v.number} · ` : ''}
                  {AUTHOR[v.author]} · {when(v.at)}
                </span>
              </div>
              {naming !== v.number && (
                <div className="flex shrink-0 items-center gap-1 opacity-70 group-hover:opacity-100">
                  <button type="button" title={v.name ? 'Rename' : 'Name this version'} aria-label={v.name ? 'Rename' : 'Name this version'} onClick={() => (setNaming(v.number), setName(v.name ?? ''))} className="rounded-md p-1.5 text-ink-3 hover:bg-raised hover:text-ink">
                    <Pencil size={14} />
                  </button>
                  {i > 0 && (
                    <>
                      <button type="button" title="Compare with now" aria-label="Compare with now" onClick={() => void compare(v)} className="rounded-md p-1.5 text-ink-3 hover:bg-raised hover:text-ink">
                        <GitCompareArrows size={14} />
                      </button>
                      <button type="button" title="Go back to this version" aria-label="Go back to this version" onClick={() => void restore(v)} className="rounded-md p-1.5 text-ink-3 hover:bg-raised hover:text-ink">
                        <RotateCcw size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="px-6 pb-4 text-[12.5px] text-removed">
          {error}
        </p>
      )}
    </Modal>
  )
}

/** A version against the document now, on any view: what is new, changed and removed. */
function Comparison({ before, onBack, onRestore }: { before: PoneyDocument; onBack(): void; onRestore(): void }) {
  const doc = useDoc()
  const idx = useIndex()
  // The comparison, as a change walkthrough holds it: the version is the model before, so every view draws it in each mode.
  const walkthrough = useMemo(
    () => ({ id: 'versions', kind: 'change', title: 'Versions', summary: '', story: { text: '' }, marks: [], before: before.model, options: [], scenes: [] }) as unknown as Walkthrough,
    [before],
  )
  const marks = useMemo(() => marksOf(doc, walkthrough), [doc, walkthrough])
  const changes = useMemo(() => ({ marks: compareModels(before.model, doc.model) }), [before, doc])
  // First the views that show a change.
  const views = useMemo(() => {
    const shows = (v: View) =>
      changes.marks.some((m) => {
        const ref = parseRef(m.ref)
        return m.state !== 'removed' && !!ref && idx.viewShows(v, ref)
      })
    return [...doc.views.filter(shows), ...doc.views.filter((v) => !shows(v))]
  }, [doc, idx, changes])
  const [viewId, setViewId] = useState(views[0]?.id)
  const view = views.find((v) => v.id === viewId) ?? views[0]
  // The picture frames what changed in this view, as a scene frames its focus.
  const focus = useMemo(
    () =>
      view
        ? changes.marks.filter((m) => {
            const ref = parseRef(m.ref)
            return m.state !== 'removed' && !!ref && idx.viewShows(view, ref)
          }).map((m) => m.ref)
        : [],
    [view, changes, idx],
  )
  const [mode, setMode] = useState<Mode>('change')
  const [hot, setHot] = useState<string | null>(null)
  return (
    <div className="flex h-[70vh] flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-rule px-5 py-3">
        <button type="button" onClick={onBack} className="text-[13px] font-semibold text-poney hover:underline">
          ← Versions
        </button>
        <select value={view?.id} onChange={(e) => setViewId(e.target.value)} aria-label="View" className="h-8 max-w-[260px] rounded-lg border border-rule bg-paper px-2 text-[13px]">
          {views.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </select>
        <span className="text-[12.5px] text-ink-3">{changes.marks.length === 0 ? 'No change.' : `${changes.marks.length} changes.`}</span>
        <span className="flex-1" />
        <Legend />
        <ModeSwitch mode={mode} onChange={setMode} />
        <button type="button" onClick={onRestore} className="h-8 rounded-lg border border-rule-strong px-3 text-[13px] font-semibold hover:bg-sunken">
          Go back to this version
        </button>
      </div>
      <div className="relative min-h-0 flex-1">{view ? (
          // The dialog is outside the page: it draws with the Studio as host too.
          <StudioRender>
            <SceneView key={view.id} view={view} walkthrough={walkthrough} marks={marks} mode={mode} focus={focus} callouts={[]} hot={hot} setHot={setHot} />
          </StudioRender>
        ) : (
          <p className="p-6 text-ink-3">This document has no views.</p>
        )}</div>
    </div>
  )
}
