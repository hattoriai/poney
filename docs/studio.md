# Poney Studio

Use Poney Studio to read a walkthrough, explore the diagrams and ask the agent about the code.

```sh
npx @hattoriai/poney studio
```

Open the address printed in the terminal. Studio runs in your browser and uses a local server on `127.0.0.1` to save files and connect to agents.

## The start page

Open a `.poney` file, drop it onto the page, or paste its contents. Recent documents appear here too. Reloading the tab takes you back to your work.

**Try the example** opens Kestrel Commerce, a sample online store. Pick “A first walk through Kestrel” for a tour or “Let customers retry a declined card” to review a change. To link directly to the example, add `?example=kestrel` to the Studio URL.

**Try a design** opens a design for Kestrel: “Pay with a gift card”, before its code exists (`?example=gift-cards`).

## Reading a walkthrough

- In the change walkthrough, switch the overview map between **Before**, **Change** and **After** to see where the new retry worker fits.
- Scroll through the scenes. The diagram stays in view and highlights the part you’re reading about. Hover over a numbered note to see the step it describes.
- In “The customer tries another card”, the notes explain what happens if the customer retries too late or clicks twice. Below them are the tests for each case and the code they cover. Scenes can also flag a missing test or leave a question for the reader.
- Drag to pan. To zoom, pinch, double-click, or hold <kbd>⌘</kbd> or <kbd>Ctrl</kbd> while scrolling. **Reset view** brings the scene back into frame. **Expand** gives the diagram more room.
- Studio remembers your progress and answers in this browser.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../media/change-sequence-dark.png">
  <img alt="The order service checks whether a customer can try another card. The sequence diagram shows both outcomes, including the 410 Gone response when time runs out." src="../media/change-sequence-light.png">
</picture>

A **design** reads the same way, before its code exists. Its assessment says how risky it is to build, **Options considered** lists what the agent did not choose and why, and each scene lists the tests to write. Write your decision under each question: the agent reads it and revises the design. A design of a new system has no Before and After: everything in it is new.

Some scenes include a path you can play one step at a time, with the diagram following along. Effects can highlight a slow or failing request, and badges can show details such as response times. Studio respects your reduced-motion setting. In a PNG, the steps are labelled in order.

## Exploring the whole system

Choose **Explore the whole system** to browse diagrams like these from Kestrel.

| Category | Views |
|---|---|
| Overview | System context, Architecture, Payment retry map |
| Behavior | Sign-in sequence, Checkout sequence, Payment retry sequence, Checkout activity, Order lifecycle |
| Data | Checkout data flow, Data model |
| Structure | Order service components, Service dependencies |
| Use cases | What people can do |
| Ownership (extension) | Team map |

- Select **Payment service** in **Architecture** to see its team, data and connections. Choose **Open checkout sequence** in the inspector to follow the same service into the sequence diagram.
- Use the toolbar arrows to step through the checkout messages in order.
- Right-click **Order service** in **Architecture** and choose **Open inside** to see its components or its classes. The inspector lists the same views under **Inside**. A view says which part it shows the inside of with `scope`.
- In **Data model**, select `orders.id` to see which tables refer to it, even across databases.
- In **Order service components**, choose **Follow dependencies all the way** to see indirect dependencies.
- Press <kbd>⌘K</kbd> or <kbd>Ctrl</kbd>+<kbd>K</kbd> to find a part, table, behaviour or diagram.
- Paste a Mermaid diagram or Poney JSON to open it as a new project. Choose **Export → Copy JSON** to copy the current document.
- Choose **Download as an image** in a view's toolbar, or next to **Expand** on a walkthrough diagram, to save it as a PNG or an SVG.
- Press <kbd>?</kbd> for the full list of keyboard shortcuts.

