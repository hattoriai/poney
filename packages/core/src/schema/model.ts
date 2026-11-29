import { z } from 'zod'
import { object } from './strict'

/**
 * Layer 1 — the semantic model.
 *
 * Describes the software itself, independent of any diagram. Every element
 * has a stable identifier so that views, presentation, commands and external
 * tools can reference it without duplicating its definition.
 */

/** Stable identifiers: lowercase, readable, and safe to use in URLs. */
export const Id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-_.]*$/, 'Identifiers use lowercase letters, digits, "-", "_" and "."')
export type Id = z.infer<typeof Id>

export const SourceRef = object({
  /** Repository-relative path. */
  path: z.string(),
  line: z.number().int().positive().optional(),
  symbol: z.string().optional(),
  /** The repository the path is in, by its id in `project.repositories`. Default: the entity's repository. */
  repository: z.string().optional(),
})
export type SourceRef = z.infer<typeof SourceRef>

export const Metadata = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]))

/**
 * Extension data ("facets") on an element, keyed by extension name. Core
 * readers that do not know an extension must keep its data unchanged.
 */
export const Ext = z.record(z.string(), z.unknown())
export type Ext = z.infer<typeof Ext>

/** An extension-defined kind: "<extension>/<kind>", e.g. "ownership/team". */
export const ExtensionKind = z.string().regex(/^[a-z][a-z0-9-]*\/[a-z][a-z0-9-]*$/, 'Extension kinds look like "extension/kind"')

export const CoreEntityKind = z.enum([
  'person', // a human who uses the system
  'system', // a software system, often containing other entities
  'web-app', // a user interface in a browser
  'mobile-app', // an app on a phone or a tablet (C4)
  'desktop-app', // an app installed on a computer (C4)
  'service', // a deployable backend process
  'gateway', // an edge proxy or API gateway
  'database', // a relational or document store
  'cache', // an in-memory key-value store
  'message-broker', // a message queue, broker or event bus (RabbitMQ, Kafka, NATS…)
  'external', // a system outside our ownership
  'component', // a part of the code inside a running program (C4's component): a module, class or package
  'interface', // a contract implemented by modules
  'library', // a shared library
  'class', // a class in the code (UML): its attributes and operations go in the entity
  'enumeration', // an enum in the code (UML enumeration): its values go in `literals`
  'deployment-node', // where software runs (UML and C4 deployment node): a cloud region, a cluster, a server, a container; nodes nest with `parent`
])
export type CoreEntityKind = z.infer<typeof CoreEntityKind>
/** A core kind, or a kind defined by an extension. */
export const EntityKind = z.union([CoreEntityKind, ExtensionKind])
export type EntityKind = CoreEntityKind | (string & {})

/** Who can see a member of a class (UML): +, #, - and ~. */
export const Visibility = z.enum(['public', 'protected', 'private', 'package'])
export type Visibility = z.infer<typeof Visibility>

/** A UML attribute: a value that a class holds. */
export const Attribute = object({
  name: z.string().min(1),
  type: z.string().optional(),
  visibility: Visibility.optional(),
  /** A class-level (static) attribute. */
  static: z.boolean().optional(),
})
export type Attribute = z.infer<typeof Attribute>

/** A UML operation: a method of a class or an interface. */
export const Operation = object({
  name: z.string().min(1),
  /** The parameters as written in a diagram, e.g. "order: Order, amount: Money". */
  parameters: z.string().optional(),
  /** The return type. */
  returns: z.string().optional(),
  visibility: Visibility.optional(),
  static: z.boolean().optional(),
  abstract: z.boolean().optional(),
})
export type Operation = z.infer<typeof Operation>

