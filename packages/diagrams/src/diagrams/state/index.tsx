/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import { useMemo } from '../../runtime'
import { LUCIDE } from '../../icons'
import type { ViewOf } from '@hattoriai/poney-core'
import { STATE, stateActionLines, type StateScene } from '@hattoriai/poney-layout'
import { EdgeLine } from '../shared/Edge'
import { Rings } from '../shared/EntityNode'
import { LegendShape } from '../shared/Legend'
import type { DiagramModule } from '../types'
import { useRenderBind, useRenderIndex, useRenderSubject } from '../../render'

type View = ViewOf<'state'>

function Renderer({ scene }: { scene: StateScene; view: View }) {
  const idx = useRenderIndex()
  const bind = useRenderBind()
  const { subject, selection } = useRenderSubject()
  const behavior = scene.machineId
  const sm = idx.stateMachine(behavior)!

  const focus = useMemo(() => {
    if (!subject) return null
    const states = new Set<string>()
    const trans = new Set<string>()
    const take = (t: StateScene['transitions'][number] | undefined) => {
      if (!t) return
      trans.add(t.id)
      states.add(t.from)
      states.add(t.to)
    }
    if (subject.kind === 'state' && subject.behavior === behavior) {
      states.add(subject.id)
      scene.transitions.forEach((t) => (t.from === subject.id || t.to === subject.id) && take(t))
    } else if (subject.kind === 'transition' && subject.behavior === behavior) take(scene.transitions.find((t) => t.id === subject.id))
    else if (subject.kind === 'entity') sm.transitions.forEach((t) => t.triggeredBy === subject.id && take(scene.transitions.find((x) => x.id === t.id)))
    else return null
    return trans.size || states.size ? { states, trans } : null
  }, [subject, scene, behavior, sm])

  const isSel = (kind: 'state' | 'transition', id: string) => selection?.kind === kind && selection.behavior === behavior && selection.id === id

  const drawTransition = (t: StateScene['transitions'][number]) => {
    const hot = focus?.trans.has(t.id) || isSel('transition', t.id)
    const color = hot ? 'var(--poney-accent)' : 'var(--poney-ink-3)'
    return (
      <g key={t.id} {...bind({ kind: 'transition', behavior, id: t.id }, `Transition: ${t.event || 'choice'}${t.guard ? `, when ${t.guard}` : ''}`)} className={`poney-el ${focus && !hot ? 'poney-dim' : ''}`}>
        <EdgeLine points={t.points} style={{ color, width: hot ? 1.9 : 1.3, head: 'arrow' }} />
        {t.label && (
          <g transform={`translate(${t.label.x} ${t.label.y})`}>
            <rect width={t.label.w} height={t.label.h} rx={7} fill="var(--poney-paper-raised)" stroke={hot ? 'var(--poney-accent)' : 'var(--poney-rule-strong)'} />
            {t.event && (
              <text x={t.label.w / 2} y={15} textAnchor="middle" fontSize={11.5} fontWeight={650} fill={hot ? 'var(--poney-accent)' : 'var(--poney-ink)'}>
                {t.event}
              </text>
            )}
            {t.guard && (
              <text x={t.label.w / 2} y={t.event ? 28 : 15} textAnchor="middle" fontSize={t.event ? 10.5 : 11.5} fontWeight={t.event ? undefined : 650} fill={t.event ? 'var(--poney-ink-3)' : hot ? 'var(--poney-accent)' : 'var(--poney-ink)'}>
                [{t.guard}]
              </text>
            )}
          </g>
        )}
      </g>
    )
  }

  const drawState = (s: StateScene['states'][number]) => {
    const dim = focus && !focus.states.has(s.id)
    const selected = isSel('state', s.id)
    const ref = { kind: 'state', behavior, id: s.id } as const
    const stroke = s.outcome === 'success' ? 'var(--poney-success)' : s.outcome === 'failure' ? 'var(--poney-failure)' : 'var(--poney-rule-strong)'
    if (s.kind === 'initial')
      return (
        <g key={s.id} transform={`translate(${s.x} ${s.y})`} {...bind(ref, 'Start')} className={`poney-el ${dim ? 'poney-dim' : ''}`}>
          <circle cx={s.w / 2} cy={s.h / 2} r={s.w / 2} fill="var(--poney-ink)" />
          <Rings w={s.w} h={s.h} rx={s.w / 2} selected={selected} />
        </g>
      )
    if (s.kind === 'choice')
      return (
        <g key={s.id} transform={`translate(${s.x} ${s.y})`} {...bind(ref, `Choice ${s.name}`)} className={`poney-el ${dim ? 'poney-dim' : ''}`}>
          <path d={`M ${s.w / 2} 0 L ${s.w} ${s.h / 2} L ${s.w / 2} ${s.h} L 0 ${s.h / 2} Z`} fill="var(--poney-paper-raised)" stroke="var(--poney-ink-2)" strokeWidth={1.3} />
          <Rings w={s.w} h={s.h} rx={4} selected={selected} />
        </g>
      )
    const lines = stateActionLines(s)
    if (s.composite)
      return (
        <g key={s.id} transform={`translate(${s.x} ${s.y})`} {...bind(ref, `State ${s.name}, with states inside`)} className={`poney-el ${dim ? 'poney-dim' : ''}`}>
          <rect className="poney-body" width={s.w} height={s.h} rx={18} fill="var(--poney-paper)" stroke={stroke} strokeWidth={s.outcome === 'neutral' ? 1.1 : 1.5} />
          <text x={20} y={26} fontSize={14} fontWeight={650} fill="var(--poney-ink)">
            {s.name}
          </text>
          {lines.map((l, i) => (
            <text key={i} x={20} y={26 + (i + 1) * STATE.actionLine} fontSize={11} fill="var(--poney-ink-3)">
              {l}
            </text>
          ))}
          <line x1={0} x2={s.w} y1={STATE.header - 4 + lines.length * STATE.actionLine} y2={STATE.header - 4 + lines.length * STATE.actionLine} stroke="var(--poney-rule)" />
          <Rings w={s.w} h={s.h} rx={18} selected={selected} />
        </g>
      )
    return (
      <g key={s.id} transform={`translate(${s.x} ${s.y})`} {...bind(ref, `State ${s.name}${s.kind === 'final' ? ', final' : ''}`)} className={`poney-el ${dim ? 'poney-dim' : ''}`}>
        <rect className="poney-body" width={s.w} height={s.h} rx={16} fill="var(--poney-paper-raised)" stroke={stroke} strokeWidth={s.outcome === 'neutral' ? 1.1 : 1.5} />
        {s.kind === 'final' && <rect x={4} y={4} width={s.w - 8} height={s.h - 8} rx={12} fill="none" stroke={stroke} strokeWidth={1.1} />}
        {s.outcome !== 'neutral' && <circle cx={18} cy={lines.length ? 22 : s.h / 2} r={4} fill={stroke} />}
        <text x={s.w / 2} y={lines.length ? 27 : s.h / 2 + 5} textAnchor="middle" fontSize={14} fontWeight={650} fill="var(--poney-ink)">
          {s.name}
        </text>
        {lines.map((l, i) => (
          <text key={i} x={s.w / 2} y={46 + i * STATE.actionLine} textAnchor="middle" fontSize={11} fill="var(--poney-ink-3)">
            {l}
          </text>
        ))}
        <Rings w={s.w} h={s.h} rx={16} selected={selected} />
      </g>
    )
  }

  // Composite states are frames behind the lines that run inside them.
  return (
    <g>
      {scene.states.filter((s) => s.composite).map(drawState)}
      {scene.transitions.map(drawTransition)}
      {scene.states.filter((s) => !s.composite).map(drawState)}
    </g>
  )
}

