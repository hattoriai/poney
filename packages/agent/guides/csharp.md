# C# (and .NET, ASP.NET Core, Entity Framework Core)

How to model C# and .NET solutions, ASP.NET Core services and EF Core data in Poney.

## Parts of the code

- A solution (`.sln` or `.slnx`) is usually one `system`. Each project (`.csproj`) is a `component` with `technology` ".NET project". A `<ProjectReference Include="...">` in a `.csproj` is a `depends-on` relationship.
- A project that runs on its own (an ASP.NET Core API, a worker, a function app) is a `service`; give it `technology` "ASP.NET Core", ".NET worker" or "Azure Functions". A shared class library is a `library` or a `component`.
- Many solutions are in layers: `Domain`, `Application`, `Infrastructure`, `Api` or `Web`. Model each layer project as a `component` and keep the `depends-on` arrows as the `.csproj` files say.
- Inside a project, a namespace (usually a folder) is a `component` with `technology` "C# namespace". Name the role when it matters: "ASP.NET Core controller", "Minimal API endpoints", "EF Core DbContext", "MediatR handler", "Hosted service".
- `sourceRefs`: the `.cs` file, with `symbol` set to the type or member as written (`OrderService#PlaceAsync`). A folder is fine for a project or a namespace.

## Contracts

- A C# `interface` (by convention named `I...`, such as `IOrderRepository`) is an `interface`. An `abstract class` is a `class` with `abstract: true`.
- In `class OrderService : ServiceBase, IOrderService`, the base class comes first and the interfaces after it. The first is `extends` only if it is a class.
- Find implementations with a search for `: I<Name>` and `, I<Name>`, and for explicit implementations (`void IOrderService.Place(...)`).
- The implementation that runs is the one registered in dependency injection: `AddScoped<IOrderService, OrderService>()`. Say which one when there are several.

## Classes

- C# is object-oriented. Use a class diagram for domain entities, aggregates, records and interface hierarchies.
- A navigation property to one entity (`public Customer Customer { get; set; }`) is an `association`; a collection (`List<OrderLine> Lines`) is an `association` with `multiplicity` `"*"`. An EF Core owned type (`OwnsOne`, `OwnsMany`) is a `composition`. Do not read cascade delete as composition: EF Core cascades every required relationship by default.
- Properties are attributes, not operations: do not list their `get` and `set`. A positional `record` (`record Money(decimal Amount, string Currency)`) has its parameters as attributes.
- Visibility: `public`, `protected`, `private`. `internal` (visible in the assembly) has no UML name; use `package`. Mark `static` members.
- Leave out constructors, `ToString`, `Equals`, `GetHashCode`, `Dispose`, and fields set from injected services.

## Data

- The `DbContext` subclass lists the tables: each `DbSet<Order> Orders` is a `dataType` of kind `table`. The table name is the `DbSet` property name unless `ToTable(...)` or `[Table(...)]` gives one.
- Keys and columns: a property `Id` or `<Type>Id` is the primary key by convention; `[Key]`, `[Required]`, `[MaxLength]` and the fluent API set the rest. The fluent configuration is in `OnModelCreating`, or in `IEntityTypeConfiguration<T>` classes loaded by `ApplyConfigurationsFromAssembly`.
- Migrations are in a `Migrations` folder: `<timestamp>_<Name>.cs` and its `.Designer.cs`. `<Context>ModelSnapshot.cs` is the whole current model, with tables, columns, keys and foreign keys: read it for the ERD.
- A navigation with a `<Name>Id` property, or `HasOne(...).WithMany(...).HasForeignKey(...)`, is a `dataRelation` with `via` set to the column. Many-to-many without a join entity still has a join table; the snapshot names it.
- EF Core stores an `enum` as an integer unless `HasConversion<string>()` says otherwise.

## Where things start

