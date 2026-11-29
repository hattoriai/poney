/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { View } from '@hattoriai/poney-core'
import { measure, roundedPath } from '@hattoriai/poney-layout'
import {
  CalloutBadge,
  Glyph,
  Icon,
  LUCIDE,
  lookClass,
  Rings,
  StateTag,
  toneColor,
  toneWash,
  useLook,
  useMemo,
  useRenderBind,
  useRenderIndex,
  useRenderSubject,
  useStory,
  type DiagramModule,
  type Look,
} from '@hattoriai/poney-diagrams'
import { RESTART_TEXT, STRATEGY_TEXT, supervisionOf, type Restart } from './index'
import { TREE, type SupervisionTreeScene, type TreeLink, type TreeNode } from './layout'

/**
 * The supervision tree, drawn with @hattoriai/poney-diagrams: supervisors
 * with their strategy, workers with their restart type, and a line from each
 * supervisor to the children it starts. Register it (registerDiagram(tree))
 * and its layout (registerExtensionLayout('supervision/tree',
 * layoutSupervisionTree)) to draw "supervision/tree" views. It reads the
 * story state, so walkthrough scenes show their focus, marks and callouts.
 */

type TreeView = Extract<View, { type: 'extension' }>

const RESTART_TONE: Record<Restart, string> = { permanent: 'malachite', transient: 'ochre', temporary: 'slate' }

/** A small pill that says how a child restarts. */
function RestartMark({ restart, x, y, anchor = 'end' }: { restart: Restart; x: number; y: number; anchor?: 'start' | 'end' }) {
  const w = measure(restart, 10.5, 600) + 14
  const left = anchor === 'end' ? x - w : x
  const tone = RESTART_TONE[restart]
  return (
    <g pointerEvents="none">
      <rect x={left} y={y} width={w} height={17} rx={8.5} fill={restart === 'temporary' ? 'var(--poney-paper-raised)' : toneWash(tone, 16)} stroke={toneColor(tone)} strokeWidth={1} strokeDasharray={restart === 'temporary' ? '3 2' : undefined} />
      <text x={left + w / 2} y={y + 12} textAnchor="middle" fontSize={10.5} fontWeight={600} fill={toneColor(tone)}>
        {restart}
      </text>
    </g>
  )
}

/** The supervisor's strategy, as a dark pill. */
function StrategyMark({ text, x, y }: { text: string; x: number; y: number }) {
  const w = measure(text, 11, 650) + 16
  return (
    <g pointerEvents="none">
      <rect x={x} y={y} width={w} height={18} rx={9} fill="var(--poney-ink)" />
      <text x={x + w / 2} y={y + 12.5} textAnchor="middle" fontSize={11} fontWeight={650} fill="var(--poney-paper-raised)">
        {text}
      </text>
    </g>
  )
}

const colorOf = (look: Look, base: string) => (look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : base)

/** What stays bright when the reader selects a part: its supervisors, what is under it, and what restarts with it. */
function useNear(scene: SupervisionTreeScene) {
  const { subject } = useRenderSubject()
  return useMemo(() => {
    if (subject?.kind !== 'entity' || !scene.nodes.some((n) => n.entityId === subject.id)) return null
    const parent = new Map(scene.links.map((l) => [l.child, l.parent]))
    const kids = new Map<string, string[]>()
    for (const l of scene.links) kids.set(l.parent, [...(kids.get(l.parent) ?? []), l.child])
    const near = new Set<string>()
    for (let p: string | undefined = subject.id; p; p = parent.get(p)) near.add(p)
    const down = (id: string) => {
      near.add(id)
      for (const c of kids.get(id) ?? []) down(c)
    }
    // The siblings that restart with it, by its supervisor's strategy; and what is under each.
    const up = parent.get(subject.id)
    const siblings = up ? (kids.get(up) ?? []) : []
    const strategy = up ? scene.nodes.find((n) => n.entityId === up)?.strategy : undefined
    const restarts = strategy === 'one-for-all' ? siblings : strategy === 'rest-for-one' ? siblings.slice(siblings.indexOf(subject.id)) : [subject.id]
    restarts.forEach(down)
    return near
  }, [subject, scene])
}

