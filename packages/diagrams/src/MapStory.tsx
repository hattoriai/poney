/** @jsxRuntime automatic */
/** @jsxImportSource @hattoriai/poney-diagrams */
import type { Entity } from '@hattoriai/poney-core'
import { clip, DETAIL, measure, roundedPath, type MapScene } from '@hattoriai/poney-layout'
import { useEditText, useRenderBind as useBind, useRenderIndex as useIndex } from './render'
import { Glyph } from './icons'
import { toneColor, toneWash } from './tone'
import { createContext, useContext } from './runtime'

/** The map's view: for the lines in a box, and the overrides of one view. */
const MapViewContext = createContext<{ viewId?: string; orthogonal: boolean }>({ orthogonal: false })
import { CalloutBadge, Head, lookClass, StateTag, stateFill, stateStroke, useLook, useLookAny, useStory } from './context'

/** Draws a map scene in the crisp story style. */
export function MapStory({ scene, extra = [], viewId }: { scene: MapScene; extra?: Entity[]; viewId?: string }) {
  const idx = useIndex()
  const extraById = new Map(extra.map((e) => [e.id, e]))
  const entityOf = (id: string) => idx.entities.get(id) ?? extraById.get(id)
  const view = viewId ? idx.views.get(viewId) : undefined
  const laneIndex = (id: string) => (view?.type === 'map' ? view.lanes.findIndex((l) => l.id === id) : -1)
  const groupIndex = (id: string) => (view?.type === 'map' ? view.groups.findIndex((g) => g.id === id) : -1)
  return (
    <MapViewContext.Provider value={{ viewId, orthogonal: scene.lines === 'orthogonal' }}>
    <g>
      {(scene.lanes ?? []).map((l) => (
        <MapLane key={`lane-${l.id}`} lane={l} index={laneIndex(l.id)} />
      ))}
      {(scene.frames ?? []).map((f) => (
        <MapFrame key={`frame-${f.id}`} frame={f} index={groupIndex(f.id)} />
      ))}
      {(scene.groups ?? []).map((g) => {
        const e = entityOf(g.entityId)
        return e ? <MapGroup key={g.entityId} group={g} entity={e} /> : null
      })}
      {scene.edges.map((e) => (
        <MapEdge key={lineKey(e)} edge={e} />
      ))}
      {scene.nodes.map((n) => {
        const e = entityOf(n.entityId)
        return e ? <MapNode key={n.entityId} node={n} entity={e} /> : null
      })}
      {scene.edges.map((e) => (
        <EdgeLabel key={`l-${lineKey(e)}`} edge={e} />
      ))}
      {[...(scene.groups ?? []), ...scene.nodes].map((n) => (
        <NodeCallout key={`c-${n.entityId}`} node={n} />
      ))}
      {scene.edges.map((e) => (
        <EdgeCallout key={`ec-${lineKey(e)}`} edge={e} />
      ))}
      {scene.nodes
        .filter((n) => n.members?.length)
        .map((n) => (
          <GroupPeek key={`p-${n.entityId}`} node={n} names={n.members!.map((m) => entityOf(m)?.name ?? m)} />
        ))}
    </g>
    </MapViewContext.Provider>
  )
}

/** A lane's heading (a short line in capitals, then the label) and its boundary line. */
function MapLane({ lane, index }: { lane: NonNullable<MapScene['lanes']>[number]; index: number }) {
  const { head, boundary } = lane
  const { viewId } = useContext(MapViewContext)
  const editable = useEditText()
  const at = (field: string) => editable(viewId && index >= 0 ? { view: viewId, path: ['lanes', index, field] } : undefined)
  return (
    <g pointerEvents="none">
      {lane.description && (
        <text x={head.x} y={head.y} fontSize={10.5} fontFamily="var(--poney-font-mono)" letterSpacing={0.8} fill="var(--poney-ink-3)" {...at('description')}>
          {lane.description.toUpperCase()}
        </text>
      )}
      <text x={head.x} y={head.y + (lane.description ? 22 : 12)} fontSize={15} fontWeight={600} fill="var(--poney-ink)" {...at('label')}>
        {lane.label}
      </text>
      {boundary && (
        <g>
          <line x1={boundary.x1} y1={boundary.y1} x2={boundary.x2} y2={boundary.y2} stroke="var(--poney-ink-3)" strokeWidth={1.1} strokeDasharray="4 4" />
          <text
            x={boundary.x1 === boundary.x2 ? boundary.x2 : boundary.x2}
            y={boundary.x1 === boundary.x2 ? boundary.y2 + 20 : boundary.y2 - 8}
            textAnchor={boundary.x1 === boundary.x2 ? 'middle' : 'end'}
            fontSize={10.5}
            fontFamily="var(--poney-font-mono)"
            letterSpacing={0.8}
            fill="var(--poney-ink-3)"
            {...at('boundary')}
          >
            {boundary.text.toUpperCase()}
          </text>
        </g>
      )}
    </g>
  )
}

