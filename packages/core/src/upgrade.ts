/**
 * Upgrades a document written for an earlier version of the format to the
 * current one. Every reader calls it before validating (validateDocument
 * does), so a file written for 0.1.0 opens as it is; anything that writes
 * the document writes the current version.
 *
 * 0.1.0 → 0.2.0: the names that follow the industry's terms.
 * - Entity kinds: "module" → "component" (C4), "queue" → "message-broker"; their
 *   styles too, with the old default labels ("Module", "Event bus") renamed.
 * - Data relation ends (crow's foot): "one" → "exactly-one", "many" → "zero-or-many".
 * - Use cases (UML): model.capabilities → model.useCases; the use case view's
 *   "capabilities" → "useCases"; refs "capability:…" → "useCase:…".
 * - Activities (UML): behaviour kind "process" → "activity"; the activity
 *   view's "process" → "activity"; nodes "start"/"end" → "initial"/"final".
 * - States: kind "normal" → "state".
 * - The tone "poney" → "accent"; the view category "capabilities" → "use-cases".
 *
 * 0.2.0 → 0.3.0: class diagrams (UML). Only new members and kinds: a 0.2.0
 * document is a valid 0.3.0 document with a new version.
 *
 * 0.3.0 → 0.4.0: design walkthroughs. Only new members and a new walkthrough
 * kind: a 0.3.0 document is a valid 0.4.0 document with a new version.
 *
 * 0.4.0 → 0.5.0: a change has a model of the system before it. Each change,
 * and each design with `source.base`, gets `before`: the model without what
 * its marks call new, with what `removed` held, and without the lines that
 * lose an end. `removed` goes. Each view a walkthrough shows that drew the
 * removed entities (a map, a class or deployment view, an extension view)
 * lists them, as the reader drew them before. Each mark gets the state that
 * the two models give.
 */

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : [])

const ENTITY_KIND: Record<string, string> = { module: 'component', queue: 'message-broker' }
/** The old default labels of those kinds; a label someone wrote themselves stays. */
const OLD_LABEL: Record<string, [string, string]> = { module: ['Module', 'Component'], queue: ['Event bus', 'Message broker'] }
const CARDINALITY: Record<string, string> = { one: 'exactly-one', many: 'zero-or-many' }

/** The document in the current version: the same object when it is current already, else an upgraded copy. */
export function upgradeDocument(input: unknown): unknown {
  if (!isObject(input)) return input
  if (input.poneyVersion === '0.1.0') return to050(to040(to030(to020(input))))
  if (input.poneyVersion === '0.2.0') return to050(to040(to030(input)))
  if (input.poneyVersion === '0.3.0') return to050(to040(input))
  if (input.poneyVersion === '0.4.0') return to050(input)
  return input
}

function to030(input: Json): Json {
  return { ...input, poneyVersion: '0.3.0' }
}

function to040(input: Json): Json {
  return { ...input, poneyVersion: '0.4.0' }
}

function to050(input: Json): Json {
  const doc = JSON.parse(JSON.stringify(input)) as Json
  doc.poneyVersion = '0.5.0'
  const model = isObject(doc.model) ? doc.model : {}
  const views = new Map(list(doc.views).map((v) => [v.id, v]))
  for (const w of list(doc.walkthroughs)) {
    const removed = isObject(w.removed) ? w.removed : {}
    delete w.removed
    const kind = w.kind ?? 'change'
    const source = isObject(w.source) ? w.source : {}
    if (kind === 'tour' || (kind === 'design' && !source.base)) continue
    const marks = list(w.marks)
    const added = new Set(marks.filter((m) => m.state === 'new').map((m) => m.ref))
    const before = beforeModel(model, added, removed)
    w.before = before
    const was = refKeys(before)
    const now = refKeys(model)
    for (const m of marks) {
      const ref = typeof m.ref === 'string' ? m.ref : ''
      if (now.has(ref) && !was.has(ref)) m.state = 'new'
      else if (was.has(ref) && !now.has(ref)) m.state = 'removed'
      else if (was.has(ref) && now.has(ref) && m.state !== 'changed') m.state = 'changed'
    }
    // The views that drew the removed entities and relationships list them.
    const gone = list(removed.entities).map((e) => e.id)
    const goneLines = list(removed.relationships).map((r) => r.id)
    if (!gone.length && !goneLines.length) continue
    const shown = [w.overview, ...list(w.scenes).map((sc) => sc.view)].map((v) => (typeof v === 'string' ? views.get(v) : v)).filter(isObject)
    for (const v of shown) {
      if (!['map', 'class', 'deployment', 'extension'].includes(v.type as string)) continue
      // An extension view that lists no entities draws them all.
      if (Array.isArray(v.entities) && v.entities.length) for (const id of gone) if (!v.entities.includes(id)) v.entities.push(id)
      if (Array.isArray(v.relationships)) for (const id of goneLines) if (!v.relationships.includes(id)) v.relationships.push(id)
    }
  }
  return doc
}

