# Ruby (and Rails, Sidekiq, gems)

This guide maps Ruby, Ruby on Rails and plain Ruby gems onto Poney.

## Parts of the code

- A Rails app is one `service` (or a `web-app` when it serves pages). Its database is a `database`, and Redis for Sidekiq is a `message-broker`.
- A `component` is a class, a module or a folder of them: a model, a controller, a job, a service object, a Rails engine, a Packwerk package (a folder with a `package.yml`).
- Give `technology` with the framework word: "Rails model", "Rails controller", "Rails concern", "ActiveJob job", "Sidekiq job", "Ruby class", "Ruby gem".
- Zeitwerk maps constants to files: `Billing::Invoice` is in `app/models/billing/invoice.rb`. Use this path in `sourceRefs`, and the method name as `symbol`.
- A gem is a `library`: `lib/<gem>.rb`, `lib/<gem>/`, `<gem>.gemspec`, executables in `exe/`. Do not point `sourceRefs` at installed gems: they are not in the repository.

## Contracts

- A module that classes `include` as a mixin is an `interface`. Each class that includes it `implements` it. Find them with a search for `include <Module>`, `extend <Module>` and `prepend <Module>`.
- A Rails concern (`extend ActiveSupport::Concern`, in `app/models/concerns` or `app/controllers/concerns`) is an `interface` too. Its `included do` block adds callbacks, associations and scopes to each class that includes it.
- A base class whose methods `raise NotImplementedError` is an `abstract` `class` with `abstract` operations. Its subclasses `extends` it.
- Duck typing is not a contract. Model it as an `interface` only when the code names the role (a module, a base class, or a Sorbet `interface!`).

## Classes

- Use a class diagram for models, service objects and class hierarchies. `class A < B` is `extends`. Single-table inheritance (a `type` column) is `extends` too.
- Associations: `belongs_to`, `has_one` and `has_many` are `association` with `multiplicity`. `has_many ..., dependent: :destroy` is `composition`. `has_many :through` is an `association` to the far class; show the join model only when the story needs it.
- Attributes: `attr_reader`, `attr_accessor` and the table columns that the story reads. A model file does not list its columns; they are in `db/schema.rb`.
- Operations: public methods, scopes and class methods (`def self.x` is `static`). Methods after `private` or `protected` take that `visibility`. Leave out callbacks and validations; say them in callouts.
- Types: use Sorbet `sig` or RBS (`sig/*.rbs`) when the code has them. Otherwise leave `type` out; do not guess it.

## Data

- The schema is in `db/schema.rb` (or `db/structure.sql`). Migrations are in `db/migrate`. Read the schema, not the migrations, for the current shape.
- Each table is a `dataType` of kind `table`. Its columns are fields; `id` is the primary key. Give the table's `sourceRefs` to `db/schema.rb` with the table name as `symbol`.
- `belongs_to :order` means an `order_id` column on this table: a `dataRelation` from `orders` to this table. Rails adds `created_at` and `updated_at`; leave them out unless they matter.
- A foreign key without `add_foreign_key` in the schema has no database constraint. Say so in the relation's `label` or a callout.

## Where things start

- HTTP: `config/routes.rb`. `resources :orders` makes seven actions (`index`, `show`, `new`, `create`, `edit`, `update`, `destroy`) in `OrdersController`. `bin/rails routes` lists every route. Excerpt the routes the story uses, then the controller action.
- Jobs: ActiveJob classes in `app/jobs` (`perform`, started with `perform_later`). Sidekiq jobs `include Sidekiq::Job` (or `Sidekiq::Worker` in older code) and start with `perform_async`. Schedules are often in `config/sidekiq.yml` or `config/schedule.yml`.
- Also: Rake tasks in `lib/tasks/*.rake`, mailers in `app/mailers`, Action Cable channels in `app/channels`, a gem's CLI in `exe/`.

## Behaviour

- Sequence: controller → service object → model → database, with jobs as `async` messages (`perform_later`, `perform_async`).
- State machine: a Rails `enum` on a `status` or `state` column, or an AASM block. In AASM, `state :x, initial: true` is the first state, each `event` with `transitions from:, to:` is a transition, and `guard:` is its `guard`. A plain `enum` has no transitions: find the code that changes the value.
- Activity: a service object with branches, `retry_on` and `discard_on` in a job, `sidekiq_options retry:`, `rescue` and `retry`.

## Traps

- Callbacks run code that the caller does not show: `before_validation`, `before_save`, `after_create`, `after_commit` in models, and `before_action` in controllers. Read them before you draw a sequence, and show them as `self` messages.
- Generated methods are not in the file. `enum` makes `paid?`, `paid!` and a `paid` scope; AASM makes `pay!` and `may_pay?`; `has_many :items` makes `items`. A `symbol` must appear in the file, so use the name as written (`pay`, not `pay!`).
- `delegate`, `define_method`, `method_missing` and `class_eval` hide where a method lives. Find the line that defines it and point at that line.
- Monkey patches live in `config/initializers` and `lib/core_ext`. Gems add behaviour by a single line (`devise`, `has_secure_password`).

## Tests and proof

- RSpec: `spec/**/*_spec.rb`, with `describe`, `context` and `it "..."`. Minitest: `test/**/*_test.rb`, with `test "..."` or `def test_...`.
- `proof.test` is the string of one `it` or `test` as written, not the names of the `describe` blocks around it. For `def test_locks_account`, it is `test_locks_account`. For a one-line `it { is_expected.to ... }`, use the string of its `describe` or `context`.
- Example: `{ "text": "Five failures lock the account", "source": "spec/models/account_spec.rb", "test": "locks the account after five failed sign-ins" }`.

## A first tour

- A map of the app with its folders (`models`, `controllers`, `jobs`, services) as closed groups.
- An excerpt of `config/routes.rb` and of one controller action.
- A sequence of the most common request, with its callbacks and jobs.
- An ERD of the main tables from `db/schema.rb`, and a class diagram of the main models and their concerns.
- A state machine for the main record's `status` enum or AASM block.