function Legend() {
  return (
    <div className="poney-legend">
      <LegendShape shape="dot" tone="ink" label="Where it starts" />
      <LegendShape shape="pill" tone="slate" label="A state it can be in" />
      <LegendShape shape="pill" tone="success" label="A good outcome" />
      <LegendShape shape="pill" tone="failure" label="A failed or stopped outcome" />
      <div className="poney-legend-row">
        <svg width="22" height="16" aria-hidden>
          <path d="M 11 1 L 20 8 L 11 15 L 2 8 Z" fill="none" stroke="var(--poney-ink-3)" />
        </svg>
        Choice: the conditions pick the next state
      </div>
      <p className="poney-legend-note">A state drawn around others holds them: while it is in one of them, it is also in the outer state.</p>
      <div className="poney-legend-row">
        <svg width="22" height="16" aria-hidden>
          <rect x="1" y="2" width="20" height="12" rx="5" fill="none" stroke="var(--poney-ink-3)" />
          <rect x="3.5" y="4.5" width="15" height="7" rx="3" fill="none" stroke="var(--poney-ink-3)" />
        </svg>
        Final: nothing happens after it
      </div>
      <p className="poney-legend-note">Labels on arrows are events. Text in brackets is the condition that must be true.</p>
    </div>
  )
}

export const state: DiagramModule<View, StateScene> = {
  key: 'state',
  label: 'State machine',
  icon: LUCIDE.circleDot,
  howToRead: 'Each box is a status. Arrows are the events that move it on; select one to see what causes it and what happens next.',
  Renderer,
  Legend,
}