/** The model before a 0.4.0 change: the model without what is new, with what was removed, and with every reference that still resolves. */
function beforeModel(model: Json, added: Set<unknown>, removed: Json): Json {
  const m = JSON.parse(JSON.stringify(model)) as Json
  const keep = (prefix: string) => (x: Json) => !added.has(`${prefix}${x.id}`)
  m.entities = [...list(m.entities).filter(keep('entity:')), ...list(removed.entities)]
  m.relationships = [...list(m.relationships).filter(keep('relationship:')), ...list(removed.relationships)]
  m.dataTypes = list(m.dataTypes)
    .filter(keep('dataType:'))
    .map((t) => ({ ...t, fields: list(t.fields).filter((f) => !added.has(`dataType:${t.id}#${f.name}`)) }))
  m.dataRelations = list(m.dataRelations).filter(keep('dataRelation:'))
  m.dataFlows = list(m.dataFlows).filter(keep('dataFlow:'))
  m.useCases = list(m.useCases).filter(keep('useCase:'))
  const transitions = list(removed.transitions)
  m.behaviors = list(m.behaviors)
    .filter(keep('behavior:'))
    .map((b) => {
      const inner = (kind: string) => (x: Json) => !added.has(`${kind}:${b.id}:${x.id}`)
      if (b.kind === 'interaction') return { ...b, steps: withoutNewSteps(list(b.steps), (s) => added.has(`${s.type === 'fragment' ? 'fragment' : 'message'}:${b.id}:${s.id}`)) }
      if (b.kind === 'activity') return { ...b, nodes: list(b.nodes).filter(inner('activityNode')), flows: list(b.flows).filter(inner('activityFlow')) }
      if (b.kind === 'state-machine')
        return {
          ...b,
          states: list(b.states).filter(inner('state')),
          transitions: [...list(b.transitions).filter(inner('transition')), ...transitions.filter((t) => t.stateMachine === b.id).map((t) => t.transition).filter(isObject)],
        }
      return b
    })
  // Removing an element can leave another without what it needs: repeat until nothing changes.
  for (let size = -1; size !== JSON.stringify(m).length; ) {
    size = JSON.stringify(m).length
    prune(m)
  }
  for (const k of Object.keys(m)) if (Array.isArray(m[k]) && !(m[k] as unknown[]).length) delete m[k]
  return m
}

/** The steps without the new ones. The steps of a new fragment stay, in its place. */
function withoutNewSteps(steps: Json[], isNew: (s: Json) => boolean): Json[] {
  return steps.flatMap((s) => {
    if (s.type === 'fragment') {
      const branches = list(s.branches).map((br) => ({ ...br, steps: withoutNewSteps(list(br.steps), isNew) }))
      return isNew(s) ? branches.flatMap((br) => br.steps) : [{ ...s, branches }]
    }
    return isNew(s) ? [] : [s]
  })
}

