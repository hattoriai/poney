# Swift (and SwiftUI, UIKit, Vapor)

This guide maps Swift apps, Swift packages and Vapor servers onto Poney's entities, diagrams and proofs.

## Parts of the code

- A Vapor server is a `service`. An iOS or iPadOS app is a `mobile-app` and a macOS app is a `desktop-app`, with `technology` "iOS app" or "macOS app". An app extension (widget, share extension) is a `component` inside its app. A Swift package that others import is a `library`.
- A `component` is a module: a target in `Package.swift` (`.target`, `.executableTarget`), with its code in `Sources/<Target>/`, or a target in the Xcode project. Inside a large target, a feature folder is a `component` too.
- `target(dependencies:)` in `Package.swift` and linked frameworks give `depends-on` relationships between modules.
- Set `technology` to what the part is: "SwiftUI view", "Observable view model", "UIKit view controller", "Swift actor", "SwiftData model", "Vapor controller", "Fluent model".
- `sourceRefs`: the file, or `Sources/<Target>/` for a module. Do not point at `project.pbxproj`. Give `symbol` as the type name (`CartViewModel`) or `Type.method`.

## Contracts

- A `protocol` is an `interface`. Each type that conforms to it `implements` it.
- Conformance is often far from the type: `extension Order: Identifiable {}` in another file. Search for `: <Protocol>`, `, <Protocol>` and `extension <Type>: <Protocol>`.
- A protocol extension (`extension Store { func reload() { ... } }`) gives default methods. List them as operations of the `interface`; a conforming type that does not write them gets them from there.
- A protocol with an `associatedtype` is still an `interface`. Put the associated type in the summary.
- Delegate protocols (`UITableViewDelegate`, your own `...Delegate`) are `interface`s: the delegate `implements` it, and the object that calls it holds an `association` to it.

## Classes

- A class diagram fits the model layer, the view models and the services. Draw `class`, `struct`, `enum` and `actor` types all as `class`; put "struct", "enum" or "actor" in `technology`.
- Only classes can inherit: `class B: A` is `extends`. A protocol that refines another (`protocol B: A`) is `extends` between two `interface`s.
- A stored property of a struct or enum type is `composition`: the value lives inside the whole. A stored class reference is an `association`; a `weak` or `unowned` reference is always an `association`. An array property gets `multiplicity` `"*"`.
- List the public methods and the state the story uses (`@Published` and `@State` properties, stored properties of a model). Leave out `body`, `init`, `CodingKeys`, view modifiers and UIKit lifecycle methods (`viewDidLoad`, `viewWillAppear`) unless the story is about them.
- A SwiftUI view is a `struct` with a `body`. On a map, draw a screen and its view model as two `component`s; do not draw every small view.

## Data

- SwiftData: each `@Model` class is a table. `@Attribute(.unique)` is a unique field; `@Relationship(deleteRule:inverse:)` gives a `dataRelation`, and a to-many property is the many side.
- Core Data: the schema is the `.xcdatamodeld` model, an XML file in a bundle (`<Name>.xcdatamodeld/<Name>.xcdatamodel/contents`). Each `entity` element is a table; each `relationship` element, with its `inverseName` and `toMany`, is a `dataRelation`.
- Vapor with Fluent: models in `Sources/App/Models/` are `final class` types that conform to `Model`, with `static let schema = "<table>"`. `@ID`, `@Field(key:)`, `@OptionalField`, `@Parent(key:)` (a foreign key), `@Children(for:)` and `@Siblings(through:)` (a pivot table) give the fields and the relations. Migrations in `Sources/App/Migrations/` confirm the columns: `database.schema("<table>").field(...)`.
- `Codable` structs sent to an API are `record` data types, not tables.

## Where things start

- SwiftUI app: the `@main struct ...: App`, with its `WindowGroup` or other scenes. UIKit app: the `@main` `AppDelegate`, then the `SceneDelegate` that makes the first view controller. A command-line tool: `main.swift`, or a `@main` type (often `ParsableCommand` from swift-argument-parser).
- Navigation: `NavigationStack` with `navigationDestination`, a coordinator or router type, or storyboard segues.
- Vapor: `Sources/App/routes.swift` (`func routes(_ app: Application)`) and `RouteCollection` types with `boot(routes:)` in `Sources/App/Controllers/`. `Sources/App/configure.swift` registers databases, migrations and middleware. Excerpt the route group and the handler for "Where does a request come in?".

## Behaviour

- Sequence: view → view model → service or repository → `URLSession` or the database. An `await` across an actor is a `call`; `Task { ... }` starts an `async` message. Combine: a `sink` on a publisher, or `.onReceive`, is an `async` message from the publisher to the subscriber.
- State machine: an `enum` with associated values (`case loading`, `case loaded([Item])`, `case failed(Error)`) held in one property. Take the transitions from each place that assigns the property, and the events from the methods that do it.
- Activity: `do`/`catch` and `throws` paths, `guard` exits, retries around network calls, and permission checks.

## Traps

- Macros write code you do not see: `@Observable`, `@Model`, `#Preview`, and others from packages. The members they add are not in the file; do not cite them as `symbol`.
- Property wrappers (`@State`, `@Published`, `@AppStorage`, `@Environment`, Fluent's `@Field`) change what a property does. The type on the right is what the code holds.
- Core Data classes are often generated at build time ("Class Definition" codegen) and are not in the repository. Point `sourceRefs` at the `.xcdatamodeld` file.
- One type is often split over files named `Type+Feature.swift`. Search all extensions before you count methods.
- `NotificationCenter`, KVO, `@objc` selectors, Interface Builder (`@IBAction`, `@IBOutlet`, storyboards) and `@EnvironmentObject` connect objects with no direct call in Swift. Find the place that posts, sets or injects the value.
- Generated code from tools such as SwiftGen or Sourcery, or from build phase scripts, is often not in the repository. Point at the input file.

## Tests and proof

- Tests are in `Tests/<Target>Tests/` for a package, or in an Xcode test target (often `<App>Tests/` and `<App>UITests/`).
- XCTest: `final class ...: XCTestCase` with methods named `test...`. `proof.test` is the method name: `testLocksAfterFiveAttempts`.
- Swift Testing (`import Testing`): functions marked `@Test`, in a `@Suite` type or at the top level. `proof.test` is the function name, or the display name in `@Test("...")` as written.
- Example: `{ "text": "Five failed attempts lock the account", "source": "Tests/AuthTests/LockoutTests.swift", "test": "locksAfterFiveAttempts" }`.

## A first tour

- A map of the app, its extensions, its Swift packages and the APIs it calls, with modules as closed groups.
- The `@main` type and the root navigation, as an excerpt.
- A sequence of one screen's main action: view, view model, service, network or store.
- A state machine of the main view model's state `enum`, and a class diagram of the protocols and their conformances.
- An ERD of the SwiftData, Core Data or Fluent models when the app stores data.
