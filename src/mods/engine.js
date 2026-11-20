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

/** The one PAGE element `target` names, or why there is not one. */
function bind(target) {
  let all;
  try { all = document.querySelectorAll(target); } catch { return { state: 'invalid' }; }
  const root = overlay();
  const page = [...all].filter((e) => !(root && root.contains(e)));
  if (page.length === 1) return { state: 'bound', el: page[0] };
  return { state: page.length ? 'ambiguous' : 'missing', n: page.length };
}

function unstamp() {
  for (const e of document.querySelectorAll(`[${M.ATTR}]`)) e.removeAttribute(M.ATTR);
}

/** The mods being painted, in priority order. A preview REPLACES a saved mod
 *  with the same id: that is what editing one looks like before it is kept. */
const painted = () => (trial ? [...saved.filter((m) => m.id !== trial.id), trial] : saved.slice());

function paint() {
  unstamp();
  const css = [];
  status = painted().map((mod) => ({
    id: mod.id, label: mod.label, where: mod.where, preview: mod === trial,
    rules: mod.rules.map((rule, i) => {
      const b = bind(rule.target);
      if (b.state === 'bound') {
        const token = `${mod.id}.${i}`;
        const had = b.el.getAttribute(M.ATTR);
        b.el.setAttribute(M.ATTR, had ? `${had} ${token}` : token);
        const decl = Object.entries(rule.set).map(([p, v]) => `  ${p}: ${v} !important;`);
        css.push(`[${M.ATTR}~="${token}"] {\n${decl.join('\n')}\n}`);
      }
      return { target: rule.target, state: b.state, n: b.n, el: b.el || null };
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
  Engine.onChange?.();
}

/** Anything a re-render could have broken: a rule that never bound, or a
 *  bound element no longer in the document. */
const stale = () => status.some((m) => m.rules.some((r) => r.state !== 'bound' || !r.el.isConnected));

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
