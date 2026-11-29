# Java (and Spring Boot, JPA, JUnit 5)

How to model Java code, Spring Boot applications and JPA data in Poney.

## Parts of the code

- A deployable Spring Boot application (one `@SpringBootApplication` class, one jar or image) is a `service`. Several of them in one repository are a `system`.
- A Maven or Gradle module is a `component` with `technology` "Maven module" or "Gradle module". Modules are listed in `<modules>` of the root `pom.xml`, or in `include(...)` of `settings.gradle` / `settings.gradle.kts`. A dependency on another module in `pom.xml` or `build.gradle` is a `depends-on` relationship.
- Inside a module, a Java package (a folder under `src/main/java`) is a `component`, with `technology` "Java package". A Spring bean that matters to the story is a `component` too: `technology` "Spring controller", "Spring service", "Spring Data repository", "Spring configuration", "Kafka listener".
- `sourceRefs`: the file of the class, with `symbol` set to the class or method name as written (`OrderService#place`). Give a folder for a package or a module.

## Contracts

- A Java `interface` is an `interface`. An `abstract class` that others extend is a `class` with `abstract: true`, not an `interface`.
- Find implementations with a search for `implements <Name>` and, for interfaces that extend it, `extends <Name>`. A `sealed interface` lists them after `permits`.
- In Spring, one interface can have several beans. The one that runs is chosen by `@Primary`, `@Qualifier`, `@Profile` or `@ConditionalOnProperty`. Say which one the story uses.
- A Spring Data repository (`interface OrderRepository extends JpaRepository<Order, Long>`) has no implementation in the code: Spring generates it at runtime. Model it as an `interface` or a `component` that `reads-writes` the `database`.

## Classes

- Java is object-oriented. A class diagram is useful when the story turns on inheritance, interfaces, or an aggregate of entities.
- `extends` is `extends`; `implements` is `implements`. A JPA relation with `cascade = CascadeType.ALL` or `orphanRemoval = true` is a `composition`; other `@ManyToOne` and `@OneToMany` fields are an `association`, with `multiplicity`.
- Visibility: `public`, `protected`, `private`, and no modifier is `package`. Mark `static` members.
- Leave out getters, setters, `equals`, `hashCode`, `toString` and constructors. Many come from Lombok (`@Data`, `@Getter`, `@Setter`, `@Builder`, `@RequiredArgsConstructor`, `@Value`) and are not in the file. A `record` has its components as attributes; do not list their accessors.
- Leave out injected collaborators as attributes; draw them as `depends-on` or `association` lines instead.

## Data

- The database schema is in the migrations: Flyway in `src/main/resources/db/migration` (`V1__create_orders.sql`, `V2__...`), Liquibase in `src/main/resources/db/changelog` (`db.changelog-master.yaml` and the files it includes). Prefer them for table and column names.
- The JPA view of the same tables is in `@Entity` classes (`jakarta.persistence` in Spring Boot 3, `javax.persistence` before). `@Table(name = ...)` names the table; `@Id` is the primary key; `@Column(nullable = false, unique = true)` sets `nullable` and `unique`; `@JoinColumn(name = "customer_id")` on a `@ManyToOne` is a foreign key with `references`.
- Without `@Table` or `@Column`, Spring Boot turns `OrderLine.unitPrice` into table `order_line`, column `unit_price`. Check the migration.
- Each foreign key is a `dataRelation` with `via` set to the column. `@ManyToMany` has a join table (`@JoinTable`); model that table.
- `@Embeddable` classes are columns of the owning table, not tables. `@Inheritance(strategy = ...)` decides if subclasses share one table (`SINGLE_TABLE`, with a discriminator column) or have their own (`JOINED`, `TABLE_PER_CLASS`).

## Where things start

- `public static void main` in the `@SpringBootApplication` class starts the application. `CommandLineRunner` and `ApplicationRunner` beans run once at start.
- HTTP: `@RestController` and `@Controller` classes, with `@RequestMapping`, `@GetMapping`, `@PostMapping` and so on. Excerpt the mapping and the first lines of the method for "Where does a request come in?".
- Before a controller: servlet filters (`OncePerRequestFilter`), a `SecurityFilterChain` bean, interceptors. After an exception: `@ControllerAdvice` with `@ExceptionHandler`.
- Messages: `@KafkaListener(topics = ...)` methods consume; `KafkaTemplate.send` publishes. Model the topic as a `message-broker` with `publishes` and `subscribes`.
- Jobs: `@Scheduled(cron = ...)`, `fixedRate` or `fixedDelay` methods; they run only with `@EnableScheduling`. In-process events: `ApplicationEventPublisher.publishEvent` and `@EventListener` / `@TransactionalEventListener`.

## Behaviour

- A request through controller, service, repository and database is a sequence. Show a call to another service (`RestClient`, `WebClient`, `RestTemplate`, Feign) as a `call`, and a Kafka send or an `@Async` method as `async`.
- Show the transaction boundary: a `@Transactional` method. Put the steps inside it in an `opt` or a callout, and say what rolls back.
- A `status` field with `@Enumerated(EnumType.STRING)` and methods that change it is a state machine. Spring State Machine configurations name states and events directly.
- Rules with branches, `@Retryable` (Spring Retry) or Resilience4j `@Retry` and `@CircuitBreaker` are an activity.
- Akka actors form a supervision tree: draw it with the `supervision` extension. An actor that creates children is a `supervision/supervisor`; classic `OneForOneStrategy` is `one-for-one`, `AllForOneStrategy` is `one-for-all`. In Akka Typed, `Behaviors.supervise(...)` sets the restart of one child.

## Traps

- Spring injects collaborators by constructor. With Lombok `@RequiredArgsConstructor`, the constructor is not in the file: the `final` fields are the dependencies.
- `@Transactional`, `@Async`, `@Cacheable` and `@Retryable` work through a proxy. A call from a method to another method of the same class does not go through the proxy, so the annotation does nothing there. By default, `@Transactional` rolls back only on unchecked exceptions.
- Spring Data derives queries from method names (`findByEmailAndStatus`). The SQL is not in the code; `@Query` gives it when the name does not.
- Auto-configuration and `@Bean` methods in `@Configuration` classes create beans that no class declares with `@Component`. Search for the `@Bean` method that returns the type.
- `sourceRefs[].symbol` must be in the file. Do not cite a Lombok getter (`getTotal`); cite the field (`total`).

## Tests and proof

- Tests are in `src/test/java`, in the same package as the code. `*Test` classes run with Surefire; `*IT` classes usually run with Failsafe.
- JUnit 5: `@Test` methods, `@ParameterizedTest`, `@Nested` classes, and `@DisplayName("...")` for a readable name. Spring slices: `@SpringBootTest`, `@WebMvcTest`, `@DataJpaTest`.
- `proof.test` is the method name, or the `@DisplayName` text, exactly as written. Example: `{ "text": "An expired card is refused", "source": "orders/src/test/java/com/example/orders/PaymentServiceTest.java", "test": "rejectsExpiredCard" }`.

## A first tour

- A map of the Maven or Gradle modules, as closed groups, with the database and the broker.
- An excerpt of one controller method, and a sequence of that request through service, repository and database.
- An ERD from the migrations of the main tables.
- A class diagram of the main entities or of an interface and its implementations.
- A state machine of the main entity's `status` enum, if it has one.