export const Entity = object({
  id: Id,
  kind: EntityKind,
  name: z.string().min(1),
  /** One line that says what this is for, in plain language. */
  summary: z.string(),
  description: z.string().optional(),
  /** Containment: a service inside a system, a module inside a service. */
  parent: Id.optional(),
  /** The repository its code is in, by its id in `project.repositories`. Default: its parent's. */
  repository: Id.optional(),
  technology: z.string().optional(),
  tags: z.array(z.string()).default([]),
  sourceRefs: z.array(SourceRef).default([]),
  /** A `class` that cannot be created on its own (UML). */
  abstract: z.boolean().optional(),
  /** Of a `class`, an `interface` or an `enumeration`: what it holds (UML attributes). */
  attributes: z.array(Attribute).optional(),
  /** Of a `class`, an `interface` or an `enumeration`: what it does (UML operations). */
  operations: z.array(Operation).optional(),
  /** Of an `enumeration`: its values, in order (UML enumeration literals). */
  literals: z.array(z.string().min(1)).optional(),
  metadata: Metadata.default({}),
  ext: Ext.default({}),
})
export type Entity = z.infer<typeof Entity>

export const CoreRelationshipKind = z.enum([
  'uses', // a person uses an interface
  'calls', // synchronous request / response
  'reads',
  'writes',
  'reads-writes',
  'publishes', // asynchronous, fire-and-forget
  'subscribes',
  'depends-on', // compile-time / structural dependency (UML dependency)
  'implements', // a class realizes an interface (UML realization)
  'extends', // a class inherits from a class, or an interface from an interface (UML generalization)
  'association', // one class holds or knows another (UML)
  'aggregation', // the source holds the target, which can live without it (UML)
  'composition', // the source owns the target, which lives and dies with it (UML)
  'deployed-on', // the source runs on the target, a deployment node (UML deployment)
])
export type CoreRelationshipKind = z.infer<typeof CoreRelationshipKind>
export const RelationshipKind = z.union([CoreRelationshipKind, ExtensionKind])
export type RelationshipKind = CoreRelationshipKind | (string & {})

/** How many objects are at one end of an association (UML multiplicity): "1", "0..1", "*", "1..*". */
export const Multiplicity = z.string().regex(/^(\d+|\*)(\.\.(\d+|\*))?$/, 'A multiplicity looks like "1", "0..1", "*" or "1..*"')

export const Relationship = object({
  id: Id,
  kind: RelationshipKind,
  source: Id,
  target: Id,
  /** Short verb phrase, e.g. "Authorizes payments". */
  label: z.string(),
  description: z.string().optional(),
  protocol: z.string().optional(),
  /** Data types that travel along this relationship. */
  data: z.array(Id).default([]),
  /** Of an association, aggregation or composition: how many objects are at each end. */
  multiplicity: object({ source: Multiplicity.optional(), target: Multiplicity.optional() }).optional(),
  metadata: Metadata.default({}),
  ext: Ext.default({}),
})
export type Relationship = z.infer<typeof Relationship>

export const Field = object({
  name: z.string(),
  type: z.string(),
  description: z.string().optional(),
  primaryKey: z.boolean().default(false),
  nullable: z.boolean().default(false),
  unique: z.boolean().default(false),
  /** A foreign key to another data type (table) and field. */
  references: object({ dataType: Id, field: z.string() }).optional(),
})
export type Field = z.infer<typeof Field>

export const DataTypeKind = z.enum(['table', 'record', 'event', 'document'])

export const DataType = object({
  id: Id,
  kind: DataTypeKind,
  name: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  fields: z.array(Field).default([]),
  /** The entity that owns this data (writes the source of truth). */
  ownedBy: Id.optional(),
  /** Where the data is stored, for tables and documents. */
  storedIn: Id.optional(),
  sourceRefs: z.array(SourceRef).default([]),
  ext: Ext.default({}),
})
export type DataType = z.infer<typeof DataType>

/** Ends of a relationship between tables, as crow's foot notation names them. */
export const Cardinality = z.enum(['exactly-one', 'zero-or-one', 'one-or-many', 'zero-or-many'])
export type Cardinality = z.infer<typeof Cardinality>

export const DataRelation = object({
  id: Id,
  from: Id,
  to: Id,
  fromCardinality: Cardinality,
  toCardinality: Cardinality,
  label: z.string(),
  /** The foreign key field on `from` or `to` that implements the relation. */
  via: z.string().optional(),
  /** Logical relations cross a service boundary and have no database constraint. */
  logical: z.boolean().default(false),
})
export type DataRelation = z.infer<typeof DataRelation>