/** A frame around entities that belong together: a dashed outline with a title. */
function MapFrame({ frame, index }: { frame: NonNullable<MapScene['frames']>[number]; index: number }) {
  const look = useLookAny(frame.members.map((m) => `entity:${m}`))
  const { viewId } = useContext(MapViewContext)
  const editable = useEditText()
  const at = (field: string) => editable(viewId && index >= 0 ? { view: viewId, path: ['groups', index, field] } : undefined)
  const { x, y, w, h } = frame
  return (
    <g pointerEvents="none" className={`poney-story-el ${look.dim ? 'poney-story-dim' : ''}`}>
      <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke="var(--poney-ink-3)" strokeWidth={1.1} strokeDasharray="5 4" />
      <text x={x + 18} y={y + 25} fontSize={12.5} fontWeight={600} fill="var(--poney-ink-2)" {...at('label')}>
        {clip(frame.label, w - 36, 12.5, 600)}
      </text>
      {frame.description && measure(frame.label, 12.5, 600) + 30 < w - 36 && (
        <text x={x + 18 + measure(frame.label, 12.5, 600) + 8} y={y + 25} fontSize={12} fill="var(--poney-ink-3)" {...at('description')}>
          {clip(frame.description, w - 44 - measure(frame.label, 12.5, 600), 12)}
        </text>
      )}
    </g>
  )
}

/** Hovering a closed group shows what is inside it, without opening it. */
function GroupPeek({ node, names }: { node: MapScene['nodes'][number]; names: string[] }) {
  const { hot } = useStory()
  if (hot !== `entity:${node.entityId}`) return null
  const shown = names.slice(0, 6)
  const more = names.length - shown.length
  const rows = [...shown, ...(more > 0 ? [`and ${more} more`] : [])]
  const w = Math.max(node.w, Math.max(...rows.map((r) => measure(r, 12.5, 500))) + 40)
  const h = rows.length * 22 + 38
  const x = node.x + node.w / 2 - w / 2
  const y = node.y + node.h + 12
  return (
    <g pointerEvents="none" transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} rx={12} fill="var(--poney-paper-raised)" stroke="var(--poney-story-rule)" />
      <text x={16} y={22} fontSize={11.5} fontWeight={600} fill="var(--poney-ink-3)">
        Inside
      </text>
      {rows.map((r, i) => (
        <text key={i} x={16} y={44 + i * 22} fontSize={12.5} fontWeight={i < shown.length ? 500 : 400} fill={i < shown.length ? 'var(--poney-ink)' : 'var(--poney-ink-3)'}>
          {r}
        </text>
      ))}
    </g>
  )
}

