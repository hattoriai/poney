# Changelog

Every package in this repository has the same version. The format has its own version, in `poneyVersion` (see [spec/SPEC.md](spec/SPEC.md)).

## Unreleased

### The model before a change (format 0.5.0)

- A change, and a design with `source.base`, hold the system before the change as a full model, in `before`, with the same members as `model`. An element that stays keeps its id. The walkthrough's `removed` is gone.
- What is new, changed and removed follows from the two models (`compareModels(before, after)` in `@hattoriai/poney-core`, now for every kind of element). Marks are optional: a mark adds a note, or marks `changed` an element whose code changed and whose description did not. `marksOf(doc, walkthrough)` gives the states of both.
- Rules: a change and a design with a base need `before`; a tour and a design of a new system have none (R14). A mark agrees with the two models, `before` is checked as a model, and a view may name elements of either model (R13). A line in both models joins the same two elements (R20): a line that moves is a new line.
- Each mode draws its own model, laid out on its own: Before is a true picture of the system before the change, with no step that points at a new one and no hole where a new part will be. Change draws the two models together, each removed element where it was. `modeDocument(doc, walkthrough, mode)` gives the document of a mode. A view with nothing in a mode (a sequence that the change adds, before it) says so.
- A sequence in a scene that focuses on some messages also draws a removed message among them or next to them.
- `<poney-diagram>` and Studio move from one mode to the next: a box in both pictures moves to its new place, the rest fades out and in. Readers who ask for reduced motion get the new picture at once. `copyDrawing` and `playModeChange` in `@hattoriai/poney-diagrams` do it for any host.
- A 0.4.0 document upgrades on read: `before` is the model without what is marked new, with what was removed, and without any element that names one it no longer has (a flow marked changed whose end is new becomes new). The removed entities join the views of the walkthrough that drew them. Every example and conformance document is 0.5.0.
- `poney compare` and `poney check --git` read the states of a design and a change from their two models.
- The guide asks agents to plan the scenes first: one scene for each point the reader must take away, usually two to four for a change, no scene only to show another kind of diagram, and no scene for routine changes. It tells them how to write `before`.

## 0.7.0

### Poney keeps its documents

- New documents go to Poney's library, `~/.poney/library/`, not to a folder's `docs/poney/`: **New document…**, the first document of a folder, and an agent's document. A repository gets no file that it did not ask for. Documents in `docs/poney/` stay there and work as before, and a folder lists both.
- An untitled workspace can have documents before it has a folder.
- Poney keeps every version of a document, in `~/.poney/library/versions/`: each save by the person, by an agent, or by a change to the file from outside, with its number, author and time. A version can have a name. `poney_read` reads a version by number or name (`version`), or lists them (`version: "list"`). The hub has `GET /api/versions`, `GET /api/versions/read` and `POST /api/versions/name`.
- Studio: **Versions…** in the document menu lists the versions of the open document. Name one, compare one with now on any view (Before, Change and After, framed on the changes), or go back to one. The hub has `POST /api/versions/restore`.
- `compareModels(before, after)` in `@hattoriai/poney-core` finds what changed between two models, by id: marks for new and changed elements (entities, relationships, tables and fields, messages and fragments, states and transitions, activity steps, use cases), and the removed entities, relationships and transitions. With them, any view can show Before, Change and After between two versions.

### Studio

- In a data diagram, double-click a table, a field or a relation to rename it. A renamed field's foreign keys, the relations that name it in `via`, and the scenes that point at it follow the new name. In `@hattoriai/poney-core`, the command is `data.rename`.
- In a walkthrough's verdict, a long fact with no spaces, such as a path, breaks onto the next line and stays in its column.

### Designs (format 0.4.0)