With a repository connected, choose **Facts** to see test coverage or recent changes for a part of the system. **Import from the code…** in the document menu lets you add tables or modules from the repository. See [Importers and overlays](extending.md#plugins-importers-and-overlays).

## Working with agents

- **Start an agent in Studio.** Choose **Connect an agent** and pick a local folder or a Git URL to clone into `~/.poney/workspaces`. Select Claude Code, OpenAI Codex, OpenCode or GitHub Copilot, or enter the command for another agent that uses the [Agent Client Protocol](https://agentclientprotocol.com). The agent uses your existing sign-in. Follow its work and respond to permission requests in the agent panel.
- **Choose the agent one time.** Each workspace has its own agent session and its own conversation. When you open a workspace, the agent starts there, or continues the workspace's earlier session. An agent can finish its answer while you look at another workspace. Poney keeps the agent you chose and each workspace's session in `~/.poney/sessions.json`.
- **Use an existing session.** Add the Poney MCP server to your agent. It connects to a running Studio server or starts one for you. To use a specific server, set `PONEY_HUB_URL`. See [Agents, the CLI and MCP](agents.md).

In either setup, **Ask the agent** includes the scene you’re reading with your question.

**Explore a part** to see what is inside a box that the document shows only from the outside, such as a service of another team or a public library. Right-click it and choose **Explore this part…**. Give its code as a Git address or a folder, or leave the field empty when the code is in the workspace already. Poney adds the code to the workspace (and clones a Git address into `~/.poney/workspaces`). The dialog shows the request to the agent, which you can change before you send it. The agent adds the part's inside to the open document: its parts, a view with `scope`, and scenes. It keeps the ids the document already uses. Use the target button to point to a particular part of the diagram, or choose **Add a note for the agent** to leave a comment.

## Documents are files

Choose **Open a workspace** and select a folder, usually a repository. Its documents are the `.poney` files in its `docs/poney/`, and the documents Poney keeps for it.

- With one document, Studio opens it.
- With several, Studio opens the one you read last. The first time, it asks you to select one.
- With none, Studio starts an empty document, and saves it when there’s a diagram or walkthrough to keep.

The document menu, at the top of the sidebar, lists the workspace's documents. Select one to read it, or choose **New document…** to start another. An agent writes to the document you're reading, unless you ask it for another one.

**Renaming.** Double-click a name to change it, or select it and press <kbd>F2</kbd>: a box, a line, a message, a state, a transition or a step, and in a data diagram a table, a field or a relation. The new name shows in every diagram. When you rename a field, the foreign keys and scenes that point at it follow the new name. The id stays the same, so an agent that builds from the document still finds the element.

**Versions.** Poney keeps each step of a document: every save, by you or by an agent. Choose **Versions…** in the document menu to see them. Name a step that you want to come back to, such as “Tables, first cut”. **Compare with now** shows any view with what changed since that version: Before, Change and After, framed on the changes. **Go back to this version** makes it the document again; the later versions stay. To build from a version, tell the agent its name.

**Poney keeps new documents itself**, in its library (`~/.poney/library/`), not in your folders. A repository gets no file that it did not ask for, so you can use Poney in a repository that your team does not use it in. A document that is in a folder's `docs/poney/` stays there and works as before. To put a document in a repository, ask the agent to write it there, or save it there yourself.

Edits in Studio go straight to that file. Changes you make in an editor or pull from Git show up in Studio too. Use **Open a file** to browse for a walkthrough saved elsewhere.

Commit the walkthrough alongside the code it describes. Run `poney check <file> --git .` to check its excerpts and references against the current commit.

## Workspaces with several folders

A workspace can hold several folders, such as a web app and its API in two repositories. One agent works for the whole workspace and can read every folder, so it can explain how they work together.

The start page is outside any workspace, so it has no agent. A workspace has its own home page, with its folders, its documents and its agent; the agent panel says which workspace it works in. Select the workspace's name at the top of the sidebar to go to its home page.

On the start page, choose **New workspace**: a blank workspace opens, with no folders and no documents. Its **Folders** and **Documents** show on the start page and at the top of the sidebar, each with a **+**: **Add a folder** (type or paste a path, or browse), and **New document**. Adding a folder opens none of its documents; select the one to read.

A workspace you have not saved is kept by Poney on this computer, in `~/.poney/workspaces.json`, and is named after its folders. Choose **Save as…** to keep it in a `.poney-workspace` file that you commit and share. Its conversation and agent session go with it. A folder you open alone becomes a workspace when you add a second folder, with its conversation and agent session.

```json
{
  "poneyWorkspace": 1,
  "name": "Acme",
  "folders": [{ "path": "." }, { "path": "../acme-api" }],
  "documents": [{ "path": "docs/poney/overview.poney" }, { "path": "../acme-api/docs/poney/billing.poney" }]
}
```

- Paths are relative to the file. A document can be in any folder.
- **Open a workspace** opens a `.poney-workspace` file, or a folder. A folder with its own workspace file opens that file. With several, Studio asks which one.
- When you add a folder, its documents in `docs/poney/` join the list. A new document joins it too, and Poney keeps it in its library.
- × on a document or a folder removes it from the workspace. The file or the folder stays. A saved workspace keeps at least one folder.
- **Import from the code…** asks which folder to read. **Facts** reads every folder: each part gets the facts of the folder that has its code.
- The start page lists the workspaces you opened. Select one to open it again.

A document that is in no repository, such as a file you downloaded, opens alone. To let an agent read the code it explains, choose **Add a folder…** in the document menu. Poney remembers the folder for that document, in `~/.poney/workspaces.json`. It stays one document. A second folder makes it a workspace, with the document and both folders. To make the document alone again, remove its folder with ×.
