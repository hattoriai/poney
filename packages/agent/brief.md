# Writing a Poney walkthrough

A walkthrough explains software to a person, in scenes they read in order. There are three kinds:

- A **change** (`"kind": "change"`, the default) explains **one change** to a person who did not make it: a reviewer, a teammate, the owner of the product. They should understand what changes for people, how the system now behaves, and where to look closely — in a few minutes, without reading the whole diff.
- A **tour** (`"kind": "tour"`) teaches **a codebase as it is** to a person who is new to it. They should understand what it is for, how its parts fit, how one request moves through it, and where to start reading — and then ask you questions.
- A **design** (`"kind": "design"`) proposes **a change, or a new system, before its code exists**, to the person who asked for it. They should understand what it will do, what it adds and changes, and what they must decide — and then approve it or ask for changes.

You write the content as one JSON document (a `.poney` file). You never write coordinates, sizes or colours: Poney lays out and draws every diagram. Your job is to choose **what to show** and **what to say**.

## The loop

1. Read the code: for a change, the diff, the files around it and the tests; for a tour, the entry points, the main modules and the tests; for a design, the code the request touches, and the Poney documents the repository has. When you meet a language, read its guide first (see "Guides for each language" at the end).
2. Write the document (shape below; the part for your kind and a full example follow this guide).
3. **Copy code, do not retype it.** `poney excerpt <repo> <path> <from>-<to>` (or the `poney_excerpt` tool) prints a code block with `start` and `text`, copied from the file.
4. **Check** it against the code: `poney check file.poney --git <repo>@<rev>`, or the `poney_check` tool with `repo` and `rev`. `rev` is a commit, a range `<base>..<head>`, or `working` for the files on disk. Besides the format, this proves that every line of code you show is where you say it is, that every test you cite exists, and that every path in `sourceRefs` exists. Fix every error — the hints say where the right line or file is. Read every warning: each one names a reason the walkthrough reads badly, and how to fix it.
5. **Render** every scene with a view, including `overview` (`poney render file.poney --scene <id>`, or `poney_render`), and look at the picture. The PNG shows the numbered notes under the picture. If a scene is crowded, unclear, or does not show the point of its text, change the scene.
6. Repeat until the check is clean and every picture makes its point at a glance.
7. With the MCP tools, show it with `poney_open`, then read what the person does with `poney_read`, and answer their questions with `poney_wait` and `poney_reply`.

## The document

```
poneyVersion   "0.5.0"
project          { id, name, description }
model            what the walkthrough talks about — only that
  entities       parts of the system: { id, kind, name, summary, parent?, technology?, sourceRefs? }
                 a class also: { abstract?, attributes?, operations? }
                 an enumeration also: { literals?, operations? }
  relationships  connections: { id, kind, source, target, label, protocol?, multiplicity? }
  dataTypes      tables, records, events, with fields
  behaviors      interactions (sequences), state machines, processes
walkthroughs     [ the walkthrough ]
```

Model **only what the story needs**. A walkthrough of a sign-in change needs the user, the web app, the API, the database — not every service in the company. A tour needs the parts a newcomer must know, not every file.

### Entities and relationships

- `kind` of an entity: `person`, `web-app`, `mobile-app`, `desktop-app`, `service`, `gateway`, `database`, `cache`, `message-broker`, `external`, `component`, `interface`, `library`, `system`, `class`, `enumeration`, `deployment-node`. A `component` is a part of the code inside a running program (C4); give it a `technology` such as "Ruby class" or "Elixir module", so readers see what it is in this codebase. A `class` is one class in the code (a struct or record with methods counts), for a class diagram. An `enumeration` is an enum in the code, with its values in `literals`. A `deployment-node` is where software runs: a cloud account, a region, a cluster, a server, a container; give it a `technology` ("Amazon EKS", "AWS region · Ireland") and nest nodes with `parent`.
- `kind` of a relationship: `uses`, `calls`, `reads`, `writes`, `reads-writes`, `publishes`, `subscribes`, `depends-on`, `implements`, and for classes (UML) `extends`, `association`, `aggregation`, `composition`, and `deployed-on` (from a service, an app or a database to the deployment node it runs on).
- `name`: what a person calls it ("Payment service"), not a class path. Under 32 characters.
- `summary`: one line on what it is for.
- `parent`: the entity this one is part of — a module inside a service, a service inside a system. A map that shows both draws the child inside the parent (see Scenes).
- `label` of a relationship: a short verb phrase, read from source to target ("Reserves stock"). Under 36 characters.
- **Classes** (UML). A `class` or an `interface` has `attributes` `{ name, type?, visibility?, static? }` and `operations` `{ name, parameters?, returns?, visibility?, static?, abstract? }`; a `class` can be `abstract`. `visibility` is `public`, `protected`, `private` or `package`. `extends` points from the child to the parent; `implements` from the class to the interface; `aggregation` and `composition` from the whole to the part (composition: the part dies with the whole). An `enumeration` lists its values in `literals` (`["Created", "Paid"]`) and draws with them in a class diagram. An `association`, `aggregation` or `composition` can have `multiplicity` `{ source?, target? }`: `"1"`, `"0..1"`, `"*"`, `"1..*"`.
- `sourceRefs`: `{ path, line?, symbol? }`, so a reader can open the code. `path` is relative to the root of the repository; a folder is fine for a module. Name only files you read; the check refuses paths that do not exist.