- A third kind of walkthrough, `design`, explains a change before its code exists, for a person to approve. It uses the same views, marks, scenes and verdict as a change. Its code is excerpts only, and its `proof` lists the tests it plans. With `source.base`, it changes the system at that commit, with before and after. Without it, it describes a new system and has no marks.
- A design can list the `options` it considered and did not choose, each with why and an optional view.
- A change can name the design it builds, in `source.design`.
- Rule R14 covers designs. A 0.3.0 document opens as 0.4.0 with nothing else changed.
- `poney check --git` checks a design at the commit it starts from (`source.base`), unless you give another. Its excerpts must be in the files there, and so must the code of the parts it changes. The code of the parts it adds, or of a new system, is where the code will be: the check does not look for it.
- `poney compare` (and the MCP tool `poney_compare`) sets a design next to what was built. Against a change walkthrough, it lists what the change built as planned, did not build, built without a plan, or built differently, and exits 1 when they differ. With `--git`, it counts the planned parts that have code.
- The Kestrel example has a design, “Pay with a gift card”, in a document of its own (`spec/examples/kestrel-gift-cards.poney`). Studio opens it from **Try a design**, or with `?example=gift-cards`.
- Studio reads a design: an assessment instead of a verdict, the options considered, the tests to write, and a written answer for each decision, which the agent can read. A design of a new system has no Before / After switch, and its pictures name every line.
- In a chat app that shows MCP Apps, `poney_open` draws the walkthrough in the conversation: the scenes, before and after, and the questions. The person's answers come back as their messages. The page is the MCP App `ui://poney/walkthrough`; it draws with `<poney-diagram>`.
- A guide for agents that write designs: `poney brief --design`, or `poney_guide` with `topic: "design"`, with an example. It says how to start from the documents a repository has, which scenes to draw for a new system, how much detail is enough, and how to revise the design with the person.

## 0.6.0

### Figures and timelines (format 0.3.0)

