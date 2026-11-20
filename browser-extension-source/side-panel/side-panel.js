/* ======================================================================
  SIDE PANEL — the extension gate's bigger face.

     TEMPLATE: esbuild bundles this (it imports the shared protocol from
     src/core/) and build.js substitutes __VERSION__; the output lands at
     dist/browser-extension/side-panel.js. Edit HERE, never the output.

     One rule explains this whole file: the side panel is a RENDERING of the
     in-page panel's state, not a second implementation of the overlay.
     It connects to the active tab's content script over a long-lived
     port, says hello, and draws whatever state messages arrive; every
     button posts the command named after the panel callback the bar's
     own button would have fired. The overlay cannot tell its two faces
     apart, which is what keeps them from disagreeing.

     The lists work the same way: a view button asks for that view's
     rows (openView), the page pushes them packed, and every row action
     travels as (view, index) — resolved page-side against rows(view),
     the row-index law the in-page list already lives by. This file
     never learns what a pin or a setting IS.

     Living in the side panel is the point: a page refresh kills the
     content script but not this page, so the port drops, the side panel
     says "waiting", and reconnects to the fresh content script — the
     DevTools property the in-page bar can never have. The open view
     survives the reload too: it is re-requested on every reconnect.
   ====================================================================== */
import { Protocol } from '../../src/core/protocol.js';
import { Chat } from './ai/chat.js';

const VERSION = '__VERSION__';
const $ = (s) => document.querySelector(s);
const body = document.body;

/* lucide (ISC), the bar's own faces */
const IC = {
  mods: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/></svg>',   // lucide 'puzzle' (ISC)
  power: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>',
  sweep: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  copy: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  clear: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  pin: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  gear: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  webPanel: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/></svg>',
  refresh: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
};

/* ---- render: state messages → DOM ---------------------------------- */

// an icon string is trusted only if it is one of ours: same gate as ui/list.js
const isSvg = (s) => /^<svg[\s>]/.test(s || '');
const putIcon = (el, svg) => { if (isSvg(svg)) el.innerHTML = svg; };

$('#ver').textContent = 'v' + VERSION;
putIcon($('#power'), IC.power);
$('#power').insertAdjacentHTML('beforeend', '<span class="st">OFF</span>');
for (const [sel, ic] of [['[data-sweep]', IC.sweep], ['[data-copy]', IC.copy], ['[data-clear]', IC.clear],
                         ['[data-upd]', IC.refresh],
                         ['[data-view="findings"]', IC.sweep], ['[data-view="pins"]', IC.pin],
                         ['[data-view="settings"]', IC.gear], ['[data-view="mods"]', IC.mods]])
  putIcon($(sel + ' .ic'), ic);
putIcon($('#optBtn'), IC.gear);
putIcon($('#webBtn'), IC.webPanel);

/* WHAT THIS BUILD CAN ACTUALLY DO — asked of our own manifest, at startup.
   Both of these are facts about the EXTENSION, not about the page: the side
   panel and the content script are one extension with one manifest, so there
   is nothing to ask the page about and no reason to wait for it. Waiting was
   the bug in the first attempt at this — the controls start visible in the
   HTML, so a side panel sitting on "waiting for a page" showed both of them,
   dead, which is the exact symptom this is meant to remove.

   The clean build ships no options_ui (nothing for the gear to open) and no
   host_permissions (the update check can never reach the update host, so
   "Check for updates" could only ever fail — and a failure that renders as
   "✓ current" is a confident lie, not a silence). Hide rather than disable:
   a control that cannot work in THIS build is not a disabled control, it is
   not a control. A throw is treated as capable, matching the page-side
   check — it cannot happen on an extension page, and if it somehow did,
   losing the full build's updater would be the worse failure. */
try {
  const mf = chrome.runtime.getManifest();
  $('#optBtn').hidden = !mf.options_ui;
  $('[data-upd]').hidden = !(mf.host_permissions && mf.host_permissions.length);
} catch {}

/** One tool row. Lifted out of the band loop so the loop reads as what it
 *  is — an ordering the page decided — and this reads as what a row is. */
