/* ======================================================================
  MODS · ENGINE — bind, stamp, paint, and keep it true while the page moves

     Everything else in this project READS the page. This writes it, and it
     writes as little as it can. There is one <style> of its own in <head>,
     and one attribute on each element a rule bound to. Taking a mod off
     removes exactly those things, so the page is left as it was found.

     BIND BY ADDRESS, EXACTLY ONCE. A rule's target is looked up and binds
     only when it names one element of the PAGE (never the overlay's own).
     An address that matches none is `missing`, one that matches several is
     `ambiguous`, and neither is painted. A change landing on the wrong
     element is the one failure that cannot announce itself; a change that
     did not land is shown as such on the panel.

     THE ENGINE OWNS EVERY SELECTOR. A bound element is stamped with a
     token (`<mod id>.<rule index>`, both checked) in CONFIG.MODS.ATTR, and
     the stylesheet selects the stamp. No text from a mod becomes a
     selector, and every value went through grammar.js. Declarations carry
     !important, because a mod exists to win against the page; among mods,
     later ones in the list win, and so do later rules within one mod.

     A PAGE THAT RE-RENDERS throws stamps away with the elements that
     carried them. One MutationObserver, live only while this origin has a
     mod, re-binds at most once per CONFIG.MODS.REBIND_MS. That is a throttle,
     not a debounce: a live dashboard that never stops mutating would starve
     a debounce for ever. It asks first whether anything went stale, so a
     page churning beside a mod that is still bound costs one walk of the
     status list, not a repaint. It ignores the overlay's own DOM, which
     changes every frame while the overlay is on.
   ====================================================================== */
import { CONFIG } from '../core/config.js';

const M = CONFIG.MODS;
let saved = [];       // the mods that apply here, lowest priority first
let trial = null;     // one mod being previewed: painted, never stored
let status = [];      // what the last paint found, per mod, per rule
let observer = null;
let timer = null;

const overlay = () => document.getElementById(CONFIG.ROOT_ID);

/** The PAGE elements `target` names: exactly one for an ordinary rule,
 *  every one (up to MAX_MATCH) for `match: "all"`. Or why not. */
function bind(target, every) {
  let found;
  try { found = document.querySelectorAll(target); } catch { return { state: 'invalid', n: 0 }; }
  const root = overlay();
  const page = [...found].filter((e) => !(root && root.contains(e)));
  if (every) {
    if (!page.length) return { state: 'missing', n: 0 };
    if (page.length > M.MAX_MATCH) return { state: 'too-many', n: page.length };
    return { state: 'bound', els: page, n: page.length };
  }
  if (page.length === 1) return { state: 'bound', els: page, n: 1 };
  return { state: page.length ? 'ambiguous' : 'missing', n: page.length };
}

/** Add `token` to an element's stamp, once. */
function stamp(el, token) {
  const had = el.getAttribute(M.ATTR) || '';
  if (!had.split(' ').includes(token)) el.setAttribute(M.ATTR, had ? `${had} ${token}` : token);
}

function unstamp() {
  for (const e of document.querySelectorAll(`[${M.ATTR}]`)) e.removeAttribute(M.ATTR);
}

/** The mods being painted, in priority order. A preview REPLACES a saved mod
 *  with the same id: that is what editing one looks like before it is kept. */
const painted = () => (trial ? [...saved.filter((m) => m.id !== trial.id), trial] : saved.slice());

/** The computed values of `props` on `el`, as strings, read now. */
function read(el, props) {
  const cs = getComputedStyle(el);
  const out = {};
  for (const p of props) out[p] = cs.getPropertyValue(p);
  return out;
}

/** Can a before/after comparison be believed on `el`? Not while it is
 *  transitioning or animating: the value read right after a change is the
 *  one it is leaving, and that would read as "changed nothing". */
function steady(el) {
  const cs = getComputedStyle(el);
  const moving = String(cs.transitionDuration || '0s').split(',').some((d) => parseFloat(d) > 0);
  return !moving && (!cs.animationName || cs.animationName === 'none');
}

