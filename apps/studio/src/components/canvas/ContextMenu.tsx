import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Compass, Copy, FileCode2, FolderGit2, Lightbulb, MessageCircle, Pencil, Plug, ZoomIn } from 'lucide-react'
import { indexOf, refKey } from '@hattoriai/poney-core'
import { agentReady, useStudio, type ContextMenu as Menu } from '@/features/store'
import { askAbout, codeChip, diagramChip, elementChip, textChip } from '@/features/context'
import { ask } from '@/features/agent'
import { startRename, canRename } from '@/features/rename'
import { openView, revealRef } from '@/features/navigation'

interface Item {
  label: string
  icon: ReactNode
  run(): void
  hint?: string
  /** Shown, greyed, and not chosen (an agent item while no agent is connected). */
  disabled?: boolean
}

/**
 * The right-click menu. On an element: talk to the agent about it, rename it,
 * explore it, copy its reference. On selected text: ask about the text. On a
 * diagram's empty space: ask about the diagram. Agent items show only while
 * Poney on this computer is linked.
 */
export function ContextMenu() {
  const menu = useStudio((s) => s.contextMenu)
  const close = () => useStudio.getState().openContextMenu(null)
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ x: 0, y: 0 })
  const [active, setActive] = useState(0)

  const items = menu ? itemsFor(menu) : []

  // Kept inside the window, next to the pointer.
  useLayoutEffect(() => {
    if (!menu || !box.current) return
    const r = box.current.getBoundingClientRect()
    setAt({ x: Math.min(menu.x, window.innerWidth - r.width - 8), y: Math.min(menu.y, window.innerHeight - r.height - 8) })
    // The first item that can be chosen (agent items are greyed while no agent is connected).
    setActive(Math.max(0, items.findIndex((i) => i.label !== '-' && !i.disabled)))
    box.current.focus()
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close()
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [menu])

  if (!menu || !items.length) return null
  const choose = (i: number) => {
    const item = items[i]
    if (!item || item.label === '-' || item.disabled) return
    close()
    item.run()
  }
  const move = (d: number) => {
    let i = active
    do i = (i + d + items.length) % items.length
    while (items[i].label === '-' || items[i].disabled)
    setActive(i)
  }
  return (
    <div
      ref={box}
      role="menu"
      tabIndex={-1}
      aria-label="Actions"
      className="fade-in fixed z-50 min-w-[230px] rounded-xl border border-rule bg-raised p-1 shadow-float outline-none"
      style={{ left: at.x, top: at.y }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
        else if (e.key === 'ArrowDown') move(1)
        else if (e.key === 'ArrowUp') move(-1)
        else if (e.key === 'Enter') choose(active)
        else return
        e.preventDefault()
      }}
    >
      {items.map((item, i) =>
        item.label === '-' ? (
          <div key={i} className="my-1 h-px bg-rule" role="separator" />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            aria-disabled={item.disabled || undefined}
            onMouseEnter={() => !item.disabled && setActive(i)}
            onClick={() => choose(i)}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] ${item.disabled ? 'cursor-default text-ink-4' : i === active ? 'bg-sunken' : ''}`}
          >
            <span className={`shrink-0 ${item.disabled ? 'text-ink-4' : 'text-ink-3'}`}>{item.icon}</span>
            <span className="flex-1">{item.label}</span>
            {item.hint && <kbd className="font-sans text-[11.5px] text-ink-4">{item.hint}</kbd>}
          </button>
        ),
      )}
    </div>
  )
}

const SEPARATOR: Item = { label: '-', icon: null, run: () => {} }

/**
 * The agent's items: as they are while an agent can take a question; else
 * greyed (so the person sees what an agent would do here), then a way to
 * connect one.
 */
function forAgent(live: boolean, items: Item[]): Item[] {
  if (live) return [...items, SEPARATOR]
  return [
    ...items.map((i) => ({ ...i, disabled: true, hint: 'No agent' })),
    { label: 'Connect an agent…', icon: <Plug size={14} />, run: () => useStudio.getState().setConnectOpen(true) },
    SEPARATOR,
  ]
}

function itemsFor(menu: Menu): Item[] {
  // Agent items need Poney on this computer; without it, they are left out.
  const reachable = useStudio.getState().live.state === 'on'
  const live = agentReady(useStudio.getState())
  /** Asks at once, with the chip, and shows the panel with the answer coming in. */
  const askNow = (text: string, chip: ReturnType<typeof elementChip>) => {
    if (!chip) return
    useStudio.getState().setAgentPanelOpen(true)
    void ask(text, [chip])
  }
  if (menu.on === 'element') {
    const chip = elementChip(menu.ref)
    const kind = chip?.kind ?? 'element'
    const ref = menu.ref
    const entity = ref.kind === 'entity' ? ref.id : undefined
    const agent: Item[] = reachable
      ? forAgent(live, [
          { label: 'Ask the agent about this', icon: <MessageCircle size={14} />, run: () => askAbout(chip) },
          { label: 'Explain this', icon: <Lightbulb size={14} />, run: () => askNow(`Explain this ${kind}: what it does, why it is here, and where its code is.`, chip) },
          { label: 'Show its code in a scene', icon: <FileCode2 size={14} />, run: () => askNow(`Add a scene to the open document that shows the code of this ${kind}, with short excerpts and notes, and open it.`, chip) },
          ...(entity ? [{ label: 'Explore this part…', icon: <FolderGit2 size={14} />, run: () => useStudio.getState().setExplore(entity) }] : []),
        ])
      : []
    // The views of a part's inside (their scope), as an editor goes to a definition.
    const state = useStudio.getState()
    const inside = entity ? indexOf(state.history.present).viewsInside(entity).filter((v) => v.id !== state.viewId) : []
    const open: Item[] = inside.slice(0, 4).map((v) => ({ label: inside.length === 1 ? 'Open inside' : `Open inside: ${v.title}`, icon: <ZoomIn size={14} />, hint: inside.length === 1 ? v.title : undefined, run: () => openView(v.id) }))
    return [
      ...open,
      ...(open.length ? [SEPARATOR] : []),
      ...agent,
      ...(canRename(menu.ref)
        ? [
            {
              label: 'Rename',
              icon: <Pencil size={14} />,
              hint: 'F2',
              run: () => {
                const el = document.elementFromPoint(menu.x, menu.y)?.closest('[data-ref]') ?? document.querySelector(`[data-ref="${CSS.escape(refKey(menu.ref))}"]`)
                if (el) startRename(menu.ref, el)
              },
            },
          ]
        : []),
      { label: 'Explore in the whole system', icon: <Compass size={14} />, run: () => revealRef(menu.ref) },
      { label: 'Copy reference', icon: <Copy size={14} />, hint: refKey(menu.ref), run: () => void navigator.clipboard?.writeText(refKey(menu.ref)) },
    ]
  }
  if (menu.on === 'code') {
    const chip = codeChip(menu.path, menu.line, menu.text)
    const where = `${menu.path}:${menu.line}`
    return [
      ...(reachable
        ? forAgent(live, [
            { label: menu.note ? 'Ask the agent about this note' : 'Ask the agent about this line', icon: <MessageCircle size={14} />, run: () => askAbout(menu.note ? { ...chip, quote: `${chip.quote}\nNote: ${menu.note}` } : chip) },
            { label: 'Explain this line', icon: <Lightbulb size={14} />, run: () => askNow('Explain this line of code: what it does and why it is here.', chip) },
          ])
        : []),
      ...(menu.note ? [{ label: 'Copy note', icon: <Copy size={14} />, run: () => void navigator.clipboard?.writeText(menu.note!) }] : []),
      { label: 'Copy line', icon: <Copy size={14} />, run: () => void navigator.clipboard?.writeText(menu.text.trim()) },
      { label: 'Copy location', icon: <Copy size={14} />, hint: where.split('/').pop(), run: () => void navigator.clipboard?.writeText(where) },
    ]
  }
  if (menu.on === 'text')
    return [
      ...(reachable ? forAgent(live, [{ label: 'Ask the agent about this text', icon: <MessageCircle size={14} />, run: () => askAbout(textChip(menu.text)) }]) : []),
      { label: 'Copy', icon: <Copy size={14} />, run: () => void navigator.clipboard?.writeText(menu.text) },
    ]
  const chip = diagramChip(menu.viewId)
  return reachable
    ? forAgent(live, [
        { label: 'Ask the agent about this diagram', icon: <MessageCircle size={14} />, run: () => askAbout(chip) },
        { label: 'Explain this diagram', icon: <Lightbulb size={14} />, run: () => askNow('Explain what this diagram shows, in a few sentences, and what to look at first.', chip) },
      ]).filter((i) => i !== SEPARATOR)
    : []
}