function MapNode({ node, entity }: { node: MapScene['nodes'][number]; entity: Entity }) {
  const idx = useIndex()
  const bind = useBind()
  const key = `entity:${entity.id}`
  const members = node.members ?? []
  const look = useLookAny([key, ...members.map((m) => `entity:${m}`)])
  const mv = useContext(MapViewContext)
  const style = idx.style(entity, mv.viewId)
  const own = idx.overrideOf(entity.id, mv.viewId)
  const lines = node.details ?? []
  const editable = useEditText()
  const { setHot, toggleGroup } = useStory()
  const { x, y, w, h } = node
  // A tone set for this box (not only for its kind) colours the whole box.
  const toned = own.tone && !look.state ? own.tone : undefined
  const stroke = look.hot ? 'var(--poney-accent)' : toned ? toneColor(toned) : stateStroke(look.state, look.focused ? 'var(--poney-story-line)' : 'var(--poney-story-rule)')
  const removed = look.state === 'removed'
  const sub = members.length ? `${members.length} inside${entity.technology ? ` · ${entity.technology}` : ''}` : entity.technology ?? style.label
  const props = bind({ kind: 'entity', id: entity.id }, `${entity.name}. ${entity.summary}`)
  return (
    <g
      transform={`translate(${x} ${y})`}
      {...props}
      className={`poney-el ${lookClass(look)}`}
      onMouseEnter={() => {
        props.onMouseEnter?.()
        setHot(key)
      }}
      onMouseLeave={() => {
        props.onMouseLeave?.()
        setHot(null)
      }}
    >
      {members.length > 0 && <rect x={5} y={5} width={w} height={h} rx={14} fill="var(--poney-story-node)" stroke="var(--poney-story-rule)" strokeWidth={1.2} />}
      <rect width={w} height={h} rx={14} fill={toned ? toneWash(toned, 12) : stateFill(look.state)} stroke={stroke} strokeWidth={look.state || look.hot || toned ? 1.75 : 1.2} strokeDasharray={removed || entity.kind === 'external' ? '6 4' : undefined} />
      {members.length > 0 && toggleGroup && <GroupToggle open={false} name={entity.name} x={w - 22} y={h / 2} onToggle={() => toggleGroup(entity.id)} />}
      {lines.length ? (
        <>
          <Glyph name={style.icon} x={18} y={17} size={18} color={look.state ? `var(--poney-${look.state})` : toneColor(style.tone)} />
          <text x={48} y={31} fontSize={15} fontWeight={600} fill="var(--poney-ink)" textDecoration={removed ? 'line-through' : undefined}>
            {clip(entity.name, w - 60 - (own.badge ? measure(own.badge.toUpperCase(), 10, 400, 'mono') + 12 : 0), 15, 600)}
          </text>
          {lines.map((l, i) => (
            <text key={i} x={48} y={DETAIL.top + i * DETAIL.line + 4} fontSize={DETAIL.size} fill="var(--poney-ink-2)" {...editable(mv.viewId ? { view: mv.viewId, path: ['details', entity.id, node.detailOf?.[i] ?? i] } : undefined)}>
              {l}
            </text>
          ))}
        </>
      ) : (
        <>
          <Glyph name={style.icon} x={18} y={h / 2 - 9} size={18} color={look.state ? `var(--poney-${look.state})` : toneColor(style.tone)} />
          <text x={48} y={h / 2 - 2} fontSize={15} fontWeight={600} fill="var(--poney-ink)" textDecoration={removed ? 'line-through' : undefined}>
            {clip(entity.name, w - (members.length && toggleGroup ? 92 : 60) - (own.badge ? measure(own.badge.toUpperCase(), 10, 400, 'mono') + 12 : 0), 15, 600)}
          </text>
          <text x={48} y={h / 2 + 17} fontSize={12.5} fill="var(--poney-ink-3)">
            {clip(sub, w - (members.length && toggleGroup ? 92 : 60), 12.5)}
          </text>
        </>
      )}
      {own.badge && (
        <text x={w - 14} y={lines.length ? 30 : h / 2 - 3} textAnchor="end" fontSize={10} fontFamily="var(--poney-font-mono)" letterSpacing={0.8} fill={toned ? toneColor(toned) : 'var(--poney-ink-3)'}>
          {own.badge.toUpperCase()}
        </text>
      )}
      <StateTag state={look.state} x={w - 12} y={0} anchor="end" />
      <rect className="poney-focus" x={-5} y={-5} width={w + 10} height={h + 10} rx={18} fill="none" stroke="var(--poney-accent)" strokeWidth={2} strokeDasharray="4 3" />
    </g>
  )
}