### Large systems, several repositories

A real system can have apps, services and libraries in many repositories and languages. A document can hold all of it; each walkthrough shows only the part it needs.

- **Levels.** Nest parts with `parent`: the system holds its apps and services, a service holds its components. A view of the whole shows the big parts closed; a view of one part's inside sets `scope` to that part (C4's scope), so a reader can open it from the part's box. Keep ids the same at every level.
- **Repositories.** When the code is in several repositories, list them in `project.repositories` as `{ id, url }`, and set `repository` on the entity whose code is in one of them: its children take it too. A source reference, a code block or a proof in another repository than its entity's names it with `repository`.
- **Check every repository.** Give the main one as usual and each other one by its id: `poney check file.poney --git . --git billing=../billing` (in `poney_check`: `repo`, and `repos: { "billing": "../billing" }`). The check names each repository it could not read.
- **A part you cannot read** (a vendor, a service of another team) is `external`, or a `system` with no inside. When its code becomes available, add its repository, change the box's kind if needed, add its parts with `parent`, and add a view with `scope` set to it. Do not change the ids that scenes already use.

### Behaviors

- **Interaction** (a sequence): `participants` in left-to-right order, then `steps`. A step is a message `{ type: "message", id, kind: call|return|async|self, from, to, label }` or a fragment `{ type: "fragment", id, kind: alt|opt|loop|par|break|critical, label, branches: [{ guard, steps }] }`. Use `break` for an early exit (an error that ends the flow), `critical` for steps that run as one (a transaction, a lock). Message labels under 48 characters, and under 40 when the message is marked (a "New" tag follows the label). A `call` label says what is asked ("Find user by email"); a `return` label says what comes back ("User row", "401 Unauthorized").
- **State machine**: `states` (exactly one `initial` — it is drawn as a start dot with no name, so make it its own state, e.g. `{ "id": "start", "kind": "initial", "name": "Start" }`, with a transition to the first real state; `final` for end states; `outcome: success|failure` where it helps) and `transitions` `{ id, from, to, event, guard?, actions?, triggeredBy? }`. Events under 32 characters; conditions go in `guard`. A state can have `entryActions` and `exitActions`. **Composite states**: give a state a `parent` (a state of kind `state`) to draw it inside that state, e.g. "Authorizing" and "Capturing" inside "Paying"; a composite state may have its own `initial` state. A **choice** (`"kind": "choice"`, drawn as a diamond) is where conditions pick the next state: each transition out of it has a `guard` (one may be `"else"`) and an empty `event`. When the code keeps the state in an enum, add the enum as an `enumeration` entity and name it in the machine's `enumeration`.
- **Activity** (a flowchart, `"kind": "activity"`): `nodes` `{ id, kind: initial|final|action|decision|merge|fork|join, label, performedBy?, outcome?: success|failure }` (exactly one `initial`; note `label`, not `name`) and `flows` `{ id, from, to, guard? }`, with `guard` on the branches of a decision.
- **Timeline** (a Gantt chart or a trace, `"kind": "timeline"`): `unit?` (what a time counts: "ms", "days", "order of work") and `items` `{ id, label, start, end?, parent?, source?, entity?, milestone? }`. Times are numbers. An item without `end` is a milestone. `parent` nests a span in its parent span; `source` says where the item comes from (the log, the service); `milestone` is a short text after the end of the bar. `ongoing: true` is an item that has not ended (no `end`). `events` `[{ at, label?, state?: new|changed|removed, walkthrough?, scene? }]` are moments on an item's row; link each to the walkthrough that explains it. `scale: "ordinal"` gives each distinct time an equal step, and `ticks` `[{ at, label }]` label the axis. **A history of a class**: an ordinal timeline, one item for the class and one inside it per member, an event per change, ticks naming the commits or merge requests.

