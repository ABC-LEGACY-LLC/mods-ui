/* ======================================================================
  BRIDGE — the web panel's contract, carried over a port.

     THE TWO PANELS. The WEB PANEL lives on the page (src/ui/), and goes
     wherever the overlay goes. The SIDE PANEL is the browser's own, and
     outlives the page it describes. It is a
     SECOND RENDERING of the web panel's state, never a second overlay —
     which is why this file is deliberately ignorant: it subscribes to
     what the web panel announces (WebPanel.onState, wired by boot),
     caches the latest of each, replays the cache to a side panel that
     says hello, then forwards live announcements as they come. Commands
     come back onto the SAME callback slots boot wired for the web
     panel's own buttons, so arming a tool from either face is one code
     path from the first line on.

     It knows no tool ids, no views, no settings — the roster it sends is
     read from the registry the way the web panel's own buttons are, and
     everything else is opaque names handed through, the standing rule.

     GATE-AWARE, CORE-BLIND: chrome.runtime.onConnect exists only for a
     real content script, and no page is ever given it — so anywhere the
     bundle runs outside the extension (the dev page, the suite) this file
     goes quietly inert rather than the core learning where it is.
   ====================================================================== */
import { Protocol } from '../core/protocol.js';
import { CONFIG } from '../core/config.js';
import { Tools } from '../core/registry.js';
import { Store } from '../core/state.js';
import { WebPanel } from '../ui/web-panel.js';
import { Updates } from './updates.js';

let port = null;
let watching = null;          // the view the side panel holds open, or null
let rowsTimer = 0;
const last = new Map();       // state name → latest args (scalars)
const toolLast = new Map();   // tool id → armed (per-id, or replay loses all but one)

function send(name, ...args) {
  if (!port) return;
  try { port.postMessage(Protocol.state(name, ...args)); }
  // died mid-send; give the bar back, controls and all
  catch { port = null; WebPanel.setVisible(true); WebPanel.setDocked(false); }
}

/** The roster the bar itself is built from: enough for the side panel to
 *  draw real buttons, none of it decision-bearing.
 *
 *  BANDED, in the bar's own order, because it used to send TOOLS raw — the
 *  auto-discovery array, which is alphabetical by folder path. So the side
 *  panel listed Contrast, Duplicate ids, Measure, Grid, Perf, Pin, Select:
 *  a filesystem accident, with the two INPUT tools last instead of first,
 *  while the bar showed the pipeline. Two faces of one state, two orders,
 *  and this project has a rule about that written for the settings doors —
 *  "the menu is ⚙ filtered, so grouping, headings and ORDER cannot differ
 *  between them". It was never applied here.
 *
 *  Sending the bands rather than sorting at the far end is what makes it
 *  hold: the side panel renders whatever the bar derived and knows nothing
 *  about ordering, so there is no second copy of the rule to drift. */
function roster() {
  const one = (t) => ({
    id: t.id, icon: t.icon, title: t.title,
    // what it EXAMINES — its family, or the subject it owns alone. Declared
    // by the tool and required by the audit, so a new tool cannot arrive
    // with this blank the way it could when the side panel kept the list.
    fam: t.family || t.subject || null, roles: Tools.rolesOf(t),
  });
  return Tools.runs().map((run) => ({ name: run.name, tools: run.tools.map(one) }));
}

/** Every armed runtime's story so far, one backlog push per tool. A backlog
 *  REPLACES that tool's entries for this page visit, side-panel side, so
 *  sending it again (a re-arm, a reconnect) never doubles history. */
function backlogs() {
  /* ALL tools with the hook, not only armed ones. A tool's timeline is "this
     page visit's story so far", and some of that story (the page load) is a
     fact the browser recorded before anything was armed. Asking only armed
     tools left the section saying "nothing yet" on a page that had visibly
     just loaded. Arming still decides what is MEASURED from here on. */
  for (const t of Tools.withHook('timeline', false)) {
    try { send('events', t.id, t.timeline.call(t) || [], true); } catch {}
  }
}

/** Does the user want the web panel's bar visible while the side panel
 *  drives? Off unless they said otherwise — two controls claiming one state
 *  is what hiding it solved. */
const wantsWebPanel = () => Store.get(CONFIG.WEBPANEL_KEY) === '1';

function hello() {
  // version rides with the roster: a side panel updated under a page that was
  // not refreshed can SAY "reload this page" instead of half-working
  send('tools', roster(), CONFIG.VERSION);
  send('page', location.origin);   // whose page this connection speaks for
  send('webPanel', wantsWebPanel());
  /* No 'capabilities' push: what the gear and the update button can do is a
     fact about the EXTENSION's manifest, and the side panel has the same
     manifest this file does. It asks directly, which is right in states this
     side never reaches — chiefly "no page connected at all". */
  for (const [id, v] of toolLast) send('tool', id, v);
  for (const [name, args] of last) send(name, ...args);
  backlogs();
}

/** The watched view's rows, fresh from the controller via the panel's query
 *  slot — the SAME pair the popover renders, packed for the wire. */
function pushRows() {
  if (!watching) return;
  const q = WebPanel.onRowsFor?.(watching);
  if (q) send('rows', watching, q.rows, q.empty);
}

