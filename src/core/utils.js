  /* ======================================================================
     UTILS — pure helpers
     ====================================================================== */
  import { CONFIG } from './config.js';

  /* Where a person types: fields, and regions they can edit. */
  const EDITABLE = '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
  const TYPED = `input, textarea, select, ${EDITABLE}`;

  /** `el`'s words without anything typed into it. The common case (nothing
   *  typed inside) is the browser's own innerText; only a container that
   *  holds a field is walked, so a hover over an ordinary card pays nothing. */
  function wordsOf(el) {
    if (el.matches?.(TYPED) || el.closest?.(EDITABLE)) return '';
    if (!el.querySelector?.(TYPED)) return el.innerText || el.textContent || '';
    let t = '';
    const walk = el.ownerDocument.createTreeWalker(el, 0x1 | 0x4, {   // elements, text
      acceptNode: (n) => (n.nodeType === 1 && n.matches(`${TYPED}, script, style`) ? 2 : 1),   // REJECT : ACCEPT
    });
    // a label is a few words: stop once there are more than it can show
    for (let n = walk.nextNode(); n && t.length < 200; n = walk.nextNode()) if (n.nodeType === 3) t += n.data + ' ';
    return t;
  }

  export const U = {
    /**
     * Math.round breaks ties toward +Infinity, so +2.5 became 3 (off a 2px
     * grid) and -2.5 became -2 (on it) — the SIGN of a half-pixel decided the
     * verdict rather than its distance from the grid. Fractional computed
     * margins are ordinary on fractional-DPR displays. Half away from zero
     * treats a margin and its mirror image alike.
     */
    px: (v) => {
      const n = parseFloat(v) || 0;
      return Math.sign(n) * Math.round(Math.abs(n));
    },

    /**
     * Anything the PAGE controls has to come through here before it is
     * interpolated into badge markup, because badges reach the DOM through
     * innerHTML. An element's id is page-authored text, and a hostile — or
     * merely careless — one closed the span and opened a tag of its own.
     */
    esc: (s) => String(s).replace(/[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    // `dec` is a decorator, (n) => html, handed in by the caller. UTILS never
    // reads State, and never learns what decorating a number means.
    mark: (n, dec) => (dec ? dec(n) : `${n}`),

    four(cs, prop, dec) {
      const t = U.px(cs[prop + 'Top']), r = U.px(cs[prop + 'Right']),
            b = U.px(cs[prop + 'Bottom']), l = U.px(cs[prop + 'Left']);
      if (!t && !r && !b && !l) return null;
      if (t === b && r === l)
        return t === r ? [U.mark(t, dec)] : [U.mark(t, dec), U.mark(r, dec)];
      return [U.mark(t, dec), U.mark(r, dec), U.mark(b, dec), U.mark(l, dec)];
    },
    fourPlain(cs, prop) {
      return {
        t: U.px(cs[prop + 'Top']), r: U.px(cs[prop + 'Right']),
        b: U.px(cs[prop + 'Bottom']), l: U.px(cs[prop + 'Left']),
      };
    },
    radius(cs) {
      const c = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft']
        .map((k) => U.px(cs['border' + k + 'Radius']));
      if (!c.some(Boolean)) return null;
      return c.every((v) => v === c[0]) ? `${c[0]}` : c.join('/');
    },
    /**
     * An id a person chose is the best address there is. A generated one is
     * the worst: React and base-ui emit things like `base-ui-:r1t9:`, which
     * changes on the next render, so a report that says #base-ui-:r1t9: names
     * an element nobody can find twice. A bare CSS identifier is the test —
     * a colon is not legal in one unescaped, so nobody typed it.
     */
    stableId: (id) => /^[A-Za-z][\w-]*$/.test(id),
    /**
     * A name, written so a selector parser reads it back as exactly that
     * name: the CSSOM's serialize-an-identifier. It is here rather than
     * CSS.escape because jsdom has none, and an address must not depend on
     * where it was written. Utility CSS made the unescaped form the COMMON
     * case. `w-1/2`, `md:flex` and `hover:bg-blue-500` are each one class to
     * the page and an invalid selector raw, so a pin kept on one could not be
     * found again after the reload, and Ctrl+C handed DevTools a selector it
     * refused.
     */
    ident(name) {
      const s = String(name);
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        const digit = c >= 0x30 && c <= 0x39;
        if (c === 0) out += '\uFFFD';
        // a control character, or a digit where an identifier may not start
        // (first, or second after a hyphen), becomes a hex escape
        else if (c <= 0x1f || c === 0x7f ||
                 (digit && (i === 0 || (i === 1 && s.charCodeAt(0) === 0x2d))))
          out += `\\${c.toString(16)} `;
        else if (i === 0 && c === 0x2d && s.length === 1) out += '\\-';
        else if (c >= 0x80 || digit || c === 0x2d || c === 0x5f ||
                 (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) out += s[i];
        else out += '\\' + s[i];
      }
      return out;
    },
    /**
     * One element's own step in an address. It is the element's id when a
     * person chose it (`useId` is how selectorOf refuses an id the page gave
     * twice). Otherwise it is the tag, two of the classes, and, when the tag
     * repeats among the element's siblings, which one it is. That last part
     * makes a step name exactly ONE child of its parent, whatever the classes
     * say. Whether the whole chain names one element anywhere else is
     * selectorOf's question; a list row that shows only the leaf asks this
     * and pays for no lookup.
     */
    partOf(e, useId = !!(e.id && U.stableId(e.id))) {
      if (useId) return '#' + e.id;
      // localName, not tagName lowercased: an SVG <linearGradient> keeps its
      // case, and a type selector matches a foreign element case-sensitively
      let s = U.ident(e.localName);
      // an id the page repeated still says which element a person meant, so
      // it qualifies the step instead of anchoring the address
      if (e.id && U.stableId(e.id)) s += '#' + e.id;
      const cls = [...e.classList].filter((c) => !c.startsWith('debug-overlay-')).slice(0, 2);
      if (cls.length) s += '.' + cls.map((c) => U.ident(c)).join('.');
      /* WALKED, not collected. `[...p.children].filter(…)` copies every
         sibling into an array to answer two small questions: which position
         this one is, and whether there is more than one of its tag. On a list
         with two thousand children that is an allocation and three passes
         per call, and this runs for every finding a report prints as well as
         for every row of a findings list. Counting backwards gives the index;
         the forward scan stops at the first match it needs. */
      if (e.parentElement) {
        let idx = 1, more = false;
        for (let x = e.previousElementSibling; x; x = x.previousElementSibling)
          if (x.tagName === e.tagName) idx++;
        for (let x = e.nextElementSibling; x && !more; x = x.nextElementSibling)
          if (x.tagName === e.tagName) more = true;
        if (idx > 1 || more) s += `:nth-of-type(${idx})`;
      }
      return s;
    },
    /**
     * An ADDRESS: a selector that finds this element and no other.
     *
     * Every caller hands it to something that will LOOK IT UP: the reload
     * that restores a pin, a report pasted into DevTools, an AI that pins by
     * it. The old three-step chain did not promise that. Two rows of the
     * same markup gave both buttons one address, and a pin kept on the second
     * came back on the first, silently. So the address is checked, not
     * assumed:
     *   · an id anchors the walk only if the page gave it ONCE. dupid exists
     *     because pages do not always do that;
     *   · each step names one child of its parent (partOf), so a chain that
     *     the document matches once names exactly this element;
     *   · past CONFIG.SELECTOR_DEPTH it climbs only while the chain still
     *     matches more than one element. At the root it matches one by
     *     construction.
     * Below the depth the only lookups are by id, the cheapest a document
     * has. Past it, there is one lookup per step.
     */
    selectorOf(el) {
      const root = el.getRootNode ? el.getRootNode() : null;
      const scope = root && root.querySelectorAll ? root : el.ownerDocument;
      const one = (sel) => {
        try { return scope.querySelectorAll(sel).length === 1; } catch { return false; }
      };
      const chain = [];
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        // only a real id ends the walk. A generated one anchors nothing,
        // and one the page repeated anchors two
        const id = !!(e.id && U.stableId(e.id)) && one('#' + e.id);
        chain.unshift(U.partOf(e, id));
        if (id) break;
        if (chain.length >= CONFIG.SELECTOR_DEPTH && one(chain.join(' > '))) break;
      }
      return chain.join(' > ');
    },
    // human-readable name for a pin row: the element's own text, else a selector
    /**
     * A short name for `el`: its words, else its tag. WHAT A PERSON TYPED IS
     * NOT A NAME. A field's own text and an editable region's text are left
     * out, and a container holding either is read around them. This label
     * reaches the panel's rows, the report and the AI door's pin list, so
     * reading the whole text content put whatever was typed into an editable
     * region inside a pinned card into all three.
     */
    labelOf(el) {
      const t = wordsOf(el).trim().replace(/\s+/g, ' ');
      if (t) return t.length <= 34 ? t : t.slice(0, 31) + '…';
      const cls = [...el.classList].filter((c) => !c.startsWith('debug-overlay-'))[0];
      return el.tagName.toLowerCase() + (el.id ? '#' + el.id : cls ? '.' + cls : '');
    },
    /**
     * `r` is a getter: a rule that only reads colours never pays for a
     * layout read, which over a whole page is thousands of them. `cs` can be
     * handed in by a caller that has already read it.
     */
    info(el, cs) {
      let r = null;
      return {
        el,
        cs: cs || getComputedStyle(el),
        get r() { return r || (r = el.getBoundingClientRect()); },
      };
    },
    gap(a, b) {
      const dx = Math.max(a.left - b.right, b.left - a.right, 0);
      const dy = Math.max(a.top - b.bottom, b.top - a.bottom, 0);
      return { dx: Math.round(dx), dy: Math.round(dy), d: Math.round(Math.hypot(dx, dy)) };
    },
    rectOf: (x, y, w, h) => ({ l: x, t: y, r: x + w, b: y + h }),
    overlap: (a, b) =>
      Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
      Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)),
  };
  // Colour and contrast helpers used to live here. Every one of them had a
  // single caller, and reading a colour properly needs a canvas — which this
  // file may not create. They moved into the tool that owns the subject.
