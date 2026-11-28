# Working on Debug Overlay with Claude Code

`npm install` once — jsdom (smoke test) and esbuild (the bundler).

## Before finishing any change
Run `npm run check` — it rebuilds, runs the architecture audit and the jsdom
smoke test. **Judge it by the exit code, never by reading the output.** A
crashing suite prints a stack trace and no `✗` at all, so grepping the output
for failures finds none and calls it green — that shipped twice, and half the
assertions had not run either time. `test.js` now prints `✗ SUITE CRASHED` on
an uncaught throw, but the exit code is still the only thing that cannot lie.

Edit `src/`. Never edit `dist/` — the next build overwrites it.

## Shipping a change
```bash
npm run ship      # verify, bump, rebuild — refuses if the version did not move
git add -A && git commit -m "…" && git push
npm run shipped   # did it actually reach the URL an install reads?
```

`npm run check` builds with `--same`, so it does **not** bump. A green check
does not mean a push will reach anybody: an updater only fetches on a HIGHER
version, so pushing an un-bumped build succeeds, changes nothing, and
reports no error anywhere. That is why `ship` exists — it makes forgetting the
bump impossible, and `shipped` asks the update URL what the world can actually
see, which is the only answer that counts. `npm run shipped` names this exact
state ("v3.8.28 is live AND is the version sitting on your changes") and exits
non-zero.

`check` is still the right thing to run while working. `ship` is for when you
mean it.

## Looking at a change before shipping it
`npm run dev` serves `development/index.html` with the extension's own bundle
(`dist/browser-extension/content.js`), rebuilds on save and reloads the page.
It loaded the frozen v3.8.174 userscript until v3.8.202, so every "look before
shipping" back then was a look at old code; `test.js` now pins both the tag and
the watched file. An installed extension is production — it only ever sees pushed,
version-bumped builds — so use the dev page for anything visual.

The page carries deliberate fodder for every tool: off-grid padding and gaps,
a failing contrast ratio, boxes to measure between. Open it in a real browser
tab: the bundle skips frames, so an embedded editor preview shows nothing.

## Where things go
- A new debug capability is a NEW FOLDER under `src/tools/` — an
  `index.js` that registers, hook files beside it — never an edit to the
  renderer, panel, controller or any `services/` folder. If you feel that
  urge, the component needs a new hook instead — add the hook generically.
  What a component cannot import (see the import boundaries), it receives:
  capabilities ride in through the hook ctx, like intercept's `redraw`.
- Files split when they grow two jobs, and the split keeps the caller's
  surface identical: `ui/controls.js` and `ui/list.js` came out of the panel,
  `app/settings.js` out of the controller, and `WebPanel.setList` / `WebPanel.view`
  still exist because nothing outside should have to learn that.
- **Load order is the import graph.** src/ is real ES modules; `boot.js` is
  the entry, esbuild bundles, and a new core file is imported by whoever needs
  it — no ORDER list, no prefixes. `subjects/*` and `tools/*` stay
  auto-discovered through the generated `src/manifest.js` (gitignored), so a
  new capability is still one new file. `banner.js` is NOT a module: its guard
  must abort before any module evaluates and imports hoist, so `build.js`
  injects its text at the top of the wrapper IIFE. `ui/dom.js`, `ui/list.js`
  and `ui/web-panel.js` build DOM, so they export `init*()` called from boot in
  order rather than constructing at import time.
- The 220-line advisory is per FILE, and the folder split dissolved the one
  standing exception: contrast is now index/badge/rule/draw/report plus
  `service.js` (Colour), every file under the line. A component whose single
  file grows past it splits by CONCERN inside its folder, never into a second
  component.
- A rule's bounds have two sides. `v <= max` let every negative through, so a
  page reported `-1127px` as a spacing decision while ignoring `+1127px`.
- `U.info`'s `r` is a getter. **Never destructure it in a parameter list** —
  `scan({ r, cs }, …)` evaluates it whether or not the body wants it, and turned
  a styles-only sweep into one `getBoundingClientRect` per element.
- An owner that changes the id its settings are stored under declares `was:`.
  Moving `step` from the grid tool to the scale subject silently reset everyone
  who had chosen an 8px grid; the owner names its own former id, so no core
  file holds a list of what things used to be called.
- Tunable numbers go in `src/core/config.js`. Never inline a magic number. If it
  is a number a *user* would want different on their project — a grid step, a
  threshold — CONFIG holds the default and the tool exposes it via `options()`
  so nobody needs a rebuild to change their mind.
- Tool-specific CSS goes in that tool's `css:` field, not `src/ui/styles.js`.

## The architecture reference
`ARCHITECTURE.md` is the prose map, opening with the pipeline: input side
(SOURCE group, ACTION pick) → COMPONENTS (measure, grid, contrast, dupid) →
SERVICES (badge, findings, report, settings) → your eyes. Species are derived
in `hooks.js` `bandsOf`; surfaces have three layers; the audit is a flow, not
a place. Keep it and `npm run map` agreeing by editing `hooks.js`, not either
output. A flat component list is what made every earlier matrix wrong —
group and measure are different species, not different-shaped rows.

## Two structures, on purpose — and how to see both
The **folder** says what kind of file a thing is. The **role** says what a tool
does. They are not the same axis and neither is written in the other:

| folder | what it is | where it shows up on the panel |
|---|---|---|
| `core/` | shared foundations | nowhere — no user surface at all |
| `tools/` | a capability the user can arm | its own button, and its rows under ⚙ |
| `ui/` | a surface or a widget | the panel is made of these |
| `app/` | a page-level operation, or glue | what the panel's buttons DO |

`tools/` is deliberately **not** sub-foldered by role, and will not be. A role
is DERIVED from hooks; a folder path is declared. Foldering by a derived thing
means editing a file's contents silently makes its location wrong and nothing
ever moves it — add a `badge()` to dupid and `tools/detect/dupid.js` becomes a
half-truth no test can catch. The audit cannot rescue it either: it could check
that a file in `detect/` has `audit`, but not that it has *only* detect hooks,
without banning composition. Roles are plural on purpose — grid and contrast
are each Inspect *and* Detect.

Splitting a composed tool to make role-folders work was considered and is
worse. grid's `_off(n)` reads the `step` setting and both `annotate` and
`audit` go through it; contrast's `_measure()` feeds `badge`, `compact`,
`report` AND `audit`, over a memoised `_cache` and one 1×1 canvas. Two files
could not share either, because no tool may name another — so each would
declare its own `step` / `level`, the user would set the same thing twice, and
the badge could say a value passes while the audit says it fails. Contrast
would also carry two colour caches and two canvases over a page with thousands
of nodes. The directory would be tidy and the software would be worse; that is
structure serving the filesystem instead of the problem.

When `tools/` does outgrow one directory, subdivide by **subject** — `layout/`,
`a11y/`, `content/` — which is stable and human-declared, the same reason
`core/ ui/ app/` work. `build.js` globs and `audit.js` walks `tools/`
recursively, so that move costs nothing; the audit prints an advisory past 20
files so the decision gets made rather than forgotten.

### Three layers, not two
Every surface EXISTS with no tool armed — core draws it, and a tool ADDS to it.
Miss that and the map comes out wrong: `group` looks like it owns the pin chip
because it is the only tool touching that surface, when `ui/renderer.js` draws
the outline AND the `#N` for every pin and group only appends the `…` through
`pendingIndex`. The same `#N` appears on the badge, also from the renderer.

`hooks.js` holds the hook vocabulary and the surface map, and BOTH `audit.js`
(which enforces it) and `map.js` (which prints it) read it — one definition
rather than two that agree until they quietly do not. That file exists because
this table was written by hand twice and was wrong twice.

`npm run map` boots the built bundle and prints the bar, every tool's derived
roles with the file it came from, and the grouped ⚙ view. Use it to answer
"where will this show up" instead of guessing — it asks the running registry
rather than re-deriving the roles, because a second copy of that mapping is
exactly what the `kind` field died of.

## Boundaries (audit.js enforces these)
- `core/utils.js` — pure. No `State.`, no DOM creation, no markup. Callers hand
  in a decorator; the tool that styles a class is the tool that emits it.
- `subjects/geometry.js` — rectangles only; a subject (two consumers: measure, group), and the geometry family's mark 📏.
- `ui/web-panel.js` — no `State.`, and it must not know what a "pair" is. It
  fires callbacks; the controller handles them.
