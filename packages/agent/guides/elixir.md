# Elixir and Erlang (and Phoenix, Ecto, OTP, Oban)

This guide maps Elixir, Erlang, Phoenix, Ecto, OTP and Oban onto Poney.

## Parts of the code

- An OTP application (one `mix.exs`, or one app in the `apps/` folder of an umbrella project) is a `service`. A release of several apps is a `system`. Its database is a `database`.
- A `component` is a module or a folder of modules. Phoenix puts the core in `lib/<app>/` and the web layer in `lib/<app>_web/`.
- A Phoenix context is the public module of a folder: `lib/<app>/accounts.ex` with its schemas in `lib/<app>/accounts/`. Make the context the `parent` of its schemas.
- Give `technology` with the framework word: "Phoenix context", "Phoenix controller", "Phoenix LiveView", "Ecto schema", "GenServer", "Oban worker", "Elixir module", "Erlang module".
- `sourceRefs`: the file, with the function name as `symbol`. Do not point at `deps/` or `_build/`: they are not in the repository.

## Contracts

- A behaviour is an `interface`: a module with `@callback` lines (`-callback` in Erlang). Each module with `@behaviour X` (`-behaviour(x).` in Erlang) `implements` it. `use GenServer` and `use Oban.Worker` also set a behaviour.
- A protocol (`defprotocol`) is an `interface`. Each `defimpl X, for: Type` `implements` it; find them with a search for `defimpl X`.
- `@impl true` marks a callback. The callbacks are the interface's `operations`: the function name as `name`, its arguments in `parameters` (`init` with `args`), so two callbacks with the same name and a different arity stay apart.
- `Mox.defmock(..., for: X)` in `test/test_helper.exs` names a behaviour that tests replace.

## Classes

There are no classes. Do not draw a class diagram. A struct is data, not an object: show it as a `dataType` of kind `record`, or as fields of an Ecto schema. Draw modules as `component`s on a map, and use `depends-on` or `calls` between them.

## Data

- Ecto schemas: `schema "orders" do ... end` in the context folder. Each is a `dataType` of kind `table`, named for the table, not the module. `field :total, :integer` is a field; `timestamps()` adds `inserted_at` and `updated_at`.
- `belongs_to :user, User` adds a `user_id` field that the schema file does not write. Read the migration for its type and constraint. It is a `dataRelation` from `users` to this table; `has_many` and `has_one` are the other side of the same relation.
- Migrations: `priv/repo/migrations/*.exs`. `references(:users)` is a database foreign key. `mix ecto.dump` writes `priv/repo/structure.sql` when the project keeps one.
- `embeds_one` and `embeds_many` are stored in one column: a `dataType` of kind `document`, not a table.
- A changeset (`cast`, `validate_*`, `unique_constraint`) is a rule. Put it in an activity or in `cases`, not in the ERD.

## Where things start

- HTTP: `lib/<app>_web/router.ex`. `pipeline` and `pipe_through` name the plugs a request passes; `get`, `post` and `resources` go to a controller action; `live` goes to a LiveView. `mix phx.routes` lists every route. Excerpt the `scope` the story uses.
- LiveView: `mount/3` runs twice (first render, then the socket connects). `handle_event/3` takes user actions and `handle_info/2` takes messages (PubSub, timers).
- Processes start in `lib/<app>/application.ex`: `start/2` gives the top supervisor its children. Excerpt that list for "What runs?".
- Oban workers: `use Oban.Worker, queue: ..., max_attempts: ...` and `perform/1`. Jobs are rows in `oban_jobs`. Queues and `Oban.Plugins.Cron` schedules are in `config/config.exs`.

## Behaviour

- Sequence: participants are modules or processes. `GenServer.call` is a `call` with a `return` (from `handle_call/3`); `GenServer.cast` and `send` are `async` (to `handle_cast/2` and `handle_info/2`). `Phoenix.PubSub.broadcast` is `async`, and the PubSub is a `message-broker`. `Oban.insert` is `async`.
- Supervision: use the `supervision` extension and a `supervision/tree` view. Each supervisor is a `supervision/supervisor` with its `strategy` (`:one_for_one` is `one-for-one`); its children have it as `parent`, in the order of the `children` list, with their `restart` (from `child_spec` or `use GenServer, restart: ...`). A `DynamicSupervisor` or `Task.Supervisor` has `dynamic: true` and one child that stands for the ones it starts. A `Registry` is a worker.
- State machine: `:gen_statem` (states are functions or `handle_event/4` clauses), a GenServer that keeps a `state` field, or an `Ecto.Enum` status field with `values: [...]`.
- Activity: a `with` chain (each clause is a decision, `else` is the failure), an `Ecto.Multi`, Oban retries (`max_attempts`, `{:error, _}`, `{:snooze, _}`).

## Traps

- `use X` runs the `__using__/1` macro of `X` and adds code you do not see. In Phoenix, `use MyAppWeb, :controller` adds the code in `lib/<app>_web.ex`.
- `defdelegate` sends a call to another module. Point `sourceRefs` at the module that does the work.
- One function has many clauses with pattern matches. Each clause can be a branch of an activity; excerpt the clause that matters.
- A name like `{:via, Registry, {MyApp.Registry, id}}` hides which process gets a message. Find the `start_link` that registers it.
- Messages between processes have no types. Read `handle_info/2` clauses to know what a process accepts.

## Tests and proof

- ExUnit: `test/**/*_test.exs`, with `describe "..."` and `test "..."`. LiveView tests use `Phoenix.LiveViewTest`. Erlang: EUnit functions that end in `_test`, and Common Test suites in `*_SUITE.erl`.
- `proof.test` is the string of the `test` as written, not with the `describe` name before it. For Erlang, it is the function name.
- Example: `{ "text": "A paid order cannot be cancelled", "source": "test/my_app/orders_test.exs", "test": "cancel/1 returns an error for a paid order" }`.

## A first tour

- A map of the contexts and the web layer, as closed groups.
- The children in `application.ex`, as a `supervision/tree` view.
- An excerpt of the router, and a sequence of one request from the router through a context to the `Repo`.
- An ERD of the main Ecto schemas.
- A state machine for the main record's status, or a sequence of the GenServer messages that change it.
