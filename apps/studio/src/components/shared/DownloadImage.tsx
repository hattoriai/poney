import { useEffect, useRef, useState } from 'react'
import { ImageDown, Loader2 } from 'lucide-react'
import { downloadImage, type ImageTarget } from '@/features/agent'
import { useStudio } from '@/features/store'
import { Hint, ToolbarButton } from './Toolbar'

/**
 * Downloads the diagram as a PNG or an SVG, as `poney render` draws it.
 * `toolbar`: in the canvas toolbar, with its menu above; else a small button
 * in a figure's caption, with its menu below.
 */
export function DownloadImage({ target, toolbar = false }: { target: ImageTarget; toolbar?: boolean }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  const download = async (format: 'png' | 'svg') => {
    setOpen(false)
    setBusy(true)
    try {
      await downloadImage(target, format)
    } catch (e) {
      useStudio.getState().notify(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const icon = busy ? <Loader2 size={15} className="animate-spin" /> : <ImageDown size={15} />
  const label = 'Download as an image'
  const item = 'flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13px] hover:bg-sunken'
  return (
    <div className="relative" ref={box}>
      {toolbar ? (
        <ToolbarButton label={label} onClick={() => setOpen(!open)} active={open} disabled={busy}>
          {icon}
        </ToolbarButton>
      ) : (
        <Hint label={label} side="bottom">
          <button type="button" aria-label={label} aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)} className="rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink disabled:opacity-50">
            {icon}
          </button>
        </Hint>
      )}
      {open && (
        <div role="menu" className={`fade-in absolute right-0 z-50 w-36 rounded-xl border border-rule bg-raised p-1 shadow-float ${toolbar ? 'bottom-10' : 'top-9'}`}>
          <button role="menuitem" type="button" className={item} onClick={() => void download('png')}>
            PNG
          </button>
          <button role="menuitem" type="button" className={item} onClick={() => void download('svg')}>
            SVG
          </button>
        </div>
      )}
    </div>
  )
}
