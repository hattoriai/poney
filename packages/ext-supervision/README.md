# @hattoriai/poney-ext-supervision

A Poney extension for supervision trees, as in Erlang/OTP, Elixir and actor systems such as Akka. Its drawing part (`/layout`, `/diagram`) works with `@hattoriai/poney-layout` and `@hattoriai/poney-react`.

- **Supervisors** are entities of kind `supervision/supervisor`. Their children are ordinary entities (workers, usually `component`, or other supervisors) with `parent` set to the supervisor, in start order.
- **On a supervisor**, `ext.supervision` gives `strategy` (`one-for-one`, `one-for-all`, `rest-for-one`), `dynamic` (children start at run time, as with Elixir's `DynamicSupervisor`), and the restart intensity `maxRestarts` in `maxSeconds`.
- **On a child**, `ext.supervision` gives `restart` (`permanent`, `transient`, `temporary`) and `shutdown` (milliseconds, `"brutal-kill"` or `"infinity"`).
- **The view** `supervision/tree` draws a supervisor and the processes under it, top down, children left to right in start order. `data.root` names the supervisor. List what the view shows in `entities`. Walkthrough scenes on it show their focus, marks, callouts and badges.

```json
{ "id": "processes", "type": "extension", "extension": "supervision/tree", "category": "structure", "title": "What runs",
  "entities": ["app-sup", "repo", "endpoint"], "data": { "root": "app-sup" } }
```

The checks warn about a supervisor with no children, a strategy on a part that is not a supervisor, a dynamic supervisor with a strategy other than `one-for-one`, a restart type on a part with no supervisor, and a view that lists a part outside its tree.

```ts
import { supervision } from '@hattoriai/poney-ext-supervision'
import { layoutSupervisionTree } from '@hattoriai/poney-ext-supervision/layout'
import { tree } from '@hattoriai/poney-ext-supervision/diagram'
import { checkDocument } from '@hattoriai/poney-core'
import { registerExtensionLayout } from '@hattoriai/poney-layout'
import { registerDiagram } from '@hattoriai/poney-diagrams'

checkDocument(doc, { extensions: [supervision] })
registerExtensionLayout('supervision/tree', layoutSupervisionTree)
registerDiagram(tree)
```

See [`examples/phoenix-chat.poney`](examples/phoenix-chat.poney): a Phoenix app's tree, with a walkthrough scene.

Part of [Poney](https://github.com/hattoriai/poney): the format, the renderers, and tools to explain software. MIT licensed.
