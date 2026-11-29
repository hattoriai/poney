import { indexOf, refKey, type PoneyDocument, type State, type Transition, type ViewOf } from '@hattoriai/poney-core'
import { BASE_OPTIONS, runElk, type ElkNode } from './elk'
import { union } from './geometry'
import { measure } from './text'
import type { Point, Rect, SceneBase } from './types'

export interface StateSceneState extends Rect {
  id: string
  kind: State['kind']
  name: string
  outcome: State['outcome']
  entryActions: string[]
  exitActions: string[]
  /** The composite state it is drawn inside. */
  parent?: string
  /** How many composite states it is inside. */
  depth: number
  /** Holds other states: drawn as a frame with its name at the top. */
  composite: boolean
}

export interface StateSceneTransition {
  id: string
  from: string
  to: string
  event: string
  guard?: string
  points: Point[]
  label?: Rect
}

export interface StateScene extends SceneBase {
  machineId: string
  states: StateSceneState[]
  transitions: StateSceneTransition[]
}

/** Sizes of a transition label: the event, and the guard on a second line. A transition out of a choice may have only a guard. */
export function transitionLabelSize(event: string, guard?: string) {
  const w = Math.max(event ? measure(event, 11.5, 600) : 0, guard ? measure(`[${guard}]`, 10.5, 400) : 0) + 16
  return { width: Math.ceil(w), height: event && guard ? 34 : 22 }
}

export const STATE = { header: 40, actionLine: 16, choice: 30, initial: 22 } as const

/** The lines under a state's name: what it does on entry and on exit. */
export function stateActionLines(s: Pick<State, 'entryActions' | 'exitActions'>): string[] {
  const line = (label: string, list: string[]) => (list.length ? [`${label}: ${list[0]}${list.length > 1 ? ` +${list.length - 1}` : ''}`] : [])
  return [...line('On entry', s.entryActions), ...line('On exit', s.exitActions)]
}

/** The states inside each composite state, in document order. States in a containment cycle or under an unknown parent sit at the top. */
function stateTree(states: State[]) {
  const byId = new Map(states.map((s) => [s.id, s]))
  const valid = (s: State) => {
    const seen = new Set<string>([s.id])
    for (let p = s.parent; p !== undefined; p = byId.get(p)?.parent) {
      const q = byId.get(p)
      if (!q || q.kind !== 'state' || seen.has(p)) return false
      seen.add(p)
    }
    return true
  }
  const parentOf = new Map(states.map((s) => [s.id, s.parent !== undefined && valid(s) ? s.parent : undefined]))
  const children = new Map<string | undefined, State[]>()
  for (const s of states) children.set(parentOf.get(s.id), [...(children.get(parentOf.get(s.id)) ?? []), s])
  return { parentOf, children }
}

