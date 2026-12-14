# Mods UI — Debug Overlay architecture

## How a page change travels

```mermaid
flowchart TD
    Panel[Side panel] -->|Port| Bridge[Content script bridge]
    Bar[On-page bar] --> Controller
    Bridge --> Controller[Controller and ModsApp]
    Chat[Optional provider chat] -->|Read or preview| Commands[Page commands]
    MCP[MCP client] -->|Local server and extension worker| Commands
    Commands --> Controller
    Commands --> Model[Page model and reports]
    Controller --> Validate[Document and property validation]
    Validate -->|Preview| Engine[Style engine]
    Validate -->|Keep or import| Store[Origin-scoped mod store]
    Store -->|Matching pathname| Engine
    Engine --> DOM[Stamped elements and stylesheet]
    DOM --> Model
```

The [content script](src/boot.js) initializes storage, the page UI, the panel bridge
and the command handlers. It loads saved mods before restoring inspector power.
The [side panel](browser-extension-source/side-panel/side-panel.js) follows the active
tab. The [MCP server](mcp/index.js) is a separate Node process. The optional chat
runs in the extension panel and contacts the selected provider directly.

The [page model](src/app/page-model.js) reports a bounded selection of rendered parts,
repeated components and visible pins, with computed styles and short text.
A report and a model can contain sensitive data. Review [the privacy boundaries](SECURITY.md).

The remaining sections describe the inspector and mod internals. Where a claim here can be
derived from the code, it is — `hooks.js` holds the one definition, and
`audit.js` (which enforces), `map.js` (which prints) and this document all
stand on it. The tables below were written by hand twice before that and were
wrong twice; run `npm run map` for the living version.

---

## The pipeline

```
                YOU
                 │  click · shift+click · ctrl+shift+click · right-click · ctrl+C
                 ▼
        ╔══════ INPUT SIDE ══════╗
        ║ pin    — SOURCE        ║──▶ keeps() — selections persist as pins
        ║ group  — SOURCE        ║──▶ State.pins + groups()   (feeds components)
        ╚═══════════╤════════════╝
        (right-click and Ctrl+C go straight to Report's copy actions —
         a take-away like ⧉, owned by a service, so no tool and no arming)
                    ▼
        ╔══════ COMPONENTS ══════╗
        ║ measure grid           ║ ◄── consult SUBJECTS (scale, colour)
        ║ contrast dupid         ║
        ╚═══════════╤════════════╝
                    ▼
        ╔══════ SERVICES ════════╗
        ║ badge · findings       ║
        ║ report · settings      ║
        ╚═══════════╤════════════╝
                    ▼
               YOUR EYES
```

A new capability is a COMPONENT if its output is for your eyes via a service,
a SOURCE if its output is for other components, an ACTION if its output is an
effect.

## Three species, not one list

Every folder under `src/tools/` is a TOOL — something you can arm. "Tool" is
the umbrella, and it is the registry's own word (`defineTool`, `Tools`); the
SPECIES below says which kind each one is. The folder was briefly named
`components/`, and that collided with COMPONENT the species — one spelling,
two meanings — which made "group is in components/ but is not a component"
simultaneously true and absurd. A tool is one of three species:
The bands are DERIVED from the hooks a file implements — nothing declares its
species, so the label cannot drift from the behaviour:

| band | derived from | job |
|---|---|---|
| **COMPONENT** | `badge` / `compact` / `annotate` / `audit` / `auditPage` | reads the page, produces content INTO SERVICES |
| **SOURCE** | `groups` / `pendingIndex` / `keeps` | input side: turns clicks into what components work ON (`listRows` is a service contribution — perf's freeze log proved it, when it filed a monitor under Select) |
| **ACTION** | `intercept` | input side: a click becomes a direct effect |

Today: measure, grid, contrast and dupid are components; group and pin are
the sources. The ACTION band is empty: pick, its one resident, turned out to
be Report's copy capability wearing a button — an on/off switch for "copy"
guards nothing — and retired into the target menu. `intercept` stays in the
vocabulary, consumed by the door, ready for the next real actor. A flat "components" list put all six in one
rowset, and every matrix drawn over it felt wrong — group's row looked broken
next to measure's because they are different species, not because the code was.

Bands are plural on purpose. grid is Inspect *and* Detect — both describer
duties — and a future tool could genuinely sit in two bands; the map would
list it in both rather than force one.

## A component fills four services, from inside its own file

The uniformity is the architecture. Each component carries ALL of its
contributions in its one file, and the service collects them — the same
registration pattern for every service, so a fifth component is one new file
and four cells:

| service | hook | collected by |
|---|---|---|
| badge | `badge` / `compact` | `ui/badges.js`, from ACTIVE tools |
| ⌕ findings | `audit` / `auditPage` | `app/sweep.js`, from ALL tools |
| ⧉ report | `report` / `reportTail` | `app/report.js`, from active tools |
| ⚙ settings | `options` (or `uses:` a subject) | `app/settings.js` |

Two of those lines carry deliberate asymmetries:

- **The sweep runs every rule, armed or not.** Arming decides what you SEE,
  never what is checked — a toggle you forgot must not quietly shorten an
  audit.
- **A component whose settings live on a subject declares `uses:`** so its
  right-click menu can show them. "Grid step" is grid's setting to anyone
  holding grid; that `scale` owns it is an internal matter.

## Service families — the badge carries three kinds of content

| facet | looks like | means | produced through |
|---|---|---|---|
| **CURRENT** | `p 7` | the component's own fields | `badge` / `compact` |
| **ISSUE** | `p 7⚠` | a lens marking a value that fails | `annotate` |
| **RECOMMENDATION** | `p 7⚠→8` | what would pass | `annotate`, behind the lens's `suggest` option |

A facet is a NAME, not a mechanism — CURRENT and ISSUE are what the hooks
already were, and RECOMMENDATION is content inside the same lens. Three rules
hold it together:

- **A facet ships WITH its first producer.** RECOMMENDATION arrived with
  grid's "Suggest nearest step" toggle, not before — nothing here is created
  for a consumer that is not there.
- **RECOMMENDATION is opt-in.** A suggestion doubles every marked number, so
  it must be asked for (`affects: 'inspect'`, default off).
- **Both answers come from the subject.** `Scale.judges(n)` says what fails
  and `Scale.nearest(n)` says what would pass, so the ⚠ and the →8 can never
  disagree about one number — the same one-place rule that put `judges` on the
  subject in the first place.

Other services can grow families the same way, when a producer exists: the
findings list already distinguishes fail from `review` (a verdict vs the
absence of one), which is its own two-facet family in all but name.

## Selection chooses; pin keeps

Two verbs that used to be welded into one click. SELECTION is core's: a click
chooses ONE element — outline, badge, no number — and the next click lets it
go and chooses the next. 📌 pin is the tool that KEEPS a choice: armed (its
shipped default), what you select persists as a numbered pin; off, the page
never accumulates anything. The input layer asks "does any armed tool keep
selections?" through the `keeps` hook — a capability question with no id in
it, like the grouping question beside it. Numbers belong to KEPT selections:
that is why the current selection wears none, and why disarming pin never
deletes the pins you already made — off stops NEW keeping only.

## A technique is a gesture, not a mode

How selection pins GROUP rides on the gesture, never on a setting chosen in
advance: Shift+click pairs (①② then a fresh ③④), Ctrl/⌘+Shift+click links to
the previous pin (repeat for ①─②─③), and the two mix in one session. The
retired 'Pin grouping' mode is the cautionary tale — the same finger did
different things on different days, and two clicks looked identical until the
third betrayed which mode was on. `tools/input/group/form.js` is the one walk that
turns kinds into runs; consumers still see two-pin groups and never learn any
of this happened. A mode switch is what you reach for only when gestures run
out.

## The source's output is consumed, not shown

group publishes `groups()`; measure asks `Tools.groups()` and draws dimension
lines between whatever comes back. Neither knows the other's name. That is why
group's visible output is so thin — the `…` on a waiting pin, pair rows in
the pin list — its real product feeds another component. A lasso or a
select-by-query is one new file in this band, and every consumer picks it up
unchanged.

That claim has since been paid out: `tools/input/lasso/` is four files and no
core edit beyond one capability, and measure, the pin list and the report all
read its pins without learning its name. It also showed what a second way of
selecting is FOR, which is not convenience. A click asks the browser what is
under a point and gets back what it would deliver an event to — silently
omitting anything outside its own painted shape, anything behind
`pointer-events: none`, anything clipped away. Those are exactly the layers
⛏ paint lists as `[—]`: real, and unreachable. A box asks where things ARE,
so it reaches them. Two ways of selecting are two different QUESTIONS, and
that is why the band exists rather than a flag on one tool.

Three capability flows exist today, and all are name-free:

| producer | capability | consumer |
|---|---|---|
| pin | `keeps()` | interactions — does a click's choice persist? |
| group | `groups()` | whoever measures between elements |
| grid | `annotate` (the ⚠ lens) | every number any badge prints |

## The action door stays open; the copy actions are Report's

`intercept` — the one hook that can consume a click before it becomes a pin —
remains in the vocabulary, consumed by `app/interactions.js` (input's one
door), though no tool implements it today. When one does: claim narrowly — a
tool that swallows every click has taken the overlay away from everything
else. pick, the door's first resident, retired: its whole behaviour was
Report's `toClipboard` behind a modifier, and copy is a take-away action like
⧉ — always on, nothing to arm.

Where it went: right-click on a target opens the TARGET MENU — the box is
core's (`ui/menu.js`, dumb: rows handed in, Escape or a click elsewhere
closes), the rows are `Report.targetActions(el)` (Copy selector · Copy text),
and `app/` is the door that knows both sides and hands one to the other.
Ctrl/⌘+C copies the hovered target's selector directly. Alt+right-click, like
Alt+click, belongs to the page. The day a tool wants to add a row, a `menu`
hook is a small addition — it is not declared now because nothing would
implement it, and nothing here is created for a consumer that is not there.