function renderTool(box, t) {
  toolIcons[t.id] = t.icon;
  const b = document.createElement('button');
  b.dataset.tool = t.id;
  b.setAttribute('aria-pressed', 'false');
  b.title = t.title + '\n' + (t.roles || []).join(' · ') + '\nright-click for its options';
  const ic = document.createElement('span');
  putIcon(ic, t.icon);
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = t.title.split(/[—–]/)[0].trim();
  b.append(ic, name);
  /* A per-row attribute is present on EVERY row or it is not a column
     (audit C2). It arrives from the tool now — family, or the subject it
     owns alone — where it used to be filled from a map of tool ids kept in
     THIS file, which meant a tool shipped after that map was written showed
     a blank cell and nothing failed. The audit requires the declaration. */
  const f = document.createElement('span');
  f.className = 'fam';
  f.textContent = t.fam || '';
  b.append(f);
  b.addEventListener('click', () => post(Protocol.cmd('tool', t.id)));
  // the bar's right-click gesture, kept: a tool's own options as a view
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); setView('tool:' + t.id); });
  box.append(b);
}

const flashing = new Map();
function flash(msg, sel) {
  const b = $(sel);
  if (!b) return;
  const t = b.children[1];                        // the label span
  const live = flashing.get(b);
  const original = live ? live.original : t.textContent;
  if (live) clearTimeout(live.timer);
  t.textContent = msg;
  flashing.set(b, { original, timer: setTimeout(() => {
    t.textContent = original; flashing.delete(b);
  }, 900) });
}

/* ---- the lists ------------------------------------------------------- */

let myView = null;   // which view this side panel holds open — survives reconnects

function setView(v) {
  myView = myView === v ? null : v;
  for (const b of document.querySelectorAll('#views [data-view]'))
    b.setAttribute('aria-pressed', String(b.dataset.view === myView));
  const box = $('#rowsBox');
  box.classList.toggle('show', !!myView);
  if (!myView) box.textContent = '';
  post(Protocol.cmd('openView', myView));   // the reply is a rows push
}

/** Packed rows → DOM, the in-page list's semantics said again: headings keep
 *  their index so (view, i) resolves page-side; tags may be our own SVG,
 *  labels and details stay textContent because page text is never HTML. */
/** Pick a mods package and send its bytes to the page, base64, in chunks
 *  small enough for String.fromCharCode's argument list. */
function pickPackage() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.zip,.json,application/zip,application/json';
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    post(Protocol.cmd('modsImport', btoa(bin)));
  });
  inp.click();
}

function renderRows(view, rows, empty) {
  if (view !== myView) return;   // a late push for a view no longer open
  const box = $('#rowsBox');
  box.textContent = '';
  if (!rows.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = empty || 'Nothing here yet.';
    box.append(e);
    return;
  }
  rows.forEach((row, i) => {
    if (row.title || row.heading) {
      const h = document.createElement('div');
      h.className = row.title ? 'viewhead' : 'rowhead';
      h.textContent = row.title || row.heading;
      if (row.detail) {
        const n = document.createElement('span');
        n.className = 'note';
        n.textContent = row.detail;
        h.append(n);
      }
      if (row.removable) h.append(rmButton(view, i, row.rmTitle));
      box.append(h);
      return;
    }
    const r = document.createElement('div');
    r.className = 'rrow';
    if (row.accent) r.dataset.accent = row.accent;
    if (row.inert) r.classList.add('inert');
    if (row.label || row.detail) r.title = [row.label, row.detail].filter(Boolean).join('\n');
    const tag = document.createElement('span');
    tag.className = 'tag';
    if (isSvg(row.tag)) tag.innerHTML = row.tag;
    else tag.textContent = row.tag || '';
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = row.label || '';
    if (row.control) {
      r.append(tag, lbl, control(row.control, (raw) => post(Protocol.cmd('rowChange', view, i, raw)),
                                 row.label));
    } else {
      const det = document.createElement('span');
      det.className = 'det';
      det.textContent = row.detail || '';
      if (row.activatable) {
        const go = document.createElement('button');
        go.className = 'go';
        go.append(tag, lbl, det);
        // an Import row picks its file HERE: the picker opens only from a
        // click in the document that owns it, and this click is ours
        const act = () => (row.action === 'import' ? pickPackage() : post(Protocol.cmd('rowActivate', view, i)));
        go.addEventListener('click', (e) => { e.stopPropagation(); act(); });
        r.addEventListener('click', act);
        r.append(go);
      } else {
        r.append(tag, lbl, det);
      }
    }
    if (row.removable) r.append(rmButton(view, i));
    box.append(r);
  });
}