export async function layoutState(doc: PoneyDocument, view: ViewOf<'state'>, options: { extraTransitions?: Transition[] } = {}): Promise<StateScene> {
  const idx = indexOf(doc)
  const base = idx.stateMachine(view.stateMachine)
  if (!base) throw new Error(`Unknown state machine "${view.stateMachine}"`)
  // Transitions a change removed are laid out with the others, so before and after share one picture.
  const sm = { ...base, transitions: [...base.transitions, ...(options.extraTransitions ?? [])] }
  const size = (s: State) => {
    if (s.kind === 'initial') return { w: STATE.initial, h: STATE.initial }
    if (s.kind === 'choice') return { w: STATE.choice, h: STATE.choice }
    const lines = stateActionLines(s)
    const w = Math.max(148, measure(s.name, 14, 600) + 52, ...lines.map((l) => measure(l, 11, 400) + 36))
    return { w: Math.ceil(w), h: 48 + lines.length * STATE.actionLine }
  }
  const { parentOf, children } = stateTree(sm.states)
  const order = new Map(sm.states.map((st, k) => [st.id, k]))
  const depthOf = new Map<string, number>()
  const toElk = (s: State, depth: number): ElkNode => {
    depthOf.set(s.id, depth)
    const inside = children.get(s.id) ?? []
    const fixed = view.positions[s.id] ?? {}
    // The start of a machine, or of a composite state, comes first.
    const first = s.kind === 'initial' ? { layoutOptions: { 'elk.layered.layering.layerConstraint': 'FIRST' } } : {}
    if (!inside.length) return { id: s.id, width: size(s).w, height: size(s).h, ...first, ...fixed }
    // A composite state: a frame with its name and actions at the top, and its states inside.
    const lines = stateActionLines(s)
    const top = STATE.header + lines.length * STATE.actionLine + 10
    const minW = Math.ceil(Math.max(measure(s.name, 14, 650), ...lines.map((l) => measure(l, 11, 400))) + 48)
    return {
      id: s.id,
      ...fixed,
      layoutOptions: {
        'elk.padding': `[top=${top},left=24,bottom=24,right=24]`,
        'elk.spacing.nodeNode': '40',
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        // The layout goes down, and ELK then reads a nested node's minimum size as (height, width).
        'elk.nodeSize.minimum': `(${top + 40}, ${minW})`,
      },
      children: inside.map((c) => toElk(c, depth + 1)),
    }
  }
  const out = await runElk({
    id: 'root',
    layoutOptions: {
      ...BASE_OPTIONS,
      'elk.direction': 'DOWN',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '56',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      'elk.spacing.edgeNode': '22',
      'elk.spacing.edgeEdge': '18',
      'elk.spacing.edgeLabel': '6',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.padding': '[top=40,left=40,bottom=40,right=40]',
    },
    children: (children.get(undefined) ?? []).map((s) => toElk(s, 0)),
    edges: sm.transitions
      .filter((t) => t.from !== t.to || !children.get(t.from)?.length)
      .map((t) => ({
        id: t.id,
        sources: [t.from],
        targets: [t.to],
        // A machine reads from its start: a transition that goes forward in the document's order of states points down.
        ...(order.get(t.from)! < order.get(t.to)! ? { layoutOptions: { 'elk.layered.priority.direction': '10' } } : {}),
        labels: t.event || t.guard ? [{ text: t.event || t.guard!, ...transitionLabelSize(t.event, t.guard) }] : [],
      })),
  })

  // Paint order: a composite state before the states inside it.
  const states: StateSceneState[] = sm.states
    .filter((s) => out.nodes.has(s.id))
    .map((s) => ({
      ...out.nodes.get(s.id)!,
      id: s.id,
      kind: s.kind,
      name: s.name,
      outcome: s.outcome,
      entryActions: s.entryActions,
      exitActions: s.exitActions,
      parent: parentOf.get(s.id),
      depth: depthOf.get(s.id) ?? 0,
      composite: !!children.get(s.id)?.length,
    }))
    .sort((a, b) => a.depth - b.depth)
  const transitions = sm.transitions
    .map((t) => {
      const e = out.edges.get(t.id)
      return { id: t.id, from: t.from, to: t.to, event: t.event, guard: t.guard, points: e?.points ?? [], label: e?.labels[0] }
    })
    .filter((t) => t.points.length >= 2)

  const anchors: Record<string, Rect> = {}
  for (const s of states) anchors[refKey({ kind: 'state', behavior: sm.id, id: s.id })] = s
  for (const t of transitions)
    anchors[refKey({ kind: 'transition', behavior: sm.id, id: t.id })] = union([...t.points.map((p) => ({ ...p, w: 1, h: 1 })), ...(t.label ? [t.label] : [])])
  anchors[refKey({ kind: 'behavior', id: sm.id })] = { x: 0, y: 0, w: out.width, h: out.height }
  if (sm.subject) anchors[refKey({ kind: 'dataType', id: sm.subject })] = { x: 0, y: 0, w: out.width, h: out.height }
  return { machineId: sm.id, width: out.width, height: out.height, states, transitions, anchors }
}