/** Announcements arrive in bursts (one interaction moves count AND swept AND
 *  the badge), so announce-triggered refreshes coalesce into one push. A
 *  command-triggered refresh stays synchronous instead — the side panel that
 *  caused the change reads the result in the same breath. */
function queueRows() {
  if (!watching) return;
  clearTimeout(rowsTimer);
  rowsTimer = setTimeout(pushRows, 30);
}

function command({ name, args }) {
  switch (name) {
    case 'hello': hello(); break;
    case 'toggle': WebPanel.onToggle?.(); break;
    case 'tool': WebPanel.onTool?.(args[0]); break;
    case 'sweep': WebPanel.onSweep?.(); break;
    case 'copy': WebPanel.onCopy?.(); break;
    case 'clear': WebPanel.onClear?.(); break;
    case 'badgeControl': WebPanel.onBadgeControl?.(args[0]); break;
    /* the side panel's list: the view travels with every row command, so the
       index resolves against the list the SIDE PANEL rendered — never against
       whatever the in-page popover happens to show */
    case 'openView': watching = args[0] || null; break;
    case 'rowActivate': WebPanel.onRowActivate?.(args[1], args[0]); break;
    case 'rowRemove': WebPanel.onRowRemove?.(args[1], args[0]); break;
    case 'rowChange': WebPanel.onRowChange?.(args[1], args[2], args[0]); break;
    case 'modsImport': WebPanel.onModsImport?.(args[0]); break;
    /* THE PERSON'S DECISION on a preview the side panel's chat drafted. It is
       answered, because a Keep that silently did nothing would leave the card
       saying "keeping…" over a page that never heard it. */
    case 'modDecide': {
      let error = '';
      try {
        if (!WebPanel.onModDecide) throw new Error('this page cannot decide on mods');
        WebPanel.onModDecide(args[0], !!args[1]);
      } catch (e) { error = String((e && e.message) || e); }
      send('modDecided', args[0], !!args[1], error);
      break;
    }
    /* a found update announces itself through WebPanel.setUpdate as ever; the
       explicit 'checked' answer exists because "you are current" has no
       announcement, and a button that does nothing visible is worse than
       no button */
    case 'updateCheck':
      Promise.resolve(Updates.check(true)).then((v) => send('checked', v || null));
      break;
    case 'updateApply': Updates.apply(); break;   // per gate; no cursor, no menu
    /* SHOW BOTH, on purpose. Hiding the bar is the default because two
       controls claiming one state is a lie about which one is in charge —
       but a screenshot for an AI wants the bar IN the picture, and the side
       panel is not in the picture. So it is a choice, and it persists. */
    case 'webPanel':
      Store.set(CONFIG.WEBPANEL_KEY, args[0] ? '1' : '0');
      WebPanel.setVisible(!!args[0]);
      send('webPanel', !!args[0]);
      break;
  }
  // every command can move the rows (a removal, a changed setting, a sweep);
  // answering in the same breath is what lets the side panel trust its list
  pushRows();
}

export const Bridge = {
  /** Wired by boot as WebPanel.onState — cache everything, forward when live. */
  state(name, ...args) {
    if (name === 'tool') toolLast.set(args[0], args[1]);
    else if (name !== 'flash') last.set(name, args);   // a flash is transient by definition
    send(name, ...args);
    // arming starts a runtime, and starting fills its load/startup story —
    // but the announce fires BEFORE syncRuntimes starts it, so the backlog
    // waits one tick (replace semantics make repeats harmless anyway)
    if (name === 'tool' && args[1]) setTimeout(backlogs, 0);
    // page-side changes (a click pinning, a sweep landing) announce here,
    // and the watched rows follow — coalesced, since announcements burst
    queueRows();
  },

  /** Wired by boot as Controller.onToolEvent — a runtime's moment becomes a
   *  side panel timeline entry the instant it happens. */
  toolEvent(id, e) {
    send('events', id, [e], false);
  },

  init() {
    const runtime = typeof chrome !== 'undefined' && chrome.runtime &&
      chrome.runtime.onConnect ? chrome.runtime : null;
    if (!runtime) return;   // the userscript gate: nothing to bridge to
    runtime.onConnect.addListener((p) => {
      /* the pre-rename port name is accepted too — refusing it outright
         would leave an un-refreshed side panel saying "waiting for page"
         with no reason given, when the protocol can tell it to reload. */
      if (p.name !== 'debug-overlay-side-panel' &&
          p.name !== 'debug-overlay-cockpit') return;
      try { port?.disconnect(); } catch {}
      port = p;
      watching = null;   // the new side panel says which view it holds, if any
      WebPanel.setVisible(wantsWebPanel());
      /* A SECOND FACE IS HERE, so the bar stops being a copy of it. Every
         control on the bar exists in that panel; what the bar can say and
         the panel cannot is what the PAGE is doing, and that is what it
         keeps. Undocked below, when the panel goes. */
      WebPanel.setDocked(true);
      p.onMessage.addListener((msg) => {
        const m = Protocol.read(msg);
        if (m && m.kind === 'cmd') command(m);
      });
      p.onDisconnect.addListener(() => {
        if (port !== p) return;   // already replaced by a newer side panel
        port = null;
        watching = null;
        WebPanel.setVisible(true);
        WebPanel.setDocked(false);   // the only control surface again
      });
    });
  },
};