- `ui/renderer.js` / `app/interactions.js` / `app/controller.js` — never
  hardcode a tool id such as `'measure'`. Use hooks and `CONFIG.PIN_KIND`.
  The banned ids are derived from what is registered, so a fourth tool is
  guarded the day it lands.
- A tool in a domain folder declares `family:`, audited to equal that folder —
  the runtime has no folders, so the declaration exists for the tooltip and
  menu title (`Colour › Contrast`), and the audit is what stops it drifting.
  The family subject's icon is the FAMILY's mark (🎨), never a member's glyph.
- A tool is the nearest folder holding an `index.js`, so domain folders
  (`tools/colour/contrast/` beside `…/palette/`) already work — grouped
  and judged correctly, proven by probe. A backend two tools want is a
  SUBJECT: the import audit fails the cross-import with the promotion steps in
  the message. A file under `tools/` that no index claims fails loudly.
- `src/tools/*` — no tool names another. No `Tools.byId('grid')`, no
  `t.id === 'grid'`. Ask the registry a question with no id in it; a lens
  reaches the tools, the tools never reach back.
- A tool declares nothing about what it IS. Its hooks are the declaration,
  and everything dispatches on them via `Tools.withHook(name, armed)`. There
  was a `kind` field; it could only repeat what the hooks said, and one label
  per tool made roles exclusive for no reason. Roles compose — grid decorates
  other tools' numbers *and* produces findings.
- The layers hold in one direction only: `core/` never mentions `WebPanel.`,
  `Render.`, `Controller.` or `Settings.`; `ui/` never mentions `Controller.`,
  `Sweep.` or `Report.`; and nothing outside `tools/` calls `defineTool()`.
  All three were true by habit before the audit checked them, which is the
  state a boundary is in right before it stops being true.
- Every name in `HOOKS` must be consumed by some file. A hook nothing calls
  is a contract nobody honours: a tool could implement it, pass the audit,
  and never run.

## The panel is the only control surface
One install link, and everything after it is handled by the update chain — so
anything a user can change has to be reachable from the panel. A tool that
needs a rebuild to configure has moved a setup step back onto them.

`options()` is that hook: `[{ key, label, values, def, suffix }]`, one row each
under ⚙, read back with `Tools.setting(this, 'key')`. Three things it must keep
doing, each of which was a real way to get it wrong:

- **Defaults resolve once, at boot** (`Controller.loadSettings`), so
  `Tools.setting` stays a lookup. Grid asks per number on pages with thousands.
- **A saved value only survives if the tool still offers it**, and a live value
  the tool does not list is carried into the picker as its own choice. Falling
  back to choice 0 leaves the picker showing one thing while the rule uses
  another — a control lying about what it controls.
- **Changing a setting clears `State.sweep`.** Those findings were judged under
  the old value, and a stale audit is the same lie here as after the page moves.

Nothing may state a setting's value where it will not be re-read: grid's title
said "2px" and contrast's said "(AA)", and both would have gone on saying it
after the user chose otherwise. Put the live value in the message, not the
label.

`audit.js` fails a tool with no `icon` or `title` — the panel paints both
straight into the bar, and a button reading `undefined` is not a control.

Options come in three kinds — `values:` for a picker, `type: 'number'` with
`min`/`max`/`step`, `type: 'toggle'` — so a setting is never forced into a list
it does not fit. A number field accepts `""` and `"e"`; `Settings.fromControl`
returns null for those and the row is redrawn from the value still in force,
because a rule must never be handed NaN.

`startsOn: true` on the tool replaced `CONFIG.DEFAULT_TOOLS`. That list named
tool ids in a core file, which made "a new tool is one new file" not quite
true; now nothing central knows the name of anything.

## Two doors into one room
Settings are reachable two ways and stored once. ⚙ renders every row grouped by
`affects`; right-clicking a tool button opens `tool:<id>`, which is the same
rows filtered to that owner. Both call `Settings.row(owner, option)` — the
second is a FILTER of the first, never a copy, so they cannot drift.

Both doors run through ONE loop (`Settings.rows(only?)`) and one row builder
(`Settings.row`) — the menu is ⚙ filtered, so grouping, headings and ORDER
cannot differ between them. The owner order is the bar's: each subject is
anchored just ahead of the first tool that `uses:` it, so "WCAG level" sits
above "Grid step" because ◐ sits before ▦ — a rule, where it used to be the
accident of alphabetical folder names.

Why both: "what is the grid step on this project" is a settings-screen
question, asked once. "Take radius off this badge" is asked mid-task, about the
tool you are already using, and making someone open a global list of everyone's
options to answer it is the wrong shape. Neither door is a menu a tool built
for itself — a tool shipped tomorrow appears in both automatically.

The view name carries the id (`tool:measure`) the way `pins` and `findings`
carry theirs: opaque to `ui/`, handed straight back, resolved by
`Controller.toolOf`. No id is written in a core file.

A tool whose settings live on a SUBJECT declares `uses: [Scale]`, and its menu
shows them. "Grid step" is grid's setting to anyone holding it; that `scale`
owns it so the lens and the rule cannot disagree is an internal matter, and
right-clicking ▦ to be told "nothing to configure" was the panel lying about
its most configurable tool. `uses:` is a dependency the tool already has —
grid literally calls `Scale.off()` — and a subject is not a tool, so this is
not one tool naming another. A tool with neither `options` nor `uses` does not
advertise the gesture at all; dupid genuinely has nothing to configure.

`audit.js` counts `key:` against `affects:` as QUOTED LITERALS, so options must
be written out rather than built by a factory or from constants — that check is
what stops an option shipping with no category, and a helper would satisfy it
once for seven.

## Subjects — shared measurement, and the settings that govern it
A subject holds what more than one thing needs to agree about. There are three,
and WHERE each lives says how many consumers it has:

| subject | file | owns |
|---|---|---|
| `scale` | `tools/grid/service.js` | `step`/`max`/`boxes` and the off-grid test |
| `colour` | `subjects/colour.js` | the WCAG `level`, colour resolution, the memoised cache, the 1×1 canvas — contrast judges with it, paint composites with it |
| `geometry` | `subjects/geometry.js` | rectangle maths — measure draws with it, group words its rows with it |

`src/subjects/` is for a subject with TWO consumers. One with a single consumer
lives inside that tool's folder as its `service.js` — a hierarchy is not built
over one child — and moves the day a second consumer appears. Colour made that
move when ⛏ paint shipped: it needed the canvas colour reader and `over()`, and
a second copy of either would have let two tools disagree about one pixel. That is not a
convention anybody has to remember: reaching for another tool's `service.js`
fails the import audit with the promotion steps in the message.

They moved out of grid and contrast because they were never really theirs. A
2px step is a fact about the PROJECT; the ⚠ on a badge and the finding in a
sweep are two things that consult it. Leaving it on one meant the other could
not see it, and giving each a copy would let a badge say a value passes over a
finding saying it fails — plus two colour caches resolving every colour twice
on a page with thousands of nodes.

A subject is **not a component**: no icon in the bar, no arming, no hooks. It
is called by components and calls nothing back — the same one-way rule `core/`
lives under, and `audit.js` checks it. It declares `options()` like a tool does
and `Tools.settingOwners()` collects both, so a subject's settings appear under
⚙ exactly as a tool's do.

`defineSubject` is the registration. Ids share one settings store with tools,
so the audit rejects a subject id that collides with a tool's.

## Four roles, derived — and one category that has to be declared
`ROLES` in `core/registry.js` is the vocabulary: **Select · Inspect · Detect ·
Act**. A tool's roles come from the hooks it implements and are never written
down, because a label can only repeat what the hooks say and then drift — that
is exactly how the old `kind` field died. They are also plural: grid is Inspect
*and* Detect, so anything forcing one label per tool will be wrong about most
of the toolset. `report` belongs to no role; every tool has it, so it
distinguishes nothing.

The bar's bands are the PIPELINE, top to bottom: input side (⬚ ⌖), then the
components (plain read-outs before the dotted ones), then ⌕ ⚙ in a band of
their own, then review-and-take-away. "Feeds ⌕" is the green dot per tool, not
a separator's meaning — one mark per fact. Roles stay plural in the tooltip.
Height-neutral by construction: the fourth separator was paid for by one gap
pixel (7→6px) across the bar's ~17 children, so the bar got slightly shorter.

