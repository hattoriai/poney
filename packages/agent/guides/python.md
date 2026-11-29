# Python (and Django, FastAPI, Flask, SQLAlchemy, Celery)

This guide maps Python code, its web frameworks, its ORMs and its task queues onto Poney.

## Parts of the code

- A package (a folder, usually with `__init__.py`) is a `component`, with `technology` "Python package". A large module (one `.py` file) can be a `component` too. Give the folder or file as `sourceRefs`.
- A Django project is a `service`; each app in `INSTALLED_APPS` (a folder with `models.py`, `views.py`, `apps.py`) is a `component` inside it, with `technology` "Django app".
- A FastAPI or Flask app is a `service`; its routers or blueprints are `component`s. A Celery worker is its own `service`, even when it shares the code; the broker (Redis, RabbitMQ) is a `message-broker`.
- Set `technology` to what the code is: "Django model", "FastAPI router", "Flask blueprint", "SQLAlchemy model", "Celery task".
- For `symbol`, give the name as written: `OrderService`, `create_order`. For a method, `OrderService.cancel` works; the check looks for the part after the last `.`.

## Contracts

- A class that subclasses `abc.ABC` (or uses `ABCMeta`) with `@abstractmethod` methods is an `interface`, or an abstract `class` when it also holds state or concrete methods. Its subclasses `implements` it (or `extends` the abstract class).
- A `typing.Protocol` is an `interface`. It is structural: a class satisfies it with the right methods, without naming it. Find the implementers by method names, and by where the value is passed in. `@runtime_checkable` protocols may appear in `isinstance` checks.
- Duck typing with no declared contract: draw an `interface` only when several classes clearly share a method set that callers rely on.

## Classes

- `class A(B)` is `extends`. Python has multiple inheritance: draw one `extends` per base. A mixin (`class TimestampMixin`) is a base class; draw it as `extends` and say it is a mixin in its `summary`.
- An attribute set in `__init__` to another class's object is an `association`; when the class creates it, `composition`. A list attribute gives `multiplicity` `"*"`.
- Visibility is by convention: `_name` is `protected`, `__name` (name-mangled) is `private`, others `public`. `@staticmethod` and `@classmethod` are `static`.
- Leave out `__init__`, `__repr__`, `__str__`, other dunder methods, `@property` getters and framework hooks (`Meta`, `save()` overrides that only call `super()`), unless the story needs them.
- A `@dataclass`, an `attrs` class, a `NamedTuple` or a Pydantic `BaseModel` that only carries data is a `dataType` of kind `record` (or `event`), with its annotated fields. Draw it as a `class` only when it has methods that matter.

## Data

- Django: tables are `models.Model` subclasses in `<app>/models.py`. `ForeignKey` and `OneToOneField` are foreign keys (`dataRelation` with `via` the field; the column is `<field>_id`); `ManyToManyField` is a join table. The default table name is `<app_label>_<model name in lower case>`, unless `Meta.db_table` sets it. Migrations are in `<app>/migrations/`.
- SQLAlchemy: classes on a `DeclarativeBase` (or `declarative_base()`), with `Column(...)` or `Mapped[...] = mapped_column(...)`. `ForeignKey("users.id")` is the key; `relationship()` is the object link. `__tablename__` names the table.
- Alembic: migrations are in `alembic/versions/` (or `migrations/versions/`), each with `upgrade()` and `downgrade()`. Read `op.create_table` and `op.add_column` for the real schema.
- Pydantic models in FastAPI are request and response bodies: `dataType`s of kind `record`, not tables.

## Where things start

- Django: `urls.py` (`urlpatterns` with `path(...)`, `include(...)`), from the root `ROOT_URLCONF`. Views are functions or classes in `views.py`; Django REST framework uses `ViewSet`s and a `router.register(...)`. Commands are in `<app>/management/commands/`.
- FastAPI: `app = FastAPI()`, `@app.get(...)` or `@router.post(...)`, and `app.include_router(...)`. Flask: `@app.route(...)` or `@bp.route(...)`, and `app.register_blueprint(...)`, often in a `create_app()` factory.
- Celery: functions with `@app.task` or `@shared_task`, usually in `tasks.py`; `celery beat` schedules are in the Celery config or `CELERY_BEAT_SCHEDULE`.
- CLIs: `if __name__ == "__main__":`, `[project.scripts]` in `pyproject.toml`, click or typer commands.

## Behaviour

- A request from view or route to service to ORM is a `sequence`. `task.delay(...)` or `task.apply_async(...)` is an `async` message to the worker.
- `async def` with `await` is still a `call`; `asyncio.create_task` is `async`; `asyncio.gather` is a `par` fragment.
- Django signals (`post_save`, `pre_delete`, custom `Signal`s) look like events, but receivers run at once, in the same process and thread: draw them as `call` messages, and say so.
- A `status` field with `choices` (`models.TextChoices`) or an `enum.Enum`, with methods that change it, is a state machine. django-fsm `@transition(field=..., source=..., target=...)` declares the transitions.
- Celery retries (`self.retry(...)`, `autoretry_for`) and validation with many branches are an activity.

## Traps

- Django conventions: managers (`objects`), `Meta` options and the model's `save()` hide queries and behaviour. Custom managers and querysets live in `managers.py` or `querysets.py`.
- Signals connect far from the sender: find receivers with `@receiver(post_save, sender=Order)`, often in `signals.py`, connected in `AppConfig.ready()`.
- Decorators change behaviour: `@login_required`, `@transaction.atomic`, FastAPI `Depends(...)`. FastAPI dependencies are injected: read the function given to `Depends` to see the real code.
- Settings select classes by string (`"myapp.backends.EmailBackend"`) and middleware runs from the `MIDDLEWARE` list in order.
- Monkey patching and `__getattr__` can add members at runtime. Cite only members you find written in the file.

## Tests and proof

- pytest: `test_*.py` or `*_test.py`, in `tests/` or next to the code, with `conftest.py` for fixtures. unittest and Django: `TestCase` classes, often in `<app>/tests.py` or `<app>/tests/`.
- `proof.test` is the function or method name: `test_cancel_refunds_payment`, or the class name `OrderCancelTests`. The name must appear in `proof.source`.
- Parametrized tests: `@pytest.mark.parametrize` ids are generated at run time. Cite the test function name, or an `id` string that is written in the file.
- Example: `{ "text": "Cancelling a paid order refunds it", "source": "orders/tests/test_cancel.py", "test": "test_cancel_refunds_payment" }`.

## A first tour

- A map of the Django apps (or the FastAPI routers and services), the database and the Celery worker.
- An excerpt of the root `urls.py`, or of the file that includes the routers.
- A sequence of one common request, with any Celery task as an `async` message.
- An ERD from `models.py` or the SQLAlchemy models.
- A state machine of the main model's `status`, when it has one.