## Every surface has three layers

Core draws each surface even with every tool off; a tool only ADDS to it.
Missing this is how the map came out wrong twice — `group` looked like it
owned the pin chip, when the renderer draws the outline and the `#N` for every
pin and group appends only the `…`.

| surface | core draws (always) | tools add |
|---|---|---|
| badge | the box, the `#N` prefix | describers' fields |
| pin marks | outline AND `#N` chip | the `…` on a waiting pin |
| current selection | outline + badge, NO number | nothing yet — 📌 decides if it becomes a pin |
| page marks | the layer, cleared per frame, AND the mark painter (`ctx.marks`) — outline, severity colour, and the rule's label, coalesced per element | which findings to paint (`draw`) |
| pin list | a plain row per pin | pair rows |
| findings | grouping, sort, `×N` | the findings themselves |
| report | header, scope, `## rules` | each tool's lines |
| ⚙ | grouping by `affects`, KEYS, LEGEND | each owner's rows (`options`, `gestures`, `legend`) |
| target menu | the box, position, dismissal — rows from Report | nothing yet — a `menu` hook the day a tool wants a row |
| input | hover, click, right-click, Ctrl+C, the current selection, hotkeys | pin's keeping; `intercept` stays the door |

## Our classes are ours; the page's cascade is not

The overlay injects a `<style>` into the host document, so our elements and
the page's rules share one cascade. Every class we emit is therefore a class
the host can style, and specificity is no defence — an unopposed declaration
wins at any specificity. Measured, not theorised: a Tailwind page's own
`.fixed { position: fixed }` matched the badge flyout's always-on chip, lifted
it out of flow onto its neighbour's slot and won the hit test, so one facet
could not be switched off with a mouse at all; Bootstrap's `.row` reached the
popover's rows the same way. So every class carries the `debug-overlay-` namespace,
and data that doubles as a class token — a pin's kind, a finding's severity —
is prefixed where the CLASS is built, never in the data. `test.js` proves it
differentially: the same bundle driven identically on a clean host and on one
that defines every name we ever used bare, computed styles diffed over every
element in the overlay.