/** A movement of data between two entities. Direction is the data's direction. */
export const DataFlow = object({
  id: Id,
  source: Id,
  target: Id,
  data: z.array(Id).min(1),
  label: z.string(),
  description: z.string().optional(),
  /** The relationship that carries this flow, when one exists. */
  via: Id.optional(),
})
export type DataFlow = z.infer<typeof DataFlow>

// ─── Behaviors ──────────────────────────────────────────────────────────────

export const MessageKind = z.enum(['call', 'return', 'async', 'self'])

export const Message = object({
  type: z.literal('message'),
  id: Id,
  kind: MessageKind,
  from: Id,
  to: Id,
  label: z.string(),
  description: z.string().optional(),
  relationship: Id.optional(),
  data: z.array(Id).default([]),
})
export type Message = z.infer<typeof Message>

/**
 * UML combined fragments: `alt` (one branch runs), `opt` (the branch runs when
 * its guard holds), `loop`, `par` (branches run at once), `break` (when its
 * guard holds, the branch runs and the rest of the enclosing steps do not) and
 * `critical` (the steps run as one, with nothing in between).
 */
export const FragmentKind = z.enum(['alt', 'opt', 'loop', 'par', 'break', 'critical'])
export type FragmentKind = z.infer<typeof FragmentKind>

export type Fragment = {
  type: 'fragment'
  id: string
  kind: FragmentKind
  label: string
  branches: { guard: string; steps: Step[] }[]
}
export type Step = Message | Fragment

export const Fragment: z.ZodType<Fragment, z.ZodTypeDef, unknown> = z.lazy(() =>
  object({
    type: z.literal('fragment'),
    id: Id,
    kind: FragmentKind,
    label: z.string(),
    branches: z.array(object({ guard: z.string(), steps: z.array(Step) })).min(1),
  }),
)
export const Step: z.ZodType<Step, z.ZodTypeDef, unknown> = z.lazy(() =>
  z.union([Message, Fragment]),
)

export const Interaction = object({
  kind: z.literal('interaction'),
  id: Id,
  name: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  /** Ordered participants, left to right. */
  participants: z.array(Id).min(2),
  steps: z.array(Step).min(1),
})
export type Interaction = z.infer<typeof Interaction>

export const ActivityNode = object({
  id: Id,
  kind: z.enum(['initial', 'final', 'action', 'decision', 'merge', 'fork', 'join']),
  label: z.string(),
  description: z.string().optional(),
  /** The entity that performs this step — becomes a swimlane. */
  performedBy: Id.optional(),
  /** A terminal node that ends in failure. */
  outcome: z.enum(['success', 'failure']).optional(),
})
export type ActivityNode = z.infer<typeof ActivityNode>

export const ActivityFlow = object({
  id: Id,
  from: Id,
  to: Id,
  guard: z.string().optional(),
})
export type ActivityFlow = z.infer<typeof ActivityFlow>

/** A UML activity: actions, decisions and the flows between them. */
export const Activity = object({
  kind: z.literal('activity'),
  id: Id,
  name: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  nodes: z.array(ActivityNode).min(2),
  flows: z.array(ActivityFlow).min(1),
})
export type Activity = z.infer<typeof Activity>

/**
 * A state (UML). `choice` is UML's choice pseudostate: a point where the
 * guards of the transitions out of it pick the next state.
 */
export const State = object({
  id: Id,
  kind: z.enum(['initial', 'state', 'final', 'choice']),
  name: z.string(),
  description: z.string().optional(),
  /** The composite state this one is inside. */
  parent: Id.optional(),
  entryActions: z.array(z.string()).default([]),
  exitActions: z.array(z.string()).default([]),
  outcome: z.enum(['success', 'failure', 'neutral']).default('neutral'),
})
export type State = z.infer<typeof State>

export const Transition = object({
  id: Id,
  from: Id,
  to: Id,
  event: z.string(),
  guard: z.string().optional(),
  actions: z.array(z.string()).default([]),
  description: z.string().optional(),
  /** The entity that raises the event. */
  triggeredBy: Id.optional(),
})
export type Transition = z.infer<typeof Transition>