/** An open group: a quiet frame with its name at the top, around what it holds. */
function MapGroup({ group, entity }: { group: NonNullable<MapScene['groups']>[number]; entity: Entity }) {
  const idx = useIndex()
  const bind = useBind()
  const key = `entity:${entity.id}`
  const look = useLook(key)
  // A group stays bright while anything inside it is in focus.
  const inside = useLookAny(group.members.map((m) => `entity:${m}`))
  const { setHot, toggleGroup } = useStory()
  const style = idx.style(entity)
  const { x, y, w, h } = group
  const props = bind({ kind: 'entity', id: entity.id }, `${entity.name}. ${entity.summary}`)
  const stroke = look.hot ? 'var(--poney-accent)' : stateStroke(look.state, 'var(--poney-story-rule)')
  const sub = entity.technology ?? style.label
  return (
    <g transform={`translate(${x} ${y})`} className={`poney-el ${lookClass({ ...look, dim: look.dim && inside.dim })}`}>
      <rect width={w} height={h} rx={18} fill={look.state ? `var(--poney-${look.state}-wash)` : 'var(--poney-sunken)'} fillOpacity={look.state ? 0.55 : 0.45} stroke={stroke} strokeWidth={look.state || look.hot ? 1.6 : 1.1} />
      <g
        {...props}
        onMouseEnter={() => {
          props.onMouseEnter?.()
          setHot(key)
        }}
        onMouseLeave={() => {
          props.onMouseLeave?.()
          setHot(null)
        }}
      >
        <rect width={w} height={44} rx={18} fill="transparent" />
        <Glyph name={style.icon} x={16} y={14} size={16} color={look.state ? `var(--poney-${look.state})` : toneColor(style.tone)} />
        <text x={40} y={27} fontSize={14} fontWeight={600} fill="var(--poney-ink)">
          {clip(entity.name, w - (toggleGroup ? 150 : 110), 14, 600)}
        </text>
        <text x={40 + Math.min(measureName(entity.name), w - (toggleGroup ? 150 : 110)) + 10} y={27} fontSize={12} fill="var(--poney-ink-3)">
          {clip(sub, Math.max(0, w - 40 - measureName(entity.name) - (toggleGroup ? 56 : 24)), 12)}
        </text>
      </g>
      <StateTag state={look.state} x={w - (toggleGroup ? 44 : 14)} y={22} anchor="end" />
      {toggleGroup && <GroupToggle open name={entity.name} x={w - 24} y={22} onToggle={() => toggleGroup(entity.id)} />}
    </g>
  )
}

const measureName = (name: string) => measure(name, 14, 600)