function paint() {
  unstamp();
  const css = [];
  const plan = painted().map((mod) => ({
    mod, rules: mod.rules.map((rule, i) => ({ rule, i, b: bind(rule.target, rule.match === 'all') })),
  }));
  /* A DECLARATION THAT CHANGES NOTHING IS NAMED. A page rule that is more
     specific and also !important, an inline !important, or a sheet the page
     adds after ours, wins against a mod, and the row would go on saying "on".
     So for the mod on trial, the first bound element of each rule is read
     BEFORE anything is stamped (the page as it is) and again after: a
     property whose computed value did not move is `idle`. Only the trial,
     because it is the moment an author is waiting for the answer. */
  const judged = [];
  for (const p of plan) {
    if (p.mod !== trial) continue;
    for (const x of p.rules) {
      if (x.b.state === 'bound') judged.push({ x, before: read(x.b.els[0], Object.keys(x.rule.set)) });
    }
  }
  status = plan.map(({ mod, rules }) => ({
    id: mod.id, label: mod.label, where: mod.where, preview: mod === trial,
    rules: rules.map((x) => {
      const { rule, i, b } = x;
      const token = `${mod.id}.${i}`;
      if (b.state === 'bound') {
        for (const el of b.els) stamp(el, token);
        const decl = Object.entries(rule.set).map(([p, v]) => `  ${p}: ${v} !important;`);
        css.push(`[${M.ATTR}~="${token}"] {\n${decl.join('\n')}\n}`);
      }
      x.status = { target: rule.target, every: rule.match === 'all', set: rule.set, token,
                   state: b.state, n: b.n, el: b.els ? b.els[0] : null };
      return x.status;
    }),
  }));
  let sheet = document.getElementById(M.STYLE_ID);
  if (css.length) {
    if (!sheet) {
      sheet = document.createElement('style');
      sheet.id = M.STYLE_ID;
      (document.head || document.documentElement).appendChild(sheet);
    }
    const text = css.join('\n');
    if (sheet.textContent !== text) sheet.textContent = text;
  } else if (sheet) sheet.remove();
  for (const { x, before } of judged) {
    const el = x.b.els[0];
    if (!steady(el)) continue;   // cannot tell; say nothing rather than guess
    const after = read(el, Object.keys(before));
    const idle = Object.keys(before).filter((p) => before[p] !== '' && before[p] === after[p]);
    if (idle.length) x.status.idle = idle;
  }
  Engine.onChange?.();
}

/** Anything a re-render could have broken: a rule that never bound, or a
 *  single bound element no longer in the document. */
const stale = () => status.some((m) => m.rules.some((r) =>
  r.state !== 'bound' || (!r.every && !r.el.isConnected)));

/**
 * A `match: "all"` rule on a page that keeps adding rows: stamp the new
 * matches without repainting everything. Unstamping and restamping a
 * thousand cells every REBIND_MS on a live table is the cost a rule this
 * broad must not have. A rule whose matches went to zero, or past
 * MAX_MATCH, has changed state, so that one takes the full paint.
 */
function topUp() {
  const root = overlay();
  let moved = false;
  for (const m of status) {
    for (const r of m.rules) {
      if (!r.every || r.state !== 'bound') continue;
      let found;
      try { found = document.querySelectorAll(r.target); } catch { found = []; }
      const page = [...found].filter((e) => !(root && root.contains(e)));
      if (!page.length || page.length > M.MAX_MATCH) { paint(); return; }
      for (const el of page) stamp(el, r.token);
      if (page.length !== r.n) { r.n = page.length; r.el = page[0]; moved = true; }
    }
  }
  if (moved) Engine.onChange?.();
}

function onMutations(records) {
  const root = overlay();
  const sheet = document.getElementById(M.STYLE_ID);
  if (records.every((r) => (root && root.contains(r.target)) || r.target === sheet ||
                           (sheet && r.target === sheet.parentNode && [...r.addedNodes, ...r.removedNodes].every((n) => n === sheet)))) return;
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    Engine.onSettle?.();          // the app checks for a route change first
    if (stale()) paint();
    else topUp();
  }, M.REBIND_MS);
}

export const Engine = {
  /** Called after every paint: the status changed. */
  onChange: null,
  /** Called before a throttled re-bind check: the app re-reads its route. */
  onSettle: null,

  /** The saved mods that apply on this page, lowest priority first. */
  use(list) { saved = list.slice(); paint(); },
  /** Put a mod on trial (null to take it off). Painted, never stored. */
  preview(mod) { trial = mod || null; paint(); },
  trial: () => trial,
  /** What the last paint found. Elements included — the app packs them. */
  status: () => status,

  /** Keep watching for re-renders while `on`. The app turns this on while
   *  the ORIGIN has any mod, not only this route's: a single-page app can
   *  navigate onto a route that has one without ever reloading. */
  watch(on) {
    if (on && !observer && typeof MutationObserver === 'function') {
      observer = new MutationObserver(onMutations);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } else if (!on && observer) {
      observer.disconnect();
      observer = null;
      clearTimeout(timer);
      timer = null;
    }
  },
};