A **setting** is the one thing that cannot be derived: no hook distinguishes a
detection threshold from a display preference. So every `options()` entry
declares `affects: '<role key>'`, the ⚙ view groups on it, and `audit.js` fails
a tool whose option count and `affects:` count disagree, or that names a role
the registry does not have. Without that check the list silently reverts to one
flat run ordered by filename.

**One tool, one role, unless it genuinely does two things.** Pairing used to
live in measure, which made it a read-out *and* the thing deciding what was
selected — and no second way of selecting could be added without editing the
tool that draws badges. `tools/input/group/` owns grouping and publishes it
through `groups()`; measure asks `Tools.groups()` and measures between whatever
comes back. A lasso or a select-by-query is now one new file that every
consumer picks up, and neither side learns the other's id.

## A rule must show WHERE
`audit.js` fails a tool with `audit`/`auditPage` and no `draw`. contrast and
dupid outlined their findings; grid drew nothing, so setting the step to 4px on
a Tailwind page gave a list of thousands over a blank page and every row had to
be clicked to find out where it was. A finding you cannot locate is half a
finding — and this is the difference between three rules behaving the same way
and two of them happening to.

The mark classes (`.debug-overlay-flag` and the severity modifiers) live in
`ui/styles.js`, not in whichever tool needed them first, because more than one
rule paints them.

## Every tool must be worth arming alone
`audit.js` fails a tool whose only hooks are `annotate`, `report` or a rule.
None of those carry a tool by itself: a lens decorates what OTHER tools print,
report text is not on screen, and findings reach the ⌕ list whether the rule is
armed or not. Measured, not assumed — armed by themselves, grid produced zero
badges and zero ⚠, and dupid changed nothing at all. A tool that is correct,
armed and silent is indistinguishable from a broken one, and a button that does
nothing is worse than no button.

So a tool needs one of `badge`, `compact`, `draw`, `listRows`, `intercept`.
grid gained its own badge (it summarises where measure enumerates, so both
armed is not redundant); dupid gained `draw`, which is also why `.debug-overlay-flag`
moved to `ui/styles.js` — more than one rule paints findings, so those classes
cannot live in whichever tool needed them first.

Enhancing another component stays welcome; it just may not be the whole reason
a component exists.

**Nothing may be created for a consumer that is not there.** A shift-click made
a lime `measure` pin whether or not anything grouped it — numbered, promising a
measurement that could never arrive. `app/interactions.js` asks whether any
armed tool publishes `groups` and makes an ordinary pin if not. A capability
question, never an id, so a lasso shipped tomorrow answers it unchanged.

## The panel must not lie about itself
Six defects a live audit found, each now guarded by a test:

- **The bar paints AND hit-tests above the popover** (later sibling, both
  `z-index: auto`), so an overlap eats clicks meant for rows. `List.place()`
  clamps four candidates into the viewport and takes the first that still
  clears the bar. Do not fix this by restacking — putting the popover on top
  buries the button that closes it.
- **A `WebPanel.flash` is transient, so it cannot be the only sign of state.** The
  ⌕ count expired and the bar then looked idle while the page still wore 200
  outlines per rule, with no control that removed them. `WebPanel.setSwept` and
  ✕-clears-the-audit are one state, driven together.
- **A cap must say so**, and only when it bit — asked per armed drawing rule,
  because the limit is per rule and a rule with no `draw()` caps nothing.
- **Escape closes the top layer, never the session.** It used to fall through to
  `setPower(false)` whenever nothing was pinned. Its only guard is
  `Interactions.typing(e)` — a `!root.contains(e.target)` guard was added too
  and silenced the commonest path of all: clicking a bar button leaves focus on
  that button, inside root, so Escape did nothing after opening the panel with
  the mouse. `typing()` already covers every ⚙ control, which is all that guard
  was for.
- **A count that matters must rest, not flash.** `WebPanel.flash` expires, so the
  bar could not answer "does this page have problems?" without opening the
  panel. The ⌕ button holds the grouped count while a sweep is showing. Two
  bare numbers on one bar was the original complaint and the fix for that was
  LABELLING them, not hiding one — the panel header names both quantities and
  the button's own title says which it is.
- **Nothing clamped to a viewport edge may describe an off-screen element.** A
  pin scrolled away parked its badge and number on the page's own header. Off
  screen, they are simply not drawn; the pin list is what reaches them.
- **The root is named, not `aria-hidden`.** It holds 13 tabbable buttons, so
  hiding it was `aria-hidden-focus` (WCAG 4.1.2). Decoration carries
  `aria-hidden` instead. Toggles carry `aria-pressed`, and there is a
  `:focus-visible` rule — there was none at all.
- **Never `inert` the root.** v3.8.48 did, to drop the overlay out of the tab
  order when powered off, and it took the ⏻ button and the ⋮⋮ grip with it —
  the panel could not be switched back on by mouse at all, only by the hotkey.
  It was redundant too: `.whenOn` and the popover are already `display: none`
  when off, which removes them from the tab order by itself. **jsdom sets the
  attribute without implementing its semantics**, so no test here can catch
  this by behaviour — the suite asserts the attribute is absent, and that
  exactly one button (⏻) is reachable when off.

Row indices are the recurring hazard: `rows(view)` is what the panel renders,
so **every callback must resolve against `rows(view)`**, never a narrower list.
A view title added at index 0 is all it takes to make `✕` delete the wrong pin.

## The one hook that writes
`intercept({ type, ev, el })` is offered to armed tools before a click becomes
a pin — `app/interactions.js` is where input enters, so it is the only place
that can hand it on, and it does so by hook with no tool named. Return true and
the click was yours; the pin does not also happen, because the overlay doing
two things for one click is its own bug.

Claim narrowly. `pick.js` takes only Ctrl/⌘+clicks; a tool that swallows
every click has taken the overlay away from everything else. Meta as well as
Ctrl, because Ctrl+click is the context menu on macOS.

## Never ask a window who it is
`localStorage` is per origin and this runs on every site, so everything the
user chose was chosen again on the next domain. `Store` (in `core/state.js`) is
the only way to persist anything; it picks its backend in order —
`chrome.storage.local` (the extension's per-install store; async-only, so boot
defers on that ONE backend via `Store.init()`), then `localStorage` (dev page,
tests) — and adopts existing per-origin values on first use of the better one,
so an upgrade never resets somebody. Do not call `localStorage` directly again,
and keep the non-ext paths synchronous: the suite, map.js and compare.js all
read the DOM in the same breath as eval. `GM_*` was the first backend of the
three and went with the userscript gate.

**`chrome.storage` exists only if the manifest asks for `storage`.** Until
v3.8.202 it did not ask. Chrome then simply omits the API, so every install
quietly used the fallback: the PAGE's `localStorage`, which is per site again,
readable by the site, and erased by a logout's `clear()`. The suite missed it
because its mock handed out `chrome.storage` whatever the manifest said. The
mock now reads the shipped manifest, so a mock cannot grant what Chrome would
not. Hold every future API mock to the same rule.

That gate ran in the manager's sandbox, where `window` was a wrapper around the
page's. Two consequences outlived it, both handled in `banner.js`, both silent
if reintroduced — kept because what they prevent is total, and cheap to keep:

- **Never compare window identities.** `window.top !== window.self` can be true
  in the *top* frame wherever `window` is a wrapper — the overlay would vanish everywhere and
  report nothing. The frame check reads `window.frameElement`, which is null at
  top level in every context, and `@noframes` handles cross-origin frames.
- **Ask the document, not a flag.** A soft-navigation re-injection can arrive
  in a fresh sandbox with the same page, so the single-instance guard looks for
  an existing `#__debug-overlay-root` before it trusts `window.__DEBUG_OVERLAY__`.

Anything else that assumed page context is now suspect. `unsafeWindow` reaches
the real page window if something ever genuinely needs it — nothing does yet.

## The version has to be visible
A bundle cannot read the manifest that ships it, so `src/core/config.js` carries
a `__VERSION__` placeholder that `build.js` substitutes into the bundle, and the
panel shows it in the ⏻ tooltip. The build **fails** if the placeholder is
missing. Do not hand-write a version into `src/` — that is a second copy, and it
will drift from `release.json`. This exists because a stale install and a current one
otherwise look identical, which is the same failure as a dead `@updateURL`
seen from the other end.

