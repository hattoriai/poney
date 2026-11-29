# C and C++

This guide maps C and C++ code, built with CMake, Meson or Make, onto Poney's entities, diagrams and proofs.

## Parts of the code

- An executable (a server, a daemon, a command-line tool) is a `service`. Poney has no kind for a desktop app: model a GUI program as a `web-app` (the closest client kind), with `technology` "Qt app" or "desktop app". A library that other programs link is a `library`; a library target inside one program is a `component`.
- The build file names the parts. CMake: `add_library`, `add_executable` and `add_subdirectory` in `CMakeLists.txt`. Meson: `library()` and `executable()` in `meson.build`. Make: the targets in the `Makefile`.
- `target_link_libraries(a PRIVATE b)` (CMake) and `dependencies:` (Meson) give `depends-on` relationships between targets.
- Inside a target, a `component` is a folder or a module: a `.h` and its `.c` or `.cpp`. Set `technology` to "CMake library", "C module", "C++ class", "C++ template", "Qt widget".
- `sourceRefs`: put the header (`.h`, `.hpp`) first, for the interface, and the source file (`.c`, `.cpp`, `.cc`) for the behaviour. A target can point at its folder. Give `symbol` as the name in the file: the check takes the part after the last `:`, so `net::Server::start` looks for `start`.

## Contracts

- A class with only pure virtual functions (`virtual void send(...) = 0;`) and a virtual destructor is an `interface`. Each class that derives from it (`class TcpTransport : public Transport`) `implements` it. Search for `public <Name>`; a class can have several bases.
- A class with some pure virtual functions and some code is a `class` with `abstract: true`. Mark the pure virtual operations `abstract: true`.
- C: a struct of function pointers (an "ops" table, such as `struct device_ops { int (*open)(...); ... }`) is an `interface`. Each file that fills one (`static const struct device_ops uart_ops = { .open = uart_open, ... }`) `implements` it. Search for the struct name with `=`.
- A C++20 `concept`, or a template that calls members of its parameter, is an implicit interface. Draw it as an `interface` only when the story needs it, and draw `implements` only where the code checks it (`requires`, `static_assert`).

## Classes

- A class diagram fits most C++ code. A `class`, and a `struct` with member functions, is a `class`. A C struct with the functions that take it as first argument (`buffer_create`, `buffer_append`, `buffer_free`) is a `class` too, with those functions as operations.
- `class B : public A` is `extends`. `private` or `protected` inheritance reuses code and is not a "kind of": draw it as `composition`, and say so in the label.
- Ownership decides the relationship. A member held by value, or by `std::unique_ptr`, is `composition`. A `std::shared_ptr` member is `aggregation`: the part can live on. A raw pointer, a reference or a `std::weak_ptr` that the class does not delete is an `association`. A raw pointer that the destructor deletes is `composition`. Containers (`std::vector<Item>`) add `multiplicity` `"*"`.
- Take `visibility` from the `public:`, `protected:` and `private:` sections. List the public functions the story calls. Leave out constructors, destructors, copy and move operators, getters and setters, and `operator` overloads unless the story uses them.
- A class template is one `class`; write its parameters in the name (`RingBuffer<T>`). Do not draw each instantiation.

## Data

- C and C++ code often has no ORM. Look for SQL in `.sql` files, in strings passed to SQLite (`sqlite3_exec`, `CREATE TABLE`), or in a migration folder. Each table there is a `table` data type.
- Structs that go on the wire or to a file (packed structs, `.proto` messages, file headers) are `record` data types. Keep the field order and the sizes in `type` (`uint32_t`).
- If there are no tables, leave out the ERD. A class diagram of the main structs shows the data.

## Where things start

- `int main(int argc, char** argv)`, and the code that parses the arguments (`getopt`, a CLI library). Excerpt `main` for "Where does a request come in?", cut to the dispatch.
- Servers and GUI programs run an event loop: an `accept`, `poll` or `epoll` loop, `boost::asio::io_context::run`, or `QApplication::exec`. The handlers registered before the loop are the entry points.
- A library starts at its public headers, often in `include/<name>/`. Those functions and classes are its entry points.
- Threads start at `std::thread`, `std::async`, `pthread_create` or a thread pool; each thread function is an entry point.

## Behaviour

- Sequence: calls between classes or modules for one request. Work handed to another thread (a queue, `std::async`, a callback on an event loop) is an `async` message; draw the thread as its own participant.
- State machine: an `enum class State` with a `switch`, the State pattern (a base class with one subclass for each state), `std::variant` with `std::visit`, or a library such as Boost.MSM or Boost.SML. Take the transitions from the places that change the state.
- Activity: error paths. C code returns error codes and jumps to cleanup (`goto out;`); C++ code throws, or returns `std::optional` or `std::expected`. Draw each path that fails.

## Traps

- The preprocessor changes the code. `#ifdef` blocks choose code by platform or build option: say which one you read. A macro can define a function, a class or a whole table (X-macros). Search for the macro definition; the expanded name is often not in any file.
- Generated code is often only in the build folder: Protocol Buffers (`*.pb.h`), Qt `moc` and `.ui` files, flex and bison, `configure_file` headers (`config.h.in`). Point `sourceRefs` at the input file in the repository.
- Qt signals and slots (`connect(...)`, `emit`) and callbacks stored in function pointers or `std::function` call code with no direct call in the source. Find the `connect` or the registration.
- Static objects that register themselves in a factory or a registry run before `main`. Search for the registry, not for a call.
- Virtual calls, overloads, templates and argument-dependent lookup make a call go somewhere other than the name suggests. Confirm the target before you draw a `calls`.

## Tests and proof

- Tests are usually in `test/` or `tests/`, built as executables and run by CTest (`add_test` in `CMakeLists.txt`) or by `meson test`.
- GoogleTest: `TEST(Suite, Name)`, `TEST_F(Fixture, Name)` and `TEST_P(Fixture, Name)`. `proof.test` is the test name alone (`Name`): spacing around the comma differs from file to file. Do not write `Suite.Name`: that form is only in the test output.
- Catch2 and doctest: `TEST_CASE("...")`, `SCENARIO("...")` and `SECTION("...")`. `proof.test` is the string. C frameworks such as Unity or CMocka use functions: `proof.test` is the function name.
- A CTest test with no framework: `source` is the `CMakeLists.txt`, and `test` is the `NAME` in `add_test`.
- Example: `{ "text": "A full buffer drops the oldest item", "source": "tests/ring_buffer_test.cpp", "test": "DropsOldestWhenFull" }`.

## A first tour

- A map of the build targets and what they link, with libraries as closed groups, and the outside systems the program talks to.
- An excerpt of `main` or of the event loop setup.
- A class diagram of the main interfaces and their implementations, with ownership as `composition`, `aggregation` or `association`.
- A sequence of one request across classes and threads.
- A state machine or an activity for the core logic, and the generated code and `#ifdef` choices as `findings`.