/** Removes each reference to an element that is not in the model, and each element that cannot be without it. */
function prune(m: Json) {
  const entities = new Set(list(m.entities).map((e) => e.id))
  const ids = (k: string) => new Set(list(m[k]).map((x) => x.id))
  const tables = new Map(list(m.dataTypes).map((t) => [t.id, t]))
  const relationships = ids('relationships')
  const dropMissing = (x: Json, key: string, known: Set<unknown>) => {
    if (x[key] !== undefined && !known.has(x[key])) delete x[key]
  }
  const only = (v: unknown, known: Set<unknown>) => (Array.isArray(v) ? v.filter((x) => known.has(x)) : v)

  for (const e of list(m.entities)) dropMissing(e, 'parent', entities)
  m.relationships = list(m.relationships)
    .filter((r) => entities.has(r.source) && entities.has(r.target))
    .map((r) => ({ ...r, ...(Array.isArray(r.data) ? { data: only(r.data, new Set(tables.keys())) } : {}) }))
  for (const t of list(m.dataTypes)) {
    dropMissing(t, 'ownedBy', entities)
    dropMissing(t, 'storedIn', entities)
    for (const f of list(t.fields)) {
      const ref = isObject(f.references) ? f.references : undefined
      if (ref && !list(tables.get(ref.dataType)?.fields).some((g) => g.name === ref.field)) delete f.references
    }
  }
  m.dataRelations = list(m.dataRelations)
    .filter((r) => tables.has(r.from) && tables.has(r.to))
    .map((r) => {
      if (r.via !== undefined && ![r.from, r.to].some((id) => list(tables.get(id)?.fields).some((f) => f.name === r.via))) delete r.via
      return r
    })
  m.dataFlows = list(m.dataFlows)
    .filter((f) => entities.has(f.source) && entities.has(f.target))
    .map((f) => {
      dropMissing(f, 'via', relationships)
      return { ...f, data: only(f.data, new Set(tables.keys())) }
    })
    .filter((f) => !Array.isArray(f.data) || f.data.length > 0)

  m.behaviors = list(m.behaviors).flatMap((b) => {
    if (b.kind === 'interaction') {
      const participants = new Set(only(b.participants, entities) as unknown[])
      const steps = pruneSteps(list(b.steps), participants, relationships, new Set(tables.keys()))
      return participants.size >= 2 && steps.length ? [{ ...b, participants: [...participants], steps }] : []
    }
    if (b.kind === 'activity') {
      const nodes = list(b.nodes)
      for (const n of nodes) dropMissing(n, 'performedBy', entities)
      const known = new Set(nodes.map((n) => n.id))
      const flows = list(b.flows).filter((f) => known.has(f.from) && known.has(f.to))
      const initial = nodes.filter((n) => n.kind === 'initial').length === 1
      return initial && nodes.length >= 2 && flows.length ? [{ ...b, flows }] : []
    }
    if (b.kind === 'state-machine') {
      dropMissing(b, 'subject', new Set(tables.keys()))
      dropMissing(b, 'owner', entities)
      dropMissing(b, 'enumeration', entities)
      const states = list(b.states)
      const known = new Set(states.map((s) => s.id))
      for (const st of states) dropMissing(st, 'parent', known)
      const transitions = list(b.transitions).filter((t) => known.has(t.from) && known.has(t.to))
      for (const t of transitions) dropMissing(t, 'triggeredBy', entities)
      // A choice with no way out is not a state the system had.
      const kept = states.filter((st) => st.kind !== 'choice' || transitions.some((t) => t.from === st.id))
      const initial = kept.filter((st) => st.kind === 'initial' && st.parent === undefined).length === 1
      return initial && kept.length >= 2 && transitions.length ? [{ ...b, states: kept, transitions }] : []
    }
    if (b.kind === 'timeline') for (const item of list(b.items)) dropMissing(item, 'entity', entities)
    return [b]
  })
  const behaviors = ids('behaviors')
  const useCases = ids('useCases')
  m.useCases = list(m.useCases)
    .map((c) => ({ ...c, actors: only(c.actors, entities), supporting: only(c.supporting, entities), realizedBy: only(c.realizedBy, entities), behaviors: only(c.behaviors, behaviors), includes: only(c.includes, useCases) }))
    .filter((c) => Array.isArray(c.actors) && c.actors.length > 0)
}

function pruneSteps(steps: Json[], participants: Set<unknown>, relationships: Set<unknown>, tables: Set<unknown>): Json[] {
  return steps.flatMap((s) => {
    if (s.type === 'fragment') {
      const branches = list(s.branches).map((br) => ({ ...br, steps: pruneSteps(list(br.steps), participants, relationships, tables) }))
      return branches.some((br) => br.steps.length) ? [{ ...s, branches }] : []
    }
    if (!participants.has(s.from) || !participants.has(s.to)) return []
    if (s.relationship !== undefined && !relationships.has(s.relationship)) delete s.relationship
    if (Array.isArray(s.data)) s.data = s.data.filter((d) => tables.has(d))
    return [s]
  })
}

