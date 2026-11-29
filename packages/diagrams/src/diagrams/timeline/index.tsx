/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { ViewOf } from '@hattoriai/poney-core'
import { TIMELINE, type TimelineScene } from '@hattoriai/poney-layout'
import { LUCIDE } from '../../icons'
import { useEditText, useRenderBind, useRenderIndex, useRenderSubject, type BindProps } from '../../render'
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
            ) : (
              <rect x={x} y={y} width={w} height={h} rx={5} fill={fill} stroke={stroke} strokeWidth={lit ? 1.8 : 1.2} />
            )}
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
      {axis.text && (
        <text x={axis.x + axis.w} y={axis.y + 20} textAnchor="end" fontSize={11.5} fill="var(--poney-ink-3)" {...editable(view.axis !== undefined ? { view: view.id, path: ['axis'] } : { behavior: scene.timelineId, path: ['unit'] })}>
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
  howToRead: 'Each bar is one piece of work along the axis. A bar indented under another is part of it. A diamond marks a milestone.',
  Renderer,
}