function rmButton(view, i, title) {
  const rm = document.createElement('button');
  rm.className = 'rm';
  rm.textContent = '✕';
  rm.title = title || 'Remove';
  rm.addEventListener('click', (e) => { e.stopPropagation(); post(Protocol.cmd('rowRemove', view, i)); });
  return rm;
}

/** A control descriptor → a widget producing the SAME raw values the in-page
 *  Controls build (choice → index, number → string, toggle → boolean), so
 *  Settings.fromControl reads both faces identically. */
function control(c, onChange, name) {
  if (c.kind === 'choice') {
    const sel = document.createElement('select');
    (c.choices || []).forEach((label, k) => {
      const o = document.createElement('option');
      o.value = String(k);
      o.textContent = label;
      sel.append(o);
    });
    sel.selectedIndex = c.selected || 0;
    if (name) sel.setAttribute('aria-label', name);
    sel.addEventListener('click', (e) => e.stopPropagation());
    sel.addEventListener('change', () => onChange(sel.selectedIndex));
    return sel;
  }
  if (c.kind === 'number') {
    const wrap = document.createElement('span');
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.value = c.value;
    if (c.min !== undefined) inp.min = String(c.min);
    if (c.max !== undefined) inp.max = String(c.max);
    if (c.step !== undefined) inp.step = String(c.step);
    if (name) inp.setAttribute('aria-label', name);
    inp.addEventListener('click', (e) => e.stopPropagation());
    inp.addEventListener('change', () => onChange(inp.value));
    wrap.append(inp);
    if (c.suffix) {
      const u = document.createElement('span');
      u.className = 'unit';
      u.textContent = c.suffix;
      wrap.append(u);
    }
    return wrap;
  }
  if (c.kind === 'toggle') {
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = !!c.on;
    if (name) inp.setAttribute('aria-label', name);
    inp.addEventListener('click', (e) => e.stopPropagation());
    inp.addEventListener('change', () => onChange(inp.checked));
    return inp;
  }
  return document.createElement('span');   // unknown kinds are visibly missing
}

/* ---- the timeline: history the page cannot hold --------------------- */
/* Entries live HERE, keyed by tab, because the whole point is outliving the
   page: a reload kills the content script and its Monitor log, but not this
   panel. `gen` numbers the page visit — a backlog replaces only its own
   tool's entries within the CURRENT visit, so history never doubles and a
   fresh page never erases an old one. */
const TL_MAX = 120;
const timelines = new Map();   // tabId → { gen, pendingReload, entries }
const toolIcons = {};          // id → svg, filled from the roster
function tl() {
  let r = timelines.get(tabId);
  if (!r) { r = { gen: 0, pendingReload: false, entries: [] }; timelines.set(tabId, r); }
  return r;
}
/** The port died without this panel asking — the page is reloading or gone.
 *  The NEXT successful connect starts a new visit: bump the generation and
 *  draw the divider the user reads as "the reload happened here". */
