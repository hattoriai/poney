# Agents, the CLI and MCP

Use the CLI to check a walkthrough or render a diagram from the terminal. Through the Model Context Protocol (MCP), your coding agent can also open the walkthrough in Studio and answer questions there.

## Install

```sh
npm install -g @hattoriai/poney     # installs poney and poney-mcp (Node 22 or later)
```

For a one-off command, use `npx @hattoriai/poney <command>`. You can also run the MCP server with `npx -y --package=@hattoriai/poney poney-mcp`.

## The MCP server

`poney-mcp` uses standard input and output (stdio). In Claude Code, choose the command that matches your installation.

```sh
claude mcp add poney -- poney-mcp                                     # global install
claude mcp add poney -- npx -y --package=@hattoriai/poney poney-mcp   # run with npx
```

In another MCP client, use `poney-mcp` as the server command, or `npx` with the arguments shown above. This repository’s `.mcp.json` runs the server from source.

| Tool | What it does |
|---|---|
| `poney_guide` | Returns the guide and a worked example for a change walkthrough (default), a tour (`topic: "tour"`) or a design (`topic: "design"`). With `language`, returns the guide for one language instead. With `repo`, adds the repository's languages and its own guide. |
| `poney_schema` | Returns the document’s JSON Schema for structured output. |
| `poney_check` | Reports errors and warnings with hints. Pass `repo` to check excerpts, diffs, cited tests and `sourceRefs` against the code. Set `rev` to a commit, a range (`a..b`) or `working` for uncommitted changes. A design is checked at the commit it starts from, and the code it plans is not looked for. |
| `poney_compare` | Sets a design next to what was built: a change walkthrough (what it built as planned, did not build, built without a plan, or built differently), or the code in a repository (how many planned parts have code). |
| `poney_render` | Renders a scene or view as a PNG. Defaults to the document open in Studio. |
| `poney_open` | Opens a document in Studio and updates connected windows. With `file`, writes to another document of the workspace, or starts a new one at that path. |
| `poney_read` | Returns the reader’s current scene, selection, answers, notes and conversation, and the workspace's documents. Includes the document if the reader edited it. With `version` (a number, a name, or `"list"`), reads a version that Poney kept instead. |
| `poney_wait` | Waits for a question from Studio and returns it with the reader’s scene and selection. |
| `poney_reply` | Posts an answer in Studio, with an optional link to a scene. |
| `poney_excerpt` | Copies lines from a source file into a scene’s `code` block. |
| `poney_import` | Adds tables or module dependencies from a repository and preserves existing entries. Takes `file` like `poney_open`. |
| `poney_overlay` | Uses source paths to show test coverage or recent changes for each part of the system. |

## The CLI

```sh
poney brief                                   # authoring guide and example (add --tour for a tour)
poney brief --lang elixir                     # the guide for one language
poney brief --repo .                          # add this repository's languages and its own guide
poney check lockout.poney                     # validate a document
poney check tour.poney --git .                # check excerpts and references against the code
poney check system.poney --git . --git billing=../billing   # code in two repositories, by their ids
poney render lockout.poney --scene states     # export one scene as a PNG
poney compare design.poney change.poney       # did the change do what the design planned?
poney compare design.poney --git .            # how many planned parts have code
poney render shop.poney --view architecture --format svg   # export a view as SVG
poney schema                                  # print the JSON Schema
poney excerpt . src/notes/save.ts 12-40       # copy lines 12–40 into a code block
poney import diagram.mmd --out diagram.poney  # convert a Mermaid diagram
poney import                                  # list importers and the files they would read
poney import schema . --into app.poney        # add tables and foreign keys from the database schema
poney overlay coverage app.poney .            # show test coverage by part of the system
poney studio                                  # start Studio locally
```

`poney --help` lists every command. `poney <command> --help` shows the options of one command.

## Versions

Poney keeps every version of a document: each save by the person, by an agent, or by a change to the file from outside. The person can give a version a name, such as "Tables, first cut". To build from a design as it was at one step, read that version: `poney_read` with `version: "Tables, first cut"` (or its number), and `file` for a document that is not shown. `version: "list"` lists them. Versions are in `~/.poney/library/versions/`, never next to the document.

## In a chat app

In a chat app that shows [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), `poney_open` also draws the walkthrough in the conversation, with the same drawing as Studio. The person taps through the scenes, switches between before and after, and answers the questions. Each answer comes back into the conversation as their message, so the agent reads it and revises. This works on a phone, with no Studio and no local page to open. In other chat apps, `poney_open` opens Studio as before.

## The live Studio

Open the address returned by `poney_open`. Look for **Live** in Studio’s top bar to confirm the connection. The MCP server looks for Studio on port 5319 (or `PONEY_PORT`) and starts a local server if needed. Set `PONEY_HUB_URL` to connect to a specific server. The MCP server reads that server's token from `~/.poney/hubs/<port>.token`; set `PONEY_HUB_TOKEN` to give it yourself.

For a tour, call `poney_open`, then `poney_wait`. Answer each question with `poney_reply` and wait again. Include a scene ID to point the reader to a diagram.

## What makes a good walkthrough

Give each scene one thing to explain. Copy the relevant lines from the source file, and name the test that covers the case you describe. `poney brief` prints the [authoring guide](../packages/agent/brief.md) with instructions for a [change walkthrough](../packages/agent/brief-change.md), a [tour](../packages/agent/brief-tour.md) (`--tour`) or a [design](../packages/agent/brief-design.md) (`--design`).

## Design before code

Ask the agent for a design when you want to see a change, or a new system, before it is built. The agent reads the code, writes a `design` walkthrough and opens it in Studio. Answer its questions there, or ask for changes; it revises the design until you approve it. Then the agent builds it, writes a change walkthrough with `source.design`, and `poney compare` shows whether the code does what you approved. A tool that runs agents can do the same without Studio: it stops after the design, shows it to a person, and goes on when they approve.

## Guides for each language

The main guide is the same for every language. A short guide for each language says how that language maps onto Poney: what a component, an interface and a class are, where the schema and the entry points are, what the code hides (macros, callbacks, generated code) and how to cite its tests. There are guides for TypeScript and JavaScript, Python, Java, Kotlin, C#, Go, Rust, PHP, Ruby, Elixir and Erlang, Swift, and C and C++.

The main guide lists them, and an agent reads one when it starts to read code in that language. `poney check` reminds it: when a document describes code in a language, the check names that language's guide. In an MCP session, the reminder stops once the agent has read the guide.

## Your own guide

Add rules that the guide cannot know, in plain Markdown:

- `.poney/guide.md` in a repository: the team's rules, kept with the code. For example, "We call them contexts, not services" or "Show each Oban worker as an activity".
- `~/.poney/guide.md`: your own rules, for every repository.

`poney brief --repo <folder>`, and `poney_guide` with `repo`, add both to the guide. `poney brief` and `poney_guide` without a repository add yours. When an agent checks a document against a repository with its own guide that the agent has not read, the check names it.

## Mermaid

`poney import diagram.mmd` reads a Mermaid diagram and prints a Poney document with one view. It supports `sequenceDiagram`, `flowchart` (or `graph`), `stateDiagram`, `stateDiagram-v2` and `erDiagram`, and skips styling directives. In JavaScript, use `fromMermaid` from `@hattoriai/poney-core`.
