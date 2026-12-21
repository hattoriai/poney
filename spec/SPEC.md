# The Poney format

**Version 0.4.0 — internal draft.** This is the working description of the format that the Poney tools read and write. It is not a public standard and makes no compatibility promise: it changes without notice until a party outside this project needs to read or write it.

Poney describes software: its parts, how they connect, what data they hold and move, how they behave, and what people can do with them. A Poney document holds one model of a system and any number of views of that model. The format does not depend on any renderer, programming language or UI library.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as described in RFC 2119.

---

## 1. Design principles

1. **Describe once, view many times.** The semantic model defines each element once. Views reference elements by identifier and never copy them.
2. **Meaning, arrangement and appearance are separate.** The *model* says what the software is. *Views* say what one diagram shows and how it is organized. *Presentation* says how things look. A change in one layer does not require a change in another.
3. **Diagram types keep their own structure.** A sequence diagram keeps message order and conditional fragments. An entity relationship diagram keeps keys and cardinality. A state machine keeps events, guards and actions. The format does not force them into one generic graph.
4. **Plain JSON.** Every document is a JSON value. Any language can read it, write it and check it with the rules in section 9.
5. **Open to extension.** Extensions add kinds, data and view types under their own namespace (section 8). They never change the meaning of core elements.

## 2. Conformance

A **reader** is any program that loads Poney documents. A conforming reader:

1. MUST accept every document that satisfies sections 3 to 9 for the extensions it knows.
2. MUST reject a document that breaks a rule marked as an error.
3. MUST keep data it does not understand (unknown extension data, unknown optional extensions) when it writes the document back.
4. SHOULD report problems with the path of the offending value (section 9.4).

A **writer** MUST produce documents that a conforming reader accepts.

The conformance suite in `spec/conformance/` lists valid and invalid documents and the error paths a reader should report. A reader in any language proves conformance by running it.

## 3. Document

### 3.1 Files

A Poney document is stored in a file with the extension **`.poney`**. The content is one JSON value, in UTF-8. The proposed media type is `application/vnd.poney+json`. Readers SHOULD also accept the same content in a `.json` file.

### 3.2 Members

A document is a JSON object with these members:

| Member | Type | Required | Meaning |
|---|---|---|---|
| `poneyVersion` | string | yes | Format version. For this specification: `"0.4.0"`. A reader MUST also accept `"0.1.0"`, `"0.2.0"` and `"0.3.0"` documents and upgrade them (section 11). |
| `project` | Project | yes | What the document describes. |
| `extensions` | ExtensionUse[] | no, default `[]` | Extensions the document uses (section 8). |
| `model` | Model | no, default empty | The semantic model (section 5). |
| `views` | View[] | no, default `[]` | Diagram views (section 6). |
| `walkthroughs` | Walkthrough[] | no, default `[]` | Stories that explain a change, a codebase or a design (section 5.8). |
| `presentation` | Presentation | no, default styles | Rendering hints (section 7). |

A document can be **stand-alone**: one walkthrough with the few elements it talks about, its views written inside its scenes, and no presentation. This is the usual form for a document an agent writes.

