# Rust (and axum, actix-web, tokio, Diesel, SQLx, SeaORM)

This guide maps Rust crates, traits, async code and its main web and database libraries onto Poney.

## Parts of the code

- A binary crate (`src/main.rs`, `src/bin/*.rs`) is a running program: a `service`, or a `component` of a CLI. A library crate (`src/lib.rs`) is a `library` when other code uses it, else a `component`. A Cargo workspace (`[workspace] members` in the root `Cargo.toml`) is a `system`.
- A module is a `component` with its crate as `parent`. `mod orders;` is in `orders.rs` or `orders/mod.rs` next to the file that declares it.
- Give `technology` with the library word: "Rust crate", "Rust module", "axum handler", "actix-web service", "tokio task", "Diesel model", "SQLx query".
- `sourceRefs`: the file, with the item name as `symbol` (`create_order`, `OrderRepo`). `pub use` re-exports an item under another path: point at the file that defines it.

## Contracts

- A trait is an `interface`; its methods are `operations` (a method with no default body is `abstract`). Each `impl Trait for Type` `implements` it. Find them with a search for `for Type` and `impl Trait for`.
- A supertrait (`trait Repo: Send + Sync`) is `extends` between two interfaces. Leave out marker traits (`Send`, `Sync`, `Sized`).
- A generic bound (`T: Repo`) or a trait object (`Box<dyn Repo>`, `Arc<dyn Repo>`) is how code depends on the contract: `depends-on` or `association` to the `interface`.
- `#[derive(...)]` also implements traits. List a derived trait only when the story needs it (`Serialize`, `FromRow`); leave out `Debug`, `Clone`, `PartialEq`.

## Classes

- A class diagram fits structs with `impl` blocks. A struct is a `class`; its fields are `attributes`; the methods of its `impl` blocks are `operations`. One type can have `impl` blocks in several files: search for `impl Type`.
- There is no inheritance. Never draw `extends` between structs. Shared behaviour is a trait: `implements`.
- A field owned by value (`T`, `Box<T>`, `Vec<T>`, `Option<T>`) is `composition`: the part is dropped with the whole. `Vec<T>` has `multiplicity` `*` and `Option<T>` `0..1`. A shared field (`Arc<T>`, `Rc<T>`, `&'a T`) is `aggregation` or `association`.
- Visibility: `pub` is `public`, `pub(crate)` and `pub(super)` are `package`, no keyword is `private`. A function with no `self` parameter (`fn new() -> Self`) is `static`.
- An enum is a sum type. A status enum is a state machine; an enum with methods can be a `class`. Leave out trivial constructors, `Default`, and `From` conversions.

## Data

- Diesel: `migrations/<timestamp>_<name>/up.sql` and `src/schema.rs`, which `diesel print-schema` writes with `table!` macros. `joinable!` lines are foreign keys. Model structs use `#[derive(Queryable, Insertable)]` and `#[diesel(table_name = ...)]`.
- SQLx: SQL files in `migrations/`. Queries are SQL strings in `query!` and `query_as!`, checked at compile time; `.sqlx/` holds their offline data. Rows map to `#[derive(FromRow)]` structs.
- SeaORM: entity files with `#[derive(DeriveEntityModel)]` and `#[sea_orm(table_name = "...")]`, often written by `sea-orm-cli`. The `Relation` enum lists the foreign keys. Migrations are often a `migration` crate.
- Read the migrations or `schema.rs` for each table: they are the `dataType`s. A struct that only travels (a request body, an event) is a `dataType` of kind `record` or `event`.

## Where things start

- `fn main`, often with `#[tokio::main]`. It builds the state, the router and the background tasks: excerpt it for "What runs?".
- axum: `Router::new().route("/orders", get(list).post(create))`, joined with `.nest` and `.merge`, with `.with_state(...)`. A handler is an `async fn` with extractors (`State`, `Path`, `Json`). Middleware is `tower` layers (`.layer(...)`).
- actix-web: `HttpServer::new(|| App::new().service(...))` and attribute macros (`#[get("/orders")]`) on handlers.
- CLI: `clap` with `#[derive(Parser)]` and `#[command(subcommand)]`; each subcommand is an entry point.

## Behaviour

- Sequence: participants are modules, handlers and tasks. An `.await` on a function is a `call`. `tokio::spawn` starts a task. A send on a channel (`mpsc`, `broadcast`, `watch`) is `async`; a `oneshot` reply is a `return`.
- An actor is a task that owns state and loops on `rx.recv().await`. Draw it as one participant.
- State machine: an enum with a `match` on `(state, event)`, or a typestate (a type parameter, with methods that take `self` and return the next type). Each such method is a transition.
- Activity: `match` on `Result` and `Option`, early returns with `?`, retry loops, `tokio::select!` (one branch per arm).

## Traps

- Macros write code you do not see: `macro_rules!`, derives, and attribute macros (`#[tokio::main]`, `#[async_trait]`, route macros). `cargo expand` prints the code they make. Point `sourceRefs` at the macro call.
- `build.rs` can write code into `OUT_DIR` (`prost`, `tonic`); `include!` brings it in. That code is not in the repository; point at the `.proto` file or the `build.rs`.
- `?` calls `From::from` on the error. `Deref` makes the methods of an inner type look like methods of the outer type. Find the `impl` that runs.
- `#[cfg(feature = "...")]` and `#[cfg(test)]` remove code from some builds. Check the features in `Cargo.toml`.

## Tests and proof

- Unit tests are in the same file, in `#[cfg(test)] mod tests`, as `#[test] fn ...` or `#[tokio::test] async fn ...`. Integration tests are in `tests/*.rs`. Doc tests are code blocks in `///` comments and have no name.
- `proof.test` is the function name, without `fn` or `()`. `source` is the file where it is, which is often the source file itself.
- Example: `{ "text": "An expired token is refused", "source": "src/auth/token.rs", "test": "rejects_expired_token" }`.

## A first tour

- A map of the workspace crates and the main modules, as closed groups.
- An excerpt of `main` and of the router, then a sequence of one request through handler, service and database.
- A class diagram of the main structs and the traits they implement.
- An ERD from the migrations or `schema.rs`.
- A sequence of the tasks and channels, when the program runs background work.