**The namespace defends the CLASS axis; declaring the property defends the
TAG axis — and that includes what an icon is MADE of.** `ui/styles.js` says
this already for inherited properties on the root, and the svg rule was the
gap: our glyphs are line drawings whose `fill="none" stroke="currentColor"`
are PRESENTATION ATTRIBUTES, which any CSS declaration outranks. A host reset
saying `svg { fill: currentColor }` floods every icon into a small solid blob
and `stroke: none` erases them; `visibility` on the root does not help,
because it is inherited and a rule on the tag beats inheritance. The buttons
keep their shape and colour throughout, so the bar looks intact and says
nothing — the worst shape a failure can take on a tool people read values
off, and invisible to every test that only checks our own markup. The svg
rule re-asserts `fill`, `stroke`, `visibility` and `opacity`; a child with
its own fill attribute still wins, so deliberately solid marks are untouched.

## Things a rule got wrong, and must not again
- **Read `opacity`.** `color:#000; opacity:.1` was reported 21:1 PASS while the
  identical `rgba(0,0,0,.1)` was reported 1.25:1 FAIL. The sweep's gate only
  skips the exact string `'0'`, so anything fainter still arrives here.
- **A first-truthy chain is not a check of both axes.** `rowGap || columnGap`
  meant an off-grid column gap beside an on-grid row gap was invisible.
- **`Math.round` breaks ties toward +Infinity**, so `+2.5` and `-2.5` got
  opposite grid verdicts. `U.px` rounds half away from zero.
- **One judgement, asked in one place.** `Scale.judges(n)` is off-grid AND
  within the ceiling; the badge and the sweep both call it. When the ceiling
  lived only in the rule, a resolved `margin:auto` got a ⚠ and no finding.
- **Two settings must not silently cancel.** The 96px spacing ceiling applied
  to width and height too, so arming "Judge width & height" produced nothing.
- **Only `affects: 'detect'` invalidates a sweep.** Throwing away the most
  expensive thing the tool does because a copy preference changed is not caution.
- **A doubt and a measurement must not contradict each other.** ⛏ paint's
  doubts are raised while the fold runs, before anything has verified them, so
  each one ended with its own hedge — "the colour above may not be the one on
  screen". A sample SETTLES that, and the hedge stayed anyway: one report said
  "they agree — the walk accounted for everything that paints here (ΔRGB 0)"
  four lines above a note saying the colour may be wrong. A doubt states the
  FACT it knows (the fold leaves this layer out); whether that mattered is the
  sample's to say, so the section header is built from the same judgement the
  Δ lines are. Demoted when they agree, raised to "the likely cause" when they
  do not — and never deleted, because the thing is still there and a different
  pixel may yet make it bite.

## A pin's number is derived, never counted
`Controller.nextPinId()` returns the **smallest number not currently in use**.
There is no counter — `State.pinSeq` is gone, and with it anything that could
drift from what is actually pinned.

Two rules pull against each other and both matter. A live pin keeps its number:
renumbering #3 to #2 because #1 was removed breaks the screenshot taken a
second earlier, on a tool whose whole point is reading values off one. But the
set has to stay dense, or four pins read `#1 #2 #6 #9` — numbers with no
relation to what is on screen.

Deriving satisfies both: nothing renumbers, and the gap a removal leaves is
exactly what the next pin fills. Resetting a counter at zero was the first fix
and it only covered the trivial case — unpin and re-pin with anything else
still pinned and it kept climbing.

## The list renders by index, so the index must stay true
`List.set` binds each row to its position and hands that position back. The
renderer prunes pins whose element left the page, and doing that without
telling the list left every later row resolving one position too far — ✕ on
`#3` deleted `#2`. `ui/` may not call `app/`, so the renderer announces
(`Render.onPinsPruned`) and `boot.js` decides who listens. Any future path that
mutates `State.pins` outside the controller owes the same announcement.

Escape belongs to whatever has focus: guarded by `Interactions.typing(e)` AND
`root.contains(e.target)`, because the ⚙ controls are inputs inside the
overlay's own root and abandoning an edit used to clear every pin.

## An update must not take anything away
- A saved armed set answers for the tools that existed when it was written.
  `CONFIG.SEEN_KEY` records which ids this install has met, so a capability
  shipped later gets its `startsOn` say while one the user switched off stays
  off. Without it a new tool arrived invisible.
- An owner that changes the id its settings are stored under declares `was:`.
- Settings whose owner this build cannot name are carried untouched
  (`Settings.carried`) rather than pruned on the next unrelated write — or no
  later version could migrate what an earlier one saved.

## A rule has three answers, not two
Pass, fail, and **`verdict: 'review'`** — I tried and could not tell. The third
is not a nicety: silence was the first fix and it turned out to be its own
lie. Scraping numbers out of `oklch(0.985 0 0)` read near-white as near-black
and shipped `1.00:1 FAIL`; going quiet instead stopped the wrong answer but
folded every unmeasurable element in with the passes, so a page of
gradient-backed text audited clean.

Distinguish *not applicable* from *not known*. An element with no text has no
contrast to have — that is silence, correctly. A colour space we cannot read,
a gradient behind the text, a missing canvas: those are reviews, and each
carries a reason the reader can act on. Get this wrong in the other direction
and every container on the page becomes a review row.

Reviews group by reason and sort below anything measured, so two hundred
elements over one gradient are one line, under the things you can act on.

So contrast resolves a colour by painting one pixel of it on a 1×1 canvas and
reading the bytes back — the browser knows every colour space, this file does
not have to. `_colour()` returns null for anything still unreadable, `_bg()`
returns null rather than falling through to its white default when it meets
one, and `_measure()` treats either as "say nothing". Results are memoised by
string: a page has tens of colours and thousands of nodes.

That is also why the colour helpers live in the tool and not in `core/utils.js`
— reading a colour honestly needs the DOM, and utils may not have it. Each of
them only ever had one caller.

## A sweep must say what it did NOT check

The strongest claim this tool makes is the negative one. "5 rules · 4 000
elements" reads as the whole page; it is the whole page MINUS everything
gated out before a rule saw it, MINUS every subtree behind a boundary the
pass cannot cross. Without the second half a reader cannot tell a clean page
from a page most of which was never looked at, and the second is commoner.

So the result carries `skipped` (by reason), `shadow` and `frames`, and
`Sweep.unchecked()` turns them into one clause that both the copied report
and the panel's empty state print. Three rules it must keep:

- **Silent when there is nothing to say.** A scope note that always prints is
  furniture, and furniture stops being read — on exactly the pages where it
  matters.
- **`opacity:0` is counted under its own name**, not folded in with
  `display:none`. It is usually a transition mid-flight, and a large number
  there means "sweep again once it settles".
- **"at least N shadow roots"**, never a total. A CLOSED root cannot be
  counted at all, and stating a floor is what keeps this a scope rather than
  a claim.

Writing the count is what exposed the gate's hole. `getComputedStyle` on a
DESCENDANT of `display:none` returns that descendant's own display —
`inline` for a span — not `none`, so a closed menu skipped one div and then
audited everything inside it: contrast measuring text nobody can see, and
producing findings that were real-looking and unreachable. `opacity:0` is not
inherited either. The list is in document order, so one marker gates the
whole subtree — one `contains()` per element, and only while a subtree is
actually being skipped. `visibility:hidden` IS inherited and was always
caught.

## The sweep
`app/sweep.js` runs every active `rule` over every visible element in one
read-only pass. It stays tool-agnostic: it gates on `display`/`visibility`/
`opacity`, reads `getComputedStyle` once per element and hands that same
object to the rules, and asks nothing else about them.

Two things carry the cost. `U.info`'s `r` is a getter, so a rule that only
reads colours never triggers a layout read — over a page that is thousands of
them. And `Sweep.group` collapses findings by `key` before anyone sees them:
15 000 elements can yield 5 000 raw findings that are *one* problem repeated,
and a list nobody can read is a list nobody uses. Measured: 5 000 → 1 line.

**The expensive thing is reading PROPERTIES, not calling
`getComputedStyle`.** This file used to say the call was ~77% of the pass;
a CPU profile of a real 5 000-element sweep in Chrome at 4× throttle put
`getComputedStyle` at **4.9%** of self time. The call hands back a live
object cheaply — every property read off it is what forces a style
resolution, and roughly half the pass is rule code doing exactly that:

    14.1%  fourPlain   (8 reads per element: padding + margin, ×4 sides)
     8.5%  measure     (contrast)
     7.0%  bg          (contrast)
     5.1%  opacityOf
     5.1%  ownText
     4.9%  getComputedStyle