/** The small round button that opens or closes a group. */
function GroupToggle({ open, name, x, y, onToggle }: { open: boolean; name: string; x: number; y: number; onToggle(): void }) {
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${open ? 'Close' : 'Open'} ${name}`}
      className="poney-control"
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggle()
        }
      }}
    >
      <title>{open ? `Close ${name}` : `Open ${name}`}</title>
      <circle cx={x} cy={y} r={11} fill="var(--poney-paper-raised)" stroke="var(--poney-story-line)" strokeWidth={1.1} />
      <line x1={x - 4.5} y1={y} x2={x + 4.5} y2={y} stroke="var(--poney-ink-2)" strokeWidth={1.6} strokeLinecap="round" />
      {!open && <line x1={x} y1={y - 4.5} x2={x} y2={y + 4.5} stroke="var(--poney-ink-2)" strokeWidth={1.6} strokeLinecap="round" />}
    </g>
  )
}

/** A line's id is its first relationship's, and a line through a hidden entity can share it: its relationships tell lines apart. */
const lineKey = (e: MapScene['edges'][number]) => e.relationships.join('>')

function MapEdge({ edge }: { edge: MapScene['edges'][number] }) {
  const idx = useIndex()
  const bind = useBind()
  const { setHot } = useStory()
  const key = `relationship:${edge.id}`
  const look = useLookAny(edge.relationships.map((r) => `relationship:${r}`))
  const rel = idx.relationships.get(edge.id)
  const mv = useContext(MapViewContext)
  const own = idx.overrideOf(edge.id, mv.viewId)
  const [p0, c1, c2, p3] = edge.curve
  const toned = own.tone && !look.state ? toneColor(own.tone) : undefined
  const color = look.hot ? 'var(--poney-accent)' : toned ?? stateStroke(look.state, look.focused || mv.orthogonal ? 'var(--poney-story-line)' : 'var(--poney-story-rule)')
  const pts = edge.points
  const last = pts ? pts[pts.length - 1] : p3
  const before = pts ? pts[pts.length - 2] : c2
  const angle = Math.atan2(last.y - before.y, last.x - before.x)
  const end = { x: last.x - Math.cos(angle) * 8, y: last.y - Math.sin(angle) * 8 }
  const async = rel?.kind === 'publishes' || rel?.kind === 'subscribes'
  const pattern = own.line ?? (async ? 'dashed' : 'solid')
  const dash = look.state === 'removed' || pattern === 'dashed' ? '6 5' : pattern === 'dotted' ? '1.5 4' : undefined
  const d = pts ? roundedPath([...pts.slice(0, -1), end], 8) : `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${end.x} ${end.y}`
  const hit = pts ? roundedPath(pts, 8) : `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p3.x} ${p3.y}`
  const props = bind({ kind: 'relationship', id: edge.id }, rel?.label ?? edge.id)
  return (
    <g
      {...props}
      className={`poney-el ${lookClass(look)}`}
      onMouseEnter={() => {
        props.onMouseEnter?.()
        setHot(key)
      }}
      onMouseLeave={() => {
        props.onMouseLeave?.()
        setHot(null)
      }}
    >
      <path d={hit} fill="none" stroke="transparent" strokeWidth={16} />
      <path d={d} fill="none" stroke={color} strokeWidth={look.state || look.hot ? 2 : 1.4} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" />
      <Head x={last.x} y={last.y} angle={angle} color={color} />
    </g>
  )
}

/** Labels show where they help: on focused, changed or hovered lines. */
function EdgeLabel({ edge }: { edge: MapScene['edges'][number] }) {
  const s = useStory()
  const idx = useIndex()
  const mv = useContext(MapViewContext)
  const look = useLookAny(edge.relationships.map((r) => `relationship:${r}`))
  // Labels show where they carry meaning: focused, numbered, hovered, or changed in an unfocused map. An orthogonal map keeps room for every label, so it shows them all.
  const show = !look.hidden && (look.hot || s.allLabels || mv.orthogonal || !!edge.step || !!look.callout || (!!s.focus && look.focused) || (!s.focus && !!look.state))
  if (!show) return null
  const { x, y, w, h, text, sub } = edge.label
  const own = idx.overrideOf(edge.id, mv.viewId)
  const color = look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : own.tone ? toneColor(own.tone) : 'var(--poney-ink-2)'
  const line = look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : 'var(--poney-story-line)'
  // A label beside its curve points back to it, so it is never read as another line's.
  const lead = edge.leader
  const nearest = lead ? { x: Math.max(x, Math.min(x + w, lead.x)), y: Math.max(y, Math.min(y + h, lead.y)) } : undefined
  return (
    <g pointerEvents="none" className={`poney-story-el ${look.dim ? 'poney-story-dim' : ''}`}>
      {lead && nearest && (
        <>
          <line x1={nearest.x} y1={nearest.y} x2={lead.x} y2={lead.y} stroke={line} strokeWidth={1} strokeDasharray="2 3" />
          <circle cx={lead.x} cy={lead.y} r={2.5} fill={line} />
        </>
      )}
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} rx={11} fill="var(--poney-paper-raised)" stroke={look.hot ? 'var(--poney-accent)' : look.state ? `var(--poney-${look.state})` : mv.orthogonal ? 'none' : 'var(--poney-story-rule)'} />
      <text x={w / 2} y={15} textAnchor="middle" fontSize={12} fontWeight={500} fill={color}>
        {text}
      </text>
      {sub && (
        <text x={w / 2} y={29} textAnchor="middle" fontSize={11} fill="var(--poney-ink-3)">
          {sub}
        </text>
      )}
    </g>
    </g>
  )
}

function NodeCallout({ node }: { node: { entityId: string; x: number; y: number; members?: string[] } }) {
  const look = useLookAny([`entity:${node.entityId}`, ...(('depth' in node ? [] : node.members) ?? []).map((m) => `entity:${m}`)])
  if (!look.callout || look.hidden) return null
  return <CalloutBadge n={look.callout} x={node.x - 2} y={node.y - 2} hot={look.hot} />
}

function EdgeCallout({ edge }: { edge: MapScene['edges'][number] }) {
  const look = useLookAny(edge.relationships.map((r) => `relationship:${r}`))
  if (!look.callout || look.hidden) return null
  return <CalloutBadge n={look.callout} x={edge.label.x - 14} y={edge.label.y + edge.label.h / 2} hot={look.hot} />
}
