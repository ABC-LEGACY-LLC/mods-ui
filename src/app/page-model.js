/* ======================================================================
  PAGE MODEL — what an author needs to know about a page before changing it

     The AI door's `page` command. A model cannot see the page. Before it
     drafts a mod it needs three things:
       · the page as a whole: its ground, its ink, its type;
       · its PARTS, each with an ADDRESS a rule can bind to (header, nav,
         main, tables, headings, forms, and anything with a role);
       · its REPEATED components ("button.btn ×24"), because that is what a
         `match: "all"` rule is written against.
     Each part carries the few computed values a restyle starts from:
     colour, background, size, weight, face, corner.

     It is also the first piece of the page documenting itself, which is
     where this project is heading. It reads the RENDERED page the way
     every tool here does, so what it reports is what is on screen.

     WHAT THE PERSON POINTED AT comes first: `pinned` is every element they
     pinned, described like a part, with `like` naming the repeated
     component it is one of. Pinning is how a person says "this" to a model
     that cannot see their pointer, and an address read off the element they
     chose beats any address a model could guess from a description.

     WHAT IT NEVER SENDS: the value of any field. A part's text is its OWN
     text, read from its direct text nodes, never its descendants' text.
     The first version used U.labelOf, which reads textContent, and the
     test caught `main` reporting a textarea's contents inside its label.
     Fields and contenteditable regions are where a person types, so they
     are never read at all. This command's output leaves the browser for a
     model, and a password does not travel just because it is on screen.
   ====================================================================== */
import { CONFIG } from '../core/config.js';
import { State } from '../core/state.js';
import { U } from '../core/utils.js';

const P = CONFIG.PAGE_MODEL;
const PARTS = 'header, nav, main, aside, footer, form, table, h1, h2, h3, [role], dialog';
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const TEXT_MOST = 34;   // as long as a pin row's label, and as short

/** An element's own words: its direct text nodes, collapsed and cut short.
 *  Nothing from a descendant, nothing from a field or an editable region. */
function ownText(el) {
  if (FIELDS.has(el.tagName) || el.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')) return '';
  let t = '';
  for (const n of el.childNodes) if (n.nodeType === 3) t += n.data;
  t = t.trim().replace(/\s+/g, ' ');
  return t.length <= TEXT_MOST ? t : t.slice(0, TEXT_MOST - 1) + '\u2026';
}

const visible = (el) => {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  const cs = getComputedStyle(el);
  return cs.display === 'none' || cs.visibility === 'hidden' ? null : { r, cs };
};

/** The few values a restyle starts from, as the browser resolved them. */
const styleOf = (cs) => ({
  color: cs.color, background: cs.backgroundColor,
  font: `${cs.fontWeight} ${cs.fontSize} ${String(cs.fontFamily).split(',')[0].trim()}`,
  radius: cs.borderTopLeftRadius,
});

/** One part, as plain data. The text is the element's own, never a value. */
function partOf(el, v) {
  const text = ownText(el);
  const label = el.getAttribute('aria-label');
  return {
    address: U.selectorOf(el),
    tag: el.localName,
    ...(el.getAttribute('role') ? { role: el.getAttribute('role') } : {}),
    ...(label ? { label: label.slice(0, TEXT_MOST) } : {}),
    ...(text ? { text } : {}),
    box: [Math.round(v.r.width), Math.round(v.r.height)],
    style: styleOf(v.cs),
  };
}

export const PageModel = {
  read() {
    const root = document.getElementById(CONFIG.ROOT_ID);
    const ours = (el) => root && root.contains(el);
    const body = document.body;
    const bcs = body ? getComputedStyle(body) : null;

    const parts = [];
    for (const el of document.querySelectorAll(PARTS)) {
      if (parts.length >= P.MAX || ours(el)) continue;
      const v = visible(el);
      if (v) parts.push(partOf(el, v));
    }

    /* Repeats, counted over the first SCAN elements: tag + first class is
       the shape a component library stamps out. Reported only from
       REPEAT up, each with one example's address and its look. */
    const count = new Map();
    let scanned = 0;
    for (const el of (body ? body.getElementsByTagName('*') : [])) {
      if (++scanned > P.SCAN) break;
      if (ours(el) || FIELDS.has(el.tagName)) continue;
      const cls = [...el.classList].find((c) => !c.startsWith('debug-overlay-'));
      if (!cls) continue;
      const key = `${U.ident(el.localName)}.${U.ident(cls)}`;
      const seen = count.get(key);
      if (seen) seen.n++;
      else count.set(key, { selector: key, n: 1, el });
    }
    const repeats = [];
    for (const c of [...count.values()].filter((c) => c.n >= P.REPEAT).sort((a, b) => b.n - a.n)) {
      if (repeats.length >= P.MAX) break;
      const v = visible(c.el);
      if (v) repeats.push({ selector: c.selector, count: c.n, example: U.selectorOf(c.el), style: styleOf(v.cs) });
    }

    /* The person's pins, in pin order. `like` is the repeated component an
       element is one of, so "all of these" has a match-all selector to hand.
       ONLY WHILE THE OVERLAY IS ON: pins are drawn by the overlay, so with it
       off nothing on screen shows them, and "this" cannot mean a mark the
       person cannot see. */
    const repeated = new Set(repeats.map((r) => r.selector));
    const pinned = [];
    let pins = 0, unseen = 0;
    for (const p of (State.enabled ? State.pins : [])) {
      if (!p.el || !document.contains(p.el) || ours(p.el)) continue;
      pins++;
      if (pinned.length >= P.PINNED) continue;
      const v = visible(p.el);
      if (!v) { unseen++; continue; }
      const cls = [...p.el.classList].find((c) => !c.startsWith('debug-overlay-'));
      const like = cls && `${U.ident(p.el.localName)}.${U.ident(cls)}`;
      pinned.push({ pin: p.id, ...partOf(p.el, v), ...(like && repeated.has(like) ? { like } : {}) });
    }

    return {
      url: location.origin + location.pathname,
      title: document.title,
      viewport: [innerWidth, innerHeight],
      page: bcs ? styleOf(bcs) : null,
      pinned,
      ...(!State.enabled && State.pins.length
        ? { pinnedNote: `${State.pins.length} pinned, but the overlay is off, so no pin is on screen` } : {}),
      ...(pins > pinned.length ? { pinnedNote: `${pins} pinned, ${pinned.length} described` +
        (unseen ? ` · ${unseen} not rendered` : '') +
        (pins - pinned.length - unseen ? ` · ${pins - pinned.length - unseen} past the first ${P.PINNED}` : '') } : {}),
      parts,
      repeats,
      scanned: Math.min(scanned, P.SCAN),
      ...(scanned > P.SCAN ? { note: `repeats counted over the first ${P.SCAN} elements` } : {}),
    };
  },
};