Ids are lowercase: letters, digits, `-`, `_`, `.`. Keep them short and readable: `s-locked`, `t-lock`, `r-api-db`.

## The walkthrough

```
id, kind, title, summary
source     { kind, ref?, repository?, base?, head?, url?, author?, design?, files?, added?, removed? }
story      { text, before?, after? }
overview   a view: the picture next to the story
verdict    { risk: look|routine, facts: [{ label, value }], findings: [{ text, severity: risk|note, scene? }] }
scenes     in reading order
```

A change, and a design of a change, also have `before` (the model before the change) and `marks`; a design has `options`. See the part for your kind.

### Text

Text fields (titles, summaries, story, scene text, notes, cases, questions, captions) may use inline Markdown: `**bold**`, `*italic*`, `` `code` `` and `[links](https://…)`. Blank lines separate paragraphs in the story and in scene text. Nothing else: no headings, lists or HTML. Use `code` for names from the code (functions, files, columns); keep bold for the one phrase that matters.

### Refs

Marks, focus and callouts point at elements with a ref:

| Element | Ref |
|---|---|
| entity | `entity:api` |
| relationship | `relationship:r-api-db` |
| table or field | `dataType:users`, `dataType:users#locked_until` |
| message, fragment | `message:sign-in:s5`, `fragment:sign-in:f-check` |
| state, transition | `state:account:locked`, `transition:account:t-lock` |
| process node, flow | `activityNode:checkout:a-pay`, `activityFlow:checkout:f3` |

### Scenes

A scene makes **one point**. Each has:

- `title`: the point, as a sentence. "Sign-in checks the lock first."
- `text`: two to four sentences that explain it.
- `risk`: `look` when the reader should slow down; else `routine`.
- `view`: what to look at, written inline, or the id of a view in `views` shared by several scenes (a shared view takes the same fields). The check reports a problem in an inline view with the scene it belongs to. Omit it for a scene of code only. Six kinds of view show the scene's focus, marks, callouts, trace, effects and badges, in the Studio and as PNG. Choose the one that answers the scene's question (see "Choosing the diagram"):
  - `{ "type": "map", "entities": [...], "relationships"?: [...], "passThrough"?: [...], "collapsed"?: [...], "layout"?: { "direction": "right" | "down" } }` — boxes and lines. Without `relationships`, every relationship between the entities is drawn. `passThrough` leaves out a hop that does not matter (a gateway) and draws its lines "through" it; the joined line shows the label of the line **into** the hop, with "through <name>" under it. `direction: "down"` suits long chains.
    - **As a figure.** `"layout": { "lines": "orthogonal" }` draws straight lines with right angles and shows every label. `lanes` `[{ id, label, description?, members, boundary? }]` puts entities in columns, in order, each with a heading (`description` is a short line above it); `boundary` draws a dashed line after the lane, such as "the network". `groups` `[{ id, label, members }]` draws a dashed frame with a title, such as "one transaction". `steps` lists relationships to number in order ("1 · Starts the job"). `details` `{ "<entity>": ["short line", …] }` writes two to four short lines in a box. Use them when the point is where things sit and in what order calls happen.
    - **Groups.** When an entity and its `parent` are both in `entities`, the child is drawn inside the parent's frame. `collapsed` lists groups drawn closed: one box ("4 inside") where the lines of everything inside join. **The children must be in `entities` too**: a group closes over what the map shows, so a parent with none of its children listed is just a box (and naming it in `collapsed` is an error). The reader opens and closes groups in the Studio. Use closed groups to show a large codebase a few boxes at a time, and open one group per scene to go inside it.
  - `{ "type": "sequence", "interaction": "<id>" }`. The sequence numbers its own messages; in a picture, callouts are black circles and trace steps are lettered squares (A, B, C), so the three never clash.
  - `{ "type": "state", "stateMachine": "<id>" }`
  - `{ "type": "activity", "activity": "<id>" }` — a flowchart in swimlanes, one lane per `performedBy`. Refs: `activityNode:<activity>:<id>`, `activityFlow:<activity>:<id>`.
  - `{ "type": "erd", "dataTypes": [...] }` — tables in crow's foot notation, grouped by the database they are `storedIn`. A table shows its keys and first fields (`fieldLimit`, default 6); it opens all of them when the scene focuses, calls out or marks one of its fields (`dataType:orders#status`). Refs: `dataType:<id>`, `dataType:<id>#<field>`, `dataRelation:<id>`.
  - `{ "type": "class", "entities": [...], "relationships"?: [...], "showMembers"?: false, "members"?: { "<class id>": ["<member name>", …] } }` — a UML class diagram. Parents sit above children, wholes above parts. `members` chooses, for one class, the attributes and operations this view draws; the rest show as "N more". Refs: `entity:<id>`, `relationship:<id>`.
  - `{ "type": "deployment", "nodes": ["<node id>", …], "entities"?: [...], "relationships"?: [...], "collapsed"?: [...] }` — a deployment diagram: each node is a frame inside its parent node, and each part is drawn inside the node it is `deployed-on`. List the top nodes; the nodes inside them come with them. `entities` chooses what to show (default: everything deployed on them). Use it for changes to Terraform, Kubernetes, Docker Compose or CI: mark the nodes and `deployed-on` relationships the change adds or removes. Refs: `entity:<id>`, `relationship:<id>`.
  - `{ "type": "timeline", "timeline": "<id>", "axis"?: "time, from the log" }` — one row per item, indented under its parent, bars on one axis. It draws the whole view.
  - Other views (`architecture`, `dataflow`, `usecase`, `dependency`) draw the whole view, with no focus, marks or callouts; the check warns. Use them only when nothing above shows the point.
