# TypeScript and JavaScript (and Node, React, Next.js, NestJS)

This guide maps TypeScript and JavaScript code, its Node and React frameworks and its ORMs onto Poney.

## Parts of the code

- A folder of modules with one purpose (`src/billing/`, a NestJS module, a feature folder) is a `component`. One file is a `component` only when it is a large part on its own. Give the folder as `sourceRefs`.
- A Node program (an Express, Fastify or NestJS server, a worker) is a `service`. A React single-page app is a `web-app`. A React Native or Expo app is a `mobile-app`; an Electron or Tauri app is a `desktop-app`. A Next.js app is a `web-app` with its own server code: model its route handlers and server actions as `component`s inside it.
- A monorepo (npm, pnpm or Yarn workspaces, often under `apps/` and `packages/`) is a `system`. Each app is a `service` or `web-app`; each shared package is a `library` or a `component`. Its `package.json` `name` is the name people use.
- Set `technology` to what the code is: "Express router", "NestJS module", "React component", "Next.js route handler", "Prisma schema".
- For `symbol`, give the exported name as written: `createOrder`, `OrdersService`. For a method, `OrdersService.create` works; the check looks for the part after the last `.`.

## Contracts

- A TypeScript `interface`, and a `type` alias of an object shape that classes or modules must follow, is an `interface`.
- `class X implements Y` is `implements`. TypeScript is structural: an object or class with the right shape satisfies a type without `implements`. Then find the implementers where the value is passed or provided (a factory, a DI provider, a `satisfies Y` expression).
- An `abstract class` is a `class` with `abstract: true`; its `abstract` methods are operations with `abstract: true`.
- In plain JavaScript there are no interfaces. A JSDoc `@typedef` or `@interface` can name a contract; draw it only when several modules follow it.

## Classes

- Draw a class diagram for code built on classes: NestJS, TypeORM entities, domain models, services. Most React and functional Node code has few classes; draw a map of modules instead (see "Code without classes" in the main guide).
- `class A extends B` is `extends`. A constructor parameter or field typed as another class is an `association`; when the class creates it and owns it alone, `composition`. An array field gives `multiplicity` `"*"`.
- Visibility: `public`, `protected`, `private` keywords, and `#name` fields are `private`. Members with no keyword are `public`.
- Leave out constructors, getters and setters, and framework hooks (`ngOnInit`, `onModuleInit`, React lifecycle methods) unless the story is about them.
- React components are functions, not classes: draw them as `component`s on a map. A tree of props is `depends-on` from parent to child component.

## Data

- Prisma: the schema is `prisma/schema.prisma`. Each `model` is a `dataType` of kind `table`; `@id` is the key; `@relation(fields: [userId], references: [id])` is a `dataRelation` with `via` the field. Migrations are SQL in `prisma/migrations/`.
- TypeORM: classes with `@Entity()`; `@PrimaryGeneratedColumn`, `@Column`, `@ManyToOne`, `@OneToMany`, `@JoinColumn`. The `@ManyToOne` side holds the foreign key. Migrations are classes in a `migrations` folder.
- Drizzle: tables are `pgTable(...)`, `mysqlTable(...)` or `sqliteTable(...)` calls, often in `src/db/schema.ts`; `.references(() => users.id)` is a foreign key. Migrations are SQL in the folder that `drizzle.config.ts` names.
- A Zod schema or a shared `type` for an API body is a `dataType` of kind `record`; an event payload is kind `event`.

## Where things start

- Express: `app.get`, `app.use('/orders', router)`, `router.post(...)`. Fastify: `fastify.get(...)`, `fastify.register(plugin, { prefix })`. Excerpt the file that mounts the routers.
- NestJS: `main.ts` calls `NestFactory.create(AppModule)`. Routes are methods with `@Get()`, `@Post()` on a `@Controller('orders')` class. `AppModule` and its `imports` show the modules.
- Next.js App Router: `app/**/page.tsx` is a page, `app/**/route.ts` exports `GET`, `POST` handlers, `layout.tsx` wraps pages, and `middleware.ts` (named `proxy.ts` from Next.js 16) at the root runs first. A function in a file or body with `'use server'` is a server action, called from a form or a client component. The Pages Router uses `pages/` and `pages/api/`.
- Workers and queues: BullMQ `new Worker('queue', handler)`, `@Processor` in NestJS, or a script named in `package.json` `scripts`. CLIs: the `bin` field of `package.json`.

## Behaviour

- A request from route to service to ORM and back is a `sequence`. Each `await` on another module is a `call`; a promise that is not awaited, an event emitter `emit`, or a queue `add` is `async`. `Promise.all` is a `par` fragment.
- A Next.js form that posts to a server action is a sequence: browser, server action, database, then `revalidatePath` or `redirect`.
- A `status` field typed as a union (`'draft' | 'paid'`) or an `enum`, with functions that move it, is a state machine. XState machines (`createMachine({ states })`) are one already.
- Validation, guards and retries with many branches are an activity.

## Traps

- NestJS dependency injection: a constructor parameter `private readonly repo: OrdersRepository` gets whatever the module's `providers` bind. Read the `@Module({ providers })` and any `{ provide: X, useClass: Y }` to find the real class.
- Decorators carry behaviour: `@UseGuards`, `@UseInterceptors` and pipes run before the handler; TypeORM decorators define columns. The logic is in the guard or interceptor class.
- Express and Fastify middleware (`app.use(auth)`, hooks like `onRequest`) runs before routes; auth often lives there.
- Barrel files (`index.ts` that re-exports) hide where code is. Follow the import to the file that defines the symbol, and point `sourceRefs` there.
- Generated code: the Prisma client (in `node_modules`), GraphQL codegen output, OpenAPI clients. Point at the schema, not the output.
- Path aliases in `tsconfig.json` (`paths`, e.g. `@/lib`) map to real folders; resolve them before you write a path.

## Tests and proof

- Jest and Vitest: `*.test.ts` or `*.spec.ts`, next to the code or in `__tests__/` or `test/`. Playwright: `*.spec.ts` under `tests/` or `e2e/`.
- `proof.test` is the string in `it('...')` or `test('...')`, copied exactly. A `describe('...')` name works too.
- Template literals and `it.each` names with `%s` or `$name` are not the final name; cite the `describe` string or the literal pattern as written.
- Example: `{ "text": "A paid order cannot be cancelled", "source": "src/orders/orders.service.spec.ts", "test": "refuses to cancel a paid order" }`.

## A first tour

- A map of the workspace: apps and shared packages as closed groups.
- An excerpt of the route table: the Express or Fastify mount file, a NestJS controller, or the `app/` folder tree.
- A sequence of one common request, from route or server action to the database.
- An ERD from `schema.prisma`, the TypeORM entities or the Drizzle schema.
- For NestJS, a class diagram of one module's controller, service and repository.
