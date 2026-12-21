# A design

`"kind": "design"`. It explains a change **before its code exists**, for a person to approve. The person asks for something in words; you read the code, draw the design with the diagrams of the guide, and revise it with them until they approve it. Then you, or another agent, build it.

A design is one of two cases:

- **A change to a system that exists.** Set `source.base` to the commit you read. The model describes the system **after** the design, and `before` describes it as it is now, as in a change walkthrough: same ids for what stays. `story.before` and `story.after` are required. The reader gets the Before / After switch.
- **A new system.** Leave out `source.base`. Everything is new, so there is no `before`, no marks, and no before and after.

```
source     { kind: "Request", base?, author? }
before     the model of the system as it is now          only with a base
marks      [{ ref, state: new|changed|removed, note? }]   optional, only with a base
options    [{ title, text, view? }]
```

- **title**: what people will be able to do, in their words. "Get a deleted note back for 30 days", not "Add soft delete".
- **summary**: one sentence: the design in short.
- **story.text**: two or three plain sentences: the problem, what the design does about it, and what it leaves out.
- **verdict.risk**: how risky it is to build: `look` when it touches money, security, data that cannot come back, or many parts at once.
- **verdict.facts**: what the person weighs before saying yes: **New parts**, **Changed parts**, **Data** (new tables and columns, data that moves), **Other systems** (what outside systems it needs), **To decide** (how many questions are open).
- **verdict.findings**: risks of the design that need no decision, each with the scene that shows it.
- **options**: the options you considered and did not choose, each with why, in one or two sentences. Name a view in `view` when a picture of the option helps. Two or three options are enough; leave out options nobody would choose.

## Start from what exists

- If the repository has Poney documents (`docs/poney/*.poney`), read them first and **keep their ids**. Add to the model; do not rename what is there.
- Read the code that the request touches, as for a tour: the entry points, the modules, the tables, the tests.
- **Ids are a contract.** The change that builds the design will mark the same ids, and `poney compare` sets the two side by side. Give each new part the id the code will most likely use.

## Choosing the scenes

Plan the scenes before you write them: write down what the person must understand and agree to, one sentence for each point, and give each point one scene. A small design has two or three; a new system rarely needs more than five. A question that the request does not raise needs no scene.

Then give each point the diagram that answers it (see "Choosing the diagram" in the guide), and order the scenes from the outside in: what people can do, then the parts, then how a request flows, then the data, then the states. These are the questions a design of a new system usually answers; take only the ones that this request raises:

| Question | Usually |
|---|---|
| What can people do with it? | a use case view |
| What are its parts, and what is around it? | a map of the people, outside systems, apps, services and stores |
| What happens in the main action? | a sequence of the action that matters most |
| What is kept, and how does it link? | an ERD |
| What states can the main record be in? | a state machine |
| Where does it run? | a deployment view, when the person asked or it changes a choice |

For a change to a system, show each part of the design on the diagram where it lives, as in a change walkthrough.

## Enough detail

A design is detailed enough when a developer could start without asking what goes where. Each part has a name, a summary and a `technology`. Each line has a label. Each main action has a sequence. Each table has its keys and the fields the story needs. Leave out classes and members unless the request is about the structure of the code: a design decides parts, data and flows, not every function.

## Questions are decisions

Put each decision that the person must make in a scene's `question`, on the scene that shows it: "Can a customer use two gift cards on one order?". Say in the scene `text` what you recommend, and why. A risk that needs no decision is a finding. Do not ask what the code or the request already answers.

## Proof and code

- **proof**: the tests you plan, one for each case, each with `missing: true`. They become the build's checklist.
- **code**: only excerpts of code as it is now, to show what the design changes: `{ "path", "start", "text" }`, with a `note` on the line that will change. A design has no diff: no `add` or `del` lines.
- **sourceRefs**: on the parts it changes, the code as it is. On the parts it adds, where the code will be, if you know: `poney compare --git` then counts which parts have code.

Check a design with `poney check design.poney --git <repo>`: Poney reads the files at `source.base`.

## Revising with the person

After `poney_open`, call `poney_wait`. When the person answers a question or asks for a change, change the model and the scenes, check and render them again, `poney_open` the new version, and reply with `poney_reply`. Keep the ids. Remove a question when the person answers it, and say the answer in the scene `text`.

The person, or the tool that runs you, decides when the design is approved. The document does not record it.

## Building it

When you build the design, write a change walkthrough as usual. Set its `source.design` to the design's id, or to `<file>#<id>` when the design is in another document. Mark the same ids. Then run `poney compare <design.poney> <change.poney>`: it lists what you built as planned, what you did not build, what you built that the design did not plan, and what you built differently. Explain each difference in the change, or change the code.
