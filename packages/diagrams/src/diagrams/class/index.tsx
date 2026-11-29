/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import { useMemo } from '../../runtime'
import { LUCIDE } from '../../icons'
import type { ViewOf } from '@hattoriai/poney-core'
import { CLASS, pointAlong, trimStart, type ClassScene, type ClassSceneBox, type ClassSceneLine, type Point } from '@hattoriai/poney-layout'
import { ArrowHead, EdgeLine, type Head } from '../shared/Edge'
import { Rings } from '../shared/EntityNode'
import { Glyph } from '../shared/icons'
import { toneColor, toneWash } from '../shared/tone'
import type { DiagramModule } from '../types'
import { useRenderBind, useRenderIndex, useRenderSubject } from '../../render'
import { CalloutBadge, lookClass, StateTag, useLook, useStory, type Look } from '../../context'

type View = ViewOf<'class'>

/** How each kind of line looks in a class diagram (UML). */
function lineLook(kind: string): { dash?: string; head: Head; diamond?: 'hollow' | 'filled' } {
  switch (kind) {
    case 'extends':
      return { head: 'triangle' }
    case 'implements':
      return { head: 'triangle', dash: '6 4' }
    case 'depends-on':
      return { head: 'open-arrow', dash: '6 4' }
    case 'aggregation':
      return { head: 'none', diamond: 'hollow' }
    case 'composition':
      return { head: 'none', diamond: 'filled' }
    default:
      return { head: 'open-arrow' }
  }
}

/** The diamond at the whole's end of an aggregation or a composition. */
function Diamond({ at, toward, filled, color }: { at: Point; toward: Point; filled: boolean; color: string }) {
  const a = Math.atan2(toward.y - at.y, toward.x - at.x)
  const c = Math.cos(a)
  const s = Math.sin(a)
  const p = (dx: number, dy: number) => `${at.x + dx * c - dy * s},${at.y + dx * s + dy * c}`
  return <polygon points={`${p(0, 0)} ${p(9, -5.5)} ${p(18, 0)} ${p(9, 5.5)}`} fill={filled ? color : 'var(--poney-paper-raised)'} stroke={color} strokeWidth={1.3} strokeLinejoin="round" />
}

/** What the reader points at in the explorer: it and its neighbours stay bright. */
function useNeighbours(scene: ClassScene) {
  const { subject } = useRenderSubject()
  return useMemo(() => {
    if (!subject) return null
    const boxes = new Set<string>()
    const lines = new Set<string>()
    if (subject.kind === 'entity' && scene.classes.some((c) => c.entityId === subject.id)) {
      boxes.add(subject.id)
      for (const l of scene.lines)
        if (l.source === subject.id || l.target === subject.id) {
          lines.add(l.id)
          boxes.add(l.source)
          boxes.add(l.target)
        }
    } else if (subject.kind === 'relationship') {
      const l = scene.lines.find((x) => x.id === subject.id)
      if (!l) return null
      lines.add(l.id)
      boxes.add(l.source)
      boxes.add(l.target)
    } else return null
    return { boxes, lines }
  }, [subject, scene])
}

/** A callout on a line sits beside its label, on the side away from the line. */
function calloutX(l: ClassSceneLine): number {
  const label = l.label!
  const lineX = pointAlong(l.points, 0.5).x
  return label.x + label.w / 2 < lineX ? label.x - 16 : label.x + label.w + 16
}

const colorOf = (look: Look, base: string) => (look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : base)

function useHot(key: string, ref: Parameters<ReturnType<typeof useRenderBind>>[0], label: string) {
  const bind = useRenderBind()
  const { setHot } = useStory()
  const props = bind(ref, label)
  return {
    ...props,
    onMouseEnter: () => {
      props.onMouseEnter?.()
      setHot(key)
    },
    onMouseLeave: () => {
      props.onMouseLeave?.()
      setHot(null)
    },
  }
}