function useHot(key: string, id: string, label: string) {
  const bind = useRenderBind()
  const { setHot } = useStory()
  const props = bind({ kind: 'entity', id }, label)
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

function Link({ l, dim }: { l: TreeLink; dim: boolean }) {
  const look = useLook(`entity:${l.child}`)
  const story = useStory()
  const color = colorOf(look, look.focused && story.focus ? 'var(--poney-ink-2)' : 'var(--poney-ink-3)')
  return (
    <g pointerEvents="none" className={`poney-fade ${lookClass(look)} ${dim ? 'poney-dim' : ''}`}>
      <path d={roundedPath(l.points, 6)} fill="none" stroke={color} strokeWidth={look.state || look.hot ? 1.8 : 1.3} strokeDasharray={look.state === 'removed' ? '6 4' : undefined} />
    </g>
  )
}

function Node({ n, dim }: { n: TreeNode; dim: boolean }) {
  const idx = useRenderIndex()
  const { selection } = useRenderSubject()
  const key = `entity:${n.entityId}`
  const look = useLook(key)
  const entity = idx.entities.get(n.entityId)
  const style = idx.style(entity ?? n.entityId)
  const facet = supervisionOf(entity)
  const said = n.supervisor
    ? `Supervisor ${n.name}${n.strategy ? `, ${n.strategy}` : ''}${n.dynamic ? ', starts children at run time' : ''}`
    : `${n.name}${n.restart ? `, ${n.restart}` : ''}${facet?.shutdown !== undefined ? `, shutdown ${facet.shutdown}${typeof facet.shutdown === 'number' ? ' ms' : ''}` : ''}`
  const props = useHot(key, n.entityId, said)
  const selected = selection?.kind === 'entity' && selection.id === n.entityId
  const removed = look.state === 'removed'
  const rx = n.supervisor ? 10 : 8
  const stroke = colorOf(look, n.supervisor ? 'var(--poney-ink-2)' : 'var(--poney-rule-strong)')
  const fill = look.state ? `var(--poney-${look.state}-wash)` : n.supervisor ? toneWash('slate', 12) : 'var(--poney-paper-raised)'
  // A dynamic supervisor always restarts one for one: its pill says "dynamic".
  const strategy = n.dynamic ? 'dynamic' : n.strategy
  return (
    <g transform={`translate(${n.x} ${n.y})`} {...props} className={`poney-el ${lookClass(look)} ${dim ? 'poney-dim' : ''}`}>
      {n.stacked && (
        <>
          <rect x={TREE.stack} y={-TREE.stack} width={n.w} height={n.h} rx={rx} fill="var(--poney-paper-raised)" stroke={stroke} strokeOpacity={0.55} />
          <rect x={TREE.stack / 2} y={-TREE.stack / 2} width={n.w} height={n.h} rx={rx} fill="var(--poney-paper-raised)" stroke={stroke} strokeOpacity={0.75} />
        </>
      )}
      <rect width={n.w} height={n.h} rx={rx} fill={fill} stroke={stroke} strokeWidth={n.supervisor || look.state || look.hot ? 1.7 : 1.1} strokeDasharray={removed ? '6 4' : undefined} />
      {n.supervisor ? (
        <g transform="translate(12 11)" color="var(--poney-ink-2)">
          <Icon icon={LUCIDE.network} width={16} height={16} strokeWidth={1.8} />
        </g>
      ) : (
        <Glyph name={style.icon} x={12} y={12} size={14} color={toneColor(style.tone)} />
      )}
      <text x={34} y={25} fontSize={13.5} fontWeight={650} fill="var(--poney-ink)" textDecoration={removed ? 'line-through' : undefined}>
        {n.name}
      </text>
      {n.detail && (
        <text x={12} y={44} fontSize={11.5} fill="var(--poney-ink-3)">
          {n.detail}
        </text>
      )}
      {strategy && <StrategyMark text={strategy} x={12} y={n.h - 26} />}
      {n.intensity && (
        <text x={n.w - 12} y={n.h - 13} textAnchor="end" fontSize={11} fill="var(--poney-ink-3)" className="poney-numbers">
          {n.intensity}
        </text>
      )}
      {n.restart && <RestartMark restart={n.restart} x={n.w - 10} y={n.h - 25} />}
      <StateTag state={look.state} x={n.w - 10} y={0} anchor="end" />
      {look.callout && <CalloutBadge n={look.callout} x={0} y={0} hot={look.hot} />}
      <Rings w={n.w} h={n.h} rx={rx} selected={selected} />
    </g>
  )
}

function Tree({ scene }: { scene: SupervisionTreeScene; view: TreeView }) {
  const near = useNear(scene)
  return (
    <g>
      {scene.links.map((l) => (
        <Link key={`${l.parent}>${l.child}`} l={l} dim={!!near && !near.has(l.child)} />
      ))}
      {scene.nodes.map((n) => (
        <Node key={n.entityId} n={n} dim={!!near && !near.has(n.entityId)} />
      ))}
    </g>
  )
}

function Legend() {
  const box = (supervisor: boolean, label: string, stacked = false) => (
    <div className="poney-legend-row">
      <svg width="22" height="16" aria-hidden className="poney-legend-mark">
        {stacked && <rect x="6" y="1" width="14" height="10" rx="2.5" fill="var(--poney-paper-raised)" stroke="var(--poney-rule-strong)" strokeWidth="1" />}
        <rect x="2" y={stacked ? 5 : 2} width={stacked ? 14 : 18} height={stacked ? 10 : 12} rx="3" fill={supervisor ? toneWash('slate', 12) : 'var(--poney-paper-raised)'} stroke={supervisor ? 'var(--poney-ink-2)' : 'var(--poney-rule-strong)'} strokeWidth={supervisor ? 1.5 : 1.1} />
      </svg>
      {label}
    </div>
  )
  const restart = (r: Restart) => (
    <div className="poney-legend-row">
      <svg width="64" height="18" aria-hidden className="poney-legend-mark">
        <RestartMark restart={r} x={0} y={0.5} anchor="start" />
      </svg>
      {RESTART_TEXT[r]}
    </div>
  )
  return (
    <div className="poney-legend">
      {box(true, 'Supervisor, with its restart strategy')}
      {box(false, 'Worker')}
      {box(false, 'Started at run time by a dynamic supervisor', true)}
      {restart('permanent')}
      {restart('transient')}
      {restart('temporary')}
      <p className="poney-legend-note">
        Children start left to right and stop in reverse order. dynamic: children start at run time, and restart one for one. one-for-one: {STRATEGY_TEXT['one-for-one']} one-for-all: {STRATEGY_TEXT['one-for-all']} rest-for-one: {STRATEGY_TEXT['rest-for-one']}
      </p>
    </div>
  )
}

export const tree: DiagramModule<TreeView, SupervisionTreeScene> = {
  key: 'supervision/tree',
  label: 'Supervision tree',
  icon: LUCIDE.network,
  howToRead: 'Each supervisor starts the children under it, left to right, and restarts them by its strategy. The mark on a child says when it is restarted. Select a part to see what restarts with it.',
  Renderer: Tree,
  Legend,
  story: true,
}