- Any view MAY have `notes` (short paragraphs drawn under the diagram) and `legend` (`[{ tone, label }]`: what a colour means, e.g. `{ "tone": "lapis", "label": "Decides" }`). Colour a box or a line in one view with `presentation.views.<view id>.<element id>` (give an inline view an `id` to name it) `{ tone?, badge?, line? }`: `badge` is a short tag in the box's corner ("frozen"), `line` is `solid`, `dashed` or `dotted`.
- `focus`: the refs the scene is about. The picture frames them and dims the rest; a focused line or transition keeps its two ends bright, and a focused line shows its label. A focused entity inside a closed group lights the group. In a sequence, focusing messages shows **only** those messages and their participants — use it to cut a long sequence down to the part that matters.
- `callouts`: up to five numbered notes `{ target, text }`, pinned on elements in the picture. Say what a reader would miss without them. Each target must be in the view (an error otherwise), and should be in the focus when there is one (a warning: it would be dimmed).
- `cases`: `{ when, then, note? }` — what the code does in each situation, including edge cases.
- `proof`: `{ text, source, test? }` per test or check that proves a case: `source` is the file, `test` the test's name as written in it. A case with no test gets `{ text, missing: true }`. Never invent a test; the check refuses files and names that do not exist.
- `question` (and `questions`, a list): what the reader should answer. Its meaning depends on the kind; see your part.
- `code`: a few lines that matter for this scene, with `notes` `{ line, text }` under the lines that need a word. Not whole files. The form depends on the kind; see your part.

### Choosing the diagram

Choose the diagram from the question the scene answers, not from habit. A walkthrough where every scene is a map explains less than it could.

| The reader asks | Show |
|---|---|
| What are the parts, and what talks to what? | a map |
| What calls what, in what order? | a sequence |
| What decisions does the code make? What are the branches, retries and ways to fail? | an activity |
| What is the shape of the data? Which table holds what, and how do they link? | an ERD |
| What states can a record be in, and what moves it? | a state machine |
| Which classes are there, what do they hold, and what extends or implements what? | a class diagram |
| Where does the time go? What comes first, and what can run in parallel? | a timeline |
| Where does each part run: which cloud, region, cluster or server? What does a change to the infrastructure move? | a deployment view |

Signs in the code: many `if`/`case` branches or retries → activity; a migration, schema or model file → ERD; a `status` column or an enum with transitions → state machine; inheritance, interfaces, or one class that holds others → class diagram; a request that crosses several modules → sequence; Terraform, Kubernetes manifests, Helm charts or a Docker Compose file → deployment.

**Code without classes.** Do not force a class diagram on code that has none. A module is a `component`, with a `technology` that names what it is in this language; a map or a dependency view shows how modules use each other. A contract that modules adopt (an interface, protocol, trait, behaviour, typeclass or mixin) is an `interface`, and each module that adopts it `implements` it. Messages between processes are a sequence, and a process or record with states is a state machine.

### Large classes and tables