function pageReturned() {
  const r = tl();
  if (!r.pendingReload) return;
  r.pendingReload = false;
  r.gen++;
  if (r.entries.length) r.entries.push({ gen: r.gen, marker: true });
  renderTimeline();
}
function tlPush(tool, evs, backlog) {
  const r = tl();
  if (backlog) r.entries = r.entries.filter((x) => !(x.gen === r.gen && x.tool === tool));
  for (const e of evs) r.entries.push({ gen: r.gen, tool, e });
  if (r.entries.length > TL_MAX) r.entries.splice(0, r.entries.length - TL_MAX);
  renderTimeline();
}
function renderTimeline() {
  const box = $('#timeline');
  const r = tl();
  box.textContent = '';
  $('#tlClear').hidden = !r.entries.length;
  if (!r.entries.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'Nothing yet — page loads and freezes land here as they happen, and the history survives reloads.';
    box.append(e);
    return;
  }
  for (let i = r.entries.length - 1; i >= 0; i--) {   // newest first
    const x = r.entries[i];
    if (x.marker) {
      const d = document.createElement('div');
      d.className = 'tl-reload';
      d.textContent = 'reload';
      box.append(d);
      continue;
    }
    const row = document.createElement('div');
    row.className = 'tlrow' + (x.e.kind === 'freeze' ? ' freeze' : '');
    const when = document.createElement('span');
    when.className = 'when';
    when.textContent = x.e.at == null ? 'startup' : '+' + (x.e.at / 1000).toFixed(1) + 's';
    const what = document.createElement('span');
    what.className = 'what';
    const ic = document.createElement('span');
    putIcon(ic, toolIcons[x.tool]);
    if (ic.firstChild) what.append(ic, ' ');
    const b = document.createElement('b');
    const why = document.createElement('span');
    why.className = 'why';
    if (x.e.kind === 'load') {
      b.textContent = 'page load';
      why.textContent = ' — ' + [
        x.e.server != null ? `server ${x.e.server}ms` : null,
        x.e.fcp != null ? `first paint ${x.e.fcp}ms` : null,
        x.e.dom != null ? `DOM ${x.e.dom}ms` : null,
        x.e.done != null ? `done ${x.e.done}ms` : null,
      ].filter(Boolean).join(' · ');
    } else if (x.e.kind === 'pre') {
      b.textContent = `startup task ${x.e.ms}ms`;
      if (x.e.src) why.textContent = ' — ' + x.e.src;
    } else if (x.e.kind === 'freeze') {
      b.textContent = `freeze ${x.e.ms}ms`;
      why.textContent = [x.e.via ? ` via ${x.e.via}` : '',
                         x.e.blame ? ` — while ${x.e.blame}` : ''].join('');
    } else {
      b.textContent = x.e.kind || 'event';
    }
    what.append(b, why);
    row.append(when, what);
    row.title = [when.textContent, b.textContent, why.textContent].filter(Boolean).join(' ');
    box.append(row);
  }
}