The old note sent people to the wrong place — avoid adding calls (cheap),
while freely adding reads (not). Count the reads. And note `fourPlain` runs
for every element on every sweep because grid's rule does, armed or not.

There is no single hot spot: at 14% of the pass, deleting `fourPlain`
outright would cap the whole sweep's speedup at 1.16×. Optimise the shape,
not one function.

## The stylesheet (test.js enforces this)
A CSS parser raises nothing when it gives up. It drops the broken rule and
every rule after it **in that sheet**, silently. Everything used to be
concatenated into one sheet, so an unclosed `(` in grid cost grid *and*
contrast their styling entirely — that shipped once. Measured again while
splitting them: one broken paren in grid took contrast's 8 rules with it.

`ui/dom.js` now emits one `<style data-tool="…">` per tool plus one for the
core, so the blast radius is the author's own file. `test.js` checks every
sheet separately — braces and parens balance, and the parsed rule count
matching what was written — and names the tool that broke. Keep those checks,
and keep the sheets separate.

## The updater is never replaced, and the reader ships before the data

Two rules, each bought with a real outage.

**Nothing replaces the update page's own script.** `build.js` emits
`updater/<content-hash>.js` and substitutes that name into `update.html`, so
every release writes a NEW file and rewrites the page to point at it. This
is not tidiness: replacing a file called `update.js` is refused outright by
Chrome's File System Access layer on real machines, and every route the API
offers is destructive while refusing — `createWritable()` truncates the
target as it opens, `move()` takes the destination AND the source. Three
copies of the updater were destroyed proving that, and the apparatus built to
survive it (rehearse, stage, rename, remember the refusal, re-stage what the
refusal ate) came to four hundred lines that all evaporated once the file
stopped being replaced. Writing a NEW file was never once refused.

The hash, not the version: a version-named updater changes every release and
leaves the old one behind every release. A content hash changes when the FILE
changes, so a stray appears about one release in twelve, and `updater/` is
where those wait to be deleted. Nothing is ever deleted for the user — a run
NAMES what is no longer used and stops there.

**`files.json` is read by the updater ALREADY INSTALLED**, never by the one
shipping beside it. So a format change and its first use must be two
releases apart: ship the reader, use it next time. Doing both at once
deadlocked every install — the list was refused, the run stopped before its
first fetch, and the relaxed validator sat inside the file that had just been
refused. `test.js` enforces this: every name in `files.json` must satisfy the
validator of the OLDEST install still supported, and that expression may only
be loosened one release after the loosening ships unused. The floor is a
cliff, and it is deliberate — an install below it can only be reinstalled from
the ZIP, and no new release can soften the message it prints, because that
message comes from code already on its disk.

