# A tour

`"kind": "tour"`. It teaches a codebase as it is, to a person who is new to it. A tour has no `before`, no marks, and no before and after: the diagrams show the code as it is today.

- **title**: what the reader will understand. "How Acme Notes saves a note", "A first walk through the billing service".
- **summary**: one sentence: what the codebase is, and what the tour covers.
- **story.text**: two or three plain sentences: what the code is for, who uses it, and what the tour leaves out.
- **source**: `{ "kind": "Repository", "repository": "<name or path>", "head": "<commit>" }`, so a reader knows which version the tour describes.
- **overview**: the whole codebase on one map, with its big parts as **closed groups**. The reader opens them in the Studio.
- **verdict**: optional. Use `facts` for what a newcomer asks first: language and framework, how to run it, how to run the tests, where the entry points are. Use `findings` for traps: a surprising name, a slow test suite, code that looks dead but is not. `risk` is `routine` unless something is fragile.

## Choosing the scenes

First decide which questions a newcomer to this codebase has; each one is one scene, and most tours need four to six. Choose the questions that matter for this codebase, and for each one the diagram that answers it (see "Choosing the diagram" in the guide):

| Question | Usually |
|---|---|
| What are the parts? | a map with the big parts closed, one sentence each in callouts |
| Where does a request come in? | an excerpt of the router, the CLI or the job runner; a map of the entry points |
| What happens to one request? | a sequence of the most common action, end to end (focus on fewer messages if it is long) |
| What decisions does the code make on the way? | an activity: the branches, retries and ways to fail |
| What is kept, and how does it link? | an ERD of the main tables |
| What states can the main record be in? | a state machine |
| Which classes carry the logic? | a class diagram, with only the members the tour talks about |
| Inside the part that matters most | a map with that group open, the rest closed |
| Where to start a change | the files a newcomer touches first, and the tests that cover them |

A web app with a database usually needs an ERD; an object-oriented codebase usually needs a class diagram; code with many rules usually needs an activity or a state machine. A tour of only maps and sequences leaves most of these questions open.

Leave out what a newcomer does not need on day one. Say so in `story.text`.

## Code in a tour

Show code as it is, as an **excerpt**: `{ "path": "src/notes/save.ts", "title": "saveNote", "start": 12, "text": "export async function saveNote(…) {\n  …\n}" }`. `start` is the number of the first line; `text` is the lines as they are in the file, joined with `\n`. Five to twenty lines; cut to the part that matters. Put `notes` under the lines that need a word. The check proves that every line is in the file at its number: copy the lines, do not retype them. A tour has no `add` or `del` lines.

Give each important entity `sourceRefs`, so the reader can open the code from the picture. A scene that has no excerpt and no `sourceRefs` on what it focuses gets a warning: a tour must lead the reader to the code.

## Questions in a tour

`question` checks understanding: "Where would you add a rate limit?", "Which module owns the lock?". The reader types an answer; you read it with `poney_read` and tell them whether they are right, with `poney_reply`.

## Teaching: the question loop

A tour is the start of a conversation. After `poney_open`:

1. Call `poney_wait`. It returns when the person asks a question in the Studio ("Ask the agent"), with the scene they were on and what they selected.
2. Read the code that answers it. Do not guess.
3. If a picture helps, add a scene (or a whole walkthrough) to the document, check it, and `poney_open` it again. The person's place and answers stay.
4. Answer with `poney_reply`: short, plain, and with `scene` set to the new scene when there is one, so the reply links to it.
5. Call `poney_wait` again. Stop when the person says they are done.