- A map can read like a figure in a document. `lanes` put entities in columns (or rows), each with a heading; a lane's `boundary` draws a dashed line after it, such as "the network". `groups` draw a dashed frame with a title around entities that belong together. `steps` number lines in order. `details` write short lines in a box.
- `layout.lines: "orthogonal"` draws a map's lines with straight segments and right angles, and shows every label. Curved lines stay the default.
- Each view can have `notes`, drawn under the diagram, and a `legend` that says what each colour means.
- Presentation overrides have a `badge` (a short tag in a box's corner) and a `line` pattern for one relationship. In a map, a tone set for one element fills its box and colours its line.
- A new behaviour kind and view type, `timeline`: a Gantt chart or a trace. Items have a start, an end, a parent, a source and an entity; an item without an end, or with a `milestone` text, shows a milestone.
- Rules R17 (timeline items) and R18 (lanes, groups, steps and details of a map). The Kestrel example has a trace and a figure.
- In the Studio, double-click a lane's heading, a frame's title, a line in a box, a note, a legend label or a timeline item to change it. The change is in this view only (a timeline item, in its timeline), and Undo puts the old text back. Two new commands do it: `view.setText` and `behavior.setText`.

### More diagrams (format 0.3.0)

- A new view type, `deployment`: where software runs. A `deployment-node` entity is a cloud account, a region, a cluster or a server, nested with `parent`; a `deployed-on` relationship says what runs on it. The view draws each node as a frame with what runs there inside it, and walkthrough scenes can focus and mark it. Rule R19. The Kestrel example shows where checkout runs.
- State machines have composite states (a state's `parent`), `choice` points with guard-only transitions, and `exitActions`. The Mermaid importer reads `state X { … }` and `<<choice>>`. A new lint, `choice-without-guard`.
- Class diagrams draw enumerations: an `enumeration` entity with its `literals`. A state machine can name the enumeration its states come from, in `enumeration`.
- Sequences have the `break` and `critical` fragments; the Mermaid importer keeps them. A fragment is now wide enough for its name and guard.
- Timelines can show the history of a part of the code. Items have `events` (moments on the row, marked new, changed or removed, each with a link to the walkthrough and scene that explain it) and `ongoing`; a timeline has an `ordinal` scale and axis `ticks`. Renderers open a link through the host's new `openScene`; the Studio does. A link the document cannot resolve is the `event-link` warning. The Kestrel example has the history of its `Order` class.

### Fixes

- In a map or deployment view that goes down, a frame no longer has empty space at its bottom, and is wide enough for its name. A composite state is wide enough for its name and actions too.
- A state machine reads from its start: a composite state's initial state is drawn above the states inside it, and a loop between two states puts the one listed first above.

### Poney Studio

- **Open inside** goes from a box to the views of its inside: the views whose `scope` is that box. It is in the box's right-click menu, and the inspector lists the same views under **Inside**.
- **Explore this part…** in a box's right-click menu adds the part's code to the workspace (a Git address, which Poney clones, or a folder) and asks the agent to add the part's inside to the open document. The dialog shows the request first; you can change it, and nothing goes to the agent until you send it.
- The inspector shows the repository a part's code is in, and the document's repositories.
- Agents started by the Studio check documents whose code is in several repositories with `repos`, and keep a document's ids when they add to it.

### CLI and checks

- `poney check` reads each repository a document names: `--git <folder>` for the main one and `--git <id>=<folder>` for each other one (in `poney_check`: `repos`). It names each repository it could not read, with the option that adds it.
- The check no longer reads Spring as Java: Kotlin uses it too.

### Guides for each language

- A short guide for each of 12 languages and their main frameworks: TypeScript and JavaScript, Python, Java, Kotlin, C#, Go, Rust, PHP, Ruby, Elixir and Erlang, Swift, and C and C++. Each one says what a component, an interface and a class are in that language, where the schema and the entry points are, what the code hides, and how to cite its tests.
- `poney brief --lang <language>` and `poney_guide` with `language` give one guide. The main guide lists them all, but not their text.
- `poney check` names the guide of each language that a document describes. In an MCP session, it stops once the agent has read that guide.
- Your own rules: `.poney/guide.md` in a repository and `~/.poney/guide.md` for you. `poney brief --repo <folder>` and `poney_guide` with `repo` add them, with the languages found in the repository. A check against a repository with its own guide names it.

### Supervision trees

- A new extension, `@hattoriai/poney-ext-supervision`, for Erlang/OTP, Elixir and Akka. A supervisor is an entity of kind `supervision/supervisor`, with its restart strategy (`one-for-one`, `one-for-all`, `rest-for-one`), `dynamic` children and restart intensity. Its children are entities with `parent` set to it, with their `restart` type (`permanent`, `transient`, `temporary`) and `shutdown`.
- A new view type, `supervision/tree`: the supervisor at the top, children below in start order. Supervisors show their strategy; each child shows its restart type. Select a part to see what restarts with it.
- Walkthrough scenes on a supervision tree show their focus, marks, callouts and badges, in the Studio and as PNG.
- The checks warn about a supervisor with no children, a strategy on a part that is not a supervisor, and a dynamic supervisor that is not one for one.
- The CLI, the MCP server, the Studio and `poney.js` know the extension. The Elixir guide uses it for the children in `application.ex`; the Java, Kotlin and C# guides use it for Akka and Akka.NET.

### Extensions

- An extension's diagram can draw walkthrough scenes as stories. Set `story: true` on its `DiagramModule` and on the view type in `defineExtension`. `drawsAsStory(view)` says which views draw as stories.
- `view-not-drawn` does not warn about an extension view whose view type sets `story`.

### CLI

- `poney brief` writes the whole guide when a program reads it through a pipe. Before, the output stopped after about 8 KB, so an agent that ran it from a tool got a cut guide. The same applies to every command with long output.
- `poney check` finds a source symbol written with backslashes, such as `App\Models\Order`.

### Format 0.3.0

- Class diagrams (UML). A new entity kind `class`. A class or an interface can have `attributes` and `operations`, and a class can be `abstract`. New relationship kinds: `extends`, `association`, `aggregation` and `composition`. An association, an aggregation or a composition can have a `multiplicity` at each end.
- A new view type `class`. `showMembers: false` draws each class as a name. `members` chooses which attributes and operations of a class one view draws, so that each scene can show a different part of a large class.
- A new rule, R15: only classes and interfaces have members, and only associations, aggregations and compositions have a multiplicity.
- New entity kinds `mobile-app` (a phone or tablet app) and `desktop-app` (an app installed on a computer), as C4 names them. Before, agents had to model them as `web-app`.
- A system in several repositories. `project.repositories` lists them as `{ id, url, description }`. An entity's `repository` says where its code is, and its children take it too. A source reference, a code block or a proof names another repository with `repository`. A new rule, R16, checks that each one names a listed repository.
- A view's `scope` names the entity whose inside it shows (C4's scope), so a reader can zoom from a box to its inside.
- Readers upgrade a 0.2.0 document by changing its version only. Older files open as they are.

### Diagrams

- Walkthrough scenes show their focus, marks, callouts, trace, effects and badges on activity diagrams, ERDs and class diagrams, in the Studio and as PNG. Before, only maps, sequences and state machines showed them; an ERD or an activity in a scene showed everything, with no dimming and no numbered notes on the picture.
- In a scene, an ERD opens a table when the scene focuses, calls out or marks one of its fields. A new or changed field gets its colour, and its tag when the row has room for it.
- A still picture of an ERD shows "N more fields" as text, not as a button.
- A core entity kind with no style in `presentation.kinds` takes its default style. Before, it took a plain grey box, and the check warned.

### The guide for agents

- The guide tells agents to choose the diagram from the question a scene answers: an activity for decisions, an ERD for data, a state machine for a record's life, a class diagram for classes, a sequence for the order of calls. A tour no longer has a fixed list of diagrams.
- New advice for large classes and tables: list only the members the story needs, say the real size from the code, and show one part of a class in each scene.
- New advice for code without classes: modules as components, contracts that modules adopt (protocols, traits, mixins) as interfaces, and no class diagrams.
- The check warns when a class lists more than 8 attributes or operations (`too-many-members`), and asks for a focus on a large ERD, activity or class diagram (`scene-too-big`).
- The `view-not-drawn` warning names what the scene leaves out. It no longer says that `poney render` cannot draw the view: it can.

### Security

- The packages use Zod 4 (4.6.7 or later), which fixes GHSA-mrhx-c7xc-m3w5: a very large collection could use all the memory during validation. An extension's schemas (facets and view data) must now be Zod 4 schemas. Documents parse to the same data as before.
- A missing member is now `Missing member "name"`. Other shape errors use Zod 4's text.
- `documentJsonSchema()` in `@hattoriai/poney-core` gives the JSON Schema of a document. `spec/poney.schema.json` comes from it. It accepts and rejects the same documents as before; its shared parts have generated names.
- The Studio uses Tiptap 3.35.1, which fixes GHSA-cp6q-959q-f8rh (text with a `__proto__` key could add attributes that run code) and GHSA-j95f-988m-3j2f.
- The local hub (`poney studio`, or the hub an MCP server starts) answers a program's request to `/api` only with the hub's token. Before, it accepted any request with no `Origin` header. The hub writes the token to `~/.poney/hubs/<port>.token`, which only you can read, and removes the file when it stops. The MCP server and the Studio's dev server read it. An agent that the Studio starts gets it in `PONEY_HUB_TOKEN`. Only `GET /api/live`, which says that a hub runs, needs no token.
- A browser request to the hub's `/api` must come from the hub's own pages. The hub checks `Origin` and `Sec-Fetch-Site`, so a page on another port of `localhost` cannot use it. The hub no longer accepts pages from `http://localhost:5173`.
- The Studio's dev server (`npm run dev`) refuses an `/api` request from a page that it did not serve. Before, it sent such requests to the hub.

### Agents

- Use the same version of Poney for the MCP server and the hub. An older MCP server does not send the token, so the hub refuses it.
- `PONEY_HUB_TOKEN` gives the token of the hub at `PONEY_HUB_URL`.
- The Studio no longer takes `?live=<address>`. Without a built Studio, open the dev server (`npm run dev`), which forwards `/api` to the hub.

### Poney Studio

- **Download as an image** saves a diagram as a PNG or an SVG, as `poney render` draws it. It is in the toolbar of every view, and next to **Expand** on each walkthrough diagram, where it keeps the **Before**, **Change** or **After** you chose. The image uses the Studio's theme.

### CLI and rendering

- `poney render` and the MCP tool `poney_render` make a PNG at twice the size of the SVG, as documented. Before, the PNG had the size of the SVG.
- `poney --help`, `poney <command> --help` and `poney help <command>` show the usage. Before, `poney <command> --help` stopped with an error.
- An unknown or incomplete option shows a short message and the command's usage, with no stack trace.

### Packages

- `@hattoriai/poney/live` exports the hub's protocol: `HubRoutes` gives each route with what it takes and what it answers, and `HubEvents` gives each server-sent event with its data.
- `execute` in `@hattoriai/poney-core` takes an optional `Author`, and each history entry keeps it through undo and redo. A person's message in the conversation can also have an `author`.

## 0.5.0

### Poney Studio

- **New workspace** opens a blank workspace: add its folders and documents from inside it. Before, a workspace started from a folder.
- The start page is outside any workspace, so it has no agent: no agent panel and no **Ask the agent**. A workspace has its own home page with its folders, its documents and its agent. The agent panel names the workspace it works in ("Ask about tug").
- The document list no longer opens over the page by itself when a workspace has several documents: its home page lists them.
- A dialog opened or closed with the mouse shows no focus ring: it focuses its first field, and gives focus back only to a keyboard user.
- The workspace's **Folders** and **Documents** show at the top of the sidebar and on the start page, each with a **+** to add one. Before, they were in the document menu.
- A workspace with several folders needs no file. Poney keeps it until you choose **Save as…**, named after its folders. A folder opened alone becomes such a workspace when you add a second folder, and keeps its conversation and agent session.
- Adding a folder opens none of its documents.
- The folder browser takes a typed or pasted path (`~` is the home folder).
- The folder browser has a filter: type to narrow the list by name, then press Enter to open the first match.
- The suggested requests in the agent panel and on an empty document put their text in the message box. They no longer send it on a click.
- A tab that reloads, or a local server that restarts, opens the workspace again.
- **Expand** on a walkthrough diagram makes the same diagram bigger. The groups you opened, the zoom and an edit in progress stay. Before, it opened a new copy with all groups closed. The button then restores the diagram.
- An expanded diagram restores when you ask the agent from it, or open **Connect an agent…**, so you see the agent panel or the dialog.
- The agent's replies show their Markdown: bold, italic, `code`, links, headings, lists, code blocks, quotes and tables. Before, they showed the raw marks.
- A link in document text or in a reply opens only for web and mail addresses.
- **Zoom to selection** has its own icon, a frame with a magnifier, so it does not look like **Fit to view**. It is off when nothing is selected.
- A sequence diagram has **Play** next to its step buttons, as a walkthrough scene has. It selects one message about every two seconds. Selecting something else, or Esc, stops it.
- In a narrow window, the diagram toolbar centers in the part of the canvas that the inspector does not cover. Before, the inspector hid its end.
- The facts in a walkthrough's **At a glance** and **Verdict** show `code` and links, as the findings do, and you can edit them.

### Agents

- No agent starts in a workspace with no folder. **Connect an agent** says to add a folder first.
- In a workspace with several folders, the agent is told that all of them are the code: a tour or an answer covers every folder that has code for it. Before, it was told the first folder was the code and the others were folders it may read.
- A folder added while the agent works or starts gets to the agent when it finishes, in the same session. Before, the agent kept the folders it started with.

## 0.4.0

### Poney Studio

- A folder can have several documents. **Open a workspace** (before: **Open a project**) opens a folder; its documents are the `.poney` files in `docs/poney/`. With one, it opens; with several, the one you read last opens, or Studio asks you to select one. Before, a folder with several documents opened a new, empty one.
- The document menu, at the top of the sidebar, lists the folder's documents, and **New document…** starts another one in `docs/poney/`.
- Names in the interface: workspace in place of project, and **Overview** in place of **Project overview**.
- A workspace can have several folders, kept in a `.poney-workspace` file with paths relative to the file. **Add a folder…** and **Save the workspace…** are in the document menu. A folder with its own workspace file opens that file. Saving a workspace keeps its conversation and agent session.
- **Import from the code…** asks which folder of the workspace to read. **Facts** reads every folder of the workspace.
- The start page lists recent workspaces. A folder saved as a workspace file shows once.
- A document opened alone can have a folder attached, so an agent can read the code it explains: **Add a folder…** in the document menu. Poney remembers the folder for the document. A second folder needs a saved workspace, next to the document by default.
- You can close an open document: the × on the document in the **Open** list on the start page, or in the document menu. A closed document stays in **Recent**.
- You can delete the `.poney` file of a document when Poney on this computer keeps it: **Delete file…** in the document menu, or the trash button on the document in the start page's lists. Studio asks first. The delete is permanent.
- New route `POST /api/files/delete` in the local server. It deletes only a valid Poney document, and with `project` only a file that holds that document.

### Agents

- `poney_open` and `poney_import` take `file`: the document to write to, relative to the folder. A path that does not exist starts a new document there. Without `file`, they write to the document the person reads, as before; when the folder has several documents and none is shown, they ask for `file`.
- `poney_read` returns the folder's documents and the one shown.
- A document keeps its own `project.id`. Before, every document an agent opened in a folder took the folder's id.
- One agent works for a workspace and reads all its folders, through ACP `additionalDirectories` (Claude Code and Codex support it). An agent that does not gets the other folders' paths in its instructions. When the folders change, the agent starts again in the same session.
- `poney_read` returns the workspace's folders.
- The local server remembers the document shown last in each workspace, in `~/.poney/workspaces.json`. New routes `POST /api/documents/new`, `/api/workspace/save`, `/api/workspace/folders` and `/api/workspace/documents/remove`, and `documents` and `workspace` events for the Studio.

## 0.3.1

### The guide for agents

- The examples and the guide (`poney brief`) name the facts of a verdict with plain labels: Undo, Other systems, Data, Proof, To read. Before, the examples used Door, Outside and Your time, and agents copied a business idiom into their walkthroughs. The guide now asks for the plain words a developer uses.

## 0.3.0

### Reading documents

- A member the format does not define is now an error, as the specification says (section 9.1). Before, `@hattoriai/poney-core` dropped it silently, so a typo such as `"summmary"` lost its value without a word. The issue names the member's own path, such as `project.colour`, with a hint to remove it. Extension data belongs under `ext`, and free key-value data under `metadata`.
- A new conformance case, `invalid/unknown-member.poney`.

### Diagrams without a framework

- New package `@hattoriai/poney-diagrams`: every renderer, the walkthrough stories and the stylesheet, with no UI framework. The renderers are JSX for a small runtime of their own; `toMarkup` writes them as SVG text, and `drawInto` draws them into a page and changes only what changed on the next drawing.
- `@hattoriai/poney-react` is now the React adapter for these renderers: the providers, `diagramFor`, `iconFor`, the story components and the scene helpers stay. The parts for writing renderers (`EntityNode`, `Glyph`, `useRenderIndex`, `useStory` and the like) move to `@hattoriai/poney-diagrams`. Import the stylesheet from `@hattoriai/poney-diagrams/styles.css`. `react-dom` is no longer a peer dependency.
- `@hattoriai/poney-render` and `@hattoriai/poney` draw with `@hattoriai/poney-diagrams` and no longer need React. The SVG is the same as before.
- Extensions write their renderers for `@hattoriai/poney-diagrams` and register them with its `registerDiagram`. `DiagramModule.icon` is a Lucide icon (`IconData`); the React adapter turns it into a Lucide React component.

### `<poney-diagram>`

- New package `@hattoriai/poney-element`: the custom element `<poney-diagram>` draws a view or a walkthrough scene in any web page, with no framework. Attributes say what to draw (`view`, `walkthrough`, `scene`, `mode`, `hot`, `selection`, `trace-step`, `theme`, `still`, `fill`); events tell the page what the reader clicks and points at (`poney-select`, `poney-hover`, `poney-ready`, `poney-error`). The camera glides between frames in one view and follows a playing trace.
- Zoom and pan, as in the Studio: pinch or ⌘/Ctrl + scroll, a mouse drag, a double click, and controls with the zoom level and "Reset view". `still` turns them off. `@hattoriai/poney-diagrams` exports the camera math, `zoomViewBox` and `panViewBox`, which the Studio uses too.
- `dist/browser/poney.js` (one ES module with no imports) and `poney.css`: everything a page needs, with no bundler and no Node at run time.
- `@hattoriai/poney-diagrams` exports `findTarget`, `followFrame` and `STORY_TYPES`, shared by the element, `poney-render` and the Studio. `drawInto(…).update` takes new props.

### Studio

- The sidebar ends with "Made by Hattori AI", a link to hattori.ai.
- Each project has its own agent session and conversation. Choose the agent one time; it starts or resumes when you open a project.
- A file in `docs/poney/` opens its folder as the project, also in a subfolder of a repository or outside one. A path through a link opens the same project.
- Poney does not save over a project's file that is not a valid document, such as one with merge conflicts. It says so.

## 0.2.0

### Format 0.2.0

The format now uses the names of the notations it draws. Readers upgrade 0.1.0 documents automatically; writers write 0.2.0. [SPEC.md section 11](spec/SPEC.md) lists each change.

- Entity kinds `module` → `component` (C4) and `queue` → `message-broker`.
- Cardinalities `one` → `exactly-one` and `many` → `zero-or-many` (crow's foot).
- `capabilities` → `useCases`, and refs `capability:` → `useCase:` (UML).
- Behaviour `process` → `activity`, with nodes `initial` and `final` (UML); state kind `normal` → `state`.
- View category `capabilities` → `use-cases`; tone `poney` → `accent`.
- `@hattoriai/poney-core` exports `upgradeDocument`.

### Diagrams

- In dependency diagrams, a line that crosses several layers goes around the boxes in the layers between, not behind them.

### Documentation

- A shorter README, with guides in `docs/`, `CONTRIBUTING.md`, and `AGENTS.md` for coding agents. The architecture guide shows Poney's own diagrams, from `docs/poney/poney.poney`.

### Studio

- Connecting an agent from the start page opens the folder's project. An agent's document never goes into the project or file of a different folder.
- Without an agent, agent actions show greyed, with a way to connect one.
- The Studio connects to the local server again after the server restarts.
- No focus ring under the search box.

## 0.1.1

- The CLI is published as `@hattoriai/poney` and requires Node 22.

## 0.1.0

- First release.