**A refused write names its file** ("failed: writing content.js — Aborted due
to security policy"). A managed Chrome refused the FIRST write. That means
every write is blocked, so the install is updated from the ZIP. That is a
different problem from a scanner disliking one file, and it used to have to
be inferred from which "wrote" lines were missing.

`update.html` is written AFTER the updater it names. A page naming a script
that is not there is a dead update screen with no way to repair itself.

## Performance budgets (test.js guards the mechanisms, not the numbers)

There were none, and an interaction-performance audit found four mechanisms
living behind that absence. The budgets are the method layer's, written down
here so a later change can be judged rather than argued about:

- **No Long Task > 50ms** during a sweep or any continuous gesture.
- **INP < 200ms** for arming, pinning and the grip drag, at 4× CPU throttle.
- **Zero forced reflows per mark per frame** — a layout read placed after a
  style write is the defect, whatever it costs on the machine you have.
- **The mark layer is not rebuilt per frame**, and nothing is re-derived per
  frame that changes per session.

The four that were there, each now guarded:

- **A layout read inside `pointermove`.** `applyPos()` read
  `getBoundingClientRect()` then wrote `left`/`top`, per event. A forced
  layout costs what the PAGE costs, not what the panel costs, so dragging the
  bar over a heavy page paid for that page's layout at pointer frequency.
  Measured once at `pointerdown`, coalesced into one rAF, moved with the
  standalone `translate` property — `transform` is already `tuck()`'s.
- **The findings layer rebuilt every frame**, each mark doing read rect →
  append box → append tip → read `offsetWidth`. That is a forced layout per
  mark, up to `MARK_LIMIT` per armed drawing tool, on every `mousemove` and
  `scroll`. `marks()` only reads and merges now; `paintMarks()` only writes,
  then measures every tip in one batch. `Place.smart` takes an `opts.size` so
  a batched caller never makes it read again.
- **The sweep never yielded.** One pass, one `getComputedStyle` per element,
  no chunking — seconds of fully blocked input on the large pages this tool
  exists for. It slices on `CONFIG.SWEEP_SLICE`, yielding through
  `setTimeout` and not rAF, because the point is to let INPUT through and a
  frame callback runs before the click you are trying to land.
  `Sweep.run()` therefore returns the result **or a promise of it** — pages
  that fit one slice stay synchronous, and there is exactly one caller, which
  branches on `.then`. A second caller must await unconditionally.
  Yielding also removed the mutex that blocking provided, so
  `Controller._sweeping` exists now.
- **The perf tool re-derived its watch set 60×/second** to discover that a
  set which changes on pin/unpin had not changed. Compared in place, with
  `CONFIG.PERF.RESYNC` as the backstop — an element can leave the page
  without the list changing, and re-deriving is what disconnects its observer.

## Versioning
`build.js` bumps the version automatically, writing it to `release.json`, the
extension manifest and `abc-labs/labs.json` in the same step — and that step
runs LAST, so a build that fails its parse check never moves a version. An
updater only moves on a HIGHER version, so never hand-edit it down, and never
commit `dist/` without running the build.

**A version is SPENT once installed, not once built.** A number that was named
in a closing message but never actually installed can be reused: rebuild at the
same number. Once a build is on somebody's disk that number is gone, because an
updater only fetches on a higher one and re-using it means the fix reaches
nobody — silently, which is the whole reason `ship` and `shipped` exist.

**Going DOWN is not an update.** Chrome and the updater both refuse a lower
version, so a renumbering downward is not a release at all: it means removing
the install and loading it fresh, and every `chrome.storage` value goes with it.
If it ever has to happen, say so in the closing message in words — nothing in
the number can carry it.

**The number says nothing about the SERVER or the page.** Whether a host page
needs a hard reload, whether a tab must be refreshed for a content script to be
replaced — those are facts about somewhere else, and no digit can hold them.
The closing message says them, every time, in words.

**One version is one FILE.** Every entry in the shipped ZIP is stamped with the
zip epoch rather than the clock, so rebuilding the same source gives the same
bytes and the same SHA-256 (`build.js`'s `zipStore`, guarded in `test.js`).
Stamping real mtimes makes each rebuild a file Windows has never seen, and a
hash that is unique every time can never earn a reputation with Defender: it
stays "unknown", and the prompt offering to submit it as a sample reads as
"unsafe" to whoever is looking at it. This package has already been through that
once for a different reason.

`dist/script/` and `dist/debug-overlay.*` are the WITHDRAWN userscript, frozen
at v3.8.174 and never rebuilt. **Never delete them.** An install polls its own
update URL and that poll is the only channel that reaches it; deleting the
files strands every one of them silently, which is the dead-`@updateURL`
failure committed on purpose. Frozen, they answer with the build that tells
its user to move to the extension. `test.js` asserts all four still exist.

## The design system (audit.js and test.js enforce the guards)

There wasn't one, and the audit that found that counted the cost: 47 colour
literals in `ui/styles.js` alone, 23 distinct dark neutrals across the four
surfaces, eleven radius values. Two greys — `#3a3a40` and `#3a3a41` — differed
by one digit and did the same job. Nobody chose any of it; each call site
invented its own value because nothing named the alternatives.

**Colour and radius are tokens now, and literals are a test failure.** The
tokens live in two places, deliberately:

- `ui/styles.js` declares them on `#__debug-overlay-root` — never `:root`. A
  host page's custom properties must not reach in and ours must not leak out,
  the same reason every class carries the namespace.
- `browser-extension-source/shared.css` declares the same names for the three
  extension pages, and `build.js` INLINES it into each page's `<style>`. It is
  not a shipped file on purpose: another file in the package means another
  entry in `files.json`, in the installer's embed, and in the updater's write
  list — real machinery for one stylesheet.

| token | means |
|---|---|
| `--debug-overlay-accent` | armed · success · primary |
| `--debug-overlay-warn` | asks for a decision |
| `--debug-overlay-danger` | destructive · failure |
| `--debug-overlay-info` | focus · in progress |
| `--debug-overlay-ink` / `-ink-dim` / `-muted` | text, three weights |
| `--debug-overlay-ground` / `-surface` / `-raised` / `-raised-hi` / `-line` | the four-step neutral ramp |
| `--debug-overlay-r-chip / -r-inner / -r-control / -r-card` | the radius ladder; `999px` pill and `50%` circle stay literal |

**Two kinds of colour, and only one of them is a token.** A THEME value says
how the product feels — recolour it and everything follows. An IDENTITY value
says *which thing this is*: a pin's kind, a badge field, a severity. Those must
NOT move when the theme moves, so they stay literals and live in the test's
allow-list, where each one carries a reason. Adding to that list is a decision;
leaving a literal at a call site is a failure.

**The guards are cheap because the sheets are already parsed** for brace
balance and for the namespace — this is one more regex over text being read
anyway, which is what makes a rule outlive its author. Both were verified by
reintroducing real drift: a stray `#7c7c88` and an off-ladder `9px` each fail
by name.

**Three shapes must be three LADDER steps apart.** The bar's first attempt at
one-shape-per-role used `11px` for inputs and `9px` for actions — which the
design-system audit then flagged as one value wearing two names. It was right:
at 34px those are the same picture, and the distinction existed only in the
source.


## The instrument declaration — for UX audit skills

This block is a **project value**, in the sense the ABC skill family means it:
the skills carry the METHOD ("Mode D: audit the rendered arrangement";
"Measure, don't vibe"), and each project's CLAUDE.md names the instrument
that method should use here. The skills already read CLAUDE.md in their
grounding step, so nothing in them has to know this tool exists — which is
what keeps them universal. **Copy this section verbatim into any project you
audit with those skills.**

**Instrument:** Debug Overlay — install from
`github.com/ABC-LEGACY-LLC/debug-overlay` (the browser extension; the
README's Install section). It runs on any page, reads the RENDERED result, and is
the answer whenever an audit needs a number off a live surface rather than
an inference from source.

**What it can answer, by audit:**

| the skill asks for | arm | it reports |
|---|---|---|
| geometry, gaps, enclosure (composition-layout, Mode D) | hover, or 📌 pin + Shift+click two elements | exact box, padding/margin, and the measured distance BETWEEN two elements |
| off-token spacing (compliance-design-system) | ▦ grid | every value off the project's step, with the step configurable under ⚙ |
| contrast (compliance-design-system) | ◐ contrast | computed ratio and pass/fail at the chosen WCAG level, read off painted pixels — so gradients and `opacity` are handled, and unreadable cases return `review` rather than a wrong number |
| name, role, keyboard reach (psychology C2, any a11y pass) | ⌨ a11y | the accessible name and where it came from, the role, and whether Tab reaches it — computed off the rendered page; `review` where the name cannot be determined from here |
| which element produced a colour on screen (composition-layout, compliance-design-system) | ⛏ paint | the paint stack at one pixel: per layer, painted / `transparent` / `box only — not painted here` / clipped away, with its colour and rect; the elements whose box holds the pixel that the hit test SKIPPED, with the corner or `pointer-events` that did it; pseudo-elements with their geometry and `backdrop-filter`; and — when asked, one capture per ⧉ — the real screen pixel beside the computed one with ΔRGB |
| duplicate accessible ids (any) | # dupid | every duplicate id, marked in place |
| freezes, jank, per-component cost (performance-interaction) | ⚡ perf | freeze log with tier and blame, plus `mut/s`, `resp`, `shift` for a pinned subtree, and page-load timings |

**Getting the evidence out:** ⌕ audits the whole page and marks every finding
where it is; ⧉ copies a structured text report of everything on screen. Paste
that report into the audit — it is the `[ui]` evidence Mode D asks for, and
it carries the numbers in a form a finding can quote.

**Honesty properties worth relying on** (they are enforced by that project's
own suite, not promised): a rule returns pass, fail, or `review` — never a
guess; findings are grouped, so 5 000 occurrences of one problem read as one
line; and every rule that reports also DRAWS, so a finding can always be
located on the page rather than only listed.

**What it does NOT replace:** hidden-state geometry. Empty zones, mid-drag
states and overflow cases exist only in the code, so the instrument joins the
source read (`[code+ui]`) and never substitutes for it — the layout skill's
own rule.

## The third door — an AI session over the worker's socket

The bar is one face of the controller, the side panel a second (`app/bridge.js`),
and `app/remote.js` is a third: an AI on the far end of a socket. The rule the
bridge lives by holds here harder, because nobody is watching the screen —
**every command lands on the slots boot wired for the bar, or on the
controller calls those slots make.** `arm` is `WebPanel.onTool`; `set` finds
its row in `Controller.rows('settings')` and calls `changeRow` on that index,
the same row-index law every callback obeys; `report` is `Report.build()`,
which is `copy()` without the clipboard. A command that reimplements what a
button does is the A1 defect wearing a new name.

**`page` is how an author who cannot see the page reads it** (`app/page-model.js`):
the page's own ground and type, its parts (landmarks, headings, tables, forms,
anything with a role), each with an address from `U.selectorOf`, and its
repeated components with a selector a `match: "all"` rule can use. Its output
leaves the browser for a model, so a part's text is its OWN text (direct text
nodes, never a descendant's), and fields and contenteditable regions are never
read. The first version reused `U.labelOf` and reported a textarea's contents
inside `main`'s label; the test that caught it now covers a password, a
textarea and an editable region.

**Pins are how a person says "this"** to a model that cannot see their
pointer, so `page` lists them first (`pinned`), each described like a part,
with `like` naming the repeated component it is one of. This happens only
while the overlay is ON: with it off, no pin is on screen, so none is
offered, and a note says so.

**What a person typed is not a name.** `U.labelOf` names pins everywhere: the
panel's rows, the door's pin list, and the perf tool's blame in the report.
It used to read a container's whole text, so a pinned card holding an
editable region carried the typed text out through all three. It now
leaves fields and editable regions out and reads a container around them.
Only a container that holds one is walked, so an ordinary hover still costs
one `innerText`.

**Gestures, not tool names.** `click`, `drag` and `point` dispatch the
pointer events a hand would, on the page, and whatever runtime is armed
answers — a box for the lasso, a probe for paint. The file names no tool, so
a tool shipped tomorrow is driven the day it lands; the AI learns ids from
`state` the way a person learns them from the bar.

**Why the browser dials out, and why one of each.** Claude Code may run on a
machine the browser can reach but which cannot reach the browser back (the
SSH / VSCode-remote arrangement), so the extension's worker connects to the
MCP server, never the reverse — and only when the person presses Connect in
the side panel with a token typed by hand. The server (`mcp/`, zero
dependencies, Node 22) holds ONE token, binds to `127.0.0.1`, and accepts
ONE browser; a second Claude Code session is a second process on a second
port. There is no relay with a routing table, so there is nothing for one
session to leak into another through. The AI gets the overlay's API and
nothing else: no screenshots, no DOM, no other tabs.

**Memory, not storage.** The worker keeps its session in memory, so the
session dies with the worker. The side panel remembers the address, the
token and the wish to be connected, and re-asks when it finds the worker has
forgotten — the reason the panel stays open during a session. The server's
application-level pings every 20 s keep the worker alive (Chrome 116+ resets
the idle clock on socket traffic). `chrome.storage.session` would be the
right home. The `storage` permission it needs is granted now, because Store
needed it, but the worker's session has NOT been moved onto it yet.

**The worker half is a real file** (`browser-extension-source/remote/
sw-remote.js`), appended by `build.js` to BOTH `sw.js` variants. It needs no
permission the store build lacks: a WebSocket is not a host permission.

**The page says who is driving it.** An overlay moved from outside with
nothing on screen admitting it is the panel lying about itself, in the most
literal case this project has met — so a chip appears on the bar while a
session is connected, and only then. It NAMES the running command rather
than only pulsing: "it is doing something" is not the question anybody has.
The name rests for `CONFIG.AI.HOLD` afterwards, because most commands take a
millisecond and a chip blinking through eleven of them tells nobody about
any of them. `app/remote.js` owns both facts and `WebPanel.setDriver` is the
single announcement, so the bar and the side panel's log cannot disagree.
It is NOT `.whenOn`: an AI connected while the overlay is off is exactly
when someone needs to be told, and it can switch the overlay on itself.

**Absence is the only honest signal for a session that ended.** A worker
Chrome has suspended cannot send a farewell, so the worker re-asserts every
`BEAT` ms (a literal there — it is not a module and cannot read CONFIG) and
the page forgets the driver after `CONFIG.AI.STALE` without one. Change
either and change the other; three beats inside the window is the margin.
The heartbeat is also the door probe: delivery is the fact, the page answers
it so delivery is provable, and asking separately meant a page caught
mid-reload was recorded as doorless for the rest of the session.

**A retry loop is never silent.** A refused WebSocket is logged by the
BROWSER's network stack, not thrown — no handler catches it, none suppresses
it, and on MV3 every one lands on the chrome://extensions Errors page
permanently. So the worker knocks `TRIES` times and then STOPS, saying which
address is empty; a session that was live and then dropped gets a fresh
budget. This is the side panel's port defect a second time ("a real install
collected a page of them in a morning"), and the shape of the fix is the
same: the normal retry path must not look like a fault. A worker that gave
up says `why`, and the side panel only re-asks when `why` is EMPTY — which
means the worker restarted, not that it decided.

`test.js` drives the door in jsdom through a fake `chrome.runtime.onMessage`,
and drives the MCP server end to end — a real child process on a real port,
Node's own WebSocket client standing in for the extension — asserting the
gate: wrong token refused and told so, second browser refused, a command with
no browser answered with what to type where, never a hang.

## The bar and the side panel are not two copies

Five of the side panel's eight sections mirror the bar — every tool, ⌕ ⧉ ✕,
the badge control, the three lists. The default hides the bar when a side
panel connects, which is why that was invisible for so long; turn the bar
back on (people do — it is what appears in a SCREENSHOT) and the duplication
is the whole picture.

So `WebPanel.setDocked(v)`, called by `app/bridge.js` on connect and
disconnect. Docked, the bar drops every control the panel already carries
and keeps only what the panel CANNOT say: power, who is driving, what the
pointer is on, the live pulse, and the two counts. Undocked it is untouched
— with no side panel the bar is the only control surface there is, and a bar
left docked with nothing beside it can arm nothing at all. One state, two
shapes, chosen automatically; no new setting, and no moment where both
surfaces offer the same button.

**`status()` is the pulse hook** — one short PLAIN-TEXT line, asked of armed
tools on `CONFIG.PULSE_MS` while docked and never otherwise, because a frame
rate changes without anything happening that would schedule a frame. It
belongs to no role, like `report`: it repeats what the tool already does
rather than being something the tool IS. Asked through
`Tools.withHook('status', true)`, so whatever measures continuously next
appears there without this file learning its name.

**The pointer read-out is core, not a tool.** `ui/renderer.js` already knows
the hovered element and derives the line only when that element CHANGES —
it runs every frame, and both `labelOf` and the rect cost real work. The
badge says the same thing better, on the element itself; what it cannot do
is hold still, which is the entire case for spending bar space on it.

## The layer that writes — mods

Everything above READS the page. `src/mods/` WRITES it, which is where this
project is heading: a person keeps their own version of a page they use, in
their own browser, with no access to the site's server. It is held to more
than the rest of the codebase, and each rule here is a test in `A MOD IS DATA`
that was checked by breaking it.

- **A mod is a document.** `{format: 1, id, label, where: {path}, rules:
  [{target, set}]}`, in `mods/doc.js`. Fields the engine does not read are
  refused, not ignored. One bad value refuses the whole mod, because keeping
  nine-tenths of what was previewed is not what the person decided.
- **`mods/grammar.js` is the one place a mod's text is believed.** Every kind
  is an anchored pattern over a closed character set, and none of them admits
  `;` `{` `}` `\` `@` `!` or a nested `(`. So no value can close its
  declaration, reach for `url()` or `var()`, or add `!important` itself. Where
  the browser can be asked (`CSS.supports`), it has the last word. **Adding a
  property to `PROPS` is a decision**: it widens what an AI may do to someone's
  page. `position`, `transform`, `content`, `background-image` and anything that
  takes a URL are out on purpose. Escalate before adding them.
- **The engine owns every selector.** A rule's `target` is an ADDRESS (the
  kind `U.selectorOf` writes): it is looked up, never written into CSS. It
  binds only when it names exactly one page element. `missing` and `ambiguous`
  are shown on the panel and not painted. The bound element is stamped
  (`CONFIG.MODS.ATTR`) and the sheet selects the stamp, with `!important`,
  later mods winning. A rule that says `"match": "all"` MEANS many and binds
  every element its target names, up to `CONFIG.MODS.MAX_MATCH` (past it:
  `too-many`, painted nowhere). An address that merely happens to match
  several stays ambiguous. Rows a live page adds later are stamped by
  `topUp()` without a repaint.
- **Painted whatever power says.** `ModsApp.init()` runs from boot before power
  is restored, so a page someone chose to change looks changed on every visit.
  The bar's MOD chip admits it even with the overlay off: a page that looks
  different because of us must say so.
- **Kept per origin, in this browser only**, through Store, so on
  `chrome.storage`. A stored mod this build refuses is CARRIED, not pruned,
  and shown as a `refused` row, because an update must not take anything
  away.
- **One code path.** `app/mods.js` is the only door: the chip, the Mods list
  (bar and side panel, through `Controller.rows('mods')`) and the AI's `mod_*`
  commands all land on it. `audit.js` holds this: mods imports only core, and
  only app reaches mods.
- **A re-render is not a reload.** One MutationObserver, live while the
  origin has any mod, re-binds at most every `CONFIG.MODS.REBIND_MS`. It is a
  throttle, because a live dashboard would starve a debounce for ever.
- **Mods travel as a package** (`mods/pack.js`, `mods/zip.js`, and
  `app/mods-share.js` for the file I/O): a ZIP holding `mods.json` (`{kind,
  format, origin, exported, by, source, mods}`) and a README. This is the
  format a shared gallery would read too, so a gallery extends `source` with
  its provenance rather than inventing a second format. A package is someone
  else's text: every mod in it meets the grammar again, and one made for
  another site is refused whole. Export needs no permission (a blob link).
  Import needs a click in the document that owns the file picker, so the side
  panel picks its own file and sends the bytes (`modsImport`).

Three rules came from reading 4truck's own mods engine (the owner's private
reference repo). Each was adapted rather than copied, because 4truck restyles
a cooperating host and this restyles pages that do not cooperate. Each is a
test in `A PREVIEW SAYS WHAT IT CHANGED`, checked by breaking it.

- **An edit must see what it edits.** `mods` lists each rule with its `set`
  and `match`. Without them, "a bit bigger" was drafted blind. A preview
  under a kept mod's id then replaced the kept mod with whatever subset the
  model remembered, and for `where: "*"` the loss landed on pages nobody had
  previewed. The prompt and both tool descriptions say to carry `where` and
  every rule.
- **A declaration that changes nothing is named.** The engine reads the
  computed value of each property on the trial's first bound element twice:
  before anything is stamped, and after. A property that did not move is
  `idle`, and it is shown on the Mods row and the chat card and handed to the
  model. A more specific page rule that is also !important, an inline
  !important, or a sheet the page adds after ours all beat a mod, and the
  row used to go on saying "on". Nothing is claimed about an element that is
  transitioning or animating, because the value read right after a change is
  the one it is leaving. jsdom's cascade ignores specificity among !important
  rules, so the suite proves this with the "page already shows that value"
  case. The same comparison catches both.
- **The vocabulary says what each kind looks like** (`describe().kinds`).
  Bare kind names left the model guessing, and every wrong guess cost a
  refused preview and another paid step.

Authoring is an AI's: the side panel's chat (below), or an MCP session that
previews and saves once the person agrees. The person's controls exist from
day one: the chip, the list, a ✕ on every row, all working with no AI
connected. Still to come: a shared gallery (the package format is ready for
it), our own AI service beside the person's key, and applying before first
paint (`document_start`, deferred until the flash can be measured).

## The chat — an AI in the side panel, on the person's own key

"Change this page" in the side panel (`browser-extension-source/side-panel/ai/`)
is a chat whose model reads the page, drafts a mod, previews it, and stops.
**The person keeps or discards it.** The key is Anthropic's or OpenAI's. One
loop (`ai/agent.js`) owns everything the two must not differ in, and each
provider takes one step its own way (`ai/anthropic.js`, `ai/openai.js`).
Each rule here is a test in `THE CHAT DRAFTS, THE PERSON DECIDES` or `THE
SAME CHAT, ON AN OPENAI KEY`, checked by breaking it.

- **The key is the person's, typed by hand, kept in the side panel's own
  `localStorage`.** That is the extension's origin, so no page and no content
  script can read it. It is the same place the AI session's token lives, and
  it is not the content script's `localStorage` that `Store` exists to avoid.
  The provider is read off the key itself (`sk-ant-` is Anthropic's, any other
  `sk-` is OpenAI's), so no second setting can disagree with it. The key is
  sent to that provider's host only, passed explicitly so no profile or
  environment can choose one. It never enters a page, a message to a page, or
  a request body. A conversation cannot cross providers: their histories have
  different shapes, so a new key starts a new conversation.
- **A subscription is not a way in, and that is not ours to change.**
  Anthropic's terms let no third party collect or store a Claude.ai sign-in,
  so a sign-in token is refused at setup with the reason, and so is anything
  that is neither provider's API key (a chat app's session token). A person
  with a subscription and Claude Code already has a door: the MCP session.
- **No permission was added.** Both APIs answer an extension origin over CORS
  (`access-control-allow-origin: *`, preflight included, checked 2026-11-20
  against the exact headers each client sends). If that ever stops, the fix
  is a host permission, and that is the owner's call.
- **The model gets four tools and none of them keeps anything:** `mods`,
  `page`, `mod_preview`, `mod_discard`, all commands of the third door below,
  marked `via: 'chat'`. Keep and Discard are the person's buttons. They go over
  the bridge (`modDecide` → `modDecided`), never through the AI door, so the
  chip never claims them. `ModsApp.decide(id, keep)` acts only if that id is
  still the one on trial. A preview replaced, or taken off by any other door,
  leaves its card with nothing to keep.
- **"This" is a pin.** The model reads the person's pins first (`page`'s
  `pinned`), and the chat shows how many it will read as “this”. It shows
  them only while the overlay is on, because only then is a pin on screen.
- **The history only grows.** A reply that did not finish is dropped whole:
  stopped, refused, cut off at `max_tokens` holding a tool call, or
  unreadable. Its words come off the screen and never go back to the model.
  Rewriting history would invalidate the model's own thinking blocks. A tool
  input is checked before it runs, because eager input streaming means the
  API did not check it.
- **Fallbacks ship on** (`fallbacks: "default"`, beta
  `server-side-fallback-2026-07-01`) for Opus and Sonnet. Haiku has none, and a
  list of fallbacks for it is a 400. A refusal from the whole chain is said
  in words, not retried.
- **OpenAI is a fetch, not an SDK.** The official `openai` package is 393 KB
  minified, as heavy as the Anthropic block, for one endpoint. `ai/openai.js`
  reads the Responses stream itself, and every event name and shape in it
  was checked against the `openai` 7.52.0 types and OpenAI's own guides.
  It runs **stateless** (`store: false`), so nothing is kept on OpenAI's side,
  and OpenAI's rule for that is exact: every output item of every response
  goes back in order, reasoning items included. A function call sent back
  without the reasoning that produced it is refused, so `output` is appended
  whole and never filtered. `max_output_tokens` counts reasoning, so it is
  25 000, the room OpenAI's guide asks for. A call's arguments are a string
  the model wrote; one that does not parse is answered INVALID_JSON and
  never run. A 429 for credit is said, not retried.
- **The page's chip says who is driving.** `Driver` in `app/remote.js` keeps
  one expiry per session (`socket`, `chat`), so a chat turn ending does not
  put out an MCP session's chip. The chat beats only while a turn runs. The
  side panel's MCP box shows the socket's commands, never the chat's.
- **The Anthropic SDK ships as its own block.** `@anthropic-ai/sdk` is pinned EXACTLY,
  to a release at least two weeks old when it was pinned. `build.js` bundles
  it once, minified, at the top of `side-panel.js`, with every bundled
  package's licence read from that package's folder. Its exports sit on one
  global that `ai/sdk.js` alone reads. Plainly bundled it was 1.1 MB and none
  of it tree-shakes; the block is under 400 KB, and the panel's own code stays
  readable. `ai/otel-api.js` stands in for OpenTelemetry's `propagation`. The
  real one drags in Baggage, whose `removeEntry` is the downloader-shape token
  only the updater may carry, and the chat turns tracing off anyway. Upgrading
  the SDK means re-pinning, rebuilding, and re-probing CORS if it sends a
  header it did not send before.

## Escalate to the human instead of guessing
- A change that would require relaxing an audit rule.
- Anything touching the manifest's matches or permissions, or the update URLs.
- Moving a file between `core/`, `ui/` and `app/`, or anything that changes
  when a module's side effects run relative to boot's init sequence.
- **Adding `key` to the manifest** — see below. It costs one reset, and only
  the owner can spend that.

### Two channels, and every change ships to BOTH

`build.js` emits two packages, and they are the same product delivered two
ways — never two codebases:

| | `debug-overlay-extension.zip` | `debug-overlay-store.zip` |
|---|---|---|
| how it installs | extract, Load unpacked | Chrome Web Store |
| how it updates | its own updater, from this repo | the store |
| `host_permissions` | the repo host, for the check | **none** |
| `options_ui` | the update screen | **none** |
| `sw.js` | side panel + fetch door | side panel only |
| also carries | `updater/`, `update.html`, `install.html`, `files.json` | nothing of that |

Both exist on purpose. A store install is one click and updates itself; the
sideload path is what puts a change in a browser TODAY rather than after a
review queue, which is the whole reason not to be store-only. The rule that
keeps them honest: **`content.js` and `side-panel.js` are byte-identical
between them, and `test.js` asserts it.** Only the DECLARATIONS differ, and
each difference is a permission the store build genuinely does not need —
asking a reviewer for read access to a host we would never use invites a no,
and shipping a self-updater into a folder Chrome owns could only fail.

The bundle needed no branch for this and never did: `Updates.capable` reads
`host_permissions` and goes quiet without one, and the side panel hides the
update row rather than offering one that can only fail (THE CLEAN BUILD HAS
NOTHING TO LIE WITH).

**A change is not done when the sideload zip is built.** It is done when the
store zip has been named to the owner too, with its version. Shipping one and
not the other means two people running "the same version" see different
behaviour, and read the difference as a bug.

### Open: the extension id comes from the FOLDER PATH

`dist/browser-extension/manifest.json` carries no `key`, so Chrome derives the
unpacked extension's id from the absolute path of the install folder. And
`chrome.storage.local` is scoped per id. So **moving or renaming the install
folder silently empties the store**: every armed tool, every ⚙ setting, the
panel position, all of it — with no error and nothing on screen admitting it.
That is exactly the reset `Store` exists to prevent, arriving by a door it does
not watch.

A `key` in the manifest fixes it permanently — the id then comes from the key
and the folder can move freely. The catch, and the reason this is the owner's
call rather than a task:

1. Adding one CHANGES the id once, from path-derived to key-derived, so the
   current install loses its settings that one time. There is no migration:
   the old id's storage is not reachable from the new one.
2. If this is ever published to the Chrome Web Store, the STORE generates the
   package's key and keeps the private half. The sideload build then has to
   carry *that* public key (Package → View public key) for the two to share an
   id. Generating our own key now and publishing later means paying the reset
   **twice**.

The owner has decided to run BOTH channels, which settles the sequencing: the
key must be the STORE's, so that a sideloaded copy and a store copy compute one
id and share one `chrome.storage`. That key does not exist until the item does,
so the order is fixed:

1. Upload `debug-overlay-store.zip` and create the item. The store generates
   the package's key and keeps the private half.
2. Copy the public half from the dashboard (Package → View public key).
3. Put it in the manifest as `"key"` — in the SIDELOAD build only;
   `build.js` already strips nothing else from the store manifest, and the
   store refuses a package carrying a copy of its own key.
4. Say in the closing message that settings reset once. There is no migration
   across ids, and the person will otherwise read it as a bug.

Generating our own key first would mean paying that reset twice — once now and
again when the store's key replaces it — so it is the one thing not to do.