/** Every ref key of a model as JSON, as marks name its elements. */
function refKeys(m: Json): Set<string> {
  const out = new Set<string>()
  const add = (prefix: string, items: unknown) => list(items).forEach((x) => out.add(`${prefix}${x.id}`))
  add('entity:', m.entities)
  add('relationship:', m.relationships)
  for (const t of list(m.dataTypes)) {
    out.add(`dataType:${t.id}`)
    for (const f of list(t.fields)) out.add(`dataType:${t.id}#${f.name}`)
  }
  add('dataRelation:', m.dataRelations)
  add('dataFlow:', m.dataFlows)
  add('useCase:', m.useCases)
  for (const b of list(m.behaviors)) {
    out.add(`behavior:${b.id}`)
    const walk = (steps: unknown) =>
      list(steps).forEach((s) => {
        out.add(`${s.type === 'fragment' ? 'fragment' : 'message'}:${b.id}:${s.id}`)
        list(s.branches).forEach((br) => walk(br.steps))
      })
    if (b.kind === 'interaction') walk(b.steps)
    add(`activityNode:${b.id}:`, b.nodes)
    add(`activityFlow:${b.id}:`, b.flows)
    add(`state:${b.id}:`, b.states)
    add(`transition:${b.id}:`, b.transitions)
  }
  return out
}

function to020(input: Json): Json {
  const doc = JSON.parse(JSON.stringify(input)) as Json
  doc.poneyVersion = '0.2.0'
  const model = isObject(doc.model) ? doc.model : undefined

  for (const e of list(model?.entities)) if (typeof e.kind === 'string' && ENTITY_KIND[e.kind]) e.kind = ENTITY_KIND[e.kind]

  for (const r of list(model?.dataRelations))
    for (const end of ['fromCardinality', 'toCardinality'])
      if (typeof r[end] === 'string' && CARDINALITY[r[end] as string]) r[end] = CARDINALITY[r[end] as string]

  if (model && 'capabilities' in model) {
    model.useCases = model.capabilities
    delete model.capabilities
  }

  for (const b of list(model?.behaviors)) {
    if (b.kind === 'process') {
      b.kind = 'activity'
      for (const n of list(b.nodes)) n.kind = n.kind === 'start' ? 'initial' : n.kind === 'end' ? 'final' : n.kind
    }
    if (b.kind === 'state-machine') for (const s of list(b.states)) if (s.kind === 'normal') s.kind = 'state'
  }

  const presentation = isObject(doc.presentation) ? doc.presentation : undefined
  const kinds = isObject(presentation?.kinds) ? presentation.kinds : undefined
  if (kinds)
    for (const [from, to] of Object.entries(ENTITY_KIND)) {
      if (!(from in kinds)) continue
      const style = kinds[from]
      if (isObject(style) && style.label === OLD_LABEL[from][0]) style.label = OLD_LABEL[from][1]
      kinds[to] = style
      delete kinds[from]
    }

  // Views, also those written inside walkthrough scenes.
  const views = [...list(doc.views), ...list(doc.walkthroughs).flatMap((w) => [w.overview, ...list(w.scenes).map((s) => s.view)]).filter(isObject)]
  for (const v of views) {
    if (v.type === 'usecase' && 'capabilities' in v) {
      v.useCases = v.capabilities
      delete v.capabilities
    }
    if (v.category === 'capabilities') v.category = 'use-cases'
    if (v.type === 'activity' && 'process' in v) {
      v.activity = v.process
      delete v.process
    }
  }

  return renameDeep(doc) as Json
}

/** Everywhere: refs "capability:…" become "useCase:…", and the tone "poney" becomes "accent". */
function renameDeep(value: unknown, key?: string): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('capability:')) return `useCase:${value.slice('capability:'.length)}`
    if (key === 'tone' && value === 'poney') return 'accent'
    return value
  }
  if (Array.isArray(value)) return value.map((v) => renameDeep(v, key))
  if (isObject(value)) {
    for (const [k, v] of Object.entries(value)) value[k] = renameDeep(v, k)
    return value
  }
  return value
}
