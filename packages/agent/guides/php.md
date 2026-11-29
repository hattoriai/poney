# PHP (and Laravel, Symfony)

This guide maps PHP code, Laravel and Symfony applications onto Poney's entities, diagrams and proofs.

## Parts of the code

- An application or a Composer package (`composer.json`) is a `service` or a `library`. A long-running worker (`php artisan queue:work`, `bin/console messenger:consume`) is its own `service` that shares the code.
- A `component` is a namespace folder. `autoload.psr-4` in `composer.json` maps each namespace prefix to a folder (`"App\\": "app/"` in Laravel, `"App\\": "src/"` in Symfony), so the namespace tells you the path.
- Set `technology` to what the part is here: "Laravel controller", "Eloquent model", "Laravel job", "Symfony service", "Doctrine entity", "PHP trait".
- `sourceRefs`: the class file, or the folder for a namespace. Give `symbol` as the class name (`OrderController`, or `App\Models\Order`) or `Class::method`: the check looks for the last part after `\`, `.`, `#` or `:`.

## Contracts

- A PHP `interface` is an `interface`. Find what `implements` it with a search for `implements <Name>` (a class can list several, after a comma).
- An `abstract class` is a `class` with `abstract: true`; its subclasses `extends` it. Mark `abstract function` operations `abstract: true`.
- A trait (`use SomeTrait;` inside a class body) copies its methods into the class, like a mixin. Model it as an `interface`, and each class that uses it `implements` it.
- Laravel contracts (`Illuminate\Contracts\...`) and interfaces bound in the container are the seams of the code. Find the binding to know the real class (see Traps).

## Classes

- Draw a class diagram for the domain: models or entities, services, and the interfaces between them. Leave out controllers unless the story is about them.
- `extends` is `extends`. A class that creates and keeps an object in a property is `composition`; a constructor-injected service is an `association`. A Doctrine `#[ORM\Embedded]` value is `composition`.
- List the public methods the story calls. Leave out framework hooks (`boot`, `booted`, `handle` in middleware), getters and setters, and `__construct` unless it shows the dependencies.
- An Eloquent model's columns are not in the class: they come from the table. Put them on the `dataType`, not as `attributes`. On the class, list relationship methods (`orders()`) and scopes. A relationship between models is an `association` with `multiplicity`.
- Traits such as `HasFactory`, `Notifiable` and `SoftDeletes` are noise unless the story uses them. Leave them out.

## Data

- Laravel: the schema is in `database/migrations/`, one file per change, applied in file name order. Read them in order: a later `Schema::table` changes a table that an earlier `Schema::create` made. A schema dump in `database/schema/` (from `php artisan schema:dump`) holds the older migrations as SQL.
- Eloquent relationships give `dataRelations`: `belongsTo` is on the table that holds the foreign key; `hasMany` and `hasOne` are the other side; `belongsToMany` needs a pivot table (default name: the two singular names in alphabetical order, `role_user`), which is its own `dataType`.
- `morphTo` and `morphMany` use a `*_type` and a `*_id` column. No foreign key enforces them: set `logical: true`.
- Symfony with Doctrine: the entities in `src/Entity/` are the schema, through attributes (`#[ORM\Column]`, `#[ORM\ManyToOne]`, `#[ORM\OneToMany(mappedBy: ...)]`). `ManyToOne` is the owning side, with the foreign key column (default `<property>_id`). The files in `migrations/` are generated diffs; read them to confirm the column names.

## Where things start

- Laravel: `routes/web.php` and `routes/api.php` map URLs to controllers in `app/Http/Controllers/`. Middleware and routing are set in `bootstrap/app.php` (Laravel 11 and later) or `app/Http/Kernel.php` (older). Console commands are in `app/Console/Commands/`; the schedule is in `routes/console.php` or `app/Console/Kernel.php`.
- Laravel jobs (`app/Jobs/`) implement `ShouldQueue` and run in `handle()`. Events (`app/Events/`) go to listeners (`app/Listeners/`). Both are `async` messages in a sequence.
- Symfony: routes are `#[Route]` attributes on controllers in `src/Controller/`, or entries in `config/routes.yaml`. Commands use `#[AsCommand]` in `src/Command/`; Messenger handlers use `#[AsMessageHandler]`, with transports in `config/packages/messenger.yaml`.
- Every web request enters at `public/index.php`. Do not excerpt it; excerpt the route and the controller action for "Where does a request come in?".

## Behaviour

- Sequence: controller → form request or validator → service → model or repository → `dispatch()` of a job or an event. Queued work is an `async` message to the worker.
- State machine: a `status` column cast to a backed enum (`enum OrderStatus: string`), a state package such as `spatie/laravel-model-states`, or the Symfony Workflow component (`config/packages/workflow.yaml`, with `places` and `transitions`). Take the transitions from where the code changes the state, not from the enum alone.
- Activity: validation rules, `try`/`catch` around payment or other external calls, and job retries (`$tries`, `backoff()`, `failed()`).

## Traps

- Facades (`Cache::get`, `Mail::send`) are static calls to an object in the container. `getFacadeAccessor()` names the binding. Draw the real service, not the facade.
- The container chooses implementations: `$this->app->bind(...)` or `singleton(...)` in `app/Providers/`, or `config/services.yaml` (autowiring and aliases) in Symfony. Find the binding before you say which class runs.
- Magic methods (`__get`, `__call`, `__callStatic`) hide calls. Eloquent turns `scopeActive()` into `active()` and `$order->items` into a call to `items()`. Search for the method name with its prefix.
- Model events and observers (`booted()`, `app/Observers/`) and event listeners found by discovery run code with no visible call. Search for `observe(`, `#[ObservedBy]`, `Event::listen` and `#[AsEventListener]`.
- `SoftDeletes` adds a `deleted_at` column and hides deleted rows from every query.

## Tests and proof

- Tests live in `tests/` (Laravel: `tests/Feature/` and `tests/Unit/`). PHPUnit runs the methods named `test...`, or methods with `#[Test]` or the `@test` annotation. Pest files call `it('...')`, `test('...')` and `describe('...')`.
- For PHPUnit, `proof.test` is the method name. For Pest, it is the string in `it(...)` or `test(...)`, without the "it" that Pest adds in its output. Copy it from the file, with any escaped quotes as written.
- Example: `{ "text": "A locked account cannot sign in", "source": "tests/Feature/Auth/LoginTest.php", "test": "test_locked_account_cannot_sign_in" }`. For Pest: `"test": "rejects a locked account"`.

## A first tour

- A map of the app, the queue worker, the database, the cache and outside services, with `app/` namespaces as closed groups.
- An excerpt of `routes/web.php` or `routes/api.php` (or one `#[Route]` controller) for where a request comes in.
- A sequence of the main action, from route to controller to model, ending with the queued job.
- An ERD from the migrations or the Doctrine entities.
- A state machine of the main model's `status`, and a class diagram of the interfaces and their bound implementations.