## Two panels, named — the web panel and the side panel

There are exactly two surfaces a user can drive this overlay from, and they
are named for **where they live**, because that is the only difference that
survives every other change:

| | **web panel** | **side panel** |
|---|---|---|
| lives | on the page, injected | in the browser's own side panel |
| gates | the page itself, everywhere | the extension's own window |
| survives a refresh | no — the page reloads, it reloads | **yes** — the page dies, it does not |
| home | `src/ui/` (`web-panel.js` and friends) | `browser-extension-source/side-panel/` |
| code | `WebPanel`, `#__debug-overlay-bar` | `side-panel.html` / `side-panel.js` |

The abbreviation `dbgov` used to name all of this — classes, ids, storage
keys, the wire envelope — and it is gone; every one of them says
`debug-overlay` now, with legacy bridges so no install notices (see the
single-instance guard in `banner.js`, `Store._legacyRead`, and
`LEGACY_FIELD` in the protocol).

By default only one of the two shows: connecting the side panel calls
`WebPanel.setVisible(false)`, which hides the BAR and nothing else — pins,
marks and badges are the page's annotations and stay. Losing the port gives
the bar back.

That default is a default, not a law. Two controls claiming one state is a
lie about which is in charge, which is why it starts hidden — but a
screenshot taken for an AI wants the bar IN the picture, and the side panel
is not in the picture. So the side panel's header carries a toggle
(`webPanel` both ways: a command out, the page's answer back), the button
renders the ECHO rather than the click, and the choice persists under
`CONFIG.WEBPANEL_KEY` so the next page opens the way the last one was left.

## One panel, two faces — the side panel speaks the web panel's own contract

The extension gate has a second face: the **side panel**, where a page
refresh cannot reach. It is a RENDERING of the web
panel's state, never a second implementation — the rule that makes that
cheap is that the panel was already message-shaped. Its standing contract
("self-contained; talks out only via callbacks") IS a wire protocol, so
`core/protocol.js` just writes it down: state pushes named after the Panel
setters the controller calls (`setCount` → `count`), commands named after
the callbacks the bar's buttons fire (`onTool` → `tool`), one envelope, one
version field. The file is pure, imports nothing, and is bundled into BOTH
programs — one vocabulary, two importers, no copy to drift.

`app/bridge.js` is the content-side adapter and is deliberately ignorant:
it caches what the panel announces (`WebPanel.onState`, the same
announce-and-let-boot-decide seam as `Render.onPinsPruned`), replays the
cache to a side panel that says hello, forwards live announcements, and lands
incoming commands on the SAME callback slots boot wired for the bar — so
arming from the side panel and arming from the bar are one code path from
the first line. Rows pack by whitelist (elements, pin objects and closures
stay behind; the test pipe JSON-roundtrips every message so a leak fails in
jsdom, not in Chrome), and activation travels as the row's index, resolved
against `rows(view)` on the page side — the row-index law, doing the job it
was written for.

The lists follow the same grammar. The side panel opens a view by name
(`openView`), the bridge answers with that view's rows through
`WebPanel.onRowsFor` — the query twin of `onListOpen`, wired by boot to the
same rows and empty text the popover renders, so the two lists cannot
diverge — and every row command carries `(view, index)` so the controller
resolves it against the list the SIDE PANEL rendered, never against whatever
the in-page popover happens to show (the three row handlers take an
explicit view now, defaulting to the popover's own). Command-triggered
refreshes answer in the same breath; page-side changes ride the state
announcements, coalesced, because announcements burst. The open view is
re-requested on every reconnect, so it survives the reload along with
everything else.

The timeline is the one surface that lives side panel-side, because that is
its point: a reload kills the content script and its Monitor log, but not
the side panel. Two doors feed it, both generic. A runtime's watch ctx
carries an `event` capability beside `redraw` and `pin` — a moment worth
history (a freeze landing) is handed up as plain data, through
`Controller.onToolEvent`, announce-and-let-boot-decide like everything
else. And the `timeline` hook is the pull side: a tool returns this page
visit's story so far (the load's timings, buffered startup tasks, logged
freezes), which the bridge sends as a BACKLOG on hello and on arming. A
backlog replaces that tool's entries for the current page visit on the
side panel side — generation-numbered, so reconnects and re-arms never double
history and a fresh page never erases an old one. The reload draws its own
divider: a port that dies without the side panel asking is a navigation, and
the next successful connect bumps the generation. Times are page time
(`at` = ms since navigation) — the one clock a reload visibly resets,
which is exactly what a timeline should show.

The polish that closed the roadmap keeps to the same grammar. The side panel
says whose page it speaks for (`page`, sent on hello) because a control
surface that does not name its subject invites mistakes. Updates tell one
story on both faces: a found version raises the side panel banner AND the ⏻
dot (the same `WebPanel.setUpdate` announce), a forced check answers even when
the answer is "you are current" (`checked`, because a button that does
nothing visible is worse than no button), and applying goes through the
page (`updateApply` → `Updates.apply`) so the in-page menu offers the
refresh step afterwards — the cursor-menu half of apply is skipped when no
cursor asked. Escape in the side panel peels the open view and nothing else,
the bar's own one-layer ladder said again.

While a side panel is connected the bar steps aside (`WebPanel.docked`) — the
BAR, not the overlay: pins, marks and badges are the page's annotations and
stay. The port dropping undocks it, so closing the side panel gives the
page its bar back. Where no side panel exists none of this exists at
runtime: `chrome.runtime.onConnect` is only ever granted to a real content
script, so the bridge goes inert and the bundle stays byte-identical across
gates. A version mismatch between the faces is detected and answered with
"reload this page", never limped through.

## A monitor is a runtime, not a moment — watch() and unwatch()

Every hook before perf was called AT a moment: a click, a frame, a sweep. A
monitor is on duty for a SPAN, so the vocabulary gained its first tense —
`watch()` when a tool becomes active (armed AND powered), `unwatch()` when it
stops being either. The controller asks by hook (`Tools.withHook('watch')`),
so the next monitor ships without touching core. Perf's tiers are the honest
ladder the platform actually offers a content script: Long Animation Frames
(Chrome — the script that ate the frame), Long Tasks (no attribution), and a
requestAnimationFrame heartbeat that works everywhere including jsdom — which
is what lets the suite block the event loop for real and watch the monitor
notice. A real profiler needs a response header the page must send; per-element
CPU and GPU numbers do not exist in the platform, and pretending otherwise
would be the overlay lying. `development/perf-probe.user.js` is the Phase-0 instrument:
install it beside Debug Overlay to measure which tiers fire under a manager's sandbox
on a given browser.

The TARGETED half reuses the overlay's own targeting — selection chooses, pin
keeps, perf watches what they chose. Observers attach only to watched
subtrees (mutation rate; slow inputs and layout shifts routed to whichever
watched subtree they landed in), a storm past the churn threshold becomes an
ordinary ⌕ finding WITH its element, and a freeze that overlaps a churning
subtree carries the blame in its log entry. That correlation — freeze window
× subtree activity — is the per-component attribution the platform actually
permits.

## The audit is a flow, not a place

⌕ runs `app/sweep.js` once over every visible element and keeps the result in
`State.sweep`. The outlines, the findings list and the report's findings
section are all views of that one snapshot — it is not live, and re-running it
is one click. "Audit" therefore never appears as a column or a folder: it is
the flow that fills specific cells of the surfaces above.

## Subjects — what two tools must agree about

`tools/grid/service.js` (the Scale subject) owns the spacing step and the
off-grid test; `tools/colour/contrast/service.js` (Colour) owns the WCAG
level, colour resolution and the memoised cache; `subjects/geometry.js`
(Measure) owns rectangle maths. They moved out of the tools because a badge
saying a value passes over a finding saying it fails is the one contradiction
this design exists to rule out. A subject has no button, no hooks, no surface:
it is called and never calls back, under the same one-way rule as `core/`.

WHERE one lives says how many consumers it has: `subjects/` is for a subject
two tools consult (geometry — measure draws with it, group words its rows with
it), and a sole-consumer subject stays inside its tool's folder as
`service.js` until a second consumer appears.

## The colour family — promoted, and what triggered it

Colour is the fundamental thing; contrast is a relationship BETWEEN colours,
derived from it. The code points the way reality does: the component consults
the subject, never the reverse.

It happened, and the script written for it held. ⛏ paint is the second colour
component: it needs the canvas colour reader and `over()` to composite a paint
stack, and a second copy of either would let two tools disagree about one
pixel — which is the contradiction a subject exists to rule out.

1. `tools/colour/contrast/service.js` → `subjects/colour.js`. The settings id
   was already `colour`, so nobody's WCAG level reset.
2. The sibling was one new folder, `tools/colour/paint/`, declaring the same
   `family`. Nothing else moved: a component is the nearest folder with an
   `index.js`, and the tooling already understood that shape.
3. The panel stays flat: each sibling is its own armable button inside the 🎨
   flyout. "These belong to colour" reaches the user through the shared ⚙ rows
   and menus, not through deeper bar hierarchy.

Only `uses:` differed from the script. It says which SETTINGS a tool consults,
and paint consults none of Colour's — it wants the reader and the compositor,
not the WCAG level. Declaring it would have put "WCAG level" on paint's own
menu, which is the panel claiming a tool is configured by something it never
reads. A tool imports a subject for its FUNCTIONS freely; `uses:` is about
settings alone.

Promoting also exposed a second-order bug the bar had been hiding. The bar
draws a family as ONE button whose members slide out, and it pulled the
siblings together while DRAWING — silently reordering the list it had been
handed. Invisible while every family had one member; with two, the bar showed
`… paint contrast a11y …` and the side panel, rendering the same bands flat,
showed `… paint a11y contrast …`. Clumping is an ORDERING decision, so it
moved into `Tools.runs()` with the rest of the ordering, and both faces render
what they are given.

A tool inside a domain folder declares `family: '<domain>'` — the runtime
bundle has no folders, so like `affects:` it is declared, and the audit fails
any declaration that does not equal the folder it sits in. The family shows
where it costs nothing: the tooltip (`Colour › Contrast`) and the right-click
menu's title. A family's SUBJECT carries the family's own mark (🎨), never a
member tool's glyph — the "WCAG level" row wearing contrast's ◐ made the
subject look like one of its tools. A family whose subject carries a
mark renders as ONE bar button (🎨) whose members slide out sideways — toward
the open side of the screen, read off the bar's snap side — with the ordinary
tool buttons inside: same arming, same right-click menu. One button per
family, so a family that grows shrinks the bar. Geometry's head is the promoted
subject `subjects/geometry.js` (📏) — promoted by this project's own rule,
since measure and group both consult it — so measure lives in its flyout
too. group stays a direct button: consulting a subject is not membership;
the domain folder is.

Nobody has to remember this: reaching for another tool's `service.js`
fails the import audit with this exact promotion named in the message. The
trigger enforces itself.

## The folders are the species of FILE, one each

| folder | what it is |
|---|---|
| `tools/<name>/` | one component per folder — `index.js` registers; `badge` / `rule` / `draw` / `report` / `options` beside it; `service.js` is its backend when it has one of its own. A DOMAIN folder (`colour/`, `geometry/`, `input/`) has no `index.js` — it only groups a family; a component is the nearest folder that has one |
| `subjects/` | a backend SHARED by two tools — `geometry.js` (measure draws with it, group words its rows with it); a sole-consumer backend lives inside its tool until a second consumer appears |
| `services/` | the four collectors — `badge/`, `findings/`, `report/`, `settings/` — never edited when a component is added |
| `ui/` | the panel machinery: bar, popover, controls, renderer, placement, styles, dom |
| `core/`, `app/` | glue — state, config, utils, geometry, the registry; interactions, controller, boot |
| `mods/` | the layer that WRITES the page: grammar, document, engine, store. Imports core and is reached from the app layer |

`src/` is real ES modules: execution order is the import graph, `boot.js` is
the entry, and `build.js` (esbuild) generates `src/manifest.js` — side-effect
imports of every `tools/*/index.js`, so a new tool is one new folder
that nothing else names. `banner.js` is not a module: its guard must abort
before any module evaluates, so the build injects it around esbuild's output.

## What enforces all of this

`audit.js`, on every `npm run check` — judged by exit code, never by reading
output. A component is judged as a FOLDER (its files' concatenation), through
the same `hooks.js` reading the map prints from. Five import-graph rules hold
the layers: a tool imports only core/, subjects/ and its own folder;
nothing but the manifest names a tool; core imports only core; services
never import app; ui never imports app. What a component cannot import it
receives — capabilities like `redraw`, `toClipboard` and `pin` ride in through
the hook ctx, the way `draw()` receives `layer` and `Place`. `pin` is the
newest and the pattern's clearest case: a tool may not import `app/`, so the
lasso cannot call the controller to pin the fifty elements its box took. The
controller hands it `pinMany` instead, and the tool spends a capability
without ever naming its holder. The rules that guard this document's claims: no tool names another
tool; a tool must be worth arming alone (one of `badge`/`compact`/`draw`/
`listRows`/`intercept`); a rule must `draw` where its findings are; every
option declares `affects:` as a quoted literal; subjects never call back;
layers hold one-way; every hook in `HOOKS` has a consumer in core.

## The layer that writes

[ModsApp](src/app/mods.js) coordinates the list, chip, chat decisions and remote commands.
[ModsShare](src/app/mods-share.js) handles file selection, download and import.
The [document validator](src/mods/doc.js) checks one complete document against the
[property grammar](src/mods/grammar.js). An invalid property refuses that document.
The [package reader](src/mods/pack.js) rejects an origin mismatch before importing
anything. A package for the correct origin can contain both accepted and refused documents.

The [engine](src/mods/engine.js) looks up each selector against the page. A normal
rule binds one element. Missing or ambiguous rules remain visible in the list without
painting. An explicit `match: "all"` opts into multiple matches up to the configured
limit. The engine stamps bound elements, writes a stylesheet using its own tokens and
watches child-list mutations to rebind after replacements. Changes to attributes alone
do not trigger that observer.

A preview temporarily replaces any saved mod with the same ID. It can report idle
declarations by comparing computed values on the first matched element before and
after painting, skipping measurements during transitions and animations. Discard
restores the saved set. Keeping replaces the entire document at its existing priority.
[ModStore](src/mods/store.js) revalidates stored documents on read and preserves
refused entries for inspection. Scope uses origin and pathname, excluding query and hash.
See the [sample document](development/demo-mod.json) and [browser test](docs/verification.md).

## Who drafts a mod — the chat, on the person's key

The side panel's "Change this page" chat (`side-panel/ai/`) is a client of the
AI door, not a door of its own. Its loop runs in the side panel, because its
tools are the live page. It calls the person's own provider with their own
key (Anthropic's Messages API or OpenAI's Responses API, one step each, one
loop for both) and reaches the page with the door's commands, marked
`via: 'chat'`: two
reads (`mods`, `page`) and two that paint without keeping (`mod_preview`,
`mod_discard`). Keeping is a card button the person presses. It travels over
the bridge like every other side-panel click (`modDecide` → `ModsApp.decide`),
so the page, not the chat, decides whether that preview is still the one on
trial.

    person ──▶ chat (side panel) ──▶ api.anthropic.com / api.openai.com
                 │   ▲                      │
                 │   └── tool_use ◀─────────┘
                 ▼
         page's AI door (remote.js, via: chat) ──▶ ModsApp.preview ──▶ Engine
                 │
    Keep ──▶ bridge (modDecide) ──▶ ModsApp.decide ──▶ ModStore

## Open, deliberately

- The bar's 13→10 re-sort (a design decision, not a defect).
- Shadow DOM isolation (hardening; the prefix discipline holds for now).