**Project:** `id` (identifier), `name`, `description` (default empty), optional `repository` (where the document's own code is, e.g. a Git address), `repositories` (default `[]`), optional `defaultView` (the id of the view to open first).

**Repositories.** A system's code can be in several repositories. `repositories` lists them: `[{ id, url?, description? }]`. Entities, source references, code blocks and proof name one by its `id` in their `repository` member. A reference with no repository is in the document's main repository: the one the reader checks first. A document with one listed repository or none has only the main one.

Members marked with a default MAY be omitted. A reader MUST treat an omitted member as its default. The **canonical form** of a document has every default filled in. `spec/poney.schema.json` gives the shape and the defaults of every member.

## 4. Identifiers

Every element that other elements reference has an `id`. An identifier:

- MUST match `^[a-z0-9][a-z0-9-_.]*$` (lowercase letters, digits, `-`, `_` and `.`; it starts with a letter or digit);
- MUST be unique in its collection (rule R1);
- SHOULD be stable: tools that change a document SHOULD NOT rename identifiers, because views, presentation, links and other documents refer to them.

Identifiers are not shown to people. Names (`name`, `label`, `title`) are.

## 5. The semantic model

`model` has seven collections. Only `entities` and `relationships` are required; the others default to `[]`.

### 5.1 Entities

An entity is a part of the system or of its surroundings.

| Member | Type | Meaning |
|---|---|---|
| `id` | identifier | |
| `kind` | string | A core kind (below) or an extension kind `"<extension>/<kind>"`. |
| `name` | string | Human name, e.g. "Payment service". |
| `summary` | string | One line on what it is for. |
| `description` | string? | Longer explanation. |
| `parent` | identifier? | The entity that contains this one. |
| `repository` | identifier? | The repository its code is in (section 3.2). Default: its parent's, else the main repository. |
| `technology` | string? | e.g. "Go", "PostgreSQL 16". |
| `tags` | string[] | Default `[]`. |
| `sourceRefs` | SourceRef[] | Where it lives in code. Default `[]`. |
| `abstract` | boolean? | Of a `class`: it cannot be created on its own (UML). |
| `attributes` | Attribute[]? | Of a `class`, an `interface` or an `enumeration`: what it holds (UML). |
| `operations` | Operation[]? | Of a `class`, an `interface` or an `enumeration`: what it does (UML). |
| `literals` | string[]? | Of an `enumeration`: its values, in order (UML enumeration literals). |
| `metadata` | object | String, number or boolean values. Default `{}`. |
| `ext` | object | Extension data by extension name (section 8). Default `{}`. |

Core kinds: `person`, `system`, `web-app`, `mobile-app`, `desktop-app`, `service`, `gateway`, `database`, `cache`, `message-broker`, `external`, `component`, `interface`, `library`, `class`, `enumeration`, `deployment-node`. They follow the C4 model where it names them: a `component` is a part of the code inside a running program (a module, class or package), and a `message-broker` is a message queue, broker or event bus. A `web-app` runs in a browser, a `mobile-app` on a phone or a tablet, and a `desktop-app` is installed on a computer. A `class` is a class in the code, as UML names it; a struct or a record with methods is a class too. An `enumeration` is an enum in the code, a type whose values are a fixed list. A `deployment-node` is a place where software runs (UML and C4): a cloud account, a region, a cluster, a server, a container or a function host; its `technology` says which, and nodes nest with `parent`.

**Attribute:** `name`, optional `type`, optional `visibility` (`public`, `protected`, `private`, `package`; drawn `+`, `#`, `-`, `~`), optional `static`.

**Operation:** `name`, optional `parameters` (as written in a diagram, e.g. `order: Order, amount: Money`), optional `returns`, optional `visibility`, optional `static`, optional `abstract`.

A class diagram is for a reader, not a copy of the code: an entity SHOULD list the members that its explanation needs, not every member it has.

**SourceRef:** `path` (relative to the root of its repository), optional `line` (positive integer), `symbol`, `repository` (the id of a repository in `project.repositories`; default: the entity's repository).

**Containment.** `parent` builds a tree: a system contains services, a service contains modules.

### 5.2 Relationships

A relationship is a lasting connection between two entities.

`id`, `kind`, `source`, `target`, `label` (short verb phrase, e.g. "Authorizes payments"), optional `description`, optional `protocol`, `data` (identifiers of data types that travel along it, default `[]`), optional `multiplicity`, `metadata`, `ext`.

Core kinds: `uses`, `calls` (request and response), `reads`, `writes`, `reads-writes`, `publishes`, `subscribes` (asynchronous), `depends-on` (structural, in code; UML dependency), `implements` (UML realization), `extends` (UML generalization: a class inherits from a class, or an interface from an interface), `association` (one class holds or knows another), `aggregation` (the source holds the target, which can live without it), `composition` (the source owns the target, which lives and dies with it), `deployed-on` (the source runs on the target, a deployment node; UML deployment). Extensions MAY add `"<extension>/<kind>"`.

**Multiplicity** (UML), of an `association`, `aggregation` or `composition` only: `{ source?, target? }`, how many objects are at each end: `1`, `0..1`, `*`, `1..*`, `2..5`.

The direction is from `source` to `target` as the label reads: "Order service *calls* Payment service".

### 5.3 Data types and fields

A data type is a shape of data: a table, a record in transit, an event or a document.

`id`, `kind` (`table`, `record`, `event`, `document`), `name`, `summary`, optional `description`, `fields` (default `[]`), optional `ownedBy` (the entity that writes the source of truth), optional `storedIn` (the entity where it rests), `sourceRefs`, `ext`.

**Field:** `name` (unique within the data type), `type` (free text, e.g. `"uuid"`, `"timestamptz"`, `"CartLine[]"`), optional `description`, `primaryKey`, `nullable`, `unique` (booleans, default `false`), optional `references: { dataType, field }` for a foreign key.

### 5.4 Data relations

A data relation connects two data types, usually two tables.

`id`, `from`, `to`, `fromCardinality`, `toCardinality`, `label`, optional `via` (the field that implements it), `logical` (default `false`).

Cardinality values, as crow's foot notation names them: `exactly-one`, `zero-or-one`, `one-or-many`, `zero-or-many`.

Read a relation as: each `from` row *label* `toCardinality` `to` rows; each `to` row belongs to `fromCardinality` `from` rows. `logical: true` means the relation crosses a storage boundary and no database constraint enforces it.

### 5.5 Data flows

A data flow is data moving from one entity to another. Its direction is the direction of the data, which can differ from the direction of the call that carries it (a read returns data to the caller).

`id`, `source`, `target`, `data` (at least one data type identifier), `label`, optional `description`, optional `via` (the relationship that carries it).

### 5.6 Behaviors

`behaviors` holds four kinds of behavior, told apart by `kind`.

#### 5.6.1 Interaction (`"kind": "interaction"`)

An ordered exchange of messages: a sequence.

`id`, `name`, `summary`, optional `description`, `participants` (at least two entity identifiers, in display order), `steps` (at least one Step).

A **Step** is a Message or a Fragment, in reading order.

- **Message:** `"type": "message"`, `id`, `kind` (`call`: the sender waits; `return`: the answer to an earlier call; `async`: sent without waiting; `self`: work inside one participant), `from`, `to`, `label`, optional `description`, optional `relationship` (the relationship it travels along), `data` (default `[]`).
- **Fragment:** `"type": "fragment"`, `id`, `kind` (`alt`: exactly one branch runs; `opt`: the single branch runs only when its guard holds; `loop`: the branch repeats; `par`: the branches run at the same time; `break`: when its single branch's guard holds, the branch runs and the rest of the enclosing fragment, or of the interaction, does not; `critical`: the steps of its first branch run as one, with nothing in between, and any other branches are options taken instead), `label`, `branches` (at least one `{ guard, steps }`).

Fragments nest. Message order is the depth-first order of steps. Message and fragment identifiers are unique within the interaction.

#### 5.6.2 Activity (`"kind": "activity"`)

A flow of activities: a flowchart or activity diagram.

`id`, `name`, `summary`, optional `description`, `nodes` (at least two), `flows` (at least one).

**Node:** `id`, `kind` (`initial`, `final`, `action`, `decision`, `merge`, `fork`, `join`, as in UML activity diagrams), `label`, optional `description`, optional `performedBy` (an entity; renderers use it for swimlanes), optional `outcome` (`success` or `failure`, for end nodes).

**Flow:** `id`, `from`, `to`, optional `guard` (the answer that takes this flow, for flows out of a decision). Flows MAY form loops.

#### 5.6.3 State machine (`"kind": "state-machine"`)

The lifecycle of one thing.

`id`, `name`, `summary`, optional `description`, optional `subject` (the data type whose lifecycle this is), optional `owner` (the entity that owns the lifecycle), optional `enumeration` (an entity of kind `enumeration` whose literals are its states, when the code keeps the state in one), `states` (at least two), `transitions` (at least one).

**State:** `id`, `kind` (`initial`, `state`, `final`, `choice`), `name`, optional `description`, optional `parent` (the composite state it is inside), `entryActions` and `exitActions` (default `[]`), `outcome` (`success`, `failure`, `neutral`; default `neutral`).

**Composite states.** A state of kind `state` that other states name as their `parent` is a *composite state* (UML): while the machine is in one of the states inside it, it is also in the composite state. A composite state MAY have its own `initial` state, where a transition into the composite state continues, and its own `final` states. A transition MAY start or end at a composite state: one that leaves it leaves whichever state inside is current. A reader draws a composite state as a frame around the states inside it.

**Choice.** A state of kind `choice` is UML's choice pseudostate: the machine does not stay in it. The guards of the transitions out of it pick the next state, and one of them MAY be `else`. Those transitions usually have no event: their `event` MAY be empty.

**Transition:** `id`, `from`, `to`, `event` (what happens), optional `guard` (what must be true), `actions` (what is done, in order; default `[]`), optional `description`, optional `triggeredBy` (the entity that raises the event).

#### 5.6.4 Timeline (`"kind": "timeline"`)

Work over time: the tasks and milestones of a Gantt chart, the spans of a trace, or the history of a part of the code, change by change.

`id`, `name`, `summary`, optional `description`, optional `unit` (what a time counts, e.g. `ms`, `days` or `order of work`), `scale` (`linear` or `ordinal`, default `linear`), `ticks` (labels on the axis, `[{ at, label }]`, such as dates, versions or commits; default `[]`), `items` (at least one).

**Scale.** On a `linear` scale, distance along the axis is time. On an `ordinal` scale, the distinct times of the timeline (every `start`, `end`, event `at` and tick `at`) are placed in order at equal steps, so a busy week and a quiet year take the same room. A history of changes uses an ordinal scale, with one time per change.

**Item:** `id`, `label`, `start` (a number), optional `end` (a number, not less than `start`; without it the item is a milestone, one point in time), optional `parent` (the item it is part of: a span's parent span, a summary task), optional `source` (where the item comes from, e.g. the log that recorded it), optional `entity` (the entity that does the work), optional `milestone` (a short text drawn after the end of the item, with a milestone mark), optional `ongoing` (`true`: the item has not ended, and its bar runs to the end of the axis; it then has no `end`), `events` (default `[]`), optional `description`.

**Event:** a moment on an item's row: `at` (a number, within the item), optional `label`, optional `state` (`new`, `changed` or `removed`: what it did to the item, as a walkthrough marks it), optional `walkthrough` (the id of the walkthrough that explains it, usually in this document) and `scene` (a scene of that walkthrough; only with `walkthrough`). An interactive reader SHOULD let a person open the walkthrough, at the scene, from the event. A history of a class is a timeline with one item for the class and one inside it for each member, an event for each change that touched it, and each event linked to the change walkthrough that explains it.

Items form a tree through `parent`. Item identifiers are unique within the timeline. Readers draw the items in tree order: an item, then the items inside it, each in the order of `items`.

### 5.7 Use cases

A use case (UML) is something an actor does with the system.

`id`, `name`, `summary`, `area` (a grouping, e.g. "Orders"), `actors` (at least one entity who does it), `supporting` (entities that help, usually external; default `[]`), `realizedBy` (entities that implement it; default `[]`), `behaviors` (behaviors that show how it works; default `[]`), `includes` (use cases that are part of it; default `[]`), `ext`.

### 5.8 Walkthroughs

A walkthrough explains software to a reader in **scenes**, in reading order. It has one of three kinds:

- `change` (the default) explains one change: what changes for a person, a verdict, then the scenes. The document's model describes the system *after* the change, and the walkthrough's `before` describes it *before* the change, as a full model. What the change added, changed or removed follows from the two models (see *Comparing the two models*).
- `tour` explains code as it is, to a reader who is new to it. It has no `before` and no marks (R14), and its code is excerpts of files, not diffs.
- `design` explains a change *before* its code exists, for a person to approve, as a design document does. Like a change, the model describes the system after the design, and `before` describes the system at `source.base`. With no `source.base`, it describes a new system: everything is new, so it has no `before` and no marks (R14). Its code is excerpts of files as they are, not diffs (R14), and its `proof` lists the tests it plans, with `missing: true`. It can list the `options` it considered. The verdict says how risky it is to build; the scene questions are the decisions the reader must make.

| Member | Meaning |
|---|---|
| `id`, `title`, `summary` | |
| `kind` | `change`, `tour` or `design`. Default `change`. |
| `source` | Optional origin: `{ kind, ref?, repository?, base?, head?, url?, author?, design?, files?, added?, removed? }`. `kind` is e.g. `Commit`, `Merge request`, `Pull request`, `Branch`, `Repository` for a tour, or `Request` for a design. `base` is the commit a change or a design starts from. `design`, only in a change, names the design the change builds: the id of a design walkthrough in this document, or `<file>#<id>` for one in another document. |
| `story` | `{ text, before?, after? }`: for a change, or a design with a `base`, the change in plain words and one line for each side (both required, R14); for a tour, what the code is for and who uses it; for a design of a new system, what it is for and who uses it. |
| `overview` | Optional view to show next to the story, before and after: a view id, or a view written here. |
| `verdict` | Optional `{ risk: look \| routine, facts: [{ label, value }], findings: [{ text, severity: risk \| note, scene? }] }`. Findings are what a reviewer must weigh that needs no decision. |
| `before` | In a change, or a design with a `base`: the model of the system before the change, with the members of section 5 (`entities`, `relationships`, `dataTypes`, `dataRelations`, `dataFlows`, `behaviors`, `useCases`). An element that the change keeps has the same identifier in both models. |
| `marks` | `[{ ref, state: new \| changed \| removed, note? }]`. Default `[]`. Optional: the two models give the states. A mark adds a `note`, or marks `changed` an element whose description is the same in both models (its code changed). |
| `options` | Only in a design: `[{ title, text, view? }]`, the options it considered and did not choose, and why; `view` names a view that shows one. Default `[]`. |
| `scenes` | At least one Scene. |

**Scene:** `id`, `title`, `text`, `risk` (`look` or `routine`, default `routine`), optional `view` (a view id, or a view written here), `focus` (refs to frame; everything else dims; default `[]`), `callouts` (`[{ target, text }]`, numbered in order), `cases` (`[{ when, then, note? }]`), `proof` (`[{ text, source?, test?, repository?, missing }]`: `source` a file, `test` the name of a test in it), optional `question` and `questions` (in a change, decisions for the reader; in a tour, questions that check understanding), `code` (`[{ path, repository?, title?, hunks: [{ header?, lines: [{ kind: add \| del \| ctx, old?, new?, text }] }], notes: [{ line, text }] }]`).

**Emphasis.** A scene may also have `trace` (`[{ ref, caption? }]`: a path through its view, in order, that a reader can play step by step), `effects` (`[{ target, as, tone? }]`, where `as` is `flow`, `attention`, `hot-path`, `slow`, `failing` or `blocked`) and `badges` (`[{ target, text, tone? }]`: a short fact on an element). All default to `[]`. They say what a reader must see, by meaning; a renderer chooses how. An interactive renderer MAY animate a trace and the `flow` and `attention` effects; a still renderer draws them without motion (a still picture SHOULD number the steps of a trace). A renderer MUST NOT animate when the reader asks for reduced motion. `flow` applies to lines (relationships, messages, transitions).

**Text.** Prose members of a walkthrough (`title`, `summary`, `story`, scene `title` and `text`, callout and finding `text`, `cases`, `question(s)`, trace `caption`) MAY use inline Markdown: `**bold**`, `*italic*` or `_italic_`, `` `code` ``, `[text](url)`. A blank line separates paragraphs in `story.text` and scene `text`. No other Markdown applies. A reader that cannot draw formatting SHOULD show the text without the markers.

**Excerpts.** A code block may give `start` and `text` in place of `hunks`: the lines of a file as they are, the first at line `start`. A reader turns it into one hunk of `ctx` lines numbered from `start` (only `new` is set), so the canonical form always has `hunks`. A block gives either `hunks` or both `start` and `text`.

**Inline views.** A scene or overview may write its view in place: the same members as in section 6, with `id`, `title`, `description` and `category` optional. A reader moves each inline view into `views` when it loads the document: the id is the one given, else `<walkthrough id>.<scene id>` (or `<walkthrough id>.overview`); the title defaults to the scene title; the category defaults to `walkthrough`. The canonical form holds only view ids in scenes.

**Refs as text.** Marks, focus and callouts name elements with a *ref key*: `entity:<id>`, `relationship:<id>`, `dataType:<id>` or `dataType:<id>#<field>`, `dataRelation:<id>`, `dataFlow:<id>`, `useCase:<id>`, `behavior:<id>`, and `<kind>:<behavior id>:<id>` for `message`, `fragment`, `activityNode`, `activityFlow`, `state` and `transition`.

**Comparing the two models.** An element is *new* when it is in the model and not in `before`, *removed* when it is in `before` and not in the model, and *changed* when it is in both and its description differs: for an entity, a relationship, a data flow or a use case, any of its members; for a table, its members other than its fields (a field is compared on its own, by name); for a message, a fragment, a state, a transition, an activity step or a flow, its own members, not the steps inside it. A behavior that is only in one model makes every element in it new or removed. A line in both models joins the same two elements in both (R20): a line that moves to other ends is a new line, with a new identifier, and the old one is removed.

**Reading a walkthrough.** A renderer can show three modes of any view: *before* draws the view from `before`; *after* draws it from the model; *change* draws it from the two models together, with new, changed and removed elements marked. In the model of *change*, a removed element sits where it was: a removed step comes after the step it followed in `before`. Each mode is laid out on its own, so the picture of *before* is a true picture of the system before the change. An interactive renderer SHOULD move from one mode to the next so that the reader can follow it: an element in both pictures moves to its new place, and the others fade out or in. It MUST NOT animate when the reader asks for reduced motion. A view can have nothing to draw in a mode (a sequence that the change adds has nothing before it); the renderer then says so. A view may name elements of either model; each mode draws those that its model has. In a sequence view, a scene whose focus names messages MAY show only those messages and their participants, and then SHOULD also show each removed message that sits among them or next to them.

## 6. Views

A view selects part of the model for one diagram and organizes it. Every view has:

| Member | Meaning |
|---|---|
| `id`, `title`, `description` | |
| `type` | The diagram type, below. |
| `category` | Navigation group. Core values: `overview`, `behavior`, `data`, `structure`, `use-cases`. Any other string is allowed. |
| `positions` | Manual positions by element id: `{ "<id>": { "x": n, "y": n } }`. Default `{}`. Layout engines SHOULD keep them as fixed points. |
| `scope` | Optional entity whose inside the view shows, as C4 names it: a system for a view of its apps and services, a service for a view of its components. A reader MAY offer to open, from an entity, the views whose scope it is. |
| `notes` | Short paragraphs that a reader draws under the diagram. Default `[]`. |
| `legend` | What a colour means in this view: `{ tone, label }` (`tone` as in section 7). A reader draws it under the diagram. Default `[]`. |
| `ext` | Extension data. Default `{}`. |

Diagram types and their members:

| `type` | Members |
|---|---|
| `map` | `entities` (at least one); `relationships` (optional); `passThrough` (entities left out of the picture: a relationship into one and one out of it are drawn as a single line "through" it; default `[]`); `collapsed` (groups shown closed, default `[]`; see Groups in a map); `lanes`, `groups`, `steps` and `details` (see Figures in a map; default empty); `layout.direction` (`right` or `down`, default `right`); `layout.lines` (`curved` or `orthogonal`, default `curved`). A small, composed picture for one explanation, at most about a dozen entities. |
| `architecture` | `entities` (at least one); `relationships` (optional: omit to show every relationship between shown entities); `groups` (`{ id, label, description?, members }`, default `[]`); `collapsed` (entity or group identifiers shown closed, default `[]`); `layout.direction` (`right` or `down`, default `right`). |
| `sequence` | `interaction`: an interaction behavior. |
| `dataflow` | `flows` (at least one data flow); `showControlFlow` (default `true`). |
| `activity` | `activity`: an activity behavior; `swimlanes` (default `true`). |
| `erd` | `dataTypes` (at least one); `groupByStore` (default `true`); `fieldLimit` (default `6`). |
| `state` | `stateMachine`: a state machine behavior. |
| `usecase` | `useCases` (at least one). |
| `dependency` | `entities`; `relationships` (optional); `layers` (at least one group, top to bottom). |
| `class` | `entities` (at least one); `relationships` (optional: omit to show every relationship between shown entities); `showMembers` (draw attributes and operations, default `true`); `members` (by class id, the names of the attributes and operations to draw; a class not listed draws all of them; default `{}`). A UML class diagram. A reader MAY draw only the first members of a long list, and SHOULD say how many it leaves out. Classes and interfaces draw in three compartments: name, attributes, operations. An enumeration draws its name, then its literals, then its operations when it has any. Other entities draw as a name. A class view's `members` may also name literals. |
| `deployment` | `nodes` (at least one deployment node; the nodes inside each are shown too, when something shown runs in them); `entities` (optional: what runs on them to show; omit to show everything `deployed-on` a shown node); `relationships` (optional: omit to draw every relationship between shown entities); `collapsed` (nodes drawn closed, default `[]`); `layout.direction` (default `right`) and `layout.lines` (default `orthogonal`), as in a map. A deployment diagram (UML, C4): each node is a frame inside its parent node, and each entity is drawn inside the node it is `deployed-on`, in place of its own parent. A reader draws it as a map whose groups are the nodes; it draws no line for `deployed-on`. An entity deployed on several shown nodes is drawn once, on the first node in document order. |
| `timeline` | `timeline`: a timeline behavior; `axis` (optional text at the end of the axis, e.g. "time, from the records"). A Gantt chart or a trace: one row for each item, indented under its parent, with its bar on one axis. |
| `extension` | `extension` (`"<extension>/<view type>"`); `entities` (entities the view shows, default `[]`); `data` (any value, defined by the extension). |

**Groups in a map.** When an entity and its `parent` (or a nearer shown ancestor) are both in a map's `entities`, the parent is drawn as a frame around the child: a *group*. A group in `collapsed` is drawn as one box; what it contains is hidden, and relationships that end inside it are drawn to it. Relationships between two elements of one closed group, and between a group and what it contains, are not drawn. Several relationships between the same two boxes MAY be drawn as one line. A reader MAY let a person open and close groups; that is interaction state, not part of the document.

**Figures in a map.** These members make a map read like a figure in a document. A reader that ignores them still draws a correct map.

- `lanes`: `{ id, label, description?, members, boundary? }`, in order. Each lane is a column (a row when `layout.direction` is `down`) with a heading: `description` is a short line drawn above `label`. Readers place each entity of `members` in its lane. `boundary` draws a dashed line after the lane, with its text, such as "the network". An entity is in one lane at most; entities in no lane go where the layout puts them.
- `groups`: `{ id, label, description?, members }`. A frame with a title around entities that belong together in this explanation, such as "one transaction". Unlike a group in a map (below), it is not an entity of the model. Only entities that are not drawn inside another entity go in a frame.
- `steps`: relationship identifiers. Readers number these lines in this order ("1 · label") and always show their labels.
- `details`: by entity identifier, short lines of text that a reader draws in the entity's box, under its name, in place of its technology.
- `layout.lines`: `curved` lines show their labels when a reader points at them; `orthogonal` lines have straight segments and right angles, and every label is shown.

**Collapsing.** In an `architecture` view, a collapsed container or group hides what it contains. Relationships that end inside it are drawn to it instead ("lifted"). Several relationships lifted to the same pair of ends MAY be drawn as one.

## 7. Presentation

Presentation holds hints for renderers. It never changes meaning; a reader that ignores it still understands the model.

| Member | Meaning |
|---|---|
| `kinds` | Style per entity kind: `{ shape, tone, icon, label }`. `shape` is one of `card`, `cylinder`, `person`, `stack`, `chip`, `frame`. `tone` is a named pigment (`lapis`, `malachite`, `ochre`, `umber`, `tyrian`, `slate`, `accent`, `verdigris`) or a hex color `#rrggbb`. `icon` is a Lucide icon name. `label` is the human name of the kind. |
| `relationships` | Line style per relationship kind: `{ pattern: solid \| dashed \| dotted, head: arrow \| open-arrow \| triangle \| none }`. |
| `elements` | Overrides by element id, for every view: `{ tone?, icon?, width?, height?, emphasis?, badge?, line? }`. `badge` is a short tag drawn in the corner of a box, such as "frozen". `line` (`solid`, `dashed`, `dotted`) is the pattern of one relationship's line. In a map, a `tone` set here (not only for the kind) fills the box and colours a line; in a timeline, it colours an item's bar. Default `{}`. |
| `views` | Overrides by view id, then element id. Default `{}`. |

Interaction state — what is selected, hovered, zoomed or open — is not part of a document.

## 8. Extensions

### 8.1 Declaring

A document lists the extensions it uses:

```json
"extensions": [{ "name": "ownership", "version": "0.1.0", "required": false }]
```

`name` matches `^[a-z][a-z0-9-]*$` and is also the extension's namespace. `required` defaults to `false`.

### 8.2 Kinds

An extension MAY define entity kinds and relationship kinds. They are written `"<name>/<kind>"`, for example `"ownership/team"`. A kind with a namespace MUST name a declared extension.

### 8.3 Facets and view types

An extension MAY attach data ("facets") to entities, relationships, data types, use cases and views, under `ext["<name>"]`:

```json
{ "id": "payment-service", "kind": "service", "ext": { "ownership": { "team": "team-payments" } } }
```

An extension MAY define view types, used as `{ "type": "extension", "extension": "<name>/<view type>", "entities": [...], "data": ... }`. The `entities` member lets readers that do not know the extension still search for and link to the view. A view type MAY say that walkthrough scenes draw it with their focus, marks and callouts.

### 8.4 Reading extensions

- Every key of an `ext` object and every namespaced kind MUST name an extension declared in `extensions`. Otherwise the document is invalid.
- If a reader does not know an extension that is declared with `required: true`, it MUST reject the document. A required extension changes how the document must be understood.
- If a reader does not know an optional extension, it MUST accept the document, SHOULD warn, and MUST keep the extension's data unchanged when it writes the document.
- If a reader knows an extension, it MUST apply the extension's own rules to its kinds, facets and views.

### 8.5 Defining extensions

An extension definition states: its name and version; its kinds; the shape of each facet and view `data`; and any extra referential rules (for example, "`ext.ownership.team` names an entity of kind `ownership/team`"). The reference implementation expresses this with `defineExtension` in `@hattoriai/poney-core`; see `packages/ext-ownership` for a complete example. Other languages SHOULD publish extension rules as JSON Schema for the facet and view shapes plus prose for the referential rules.

An extension MAY also define lints: warnings about a valid document in the extension's own terms, for example "personal data crosses a trust zone without encryption" (see `packages/ext-security`). Like core lints, they never make a document invalid; each has a stable code that starts with the extension's name.

## 9. Validation

### 9.1 Shape

A document MUST match `spec/poney.schema.json`. JSON Schema covers shape and defaults only.

A member that the schema does not define is an error: a reader MUST reject the document and MUST NOT drop the member silently. Data that the format leaves open has its own place: an extension's data under `ext` (section 8), and free key-value data under `metadata`.

### 9.2 Referential rules

These rules apply after the shape check. Each one is an error unless marked as a warning.

| Rule | Requirement |
|---|---|
| R1 | Identifiers are unique within `entities`, `relationships`, `dataTypes`, `dataRelations`, `dataFlows`, `behaviors`, `useCases` and `views`; step identifiers within each interaction; node identifiers within each process; state identifiers within each state machine; field names within each data type. |
| R2 | `parent` names an existing entity, and containment has no cycles. |
| R3 | A relationship's `source` and `target` are entities; its `data` entries are data types. |
| R4 | A data type's `ownedBy` and `storedIn` are entities. |
| R5 | A field's `references` names an existing data type and a field of it. |
| R6 | A data relation's `from` and `to` are data types, and `via`, when present, is a field of one of them. A data flow's `source` and `target` are entities, its `data` entries are data types, and `via` is a relationship. |
| R7 | An interaction's participants are entities. A message's `from` and `to` are participants of its interaction; its `relationship` and `data` exist. |
| R8 | An activity has exactly one `initial` node; flows connect nodes of the same activity; `performedBy` is an entity. |
| R9 | A state machine has exactly one `initial` state at its top level, and at most one inside each composite state; a state's `parent` is a state of kind `state` of the same machine, and no state is inside itself; a `choice` has at least one transition out; transitions connect states of the same machine; `subject` is a data type; `owner` and `triggeredBy` are entities. |
| R10 | A use case's `actors`, `supporting` and `realizedBy` are entities; `behaviors` are behaviors; `includes` are use cases. |
| R11 | Every identifier a view references exists. Groups and layers list only entities that are in the view; a map's `passThrough` names entities. `collapsed` lists entities or groups of the view; in a map, each entity in `collapsed` contains another entity of the view. `sequence`, `activity`, `state` and `timeline` views reference a behavior of the matching kind. A `class` view's `entities` and `relationships` exist, and each class in its `members` is in the view and has the attributes and operations it names. A view's `scope` is an entity. |
| R12 | `project.defaultView`, when present, names a view. |
| R13 | In each walkthrough: `overview`, every scene `view` and every option `view` name views; every mark, focus, callout, trace, effect and badge ref names an element of the model or of `before`; a `new` mark names an element that is in the model and not in `before`, a `removed` mark one that is in `before` and not in the model, a `changed` mark one that is in both. `before` follows the rules R1 to R10, R15, R17 and R19 as a model, with paths under `walkthroughs.<i>.before`. A view's identifiers (R11) name elements of the model or of a walkthrough's `before`. |
| R14 | A `change` walkthrough, and a `design` with `source.base`, has `story.before`, `story.after` and `before`. A `tour` has no `before` and no marks. A `design` without `source.base` has no `before` and no marks. The code of a `tour` or a `design` has only `ctx` lines. Only a `design` has `options`. Only a `change` has `source.design`; when it names a walkthrough of the same document, that walkthrough is a `design`. |
| R15 | Only a `class`, an `interface` or an `enumeration` has `attributes` and `operations`; only an `enumeration` has `literals`; only a `class` has `abstract`. A state machine's `enumeration` is an entity of kind `enumeration`. Only an `association`, `aggregation` or `composition` has a `multiplicity`. |
| R16 | Repository ids in `project.repositories` are unique. Every `repository` of an entity, a source reference, a code block or a proof names one of them. |
| R17 | In a timeline, item identifiers are unique; a `parent` is an item of the same timeline, and no item is inside itself; an item's `end` is not less than its `start`, and an `ongoing` item has no `end`; `entity` is an entity. An event's `at` is within its item, and its `scene` is given only with its `walkthrough`. |
| R18 | In a map, the members of `lanes`, `groups` and `details` are entities of the view; an entity is in one lane at most; the members of a group are in one lane; lane and group identifiers are unique; `steps` are relationships. |
| R19 | A `deployment-node`'s `parent`, when it is an entity, is a `deployment-node`. A `deployed-on` relationship's `source` is not a `deployment-node` and its `target` is one. A `deployment` view's `nodes` are deployment nodes; each of its `entities` is `deployed-on` one of the nodes it shows; its `collapsed` names nodes it shows. |
| R20 | A relationship, data relation, data flow, activity flow, transition or message that is in a walkthrough's `before` and in the model joins the same two elements in both. |
| W1 | *Warning:* an entity kind has no style in `presentation.kinds`. Renderers use a default. |

### 9.3 Lints

A valid document can still read badly. Readers MAY report these warnings, each with a code and a hint. They never make a document invalid.

| Code | Warns when |
|---|---|
| `scene-too-big` | A scene shows too much: a map over 12 boxes (a closed group counts as one, an open group as none), a sequence over 16 messages or 7 participants, a large state machine, ERD (over 8 tables), activity (over 16 steps), class diagram (over 10 classes) or other view with no focus. |
| `view-not-drawn` | A scene shows a view that does not draw its focus, marks and callouts. Scenes draw them on `map`, `sequence`, `state`, `activity`, `erd`, `class` and `deployment` views, and on extension views whose view type says so. |
| `too-many-members` | A class or an interface lists more than 8 attributes or 8 operations: more than a diagram shows. |
| `focus-outside-view`, `callout-outside-view` | A scene focuses or numbers an element that its view does not show. |
| `callout-not-focused` | A callout points at an element that the focus dims. |
| `too-many-callouts` | More than five callouts in a scene. |
| `no-proof` | A scene asks for a close look and lists no proof. |
| `no-marks`, `mark-not-shown`, `no-change-shown` | In a change, or a design with a `base`: `before` and the model are the same, a mark appears in no scene, or a scene shows nothing the change touches. |
| `trace-outside-view`, `effect-outside-view`, `badge-outside-view` | A trace step, an effect or a badge names an element its view does not show. |
| `flow-on-box`, `long-trace` | A `flow` effect on a box, or a trace over 12 steps. |
| `no-source` | In a tour: a scene has no code, no proof file, and none of what it is about has `sourceRefs`. |
| `thin-story`, `empty-scene` | The story is a fragment, or a scene has neither a view nor code. |
| `long-name`, `long-label` | Names, labels or events too long to sit on a diagram. |
| `choice-without-guard` | A transition out of a `choice` has no `guard`. |
| `event-link` | A timeline event links to a walkthrough that is not in the document, or to a scene that walkthrough does not have. |

### 9.4 Error paths

Readers SHOULD report each problem with a path: member names and array indexes joined by dots, from the document root. For example `model.relationships.4.target` or `views.2.entities.7`. The conformance suite uses these paths.

## 10. Processing model

The format is the first stage of a pipeline. Every stage after it is optional and replaceable.

```
Poney JSON ─▶ parse + validate ─▶ model (canonical form)
                                        │
                     project (per view) ▼
                                   diagram graph ─▶ layout ─▶ scene ─▶ renderer
                                                                    (SVG, Canvas, WebGL,
                                                                     static image, …)
```

- The **model** — the validated document in canonical form — is the intermediate representation. Tools that generate, edit, convert or analyse software descriptions work at this stage. They need no layout and no renderer.
- A **projection** turns one view into a diagram graph: which nodes, which edges, which groups. Projections are pure functions of the model.
- A **layout** turns a diagram graph into a **scene**: numbers only (rectangles, routed points, label positions), with anchors keyed by element reference. The format does not specify layouts; the `positions` member of a view lets authors fix points.
- A **renderer** draws a scene.

## 11. Versioning

`poneyVersion` follows semantic versioning. Before 1.0.0, any minor version MAY break compatibility. After 1.0.0, a reader for version *M.n* MUST read any *M.m* document with *m ≤ n*. New optional members and new core kinds are minor changes.

## Appendix A. Files

| File | Content |
|---|---|
| `spec/SPEC.md` | This document. |
| `spec/poney.schema.json` | JSON Schema (draft-07) of the document shape, generated from the reference implementation. |
| `spec/examples/kestrel-commerce.poney` | A complete example: a commerce platform with twenty views (among them one from the ownership extension, a class diagram, a timeline, two state machines and a deployment diagram), a change walkthrough and a tour. |
| `spec/examples/kestrel-gift-cards.poney` | A design for the commerce platform, as a document of its own: customers pay with a gift card. |
| `spec/examples/walkthrough.poney` | A stand-alone walkthrough, as an agent writes one. |
| `spec/conformance/` | Valid and invalid documents with expected results (`manifest.json`). |

## 11. Versions

A document names the version of the format it was written for in `poneyVersion`. A reader of this version MUST accept a document of an earlier version and upgrade it before validating; a writer writes the current version.

**0.4.0 → 0.5.0** (the model before a change): a change and a design with a `base` hold the system before the change as a model of its own, `before`, in place of `removed`. A reader upgrades a 0.4.0 walkthrough so:

1. `before` is the model without the elements marked `new`, with the elements of `removed` added (removed transitions go back to their state machines). A step inside a new fragment stays, in the fragment's place.
2. Any element of `before` that names an element it no longer has is left out, again until nothing changes: a line without one of its ends, a step without its participant, a behavior that no longer has its first state or step. A line marked `changed` whose end is new is in this case: the old model cannot hold it, and it becomes `new`.
3. Each mark of an element in one model or both gets the state that the two models give. `removed` is deleted.
4. Each removed entity and relationship is added to the `entities` and `relationships` of the map, class, deployment and extension views that the walkthrough shows and that list them, so the picture before the change still has it.

A tour and a design of a new system have no `before`. The upgrade cannot know where a changed line ended before the change; a writer that knows writes `before` again.

| 0.4.0 | 0.5.0 |
|---|---|
| A walkthrough's `removed` | A walkthrough's `before`, a full model |
| Marks give every state | The two models give the states; marks are optional |
| One layout for the three modes | Each mode is laid out on its own, from its own model |
| — | Rule R20; rules R13 and R14 cover `before` |

**0.3.0 → 0.4.0** (design walkthroughs): only additions. A reader sets `poneyVersion` to `0.4.0` and changes nothing else.

| 0.3.0 | 0.4.0 |
|---|---|
| — | Walkthrough kind `design`; a walkthrough's `options`; a source's `design` |
| — | Rules R13 and R14 cover designs |

**0.2.0 → 0.3.0** (class diagrams, native apps, systems across repositories, figures and timelines): only additions. A reader sets `poneyVersion` to `0.3.0` and changes nothing else.

| 0.2.0 | 0.3.0 |
|---|---|
| — | Entity kind `class`; an entity's `abstract`, `attributes` and `operations` |
| — | Relationship kinds `extends`, `association`, `aggregation`, `composition`; a relationship's `multiplicity` |
| — | View type `class` |
| — | Entity kinds `mobile-app` and `desktop-app` |
| — | `project.repositories`; a `repository` on entities, code blocks and proof; a source reference's `repository` names one of them |
| — | A view's `scope` |
| — | Rules R15 and R16 |
| — | Behavior kind `timeline` and view type `timeline` |
| — | A view's `notes` and `legend` |
| — | A map's `lanes`, `groups`, `steps`, `details` and `layout.lines` |
| — | Presentation overrides `badge` and `line` |
| — | Rules R17 and R18 |
| — | Fragment kinds `break` and `critical` |
| — | Entity kind `enumeration`, an entity's `literals`, a state machine's `enumeration` |
| — | State kind `choice`; a state's `parent` (composite states) and `exitActions` |
| — | Entity kind `deployment-node`, relationship kind `deployed-on`, view type `deployment`, rule R19 |
| — | A timeline's `scale` and `ticks`; an item's `ongoing` and `events` |

**0.1.0 → 0.2.0** (the names that follow the industry's terms):

| 0.1.0 | 0.2.0 |
|---|---|
| Entity kind `module` | `component` (C4) |
| Entity kind `queue` | `message-broker` |
| Their styles in `presentation.kinds`, with the default labels "Module" and "Event bus" | Moved to the new kinds; the labels become "Component" and "Message broker" |
| Cardinality `one`, `many` | `exactly-one`, `zero-or-many` (crow's foot) |
| `model.capabilities`, a use case view's `capabilities`, refs `capability:<id>` | `model.useCases`, `useCases`, `useCase:<id>` (UML) |
| View category `capabilities` | `use-cases` |
| Behaviour kind `process`, an activity view's `process` | `activity` (UML), `activity` |
| Activity node kinds `start`, `end` | `initial`, `final` (UML) |
| State kind `normal` | `state` |
| Tone `poney` | `accent` |