const render = {
  on([v]) {
    body.dataset.on = v ? '1' : '';
    $('#power').setAttribute('aria-pressed', String(!!v));
    $('#power .st').textContent = v ? 'ON' : 'OFF';
    Chat.power(v);
  },
  tools([bands, coreV]) {
    if (coreV && coreV !== VERSION) return mode('stale');
    const box = $('#tools');
    box.textContent = '';
    /* BANDS, in the order the PAGE derived them. This used to receive the
       registry array and render it as one undifferentiated list, which was
       alphabetical by folder path — so the two tools that choose WHAT you
       are looking at sat at the bottom, among the five that describe it,
       with nothing saying they were a different kind of thing.

       Nothing here sorts or groups. If this file had its own idea of the
       order, that idea would be free to drift from the bar's, which is the
       whole defect being fixed. */
    for (const band of bands) {
      if (band.name) {
        const h = document.createElement('p');
        h.className = 'band';
        h.textContent = band.name;
        box.append(h);
      }
      for (const t of band.tools) renderTool(box, t);
    }
  },
  tool([id, v]) {
    $(`#tools [data-tool="${id}"]`)?.setAttribute('aria-pressed', String(!!v));
  },
  count([n]) {
    $('[data-c]').textContent = n ? String(n) : '';
    $('#views [data-view="pins"] .n').textContent = n ? String(n) : '';
    Chat.pins(n);
  },
  /* the mods painting this page: the count on the Mods view button, with a
     "+1" while one is on trial, so the side panel admits a changed page the
     way the bar's chip does */
  mods([m]) {
    const n = (m && m.n) || 0;
    $('#views [data-view="mods"] .n').textContent = m && m.preview ? `${n}+1` : n ? String(n) : '';
    Chat.mods(m);
  },
  /* the page's answer to a chat card's Keep or Discard */
  modDecided([id, keep, error]) { Chat.decided(id, keep, error); },
  swept([v, n]) {
    const b = $('[data-sweep]');
    b.classList.toggle('swept', !!v);
    b.querySelector('.n').textContent = v ? `${n} problem${n === 1 ? '' : 's'}` : '';
    $('#views [data-view="findings"] .n').textContent = v ? String(n) : '';
  },
  update([v]) {
    $('#updTxt').textContent = `v${v} is available — this side panel runs v${VERSION}.`;
    $('#upd').classList.add('show');
  },
  /* a forced check's answer. A found version also announces as 'update';
     the null answer exists because "you are current" has no announcement,
     and a button that does nothing visible is worse than no button. */
  checked([v]) {
    if (v) render.update([v]);
    else flash('✓ current', '[data-upd]');
  },
  /* the on-page bar's visibility, echoed from the page — this button shows
     what IS, never what was asked for. Both panels at once is a deliberate
     choice (a screenshot for an AI wants the bar in the picture), which is
     why the default stays hidden and the answer comes back from the page. */
  webPanel([visible]) {
    $('#webBtn').setAttribute('aria-pressed', String(!!visible));
  },
  page([origin]) {
    status('connected · ' + String(origin || '').replace(/^\w+:\/\//, ''), 'ok');
    Chat.page(origin);
  },
  badgeControls([groups]) {
    const box = $('#badge');
    box.textContent = '';
    for (const g of groups) {
      const grp = document.createElement('div');
      grp.className = 'grp';
      const lbl = document.createElement('div');
      lbl.className = 'lbl';
      lbl.textContent = g.title;
      const members = document.createElement('div');
      members.className = 'members';
      for (const r of g.rows) {
        const b = document.createElement('button');
        /* a glyph is one of OUR icons (svg) or a short literal — never markup
           from anywhere else; printing the svg as text was the first bug a
           real install showed */
        const ic = document.createElement('span');
        if (isSvg(r.glyph)) ic.innerHTML = r.glyph;
        else ic.textContent = r.glyph || '';
        const t = document.createElement('span');
        t.textContent = r.label || (r.title || '').split(/[—–]/)[0].trim();
        b.append(ic, t);
        b.title = r.title;
        b.setAttribute('aria-pressed', String(!!r.armed));
        if (r.fixed) b.setAttribute('aria-disabled', 'true');
        else b.addEventListener('click', () => post(Protocol.cmd('badgeControl', r.key)));
        members.append(b);
      }
      grp.append(lbl, members);
      box.append(grp);
    }
  },
  /* WHAT THE AI IS DOING, from the page's own door — the same object the
     on-page chip is painted from, so the two faces cannot disagree about
     who is driving. The chip has room for one word; this has room for the
     list, which is the question after "is it working": what has it done. */
  driver([d]) {
    const box = $('#rmAct');
    /* THIS box is the socket session's. The side panel's own chat drives the
       same door and shows its work in its own log, so a chat running alone
       must not appear here as if an MCP session were connected. */
    const socket = !!d && (!Array.isArray(d.via) || d.via.includes('socket'));
    if (!d || !d.live || !socket) { box.hidden = true; return; }
    box.hidden = false;
    box.classList.toggle('busy', !!d.busy);
    box.textContent = '';
    const now = document.createElement('div');
    now.className = 'now';
    const pip = document.createElement('span');
    pip.className = 'pip';
    const what = document.createElement('span');
    const n = d.n || 0;
    what.textContent = d.busy && d.cmdVia !== 'chat' ? `running ${d.cmd}…`
      : `holding · ${n} action${n === 1 ? '' : 's'}`;
    now.append(pip, what);
    box.append(now);
    const recent = (d.recent || []).filter((r) => r.via !== 'chat');
    if (!recent.length) return;
    const log = document.createElement('div');
    log.className = 'log';
    for (const r of recent) {
      const row = document.createElement('div');
      const c = document.createElement('span');
      c.className = 'c' + (r.ok ? '' : ' bad');
      // a refusal is a thing that happened, and reads as one
      c.textContent = (r.ok ? '' : '✗ ') + r.cmd;
      const ms = document.createElement('span');
      ms.textContent = r.ms >= 1000 ? (r.ms / 1000).toFixed(1) + 's' : r.ms + 'ms';
      row.append(c, ms);
      log.append(row);
    }
    box.append(log);
  },
  rows([view, rows, empty]) { renderRows(view, rows, empty); },
  events([toolId, evs, backlog]) { tlPush(toolId, evs || [], !!backlog); },
  flash([msg, sel]) { flash(msg, sel); },
  removeMode() {},   // the remove chip lives on the page itself
};

/* ---- the port: bind the active tab, reconnect forever --------------- */

let tabId = null, port = null, timer = null, live = false, retryDelay = 900;

function mode(m) { body.dataset.mode = m; }
function status(txt, dot) {
  $('#status').textContent = txt;
  $('#dot').className = 'dot' + (dot ? ' ' + dot : '');
}

function post(m) { try { port?.postMessage(m); } catch {} }

function retry(ms) { clearTimeout(timer); timer = setTimeout(connect, ms); }

function drop() { try { port?.disconnect(); } catch {} port = null; }

function connect() {
  clearTimeout(timer);
  if (port) return;   // already live — a stale retry timer must not double-connect
  if (tabId == null) { mode('waiting'); status('no tab', 'bad'); return; }
  let p;
  try { p = chrome.tabs.connect(tabId, { name: 'debug-overlay-side-panel' }); }
  catch { mode('waiting'); status('waiting for page…', 'bad'); return retry(900); }
  port = p;
  live = false;
  status('connecting…', '');
  p.onMessage.addListener((msg) => {
    const m = Protocol.read(msg);
    if (!m) { if (Protocol.stale(msg)) mode('stale'); return; }
    if (m.kind !== 'state') return;
    if (!live) { live = true; retryDelay = 900; mode('main'); status('connected', 'ok'); pageReturned(); }
    render[m.name]?.(m.args);
  });
  p.onDisconnect.addListener(() => {
    /* read lastError = acknowledged. A tab with no content script (browser
       pages, a page mid-load) is this panel's NORMAL retry path, and every
       unread lastError lands on the chrome://extensions Errors page as
       "Could not establish connection" — a real install collected a page
       of them in a morning. */
    const gone = chrome.runtime.lastError;
    if (port !== p) return;
    port = null;
    const everSpoke = live;
    live = false;
    /* the page hung up on its own — a reload or a navigation. drop() never
       lands here (disconnecting a port fires only the FAR side), so a tab
       switch does not forge a reload divider. Only a connection that ever
       SPOKE marks a reload: a knock nobody answered is not a navigation. */
    if (everSpoke) tl().pendingReload = true;
    mode('waiting');
    status('waiting for page…', 'bad');
    /* a reload's content script needs a moment — knock again soon, then ease
       off: a chrome:// tab will never answer, and knocking it every 900ms
       forever is churn for nothing */
    retryDelay = everSpoke || !gone ? 900 : Math.min(retryDelay * 2, 5000);
    retry(retryDelay);
  });
  post(Protocol.cmd('hello'));
  // the open view survives the reconnect: ask the fresh page for its rows
  if (myView) post(Protocol.cmd('openView', myView));
}

async function bind() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab ? tab.id : null;
  } catch { tabId = null; }
  // the chat first: whatever the page answers below is about THIS tab
  Chat.bind(tabId);
  drop();
  connect();
  rmBind();   // the AI session follows the same tab this panel does
}