Real classes and tables are big. A diagram shows what the reader needs now, not everything in the file.

- **List the members the story needs**: the public operations it calls and the attributes it reads or changes. Leave out getters and setters, constructors, framework hooks and private helpers that do not change the story. A diagram draws at most 8 attributes and 8 operations of one class; the check warns past that.
- **Say how big it really is.** Count the methods in the file and put it in the `summary` ("One of 64 methods in a 1,900-line class") or in a badge (`"64 methods"`). Never invent the number.
- **One scene per responsibility.** For a large class, list the members of each responsibility on the entity, then give each scene a class view whose `members` chooses the ones that scene is about. The reader sees the class a part at a time.
- **Start wide, then go in.** A first class view with `"showMembers": false` shows how the classes relate; the next scenes show the members of one or two classes, with `focus` on them.
- **Tables:** list the fields the story needs, keys first. Focus or call out the field that matters: the table opens to show it, and the rest of the table stays.

### Emphasis and motion

Three scene fields say what the reader must **see**, by meaning. You never choose colours, speeds or animations: the Studio animates, a PNG draws the same marks still, and readers who ask for less motion get none.

- `trace`: `[{ ref, caption }]` — a path through the picture, in order: relationships, messages or transitions (and boxes to stop at). The reader plays it step by step: a token moves along each line, and the caption shows. A PNG numbers the steps in small squares and lists the captions under the picture. Use it for "what happens to one request". Up to twelve steps; each caption is one short sentence.
- `effects`: `[{ target, as, tone? }]`, where `as` is:
  - `flow` — data moves along this line (lines only);
  - `attention` — look here first (a slow pulse);
  - `hot-path` — the main path stands out;
  - `slow` — this takes time;
  - `failing` — this fails, or the error starts here;
  - `blocked` — nothing gets through here.

  Use one or two per scene. An effect on everything is an effect on nothing.
- `badges`: `[{ target, text, tone? }]` — a short fact on a box or a line (a relationship, a message in a sequence, a transition): `"p95 840 ms"`, `"3 retries"`, `"120 k rows"`. Under 18 characters. Give only numbers you read in the code, the config or the tests; never invent one.

`tone` is optional: `lapis`, `malachite`, `ochre`, `umber`, `tyrian`, `slate`, `accent`, `verdigris`, or `#rrggbb`. Leave it out unless a colour carries meaning the effect does not.

### Extensions

An extension adds kinds and data under its own name. Declare it in `extensions`, then use it only where the code proves it.

- **security** — trust zones and sensitive data. Add a zone as an entity of kind `security/zone` (`ext.security.trust`: `public`, `internal` or `restricted`), and put parts in it with `ext.security.zone` (a part without one takes its parent's zone). Mark data types with `ext.security.classes`: `personal`, `secret`, `payment`, `health`. On a relationship that crosses zones, say how it is protected: `ext.security.encrypted` (TLS counts) and `ext.security.auth` (`"mTLS"`, `"OAuth token"`, `"none"`). `poney_check` then warns where sensitive data crosses a zone unprotected.
- **ownership** — teams (`ownership/team`) and `ext.ownership.team` on the parts they own.
- **supervision** — supervision trees (Erlang/OTP, Elixir, Akka). A supervisor is an entity of kind `supervision/supervisor` with `ext.supervision.strategy` (`one-for-one`, `one-for-all`, `rest-for-one`; `dynamic: true` for children started at run time). Its children have `parent` set to it, in start order, and `ext.supervision.restart` (`permanent`, `transient`, `temporary`). Draw it with a view `{ "type": "extension", "extension": "supervision/tree", "entities": [...], "data": { "root": "<supervisor id>" } }`; scenes show its focus, marks and callouts.

## What good looks like

- **Few scenes.** Decide first what the reader must take away; one scene for each point, and no more. A scene that repeats another, or that shows a diagram only to show one, costs the reader time.
- **Small pictures.** A map shows at most twelve boxes (a closed group counts as one); a sequence at most sixteen messages (focus on fewer); an ERD, an activity or a class diagram of more than about eight tables, sixteen steps or ten classes needs a focus. Focus a big picture on the part that makes the point.
- **The right diagram for each scene.** Use the table in "Choosing the diagram": choose the kind from the point, not to have many kinds.
- **Order by understanding**, not by file.
- **Plain words.** Name things as people do. Explain why, not only what.
- **Every claim checked.** Every ref resolves (the checker proves it). Every test you cite exists. Every line of code you show is where you say it is.
