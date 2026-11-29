import { useEffect, useMemo, useState } from 'react'
import { useStudio } from '@/features/store'
import { addFolder, ask, cloneRepository, lastFolder } from '@/features/agent'
import { elementChip } from '@/features/context'
import { explorePart, exploreRequest, isGitAddress } from '@/features/explore'
import { FileBrowser } from '@/components/agent/FileBrowser'
import { Modal } from './Modal'

/**
 * Explore a part: add its code to the workspace, then ask the agent to make
 * the open document deeper there. The person sees the request, can change
 * it, and sends it; nothing goes to the agent before that.
 */
export function ExploreDialog() {
  const entityId = useStudio((s) => s.explore)
  // Mounted on every screen: there is a document only once one is open.
  const doc = useStudio((s) => s.history?.present)
  const part = useMemo(() => (doc && entityId ? explorePart(doc, entityId) : undefined), [doc, entityId])
  const [source, setSource] = useState('')
  const [request, setRequest] = useState('')
  const [edited, setEdited] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!part) return
    setSource(part.url ?? '')
    setEdited(false)
    setBrowsing(false)
    setBusy(null)
    setError(null)
  }, [part?.entityId])

  // The request follows the source until the person writes in it.
  useEffect(() => {
    if (part && !edited) setRequest(exploreRequest(part, { given: source }))
  }, [part, source, edited])

  const close = () => useStudio.getState().setExplore(null)
  if (!part) return null

  const run = async () => {
    setError(null)
    try {
      const given = source.trim()
      let folder: string | undefined
      if (given) {
        setBusy(isGitAddress(given) ? 'Cloning…' : 'Adding the folder…')
        folder = isGitAddress(given) ? (await cloneRepository(given)).path : given
        await addFolder(folder)
      }
      // The folder is known now: say it in the request, unless the person changed the text.
      const text = edited ? request : exploreRequest(part, { given, folder })
      const chip = elementChip({ kind: 'entity', id: part.entityId })
      useStudio.getState().setAgentPanelOpen(true)
      await ask(text, chip ? [chip] : [])
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const adds = source.trim().length > 0
  return (
    <Modal open={!!entityId} onOpenChange={(o) => !o && close()} title={`Explore ${part.name}`} description="Add its code to the workspace, then ask the agent to show what is inside it, in the open document." width={640}>
      <form
        className="space-y-4 px-5 py-5"
        onSubmit={(e) => {
          e.preventDefault()
          void run()
        }}
      >
        <label className="block space-y-1.5">
          <span className="text-[12.5px] font-medium text-ink-2">Its code</span>
          <div className="flex gap-2">
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="A Git address or a folder on this computer"
              className="h-9 min-w-0 flex-1 rounded-lg border border-rule bg-paper px-3 font-mono text-[12.5px] outline-none focus:border-rule-strong"
            />
            <button type="button" onClick={() => setBrowsing((b) => !b)} className="h-9 shrink-0 rounded-lg border border-rule px-3 text-[13px] font-medium hover:bg-sunken">
              {browsing ? 'Close' : 'Choose a folder…'}
            </button>
          </div>
          <span className="block text-[12px] text-ink-3">{part.repository ? `The document says it is in the repository "${part.repository}".` : 'Leave it empty when its code is in the workspace already.'} Poney clones a Git address into ~/.poney/workspaces and only reads it.</span>
        </label>
        {browsing && (
          <FileBrowser
            start={lastFolder()}
            onPickFolder={(p) => {
              setSource(p)
              setBrowsing(false)
            }}
          />
        )}
        <label className="block space-y-1.5">
          <span className="text-[12.5px] font-medium text-ink-2">The request to the agent</span>
          <textarea
            value={request}
            onChange={(e) => {
              setRequest(e.target.value)
              setEdited(true)
            }}
            rows={9}
            className="w-full resize-y rounded-lg border border-rule bg-paper px-3 py-2 text-[12.5px] leading-relaxed outline-none focus:border-rule-strong"
          />
        </label>
        {error && (
          <p role="alert" className="text-[12.5px] text-removed">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          {busy && <span className="mr-auto text-[12.5px] text-ink-3">{busy}</span>}
          <button type="button" onClick={close} className="h-8 rounded-lg border border-rule px-3 text-[13px] font-medium hover:bg-sunken">
            Cancel
          </button>
          <button type="submit" disabled={!!busy || !request.trim()} className="h-8 rounded-lg bg-ink px-3 text-[13px] font-semibold text-paper hover:opacity-90 disabled:opacity-35">
            {adds ? 'Add and ask the agent' : 'Ask the agent'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