// the side panel follows the user's eyes: rebind on tab switch, reconnect the
// moment a reload's fresh content script is in place
chrome.tabs.onActivated.addListener(bind);
chrome.tabs.onUpdated.addListener((id, info) => {
  if (id === tabId && info.status === 'complete') { drop(); connect(); }
});

$('#power').addEventListener('click', () => post(Protocol.cmd('toggle')));
$('[data-sweep]').addEventListener('click', () => post(Protocol.cmd('sweep')));
$('[data-copy]').addEventListener('click', () => post(Protocol.cmd('copy')));
$('[data-clear]').addEventListener('click', () => post(Protocol.cmd('clear')));
for (const b of document.querySelectorAll('#views [data-view]'))
  b.addEventListener('click', () => setView(b.dataset.view));
$('#tlClear').addEventListener('click', () => { tl().entries = []; renderTimeline(); });
$('#optBtn').addEventListener('click', () => chrome.runtime.openOptionsPage?.());
$('#webBtn').addEventListener('click', () => {
  const on = $('#webBtn').getAttribute('aria-pressed') === 'true';
  post(Protocol.cmd('webPanel', !on));   // the echo sets the button, not this click
});
$('[data-upd]').addEventListener('click', () => {
  flash('checking…', '[data-upd]');
  post(Protocol.cmd('updateCheck'));
});
$('#updGo').addEventListener('click', () => {
  /* through the page when it is there — Updates.apply also marks the page
     session as applied, so the in-page ⏻ menu offers the refresh step and
     the two faces tell one story. Fallback: open the options page directly. */
  if (port) post(Protocol.cmd('updateApply'));
  else chrome.runtime.openOptionsPage?.();
  $('#updTxt').textContent = 'The updater opened — press Update there, then refresh this page.';
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;   // a field's Escape is its own
  if (myView) setView(myView);                       // closes the open view
});