function Line({ l, dim }: { l: ClassSceneLine; dim: boolean }) {
  const idx = useRenderIndex()
  const { selection } = useRenderSubject()
  const key = `relationship:${l.id}`
  const look = useLook(key)
  const story = useStory()
  const selected = selection?.kind === 'relationship' && selection.id === l.id
  const name = (id: string) => idx.entities.get(id)?.name ?? id
  const props = useHot(key, { kind: 'relationship', id: l.id }, `${name(l.source)} ${l.kind.replace('-', ' ')} ${name(l.target)}`)
  const style = lineLook(l.kind)
  const color = selected ? 'var(--poney-accent)' : colorOf(look, look.focused && story.focus ? 'var(--poney-ink-2)' : 'var(--poney-ink-3)')
  const strong = !!look.state || look.hot || selected
  const pts = style.diamond ? trimStart(l.points, 18) : l.points
  const mid = l.label ? { x: l.label.x + l.label.w / 2, y: l.label.y + l.label.h / 2 } : pointAlong(l.points, 0.5)
  return (
    <g {...props} className={`poney-el ${lookClass(look)} ${dim ? 'poney-dim' : ''}`}>
      <EdgeLine points={pts} style={{ color, width: strong ? 1.9 : 1.3, head: style.head, dash: look.state === 'removed' ? '3 4' : style.dash }} />
      {style.diamond && <Diamond at={l.points[0]} toward={l.points[1]} filled={style.diamond === 'filled'} color={color} />}
      {l.label && (
        <g transform={`translate(${l.label.x} ${l.label.y})`} pointerEvents="none">
          <rect width={l.label.w} height={l.label.h} rx={8} fill={look.state ? `var(--poney-${look.state}-wash)` : 'var(--poney-paper-raised)'} stroke={strong ? color : 'var(--poney-rule)'} />
          <text x={l.label.w / 2} y={15} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={strong ? color : 'var(--poney-ink-2)'} textDecoration={look.state === 'removed' ? 'line-through' : undefined}>
            {l.label.text}
          </text>
        </g>
      )}
      {[l.multiplicity.source, l.multiplicity.target].map((m, i) =>
        m ? (
          <text key={i} x={m.x} y={m.y} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={color} pointerEvents="none" className="poney-numbers">
            {m.text}
          </text>
        ) : null,
      )}
      {look.callout && <CalloutBadge n={look.callout} x={l.label ? calloutX(l) : mid.x} y={mid.y} hot={look.hot} />}
    </g>
  )
}

