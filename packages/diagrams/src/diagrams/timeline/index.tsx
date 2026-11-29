/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { ViewOf } from '@hattoriai/poney-core'
import { TIMELINE, type TimelineScene } from '@hattoriai/poney-layout'
import { LUCIDE } from '../../icons'
import { useEditText, useOpenScene, useRenderBind, useRenderIndex, useRenderSubject, type BindProps } from '../../render'
import { toneColor, toneWash } from '../../tone'
import type { DiagramModule } from '../types'

type View = ViewOf<'timeline'>

/** Tones for bars that name no entity: by source when items have one, else by depth. */
const TONES = ['lapis', 'ochre', 'malachite', 'umber', 'tyrian', 'verdigris']

function Renderer({ scene, view }: { scene: TimelineScene; view: View }) {
  const idx = useRenderIndex()
  const bind = useRenderBind()
  const { subject } = useRenderSubject()
  const editable = useEditText()
  const openScene = useOpenScene()
  const b = idx.behaviors.get(scene.timelineId)
  const itemAt = (id: string, field: string) => {
    const i = b?.kind === 'timeline' ? b.items.findIndex((t) => t.id === id) : -1
    return editable(i >= 0 ? { behavior: scene.timelineId, path: ['items', i, field] } : undefined)
  }
  const sources = [...new Set(scene.rows.map((r) => r.source).filter((s): s is string => !!s))]
  const toneOf = (r: TimelineScene['rows'][number]): string | undefined => {
    const own = idx.overrideOf(r.itemId, view.id).tone
    if (own) return own
    if (r.entity && idx.entities.has(r.entity)) return idx.style(r.entity, view.id).tone
    if (sources.length) return r.source ? TONES[sources.indexOf(r.source) % TONES.length] : undefined
    return r.depth ? TONES[(r.depth - 1) % TONES.length] : undefined
  }
  const { axis } = scene
  return (
    <g>
      {scene.rows.map((r) => {
        const tone = toneOf(r)
        const lit = subject?.kind === 'entity' && subject.id === r.entity
        const stroke = lit ? 'var(--poney-accent)' : tone ? toneColor(tone) : 'var(--poney-story-line)'
        const fill = tone ? toneWash(tone, 14) : 'var(--poney-paper-raised)'
        const props: BindProps = r.entity && idx.entities.has(r.entity) ? bind({ kind: 'entity', id: r.entity }, r.label) : { 'aria-label': r.label }
        const { x, y, w, h } = r.bar
        return (
          <g key={r.itemId} {...props} className={`poney-el ${props.className ?? ''}`}>
            <text x={scene.labelX + r.depth * TIMELINE.indent} y={r.y + 4.5} fontSize={TIMELINE.label} fontWeight={600} fill="var(--poney-ink)" {...itemAt(r.itemId, 'label')}>
              {r.label}
            </text>
            {r.source && scene.sourceX !== undefined && (
              <text x={scene.sourceX} y={r.y + 4} fontSize={TIMELINE.source} fontFamily="var(--poney-font-mono)" letterSpacing={0.6} fill="var(--poney-ink-3)">
                {r.source.toUpperCase()}
              </text>
            )}
            {r.milestone ? (
              <path d={`M ${x + w / 2} ${y} L ${x + w} ${y + h / 2} L ${x + w / 2} ${y + h} L ${x} ${y + h / 2} Z`} fill={tone ? toneColor(tone) : 'var(--poney-accent)'} />
            ) : r.ongoing ? (
              // Not ended: no right edge, and the bar fades out at the end of the axis.
              <g>
                <rect x={x} y={y} width={w} height={h} rx={5} fill={fill} />
                <path d={`M ${x + w - 24} ${y} H ${x + 5} Q ${x} ${y} ${x} ${y + 5} V ${y + h - 5} Q ${x} ${y + h} ${x + 5} ${y + h} H ${x + w - 24}`} fill="none" stroke={stroke} strokeWidth={lit ? 1.8 : 1.2} />
                <path d={`M ${x + w - 20} ${y} H ${x + w - 14} M ${x + w - 10} ${y} H ${x + w - 6} M ${x + w - 20} ${y + h} H ${x + w - 14} M ${x + w - 10} ${y + h} H ${x + w - 6}`} stroke={stroke} strokeWidth={1.2} />
              </g>
            ) : (
              <rect x={x} y={y} width={w} height={h} rx={5} fill={fill} stroke={stroke} strokeWidth={lit ? 1.8 : 1.2} />
            )}
            {r.events.map((ev) => {
              const color = ev.state ? `var(--poney-${ev.state})` : 'var(--poney-ink-2)'
              const link = ev.walkthrough && openScene ? () => openScene(ev.walkthrough!, ev.scene) : undefined
              const said = [ev.text, ev.state && { new: 'new', changed: 'changed', removed: 'removed' }[ev.state]].filter(Boolean).join(', ')
              return (
                <g
                  key={ev.index}
                  {...(link
                    ? {
                        role: 'link',
                        tabIndex: 0,
                        cursor: 'pointer',
                        onClick: (e: { stopPropagation(): void }) => {
                          e.stopPropagation()
                          link()
                        },
                        onKeyDown: (e: { key: string; preventDefault(): void; stopPropagation(): void }) => {
                          if (e.key !== 'Enter') return
                          e.preventDefault()
                          e.stopPropagation()
                          link()
                        },
                      }
                    : {})}
                  aria-label={said || undefined}
                >
                  {said && <title>{link ? `${said}. Open the walkthrough.` : said}</title>}
                  <circle cx={ev.x} cy={ev.y} r={5.5} fill={ev.state === 'removed' ? 'var(--poney-paper-raised)' : color} stroke={ev.state === 'removed' ? color : 'var(--poney-paper-raised)'} strokeWidth={ev.state === 'removed' ? 1.8 : 1.5} />
                  {ev.label && (
                    <text x={ev.label.x} y={ev.y + 4} fontSize={TIMELINE.event} fontWeight={600} fill={color} stroke="var(--poney-paper-raised)" strokeWidth={4} paintOrder="stroke" textDecoration={link ? 'underline' : undefined}>
                      {ev.label.text}
                    </text>
                  )}
                </g>
              )
            })}
            {r.note && (
              <g>
                <path d={`M ${r.note.x} ${r.note.y - 5} L ${r.note.x + 5} ${r.note.y} L ${r.note.x} ${r.note.y + 5} L ${r.note.x - 5} ${r.note.y} Z`} fill="var(--poney-accent)" />
                <text x={r.note.x + 12} y={r.note.y + 4} fontSize={12} fontWeight={500} fill="var(--poney-accent)" {...itemAt(r.itemId, 'milestone')}>
                  {r.note.text}
                </text>
              </g>
            )}
          </g>
        )
      })}
      <line x1={axis.x} y1={axis.y} x2={axis.x + axis.w - 6} y2={axis.y} stroke="var(--poney-ink-2)" strokeWidth={1.2} />
      <polygon points={`${axis.x + axis.w},${axis.y} ${axis.x + axis.w - 9},${axis.y - 4} ${axis.x + axis.w - 9},${axis.y + 4}`} fill="var(--poney-ink-2)" />
      {axis.ticks.map((tk, i) => (
        <g key={`tick-${i}`}>
          <line x1={tk.x} x2={tk.x} y1={axis.y - 4} y2={axis.y + 4} stroke="var(--poney-ink-3)" strokeWidth={1} />
          {tk.label && (
            <text x={tk.x} y={axis.y + 18} textAnchor="middle" fontSize={TIMELINE.tick} fontFamily="var(--poney-font-mono)" fill="var(--poney-ink-3)">
              {tk.label}
            </text>
          )}
        </g>
      ))}
      {axis.text && (
        <text x={axis.x + axis.w} y={axis.y + (axis.ticks.length ? 40 : 20)} textAnchor="end" fontSize={11.5} fill="var(--poney-ink-3)" {...editable(view.axis !== undefined ? { view: view.id, path: ['axis'] } : { behavior: scene.timelineId, path: ['unit'] })}>
          {axis.text}
        </text>
      )}
    </g>
  )
}

export const timeline: DiagramModule<View, TimelineScene> = {
  key: 'timeline',
  label: 'Timeline',
  icon: LUCIDE.ganttChart,
  howToRead: 'Each bar is one piece of work along the axis. A bar indented under another is part of it. A diamond marks a milestone; a dot marks a moment on its row, coloured when it added, changed or removed something. A bar that fades out has not ended.',
  Renderer,
}
