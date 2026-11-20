import { Settings } from '../services/settings/index.js';
import { BadgeFace } from '../services/badge/options.js';
import { Sweep } from '../services/findings/index.js';
import { CONFIG } from '../core/config.js';
import { TOOLS, Tools } from '../core/registry.js';
import { State, Store } from '../core/state.js';
import { U } from '../core/utils.js';
import { Menu } from '../ui/menu.js';
import { WebPanel } from '../ui/web-panel.js';
import { Render } from '../ui/renderer.js';
import { ModsApp } from './mods.js';
  /* ======================================================================
    CONTROLLER — the only glue
     ====================================================================== */
  export const Controller = {
    /**
     * The RUNTIME lifecycle — the first hook pair with a tense. Every hook
     * before this was called at a moment (a click, a frame, a sweep); a
     * MONITOR is on duty for a span of time, so something has to say when
     * the span starts and ends. watch() when a tool becomes active (armed
     * AND powered), unwatch() when it stops being either — asked by hook,
     * no tool named, so the next monitor ships without touching this file.
     */
    _running: new Set(),
    /* Announce-and-let-boot-decide, for tool events: syncRuntimes hands each
       runtime an `event` capability that lands here. Today the side panel
       bridge listens; nothing here knows that. */
    onToolEvent: null,
    syncRuntimes() {
      for (const t of Tools.withHook('watch', false)) {
        const should = State.enabled && State.tools.has(t.id);
        const is = Controller._running.has(t);
        /* capabilities ride IN, the way intercept receives redraw: a live
           gauge has to repaint on its own clock, and a tool may not import
           the renderer to ask. `event` is the same door outward — a moment
           worth history (a freeze landing) is handed up as plain data, and
           boot decides who listens; today that is the side panel bridge. */
        if (should && !is) {
          Controller._running.add(t);
          t.watch.call(t, { redraw: Render.schedule,
                            event: (e) => Controller.onToolEvent?.(t.id, e),
                            /* KEEPING is core's, and a tool that selects many
                               at once has no other way to say so: it may not
                               import app/, and togglePin is one element at a
                               time through the input layer. Handed in like
                               redraw, so the capability travels and the id
                               does not. */
                            pin: Controller.pinMany });
        } else if (!should && is) { Controller._running.delete(t); t.unwatch?.call(t); }
      }
    },
    setPower(v) {
      State.enabled = v;
      // the session survives the refresh: per-origin, so debugging one site
      // does not switch the overlay on across the whole browser
      Store.set(`${CONFIG.POWER_KEY}:${location.origin}`, v ? '1' : '0');
      // every overlay goes with the session: Escape is gated on State.enabled,
      // so anything left open when the power goes off can never be closed
      if (!v) Menu.close();
      if (!v) State.hoverEl = null;
      // A selection the page already had would be extended by the first
      // shift-click instead of measured from, so start the session clean.
      if (v) { try { getSelection()?.removeAllRanges(); } catch {} }
      if (!v) State.sweep = null;   // the page moves on; a stale audit lies
      WebPanel.setSwept(!!State.sweep, 0);
      WebPanel.setOn(v);
      Controller.syncRuntimes();
      Render.schedule();
    },
    togglePower() { Controller.setPower(!State.enabled); },

    /**
     * Audit the whole page rather than the elements under the cursor. The
     * result is kept so the report and any findings surface read the same
     * pass — sweeping again per reader would give two different answers on a
     * page that moved in between.
     */
    sweep() {
      /* RE-ENTRY GUARD, and it only became necessary when the pass learned to
         yield: a second press used to be impossible mid-sweep, because
         blocking the thread WAS the mutex. Now two passes can overlap, both
         write State.sweep, and whichever finishes last wins — including a
         stale one started against an older page. */
      if (!State.enabled || Controller._sweeping) return Promise.resolve(null);
      Controller._sweeping = true;
      /* Sweep.run() hands back the result, or a promise of it when the page
         was big enough to need slicing. Both are handled here because this is
         the only caller; anything else must await unconditionally.

         ANSWERS WITH A PROMISE of the result either way — the bar ignores it,
         the remote door waits on it. The synchronous path stays synchronous:
         _swept has already run by the time the promise is handed back, which
         is what the suite, map.js and compare.js rely on. */
      const r = Sweep.run();
      if (r && typeof r.then === 'function') return r.then(Controller._swept, Controller._swept);
      return Promise.resolve(Controller._swept(r));
    },

    /** The half that runs once the pass has actually finished. */
    _swept(result) {
      Controller._sweeping = false;
      // powered off, or the page torn down, while the pass was still running:
      // the answer describes something that is no longer on screen
      if (!State.enabled || !result || !result.findings) return null;
      State.sweep = result;
      // the grouped count, not the raw one: "3" is a page with three problems,
      // "5000" is the same page with one of them on every row. It RESTS on the
      // button rather than flashing, so the bar keeps answering the question.
      WebPanel.setSwept(true, Sweep.group(State.sweep.findings).length);
      WebPanel.toggleList(true, 'findings');
      Render.schedule();   // the marks are new; nothing else would ask for them
      return result;
    },

    /** Rows for whichever view the panel is showing. */
    rows(view) {
      const body = view === 'settings' ? Settings.rows()
        : Controller.toolOf(view) ? Settings.rowsFor(Controller.toolOf(view))
          : view === 'findings' ? Controller.findingRows()
            : view === 'mods' ? ModsApp.rows() : Controller.pinList();
      // Only when there IS a body: List shows its empty state on rows.length
      // === 0, and a title alone would suppress the one sentence that explains
      // why the view is empty.
      if (!body.length) return body;
      /* Which rows DO something when you activate them — the same question
         revealRow answers, asked once, here, because this is the only layer
         that knows what a row means. The panel reads the flag and gives those
         rows a role and the keyboard; a settings row is a label beside a
         control and gets neither. */
      for (const r of body) if (r.pins || r.el) r.activatable = true;
      const t = Controller.viewTitle(view, body);
      return t ? [t, ...body] : body;
    },

    /**
     * One popover shows three unrelated screens with no header, so nothing on
     * screen said what you were looking at — or that opening one destroyed the
     * last. It also labels the two numbers an audit produces: the ⌕ flash
     * counts distinct problems and the report counts occurrences, and neither
     * said which it was.
     */
    /** The tool a `tool:<id>` view names, or null. No id is written here — it
     *  arrives from the button that was clicked. */
    toolOf: (view) => (String(view || '').startsWith('tool:') ? view.slice(5) : null),

    viewTitle(view, body) {
      if (view === 'mods') return ModsApp.title();
      const owned = Controller.toolOf(view);
      if (owned) {
        const t = Tools.byId(owned);
        return t && { title: (t.family ? t.family[0].toUpperCase() + t.family.slice(1) + ' › ' : '')
                        + t.title.split(/[—·]/)[0].trim(),
                      detail: 'its own options — ⚙ has these and everyone else\'s' };
      }
      if (view === 'settings') return { title: 'Settings', detail: 'what each tool checks and shows' };
      if (view === 'pins') {
        const n = State.pins.length;
        /* The header carries pin's own clear-all: the bar's ✕ is the
           page-wide broom (pins AND the audit's marks, one state), so
           dropping the pins while KEEPING an audit on screen had no
           control at all. It rides on the title ROW — same array, same
           index the panel hands back — because a control living outside
           rows(view) is how ✕ deleted the wrong pin once already. */
        return { title: 'Pins',
                 detail: `${n} pinned element${n === 1 ? '' : 's'}` +
                         (Controller._lost
                           ? ` · ${Controller._lost} did not survive the reload` : ''),
                 removable: n > 0, rmTitle: 'Clear all pins — the audit\'s marks stay',
                 pins: State.pins.slice() };
      }
      const s = State.sweep;
      if (!s) return { title: 'Findings', detail: 'no audit has run' };
      const groups = body.filter((r) => !r.heading && !r.title).length;
      return {
        title: 'Findings',
        detail: `${groups} distinct problem${groups === 1 ? '' : 's'} · ` +
                `${s.findings.length} occurrence${s.findings.length === 1 ? '' : 's'}`,
      };
    },

    /**
     * A row changed. Which row depends on the view showing, so this asks for
     * that view's rows — indexing settings by a number that came from the pin
     * list would write the wrong setting entirely.
     */
    /* The `view` parameter on the three row handlers: the in-page list never
       passes it (the popover's own view is the default, as ever), but the
       side panel's rows live in another window and name their view explicitly —
       resolving its index against whatever the POPOVER happens to show would
       be the off-by-a-list bug with extra steps. */
    changeRow(i, raw, view = WebPanel.view()) {
      const row = Controller.rows(view)[i];
      if (!row) return;
      // a tool's own row carries its own handler; a settings row carries the
      // option it was built from
      if (row.onChange) {
        row.onChange(raw);
        Render.schedule();
        Controller.refreshList();
        return;
      }
      if (!row.opt) return;
      const v = Settings.fromControl(row, raw);
      if (v === null) { Controller.refreshList(); return; }   // put the field back
      Settings.apply(row, v);
      /* The last sweep was judged under the OLD setting — but only a setting
         that feeds a rule can have changed a verdict. Discarding the audit
         because somebody switched what Ctrl+click copies threw away the most
         expensive thing the tool does (a styled read of every element on the
         page) for a preference no rule consults. `affects` already says
         which is which. */
      if (row.opt.affects === 'detect') { State.sweep = null; WebPanel.setSwept(false, 0); }
      Render.schedule();
      Controller.refreshList();
    },
    /** One row per distinct problem, worst first. No pin, so nothing to remove. */
    findingRows() {
      const rows = Sweep.group(State.sweep ? State.sweep.findings : []).map((g) => ({
        tag: (g.verdict === 'review' ? 'review' : g.severity) + (g.n > 1 ? ` ×${g.n}` : ''),
        label: g.message,
        // the leaf, not the whole path: a row has to be scannable, and the
        // full ancestor chain is in the copied report where there is room.
        // Asked of partOf: the whole address is checked by lookups, and a row
        // that shows one step should not pay for them on every redraw
        detail: U.partOf(g.el),
        accent: g.verdict === 'review' ? 'review' : g.severity,
        el: g.el,
      }));
      /* A cap nobody is told about reads as "this is everything on the page".
         Only say it when it actually bit: a rule that DRAWS and is armed and
         found more than it can paint. Asking per drawing tool rather than of
         the raw total keeps the message true — the limit is per rule, and a
         rule with no draw() paints nothing to cap. */
      const capped = State.sweep ? Tools.withHook('draw', true)
        .map((t) => (State.sweep.byTool[t.id] || []).length)
        .filter((n) => n > CONFIG.MARK_LIMIT) : [];
      if (capped.length) {
        rows.unshift({
          heading: `${Math.max(...capped)} found by one rule`,
          detail: `the page marks the first ${CONFIG.MARK_LIMIT} findings of each — this list is complete`,
        });
      }
      return rows;
    },
    /**
     * Three different silences, and they must not share a sentence. Nobody has
     * asked yet; nothing could ask, because no rule exists; or every rule ran
     * and had nothing to say. Only the third is good news.
     */
    emptyFor(view) {
      if (Controller.toolOf(view)) return 'This one has nothing to configure.';
      if (view === 'settings') return 'No tool has anything to configure.';
      if (view === 'mods') return ModsApp.empty();
      if (view !== 'findings') {
        /* The standing instruction assumes a keeper is armed. With every
           keeper off, Shift+click cannot pin — a real user armed the grouping
           tool, clicked, and read this promise over a page where nothing
           could ever arrive. A capability question, and the keeper words the
           answer itself — no id, so tomorrow's keeper needs no edit here. */
        /* The loss is counted in the Pins TITLE, and the title only exists
           over a body. So when EVERY pin was lost, the one page that most
           needed the sentence showed "No pins yet" instead, which reads as a
           reset rather than as a loss. */
        const gone = Controller._lost
          ? `${Controller._lost} pin${Controller._lost === 1 ? '' : 's'} did not survive the reload. ` : '';
        const keeper = Tools.withHook('keeps', false)[0];
        if (keeper && !Tools.withHook('keeps', true).length)
          return gone + 'Nothing keeps selections — clicks choose one element at a time. ' +
                 `Arm ${keeper.title.split(/[—·]/)[0].trim()} to keep them as pins.`;
        const how = 'click to inspect, Shift+click to measure.';
        return gone ? `${gone}Nothing is pinned now — ${how}` : `No pins yet — ${how}`;
      }
      const s = State.sweep;
      if (!s) return 'Press ⌕ to audit the page.';
      if (!s.rules) return 'No rules are installed, so nothing was checked.';
      /* The clean result is the one that most needs its scope, and this is
         where it is read — the panel, not the copied report. "No findings
         over 4 000 elements" and "no findings over 4 000 of 5 200, and two
         iframes nobody entered" are different answers to the same question. */
      return `No findings — ${s.rules} rule${s.rules === 1 ? '' : 's'} ` +
             `over ${s.elements} elements.` +
             Sweep.unchecked(s).replace('\n   ', ' ');
    },

    toggleTool(id) {
      if (!Tools.byId(id)) return;
      State.tools.has(id) ? State.tools.delete(id) : State.tools.add(id);
      WebPanel.setTool(id, State.tools.has(id));
      Store.set(CONFIG.TOOLS_KEY, JSON.stringify([...State.tools]));
      Controller.syncRuntimes();
      Render.schedule();
      Controller.refreshList();
    },
    /**
     * Which tools are armed. A saved set wins; failing that, each tool decides
     * for itself with `startsOn`. Ids only ever come from the registry or from
     * something the registry already vouched for, so no core file spells one.
     */
    loadTools() {
      const registered = TOOLS.map((t) => t.id);
      let ids = TOOLS.filter((t) => t.startsOn).map((t) => t.id);
      let seen = null;
      try {
        const s = JSON.parse(Store.get(CONFIG.SEEN_KEY) || 'null');
        if (Array.isArray(s)) seen = s;
      } catch {}
      try {
        const saved = JSON.parse(Store.get(CONFIG.TOOLS_KEY) || 'null');
        if (Array.isArray(saved)) {
          /* A saved set answers for the tools that existed when it was
             written. Treating it as the whole answer meant a capability
             shipped later arrived switched off and unmentioned — under an
             update model whose entire promise is that nothing needs doing.
             So a tool this install has never met gets its own say; one it has
             met keeps whatever the user decided, including "off". */
          const known = seen || registered;   // first run after this shipped: nothing is new
          ids = saved.filter((id) => Tools.byId(id));
          for (const t of TOOLS) if (t.startsOn && !known.includes(t.id)) ids.push(t.id);
        }
      } catch {}
      Store.set(CONFIG.SEEN_KEY, JSON.stringify([...registered].sort()));  // a SET, stored stably
      State.tools = new Set(ids.filter((id) => Tools.byId(id)));
      TOOLS.forEach((t) => WebPanel.setTool(t.id, State.tools.has(t.id)));
      /* The pin COUNT lives with the KEEPER — one home for pin things,
         instead of the on/off at the top of the bar and "1 pinned" four
         bands below it. A capability question, not an id: whichever tool
         keeps selections gets the chip beside it, armed or not (kept pins
         outlive disarming), and if none exists the chip stays where the
         template put it. The id crosses to the panel opaquely, like a
         `tool:` view name. The count itself still RESTS in the bar — a
         flyout would have hidden the one number that must stay visible. */
      WebPanel.attachCount(Tools.withHook('keeps', false)[0]?.id ?? null);
      Controller.syncRuntimes();   // boot is powered off, so this starts nothing — it sets the baseline
    },

    /**
     * Every path that adds or removes a pin ends here.
     *
     * A pin's NUMBER is stable while it exists: removing #2 must not renumber
     * #3, or a screenshot taken a moment earlier stops matching the report
     * beside it. But once nothing is pinned there is no numbering left to be
     * stable about, and the counter kept climbing — pin, unpin, pin and you
     * were looking at "#9" beside a count chip reading 1, a number that
     * referred to nothing and could not be read off a screenshot.
     */
    pinsChanged() {
      // the instruction has been followed, so it stops being shown (audit C3)
      if (State.pins.length) WebPanel.taught?.();
      Controller.persistPins();
      Render.schedule();
      Controller.refreshList();
    },

    /**
     * THE SESSION SURVIVES THE REFRESH — by address, honestly. A pin holds a
     * live element and the reload destroys the document, so what persists is
     * each pin's SELECTOR, re-resolved against the new page at boot. Keyed by
     * origin+path: a pin on /live-map is not a pin on /settings. A selector
     * that no longer matches is DROPPED and the Pins header says how many —
     * an element that is gone is gone, and a silent loss is how ✕ deleted
     * the wrong pin once. The honest limit, stated: a selector is an address,
     * and on a changed page it can name a different element.
     */
    _pinsKey: () => `${CONFIG.PINS_KEY}:${location.origin}${location.pathname}`,
    _lost: 0,
    persistPins() {
      Controller._lost = 0;   // any change supersedes the reload note
      const cur = State.current && document.contains(State.current)
        ? U.selectorOf(State.current) : null;
      const pins = State.pins.filter((p) => document.contains(p.el))
        .map((p) => ({ s: U.selectorOf(p.el), id: p.id, kind: p.kind }));
      Store.set(Controller._pinsKey(),
                pins.length || cur ? JSON.stringify({ pins, cur }) : '');
    },
    restorePins() {
      let saved = null;
      try { saved = JSON.parse(Store.get(Controller._pinsKey()) || 'null'); } catch {}
      if (!saved) return;
      /* An address that matches two elements names neither of them.
         querySelector would hand back the FIRST, so a pin kept on the second
         row's button came back on the first row's. A mark on the wrong
         element is worse than a mark that is gone, because nothing says so.
         selectorOf checks that an address matches one element when it is
         saved; this check is for a page that has changed since, and for
         addresses saved by a build that did not check. */
      const only = (sel) => {
        try {
          const all = document.querySelectorAll(sel);
          return all.length === 1 ? all[0] : null;
        } catch { return null; }
      };
      const seen = new Set();
      for (const p of saved.pins || []) {
        const el = only(p.s);
        if (!el || seen.has(el)) { Controller._lost++; continue; }
        seen.add(el);
        State.pins.push({ el, id: p.id, kind: p.kind });
      }
      if (saved.cur) {
        const el = only(saved.cur);
        if (el && !seen.has(el)) State.current = el;
      }
      Render.schedule();
      Controller.refreshList();
    },

    /**
     * The number a new pin gets: the SMALLEST one not currently in use.
     *
     * It was a counter that only climbed, so four pins on the page could read
     * #1 #2 #6 #9 — numbers with no relation to what you were looking at, on a
     * tool whose point is reading values off a screenshot. Resetting it when
     * the list emptied fixed only the trivial case; unpin and re-pin with
     * anything else still pinned and it kept going.
     *
     * Derived from the live pins rather than stored, so there is no counter
     * left to drift. Existing pins keep their numbers — renumbering #3 to #2
     * because #1 went away would break the screenshot you took a second ago —
     * and the gap that leaves is exactly what the next pin fills.
     */
    nextPinId() {
      const taken = new Set(State.pins.map((p) => p.id));
      let n = 1;
      while (taken.has(n)) n++;
      return n;
    },

    /** The renderer dropped pins whose element left the page; it is mid-frame,
     *  so this must not ask for another one. */
    pinsPruned() {
      Controller.refreshList();
    },

    // kind: CONFIG.PIN_KIND.PLAIN → a note: inspect only, groups with nothing
    //       CONFIG.PIN_KIND.SHIFT → a pair pin: joins whatever grouping is armed
    togglePin(el, kind = CONFIG.PIN_KIND.PLAIN) {
      State.current = null;   // a kept selection supersedes the transient one
      const i = State.pins.findIndex((p) => p.el === el);
      if (i >= 0) {
        // same modifier → unpin; different modifier → switch this pin's role
        if (State.pins[i].kind === kind) State.pins.splice(i, 1);
        else State.pins[i].kind = kind;
      } else {
        State.pins.push({ el, id: Controller.nextPinId(), kind });
      }
      Controller.pinsChanged();
    },
    /**
     * KEEP SEVERAL AT ONCE — one change, one announcement.
     *
     * Pinning in a loop would fire pinsChanged (a persist, a render and a list
     * rebuild) once per element, which for a lasso over forty of them is
     * forty of each. Elements already pinned are left exactly as they are:
     * a selection that swept over something twice must not unpin it, which is
     * what togglePin would do.
     */
    pinMany(els, kind = CONFIG.PIN_KIND.PLAIN) {
      let added = 0;
      for (const el of els) {
        if (!el || !document.contains(el)) continue;
        if (State.pins.some((p) => p.el === el)) continue;
        State.pins.push({ el, id: Controller.nextPinId(), kind });
        added++;
      }
      if (!added) return 0;
      State.current = null;   // a kept selection supersedes the transient one
      Controller.pinsChanged();
      return added;
    },

    /**
     * SELECTION chooses; PIN keeps. This is the choosing half on its own:
     * with no armed keeper, a click selects ONE element — outline and badge,
     * no number — and the next click lets it go and selects the next thing.
     * Clicking the selected element again deselects it. The page never
     * accumulates anything; only an armed keeper turns choices into pins.
     */
    setCurrent(el) {
      State.current = State.current === el ? null : el;
      Render.schedule();
    },
    setRemoveMode(v) {
      State.removeMode = v;
      if (!v) State.removeTarget = null;
      if (v) State.hoverEl = null;
      WebPanel.setRemoveMode(v);
      Render.schedule();
    },
    removePin(pin) {
      const i = State.pins.indexOf(pin);
      if (i >= 0) State.pins.splice(i, 1);
      State.removeTarget = null;
      Controller.pinsChanged();
    },
    /**
     * The panel's pin list. Active tools claim the pins they own (measure
     * claims its pairs); whatever is left over gets a plain row. The panel
     * itself never learns what a "pair" is.
     */
    pinList() {
      const rows = [];
      const claimed = new Set();
      for (const t of Tools.active()) {
        for (const row of (t.listRows?.call(t) || [])) {
          // a row may own pins; a monitor's log rows own none
          row.pins?.forEach((p) => claimed.add(p));
          rows.push(row);
        }
      }
      for (const p of State.pins) {
        if (claimed.has(p)) continue;
        if (!document.contains(p.el)) continue;
        const r = p.el.getBoundingClientRect();
        rows.push({ tag: `#${p.id}`, label: U.labelOf(p.el),
                    detail: `${Math.round(r.width)}×${Math.round(r.height)}`, pins: [p] });
      }
      const first = (row) => (row.pins?.length ? Math.min(...row.pins.map((p) => p.id)) : Infinity);
      // every row here owns pins, so every row here can drop them — the panel
      // renders a ✕ only where the row says one belongs
      rows.forEach((r) => { if (r.pins?.length) r.removable = true; });
      return rows.sort((a, b) => first(a) - first(b));
    },
    refreshList() {
      if (!WebPanel.isListOpen()) return;
      const view = WebPanel.view();
      WebPanel.setList(Controller.rows(view), Controller.emptyFor(view));
    },
    revealRow(i, view = WebPanel.view()) {
      const row = Controller.rows(view)[i];
      if (!row) return;
      // the Mods list's Export / Import rows are actions, not places
      if (view === 'mods' && row.action) { ModsApp.act(row.action); return; }
      // A finding has no pin, so clicking one pins the element on the way to
      // it. That is the useful move anyway: the badge, the measurements and
      // the copied report all pick it up from there.
      let pins = row.pins;
      if (!pins || !pins.length) {
        if (!row.el || !document.contains(row.el)) return;
        const had = State.pins.find((p) => p.el === row.el);
        if (!had) Controller.togglePin(row.el, CONFIG.PIN_KIND.PLAIN);
        pins = [State.pins.find((p) => p.el === row.el)];
      }
      const el = pins[0].el;
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
      State.flashPins = pins;
      Render.schedule();
      clearTimeout(Controller._flash);
      Controller._flash = setTimeout(() => { State.flashPins = null; Render.schedule(); }, 900);
    },
    removeRow(i, view = WebPanel.view()) {
      /* rows(view), not pinList(): the panel hands back the index of what it
         RENDERED, and that array now carries a title row. Indexing a different
         list is how ✕ removed the wrong pin before. */
      const row = Controller.rows(view)[i];
      // a mod row's ✕ takes the mod off the page — resolved against the
      // same rows(view) the panel rendered, like every other row
      if (row && view === 'mods' && row.mod) { ModsApp.removeRow(row); return; }
      if (!row || !row.pins) return;
      row.pins.forEach((p) => {
        const k = State.pins.indexOf(p);
        if (k >= 0) State.pins.splice(k, 1);
      });
      Controller.pinsChanged();
    },
    /**
     * Clears everything the overlay has put ON the page — pins and the audit's
     * outlines. It used to clear pins only, so an audit's 200 outlines had no
     * exit at all: the ⌕ flash expired, the bar looked idle, and the page
     * stayed covered with no control that admitted it.
     */
    clearPins() {
      State.pins = [];
      State.current = null;
      State.sweep = null;
      WebPanel.setSwept(false, 0);
      Controller.pinsChanged();
    },
    /**
     * The 🏷 flyout's axes and members come from the face itself (it derives
     * them from its own options(), one declaration for flyout and ⚙ alike);
     * this is only the hand-over. Writes still go through Settings.apply —
     * the same store the ⚙ row writes — so the two surfaces re-read one
     * value and can never disagree.
     */
    refreshBadge() { WebPanel.setBadgeControls(BadgeFace.groups()); },
    badgeControl(key) {
      const [k, v] = key.split(':');
      const opt = BadgeFace.options().find((o) => o.key === k);
      if (!opt) return;
      const next = opt.values ? v : !Tools.setting(BadgeFace, k);
      Settings.apply({ tool: BadgeFace, opt }, next);
      Controller.refreshBadge();
      Controller.refreshList();   // the ⚙ row for the same value, if open
      Render.schedule();
    },
  };