export const StateMachine = object({
  kind: z.literal('state-machine'),
  id: Id,
  name: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  /** The data type whose lifecycle this describes, when there is one. */
  subject: Id.optional(),
  /** The entity that owns the lifecycle. */
  owner: Id.optional(),
  /** The enumeration in the code whose values are its states, when there is one. */
  enumeration: Id.optional(),
  states: z.array(State).min(2),
  transitions: z.array(Transition).min(1),
})
export type StateMachine = z.infer<typeof StateMachine>

/**
 * Something that happened at one moment on a timeline's row: a commit that
 * changed a class, a deploy, an error. It can link to the walkthrough that
 * explains it.
 */
export const TimelineEvent = object({
  /** When, in the timeline's unit. */
  at: z.number(),
  label: z.string().min(1).optional(),
  /** What it did to the row's subject: as a walkthrough marks it. */
  state: z.enum(['new', 'changed', 'removed']).optional(),
  /** The walkthrough that explains it, by id in this document. */
  walkthrough: Id.optional(),
  /** The scene of that walkthrough to open. */
  scene: Id.optional(),
})
export type TimelineEvent = z.infer<typeof TimelineEvent>

/**
 * One bar of a timeline: a task in a Gantt chart, or a span in a trace.
 * Without `end` it is a milestone: one point in time.
 */
export const TimelineItem = object({
  id: Id,
  label: z.string().min(1),
  /** Where it starts, in the timeline's unit. */
  start: z.number(),
  /** Where it ends. Omit for a milestone. */
  end: z.number().optional(),
  /** It has not ended: the bar runs to the end of the axis. */
  ongoing: z.boolean().optional(),
  /** Moments on this row, such as the changes to one class. */
  events: z.array(TimelineEvent).default([]),
  /** The item it is part of: a span's parent span, a task's summary task. */
  parent: Id.optional(),
  /** Where the item comes from, e.g. the log or the service that recorded it. */
  source: z.string().optional(),
  /** The entity that does the work. Its kind gives the bar its tone. */
  entity: Id.optional(),
  /** A short text drawn after the end of the bar, with a milestone mark. */
  milestone: z.string().optional(),
  description: z.string().optional(),
})
export type TimelineItem = z.infer<typeof TimelineItem>

/**
 * Work over time: a Gantt chart of tasks and milestones, or a trace of
 * spans. Times are plain numbers; `unit` says what they count.
 */
export const Timeline = object({
  kind: z.literal('timeline'),
  id: Id,
  name: z.string(),
  summary: z.string(),
  description: z.string().optional(),
  /** What a time counts, e.g. "ms", "days" or "order of work". */
  unit: z.string().optional(),
  /**
   * `linear` (the default): distance on the axis is time. `ordinal`: each
   * distinct time gets an equal step, so a busy week and a quiet year take
   * the same room, as in a history of commits.
   */
  scale: z.enum(['linear', 'ordinal']).default('linear'),
  /** Labels on the axis, such as dates, versions or commits. */
  ticks: z.array(object({ at: z.number(), label: z.string().min(1) })).default([]),
  items: z.array(TimelineItem).min(1),
})
export type Timeline = z.infer<typeof Timeline>

export const Behavior = z.discriminatedUnion('kind', [Interaction, Activity, StateMachine, Timeline])
export type Behavior = z.infer<typeof Behavior>

/** A use case (UML): something an actor does with the system. */
export const UseCase = object({
  id: Id,
  name: z.string(),
  summary: z.string(),
  area: z.string(),
  actors: z.array(Id).min(1),
  /** Supporting actors, usually external systems. */
  supporting: z.array(Id).default([]),
  realizedBy: z.array(Id).default([]),
  behaviors: z.array(Id).default([]),
  includes: z.array(Id).default([]),
  ext: Ext.default({}),
})
export type UseCase = z.infer<typeof UseCase>

export const SemanticModel = object({
  entities: z.array(Entity).default([]),
  relationships: z.array(Relationship).default([]),
  dataTypes: z.array(DataType).default([]),
  dataRelations: z.array(DataRelation).default([]),
  dataFlows: z.array(DataFlow).default([]),
  behaviors: z.array(Behavior).default([]),
  useCases: z.array(UseCase).default([]),
})
export type SemanticModel = z.infer<typeof SemanticModel>
