# Kotlin (and Spring, Ktor, Android, Exposed, Room)

How to model Kotlin code on the server and on Android in Poney.

## Parts of the code

- A Gradle module is a `component` with `technology` "Gradle module". Modules are listed in `include(...)` of `settings.gradle.kts`; `implementation(project(":core"))` in `build.gradle.kts` is a `depends-on` relationship.
- A server (Spring Boot or Ktor) is a `service`. Poney has no kind for a mobile app: model an Android app as a `web-app` (the closest client kind), with `technology` "Android app". A server and its apps together are a `system`.
- Inside a module, a package is a `component` with `technology` "Kotlin package". Name the role in `technology` when it matters: "Spring service", "Ktor routes", "Android view model", "Compose screen", "Room DAO".
- One `.kt` file can hold many classes and top-level functions, and its name need not match them. `sourceRefs`: the file, with `symbol` set to the class or function as written (`OrderService#place`).

## Contracts

- A Kotlin `interface` is an `interface`. An `abstract class` is a `class` with `abstract: true`.
- Find implementations with a search for `: <Name>` and `, <Name>` in class headers; Kotlin has no `implements` keyword. The parent class has parentheses (`: Base()`), an interface has none.
- Class delegation (`class CachedRepo(r: Repo) : Repo by r`) implements the interface; the methods it does not override go to `r`.
- A Room `@Dao` interface and a Spring Data repository have no implementation in the code: KSP, kapt or Spring generates it.

## Classes

- Use a class diagram for domain models, sealed hierarchies and interfaces with several implementations.
- `extends` for a class parent; `implements` for an interface. A property that holds another domain object is an `association`; a part that the whole creates and owns (a list of order lines) is a `composition`.
- Properties (`val`, `var`) are attributes. Their getters and setters are generated; do not list them. For a `data class`, leave out `equals`, `hashCode`, `toString`, `copy` and `componentN`.
- Visibility: `public` (the default), `protected`, `private`. `internal` (visible in the module) has no UML name; use `package` and say so in the summary. Members of a `companion object` or an `object` are `static`.

## Data

- Server, with Exposed: tables are `object`s that extend `Table` or `IntIdTable` (`object Orders : IntIdTable("orders")`). Columns are properties (`varchar("email", 255)`); `reference("customer_id", Customers)` is a foreign key. Each object is a `dataType` of kind `table`.
- Server, with Spring and JPA: `@Entity` classes, and Flyway files in `src/main/resources/db/migration`. The `kotlin-jpa` compiler plugin adds the no-argument constructor JPA needs.
- Android, with Room: `@Entity(tableName = ...)` classes, `@PrimaryKey`, `@ColumnInfo(name = ...)`, and `foreignKeys = [ForeignKey(...)]` in `@Entity`. The `@Database(entities = [...], version = N)` class lists the tables. `Migration(1, 2)` objects change them; if `room.schemaLocation` is set, a JSON schema per version is in the repository.
- Each foreign key is a `dataRelation` with `via` set to the column.

## Where things start

- Spring: the class with `@SpringBootApplication` and `fun main` with `runApplication<App>(*args)`; `@RestController` classes; `@KafkaListener` and `@Scheduled` methods.
- Ktor: `embeddedServer(...)` in `main`, or `ktor.application.modules` in `application.conf` / `application.yaml`. `fun Application.module()` installs plugins (`install(...)`) and calls `routing { }`. Routes are often extension functions (`fun Route.orderRoutes()`) in other files.
- Android: `AndroidManifest.xml` declares the `Application` class, activities, services and receivers. The launcher activity has the `MAIN` and `LAUNCHER` intent filter. It calls `setContent { }`; a `NavHost` with `composable("route")` entries lists the screens. Background work: `CoroutineWorker` (WorkManager).
- For "Where does a request come in?", excerpt the `routing { }` block, the controller method, or the `NavHost`.

## Behaviour

- A `suspend` call reads like a normal call: draw it as a `call`. `launch` and `Flow` emissions are `async`. Work in `async { }` that is awaited together, or in `coroutineScope { }` with several `launch`, is a `par` fragment.
- Android data flow is a sequence: Compose screen, view model, repository, DAO or API client. The view model exposes a `StateFlow` that the screen collects (`collectAsState`, `collectAsStateWithLifecycle`).
- A `sealed interface` or `sealed class` of UI or domain states (`Loading`, `Success`, `Error`) is a state machine. The subclasses are the states. The transitions are the places that assign a new state (`_state.value = ...`, `_state.update { }`); an `enum class` status field works the same way.
- Retries (`retry`, `retryWhen` on a Flow, a loop with `delay`) and `when` branches with business rules are an activity.
- Akka actors form a supervision tree: draw it with the `supervision` extension (`OneForOneStrategy` is `one-for-one`, `AllForOneStrategy` is `one-for-all`). A `SupervisorJob` in coroutines is not a supervision tree; leave it out.

## Traps

- Extension functions (`fun Order.total(): Money`) look like members at the call site but can live in any file. Search for `fun <Type>.<name>` to find the real code.
- Dependency injection: Spring takes the primary constructor; Hilt uses `@Inject constructor`, `@Module` with `@Provides` or `@Binds`, `@HiltViewModel` and `@AndroidEntryPoint`; Koin lists bindings in `module { single { } factory { } }`. Find the binding before you say which implementation runs.
- Classes are `final` by default. The `kotlin-spring` (all-open) plugin opens Spring classes so that proxies for `@Transactional` work.
- Code from KSP and kapt (Room, Hilt, Moshi) is in `build/generated`. Do not cite it; cite the annotated source.
- `sourceRefs[].symbol` must be in the file. Cite the property name, not its generated getter.

## Tests and proof

- Server tests are in `src/test/kotlin`. Android has `src/test` (local JVM tests) and `src/androidTest` (tests on a device).
- JUnit 5 often uses names in backticks: ``@Test fun `rejects an expired card`()``. Use the text without backticks as `proof.test`.
- Kotest specs name tests in strings: `"rejects an expired card" { }` (StringSpec), `test("...")` (FunSpec), `describe` / `it` (DescribeSpec), `given` / `when` / `then` (BehaviorSpec). Copy the string.
- Example: `{ "text": "An expired card is refused", "source": "app/src/test/kotlin/com/example/PaymentServiceTest.kt", "test": "rejects an expired card" }`.

## A first tour

- A map of the Gradle modules as closed groups, with the database and outside APIs.
- An excerpt of the router or the `NavHost`, and a sequence of one action from screen or route to the data store.
- An ERD of the Exposed tables or the Room entities.
- A state machine of the main sealed state type.
- A class diagram of the sealed hierarchy or the main domain classes.
