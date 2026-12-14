# debug-overlay MCP — let an AI drive the overlay

One session, one token, one browser. Claude Code starts this server over
stdio; the Debug Overlay extension dials in from its side panel with the
token; every tool call is then a command to that browser's current tab,
answered with the same data the panel shows a person — and `report` returns
exactly the text ⧉ copies.

Nothing to install beyond Node 22 or newer: `node mcp/` runs from a clone
of the **source repo** — it is not in the extension folder you load into
Chrome, and it is not in the ZIP. On Windows without Node:
`winget install OpenJS.NodeJS.LTS`, then `git clone
https://github.com/ABC-LEGACY-LLC/mods-ui` (or download the ZIP of
the repo and use its `mcp/`).

No Node at all, and an AI that can write code? The wire is small and
documented in [PROTOCOL.md](PROTOCOL.md); a far end in any language is a
valid server. The first one was PowerShell.

## Set up, once

**1. Tell Claude Code about the server.** In the project where the AI works
(not necessarily this repo):

```bash
claude mcp add debug-overlay -- node /path/to/mods-ui/mcp/
```

or in that project's `.mcp.json`:

```json
{ "mcpServers": { "debug-overlay": { "command": "node", "args": ["/path/to/mods-ui/mcp/"] } } }
```

Optional environment: `DEBUG_OVERLAY_PORT` (default `8787`) and
`DEBUG_OVERLAY_TOKEN` (default: generated at start). Set the token yourself
if you would rather type the same one every time.

**2. Connect the browser.** When the session starts, the server prints its
address and token to stderr — the token is GENERATED, eight hex characters,
different every start unless you set `DEBUG_OVERLAY_TOKEN`; any token you
see in an example is an example. The AI can also read the real one with the
`session` tool and tell you. In Chrome, open the Debug Overlay **side
panel** on the page you want examined, scroll to **AI session**, enter the
address and token, press **Connect**. The status line says when the AI is
in — and says, in the same place, if the page in that tab cannot answer
(an overlay from before this feature, never reloaded): reload the tab.

Keep the side panel open while the session runs — it is what remembers the
session if Chrome stops the extension's worker.

**Same machine as the browser?** Then there is nothing to forward: the
server is on `localhost:8787` and the extension connects straight to it.

## If Claude Code runs on another machine

That is the arrangement this was built for. The server binds to
`127.0.0.1` on the machine Claude Code runs on; the browser has to reach
that port:

- **VSCode Remote-SSH** forwards it automatically — it notices the listening
  port and offers it in the *Ports* panel. The extension then connects to
  `ws://localhost:8787` on your own machine.
- **Plain SSH:** `ssh -L 8787:localhost:8787 <server>`.

Two people, two machines: two Claude Code sessions, each with its own
process on its own port (`DEBUG_OVERLAY_PORT=8788`) and its own token. A
browser presents one token and reaches one process; there is no relay for a
session to cross into another's.

## What the AI can do

| tool | is |
|---|---|
| `session` | is a browser connected; if not, the address and token to give the person |
| `state` | url, power, every tool (id, armed, roles), every setting (owner, key, value, allowed values), pin count — **call first** |
| `power`, `arm`, `set` | the ⏻ button, a tool button, a ⚙ row |
| `pin`, `unpin`, `pins` | pins by CSS selector — reaches what a click cannot |
| `click`, `drag`, `point` | the hand: a click with modifiers, a press-drag-release, a pointer move |
| `audit`, `findings` | ⌕, awaited; and the last result |
| `report` | the text ⧉ copies — the deliverable |
| `clear` | ✕ |
| `page`, `mods` | read the rendered page model, saved rules, preview state and accepted property vocabulary |
| `mod_preview`, `mod_discard` | try a style change or cancel the trial |
| `mod_save`, `mod_remove` | persist a document or remove one by ID |
| `mods_export`, `mods_import` | read a site package or import its accepted documents |

An MCP client can persist changes. Ask before saving, removing or importing.
When editing a saved ID, preserve its full scope and every rule you want to keep.
Review missing, ambiguous and idle results with the user. Disconnect before
changing to a sensitive tab. See [data handling](../SECURITY.md).

The gestures name no tool. `drag` with the lasso armed pins a box; `point`
with paint armed probes a pixel; a tool shipped tomorrow is driven the day
it lands, because the AI learns the ids from `state` the way a person learns
them from the bar.

## When it will not connect

**`ERR_CONNECTION_REFUSED` on the extension's Errors page** means nothing is
listening at that address: the server is not running, or the port is not
forwarded to the machine the browser is on. The browser logs that refusal
itself, from its network stack — no handler can catch or suppress it — so
the extension knocks for about 35 seconds, stops, and the panel says
*nothing is listening at ws://…*. Start the server and press **Connect**
again; the errors already listed are history, and "Clear all" removes them.

A session that was live and then dropped gets a fresh budget, so restarting
the server mid-session reconnects on its own.

**"connected, but the page in this tab does not answer"** means the socket
is up but that tab is running an overlay older than the AI door, or is a
browser page that never carries one. Reload the tab.

## What the AI is told about each tool

Every tool carries MCP annotations — `readOnlyHint` on `state`, `pins`,
`findings`, `report`, `session`; `destructiveHint` on `clear` and `unpin` —
and its description says whether it changes what the person sees. The first
AI to drive this cleared the person's pins to test `pin` and apologised
afterwards; nothing had told it. A client that honours the hints asks
first.

## What it cannot do, on purpose

- **Reach a browser that did not type the token.** The extension connects
  out only when a person presses Connect; nothing here connects in.
- **See anything but the overlay's API.** No screenshots, no DOM dumps, no
  other tabs. The `report` is what it gets, and the report is designed to be
  enough.
- **Take the real-pixel sample by itself.** ⛏ paint's screen capture needs
  Chrome's `activeTab` grant, which only the toolbar button gives — a person
  presses it, the report then carries the sample. The report says so when it
  could not.