- `Program.cs` starts the application, often with top-level statements: `WebApplication.CreateBuilder(args)`, then `builder.Services.Add...` for dependency injection, then `app.Use...` for middleware, then `app.Map...` for endpoints, then `app.Run()`. Older code splits this into `Startup.cs` (`ConfigureServices` and `Configure`). Excerpt it for "Where does a request come in?".
- Controllers: classes with `[ApiController]` and `[Route("api/[controller]")]` that extend `ControllerBase`; actions have `[HttpGet]`, `[HttpPost("{id}")]` and so on.
- Minimal APIs: `app.MapGet("/orders/{id}", ...)`, often grouped with `MapGroup` in extension methods (`MapOrderEndpoints(this IEndpointRouteBuilder app)`) in other files.
- Middleware: a class with `InvokeAsync(HttpContext context)` and a `RequestDelegate next`, added with `app.UseMiddleware<T>()`. Middleware runs in the order of the `Use...` calls.
- Background work: classes that extend `BackgroundService` (`ExecuteAsync`) or implement `IHostedService`, added with `AddHostedService<T>()`. Queue consumers (for example MassTransit `IConsumer<T>`) and scheduled jobs (Quartz `IJob`, Hangfire) start work too.

## Behaviour

- A request is a sequence: middleware, controller or endpoint, handler or service, `DbContext`, database. `await` of a call is a `call`; a message to a queue is `async`; `Task.WhenAll` over several tasks is a `par` fragment.
- With MediatR, `_mediator.Send(new PlaceOrder(...))` goes to the `IRequestHandler<PlaceOrder, ...>` whose `Handle` method does the work. Pipeline behaviours (`IPipelineBehavior<,>`) run around every handler. `Publish` of an `INotification` reaches every `INotificationHandler<T>`.
- A `Status` enum property with methods that change it is a state machine. The Stateless library names them directly: `Configure(State.Open).Permit(Trigger.Pay, State.Paid)`.
- Business rules with branches, and retries with Polly or `AddStandardResilienceHandler`, are an activity.
- Akka.NET and Proto.Actor actors form a supervision tree: draw it with the `supervision` extension. The parent actor's `SupervisorStrategy()` gives the strategy: `OneForOneStrategy` is `one-for-one`, `AllForOneStrategy` is `one-for-all`. Orleans grains have no supervisor.

## Traps

- Dependency injection hides the target. Find the registration: `Program.cs`, or extension methods such as `AddInfrastructure(this IServiceCollection services)` in another project, or assembly scanning (MediatR `RegisterServicesFromAssembly`, Scrutor).
- With MediatR, a controller does not name its handler. Search for `IRequestHandler<RequestName` to find it. On a map, leave the mediator out or make it a `passThrough` hop.
- A `partial class` is one class in several files. A source generator (for example `[LoggerMessage]`, `[GeneratedRegex]`, `[ObservableProperty]`) writes code that is not in the repository. Generated files end in `.g.cs` or `.Designer.cs`. Cite the file that declares the member you show, and give each `symbol` as it is written there.
- EF Core change tracking: `SaveChangesAsync` writes every changed entity, not only the one in the line above. Say what it saves.

## Tests and proof

- Tests are in separate test projects, often `tests/<Project>.Tests/`. Integration tests for ASP.NET Core use `WebApplicationFactory<Program>`.
- xUnit: `[Fact]` and `[Theory]` with `[InlineData]`. NUnit: `[TestFixture]` classes with `[Test]` and `[TestCase]`. MSTest: `[TestClass]` classes with `[TestMethod]` and `[DataRow]`.
- `proof.test` is the method name as written, such as `PlaceOrder_WithExpiredCard_ReturnsError`. An xUnit `DisplayName` string works too, if copied exactly.
- Example: `{ "text": "An expired card is refused", "source": "tests/Orders.Tests/PaymentServiceTests.cs", "test": "Pay_WithExpiredCard_IsRefused" }`.

## A first tour

- A map of the projects in the solution as closed groups, with the `depends-on` arrows from the `.csproj` files.
- An excerpt of `Program.cs`: services, middleware and endpoints.
- A sequence of one request through endpoint, handler and `DbContext`.
- An ERD from the model snapshot of the main tables.
- A class diagram of the domain entities, or of an interface and its implementations.