function ClassBox({ c, dim }: { c: ClassSceneBox; dim: boolean }) {
  const idx = useRenderIndex()
  const { selection } = useRenderSubject()
  const key = `entity:${c.entityId}`
  const look = useLook(key)
  const entity = idx.entities.get(c.entityId)
  const tone = idx.style(entity ?? c.entityId).tone
  const kind = c.stereotype === '«interface»' ? 'Interface' : c.stereotype === '«enumeration»' ? 'Enumeration' : c.abstract ? 'Abstract class' : 'Class'
  const props = useHot(key, { kind: 'entity', id: c.entityId }, `${kind} ${c.name}`)
  const selected = selection?.kind === 'entity' && selection.id === c.entityId
  const stroke = look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : 'var(--poney-rule-strong)'
  const headerH = CLASS.header + (c.stereotype ? CLASS.stereotype : 0)
  const removed = look.state === 'removed'
  const members = (list: ClassSceneBox['attributes'], more: number, top: number) => {
    if (!list) return null
    const rows = [...list.map((m) => ({ ...m, more: false })), ...(more ? [{ text: `${more} more`, static: false, abstract: false, more: true }] : [])]
    return rows.map((m, i) => (
      <text
        key={i}
        x={14}
        y={top + CLASS.pad + i * CLASS.row + 14}
        fontSize={m.more ? 11.5 : 12}
                fontStyle={m.abstract ? 'italic' : undefined}
        textDecoration={removed ? 'line-through' : m.static ? 'underline' : undefined}
        fill={m.more ? 'var(--poney-ink-3)' : 'var(--poney-ink)'}
      >
        {m.text}
      </text>
    ))
  }
  return (
    <g transform={`translate(${c.x} ${c.y})`} {...props} className={`poney-el ${lookClass(look)} ${dim ? 'poney-dim' : ''}`}>
      <rect width={c.w} height={c.h} rx={8} fill={look.state ? `var(--poney-${look.state}-wash)` : 'var(--poney-paper-raised)'} stroke={stroke} strokeWidth={look.state || look.hot ? 1.8 : 1.1} strokeDasharray={removed ? '6 4' : undefined} />
      {c.attributes || c.operations ? (
        <path d={`M 0 8 Q 0 0 8 0 H ${c.w - 8} Q ${c.w} 0 ${c.w} 8 V ${headerH} H 0 Z`} fill={look.state ? 'transparent' : toneWash(tone, 9)} />
      ) : (
        <rect x={0.5} y={0.5} width={c.w - 1} height={c.h - 1} rx={7.5} fill={look.state ? 'transparent' : toneWash(tone, 9)} />
      )}
      {c.stereotype && (
        <text x={c.w / 2} y={17} textAnchor="middle" fontSize={11} fill="var(--poney-ink-3)">
          {c.stereotype}
        </text>
      )}
      <Glyph name={idx.style(entity ?? c.entityId).icon} x={12} y={headerH / 2 - 7 + (c.stereotype ? 6 : 0)} size={14} color={toneColor(tone)} />
      <text x={c.w / 2} y={headerH / 2 + 5 + (c.stereotype ? 6 : 0)} textAnchor="middle" fontSize={14} fontWeight={650} fontStyle={c.abstract ? 'italic' : undefined} fill="var(--poney-ink)" textDecoration={removed ? 'line-through' : undefined}>
        {c.name}
      </text>
      {c.attributes && <line x1={0} x2={c.w} y1={headerH} y2={headerH} stroke="var(--poney-rule)" />}
      {members(c.attributes, c.moreAttributes, headerH)}
      {c.operations && <line x1={0} x2={c.w} y1={c.operationsY} y2={c.operationsY} stroke="var(--poney-rule)" />}
      {members(c.operations, c.moreOperations, c.operationsY)}
      <StateTag state={look.state} x={c.w - 10} y={0} anchor="end" />
      {look.callout && <CalloutBadge n={look.callout} x={0} y={0} hot={look.hot} />}
      <Rings w={c.w} h={c.h} rx={8} selected={selected} />
    </g>
  )
}

function Renderer({ scene }: { scene: ClassScene; view: View }) {
  const near = useNeighbours(scene)
  return (
    <g>
      {scene.lines.map((l) => (
        <Line key={l.id} l={l} dim={!!near && !near.lines.has(l.id)} />
      ))}
      {scene.classes.map((c) => (
        <ClassBox key={c.entityId} c={c} dim={!!near && !near.boxes.has(c.entityId)} />
      ))}
    </g>
  )
}

function Legend() {
  const row = (kind: string, label: string) => {
    const s = lineLook(kind)
    return (
      <div className="poney-legend-row">
        <svg width="40" height="16" aria-hidden>
          <line x1={s.diamond ? 16 : 0} y1="8" x2={s.head === 'triangle' ? 28 : 34} y2="8" stroke="var(--poney-ink-3)" strokeWidth="1.3" strokeDasharray={s.dash} />
          {s.diamond && <Diamond at={{ x: 0, y: 8 }} toward={{ x: 40, y: 8 }} filled={s.diamond === 'filled'} color="var(--poney-ink-2)" />}
          <ArrowHead at={{ x: 38, y: 8 }} angle={0} kind={s.head} color="var(--poney-ink-2)" />
        </svg>
        {label}
      </div>
    )
  }
  return (
    <div className="poney-legend">
      {row('extends', 'Extends (inherits from)')}
      {row('implements', 'Implements an interface')}
      {row('association', 'Holds or knows')}
      {row('aggregation', 'Holds a part that can live on its own')}
      {row('composition', 'Owns a part that lives and dies with it')}
      {row('depends-on', 'Depends on')}
      <div className="poney-legend-row">+ public, # protected, - private, ~ package. Underlined: static. Italic: abstract.</div>
    </div>
  )
}

export const classDiagram: DiagramModule<View, ClassScene> = {
  key: 'class',
  label: 'Classes',
  icon: LUCIDE.braces,
  howToRead: 'Each box is a class: its name, then what it holds, then what it does. A hollow triangle points to the parent class or the interface; a diamond is on the side that holds the parts.',
  Renderer,
  story: true,
  Legend,
}