/* ---- the AI session: this is where the person lets an AI in -----------
   The WORKER holds the socket (sw.js) and forgets it whenever Chrome stops
   the worker. THIS PAGE remembers the address, the token and the wish to be
   connected, and re-asks when it finds the worker has forgotten — which is
   why the panel stays open during a session. The token is typed here by
   hand: that is the whole gate, and it is a person at the keyboard. */
const RM_KEY = 'debug-overlay-remote';
const rm = { url: $('#rmUrl'), token: $('#rmToken'), go: $('#rmGo'), st: $('#rmSt') };
let rmWanted = false;
function rmSave() {
  try { localStorage.setItem(RM_KEY, JSON.stringify({ url: rm.url.value, token: rm.token.value, wanted: rmWanted })); }
  catch {}
}
function rmLoad() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(RM_KEY) || '{}') || {}; } catch {}
  rm.url.value = s.url || 'ws://localhost:8787';
  rm.token.value = s.token || '';
  rmWanted = !!s.wanted;
}
/** The worker's answer, shown as it IS — connected, trying, refused, or off. */
function rmShow(s) {
  if (!s) s = { wanted: rmWanted, connected: false, why: '' };
  rm.go.textContent = s.wanted ? 'Disconnect' : 'Connect';
  /* "connected" is the socket; the PAGE is a separate fact, and the one the
     person can act on — a tab whose overlay predates the update answers
     nothing, and saying only "connected" hid exactly that. */
  const page = s.page || '';
  rm.st.className = page ? 'bad' : s.connected ? 'ok' : s.why ? 'bad' : '';
  rm.st.textContent = page ? (s.connected ? 'connected, but ' : '') + page
    : s.connected ? 'connected — the AI is driving this tab'
    : s.why || (s.wanted ? 'connecting…' : 'not connected');
  rm.st.title = rm.st.textContent;
  rm.url.disabled = rm.token.disabled = !!s.wanted;
}
const rmAsk = (m) => { try { return chrome.runtime.sendMessage(m).catch(() => null); } catch { return Promise.resolve(null); } };
function rmBind() { if (tabId != null) rmAsk({ type: 'debug-overlay-remote-bind', tabId }); }
async function rmConnect() {
  rmWanted = true;
  rmSave();
  rmShow(await rmAsk({ type: 'debug-overlay-remote-connect',
                       url: rm.url.value.trim(), token: rm.token.value.trim(), tabId }));
}
/** The worker STOPPED WANTING, and said why: refused for a bad token, or
 *  gave up on an address with nothing behind it. Either way that is an
 *  answer, not an outage — stop wanting here too, so the reminder below
 *  does not restart a knock the worker just decided to end. A worker that
 *  merely restarted has no `why`, and that is what gets re-asked. */
function rmSettle(s) {
  if (s && !s.wanted && rmWanted && s.why) { rmWanted = false; rmSave(); }
  rmShow(s);
}
rm.go.addEventListener('click', async () => {
  if (rmWanted) { rmWanted = false; rmSave(); rmShow(await rmAsk({ type: 'debug-overlay-remote-disconnect' })); }
  else rmConnect();
});
// the worker pushes its state here; optional because the suite's stand-in
// chrome has no runtime.onMessage, and the page must still render without it
chrome.runtime.onMessage?.addListener((m) => {
  if (m && m.type === 'debug-overlay-remote-state') rmSettle(m);
});
rmLoad();
Chat.init({ post });
(async () => {
  const s = await rmAsk({ type: 'debug-overlay-remote-status' });
  if (rmWanted && s && !s.wanted && !s.why) rmConnect();   // the worker forgot; this page did not
  else rmSettle(s);
})();
setInterval(async () => {
  if (!rmWanted) return;
  const s = await rmAsk({ type: 'debug-overlay-remote-status' });
  if (s && !s.wanted) { if (s.why) rmSettle(s); else rmConnect(); }
}, 5000);

bind();
