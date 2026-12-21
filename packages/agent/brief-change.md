# A change walkthrough

`"kind": "change"` (the default). It explains one commit, merge request or branch.

```
before     the model of the system before the change: the same members as `model`
marks      [{ ref, state: new|changed|removed, note? }]   optional
```

- **title**: what changes, in the words of a person who uses the product. "Lock an account after five failed sign-ins", not "Add LockoutService".
- **story.text**: two or three plain sentences. Who notices the change, and how. **before** and **after** (both required): one line each.
- **source.kind**: what the change is: `"Commit"`, `"Merge request"`, `"Pull request"` or `"Branch"`. `ref` is its name or number, `head` the commit, `base` where it starts.
- **verdict.facts**: what a reviewer weighs, each with a plain label: **Undo** (can a revert undo it, or what else it takes), **Other systems** (what outside systems it touches), **Data** (what data changes), **Proof** (what shows it works: tests, CI, screenshots), **To read** (how long to read). Use the plain words a developer uses, such as "a revert undoes it".
- **verdict.findings**: what you found that the reader must weigh — a risk, a gap, a surprise — that is not a question. Point `scene` at the scene that shows it.
- **model** and **before**: `model` describes the system **after** the change; `before` describes it **before** the change, as a full model with the same members. Write `before` by undoing the change on a copy of `model`: take out what the change adds, put back what it removes (with its old labels, steps, fields and transitions), and give each changed element its old description. **Keep the id of every element that stays.** A line, flow or transition that now joins other elements is a new one with a new id; the old one stays in `before` only. The Before switch draws `before` on its own, so it must be a true picture of the old system: no step that points at a new step, no branch that the change added.
- **marks**: optional. The two models already say what is new, changed and removed: new in green, changed in amber, removed struck out. Add a mark for a `note` (it shows when the reader selects the element), or to mark `changed` an element whose code changed but whose description did not.
- **questions**: decisions the reader should make ("Keep it" or "Ask for a change"). A risk that needs no decision is a `finding`, not a question.
- **code**: the diff lines that matter for this scene. Copy lines and numbers from the diff: `{ "kind": "add", "new": 42, "text": "…" }`, `{ "kind": "del", "old": 40, "text": "…" }`, and `ctx` lines with both. Lines that are not next to each other go in separate `hunks`; `header` is optional. To show unchanged code from a file the change does not touch, give an excerpt instead: `{ "path", "start", "text" }` (see the tour guide).

## Choosing the scenes

Plan the scenes before you write them. Write down what the reader must take away from this change: each point is one sentence, and each point is one scene. Most changes have two to four points; a small change can have one. Do not add a scene to show another kind of diagram, a part that the change does not touch, or the routine changes (renames, tests, configuration): say those in the verdict or in a `routine` scene of code only.

Give each point the diagram that shows it (see "Choosing the diagram"), on the view where that part of the change lives: a new branch or retry on an activity, a new or changed column on an ERD (`dataType:orders#status`), a new class, interface or member on a class diagram, a new or removed message on a sequence, a new or removed transition on a state machine. Look at each scene in the three modes: Before, Change and After must each make sense.

Order the scenes: the behaviour first, then how it is built, then the data.
