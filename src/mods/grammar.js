/* ======================================================================
  MODS · GRAMMAR — the one place a mod's text is believed

     A mod is DATA. The engine owns every selector and writes every
     declaration itself. What a mod contributes is a property name from
     PROPS and a value its kind admits, and nothing else in a mod ever
     reaches a stylesheet. A value that can close a declaration is code the
     moment it can, so this boundary exists from the first commit rather
     than being added once there is input to be nervous about. 4truck's
     engine draws the same line in its kinds.

     Every kind is an ANCHORED pattern over a closed character set. None of
     them admits `;` `{` `}` `\` `<` `>` `@` `!` or `*`, so no value can end
     its declaration, open a block, write an escape or a comment, or add
     !important itself (the engine adds it). None admits a nested `(`, so no
     value can reach for anything: not url(), not var() (the page's own
     tokens), not attr(), image() or expression(). Quotes appear only in a
     font stack, and only as a whole, balanced family name.

     The vocabulary is small on purpose. It covers what "make this page
     easier for me to use" needs: colour, type, spacing, size, shape,
     visibility and order inside a flex row. Every entry is a capability
     someone can be told about (`describe()` is what the AI door hands a
     model), so an entry nobody can explain does not belong here.
   ====================================================================== */
import { CONFIG } from '../core/config.js';

const E = (words) => ({ kind: 'enum', words: words.split(' ') });
const COLOUR = { kind: 'colour' };
const LEN = { kind: 'length' };
const LEN_AUTO = { kind: 'length', words: ['auto'] };
const LEN_MAX = { kind: 'length', words: ['none'] };
const SIDE = { kind: 'length', words: ['auto'], negative: true };
const FOUR = { kind: 'lengths' };
const FLEX = 'normal start end center flex-start flex-end';

/** What a mod may set, and the kind each value is held to. */
export const PROPS = {
  'color': COLOUR, 'background-color': COLOUR, 'border-color': COLOUR, 'outline-color': COLOUR,
  'font-family': { kind: 'fontstack' },
  'font-size': LEN,
  'font-weight': E('normal bold bolder lighter 100 200 300 400 500 600 700 800 900'),
  'font-style': E('normal italic oblique'),
  'line-height': { kind: 'lineheight', words: ['normal'] },
  'letter-spacing': { kind: 'length', words: ['normal'], negative: true },
  'text-transform': E('none uppercase lowercase capitalize'),
  'text-align': E('left right center justify start end'),
  'text-decoration-line': E('none underline overline line-through'),
  'white-space': E('normal nowrap pre pre-wrap pre-line'),
  'padding': FOUR, 'padding-top': LEN, 'padding-right': LEN, 'padding-bottom': LEN, 'padding-left': LEN,
  'margin': { kind: 'lengths', words: ['auto'], negative: true },
  'margin-top': SIDE, 'margin-right': SIDE, 'margin-bottom': SIDE, 'margin-left': SIDE,
  'gap': LEN, 'row-gap': LEN, 'column-gap': LEN,
  'width': LEN_AUTO, 'height': LEN_AUTO, 'min-width': LEN_AUTO, 'min-height': LEN_AUTO,
  'max-width': LEN_MAX, 'max-height': LEN_MAX,
  'border-radius': FOUR, 'border-width': FOUR, 'border-style': E('none solid dashed dotted double'),
  'box-shadow': E('none'), 'text-shadow': E('none'),
  'display': E('none block inline inline-block flex inline-flex grid inline-grid'),
  'visibility': E('visible hidden'),
  'overflow': E('visible hidden auto scroll clip'),
  'opacity': { kind: 'number', min: 0, max: 1 },
  'flex-direction': E('row row-reverse column column-reverse'),
  'flex-wrap': E('nowrap wrap wrap-reverse'),
  'justify-content': E(`${FLEX} space-between space-around space-evenly stretch`),
  'align-items': E(`${FLEX} stretch baseline`),
  'order': { kind: 'number', min: -100, max: 100, integer: true },
};

const ok = (value) => ({ ok: true, value });
const no = (reason) => ({ ok: false, reason });
const NUM = '(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
const LENGTH = new RegExp(`^(-?)(${NUM})(px|rem|em|ch|%|vh|vw)$`, 'i');
const NUMBER = new RegExp(`^-?${NUM}$`);
const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOUR_FN = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([a-z0-9 .,%/+-]{1,80}\)$/i;
const NAMED = /^[a-z]{3,24}$/i;
const FAMILY = /^(?:"[A-Za-z0-9 _-]{1,48}"|'[A-Za-z0-9 _-]{1,48}'|[A-Za-z][A-Za-z0-9 _-]{0,47})$/;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function length(v, spec) {
  if (v === '0') return ok('0');
  const m = LENGTH.exec(v);
  if (!m) return no('not a length — 12px, 1.5rem, 50%');
  if (m[1] && !spec.negative) return no('may not be negative');
  const n = parseFloat(m[2]);
  const unit = m[3].toLowerCase();
  const most = unit === 'px' ? CONFIG.MODS.PX
    : unit === 'rem' || unit === 'em' || unit === 'ch' ? CONFIG.MODS.EM : CONFIG.MODS.PCT;
  if (n > most) return no(`past ${most}${unit}, the largest a mod may write`);
  return ok(`${m[1]}${m[2]}${unit}`);
}

/** One value checked against one kind. Words a spec lists are taken as
 *  they stand; everything else must match the kind's own pattern. */
const KINDS = {
  length,
  lengths(v, spec) {
    const parts = v.split(/\s+/);
    if (parts.length > 4) return no('at most four lengths');
    const out = [];
    for (const p of parts) {
      const r = spec.words && spec.words.includes(p.toLowerCase()) ? ok(p.toLowerCase()) : length(p, spec);
      if (!r.ok) return no(`${p}: ${r.reason}`);
      out.push(r.value);
    }
    return ok(out.join(' '));
  },
  number(v, spec) {
    if (!NUMBER.test(v)) return no('not a number');
    const n = parseFloat(v);
    if (spec.integer && !Number.isInteger(n)) return no('a whole number');
    if (n < spec.min || n > spec.max) return no(`between ${spec.min} and ${spec.max}`);
    return ok(String(n));
  },
  lineheight(v) {
    if (NUMBER.test(v) && !v.startsWith('-')) {
      return parseFloat(v) <= 10 ? ok(String(parseFloat(v))) : no('a multiplier of at most 10');
    }
    return length(v, {});
  },
  colour(v) {
    if (HEX.test(v) || COLOUR_FN.test(v) || NAMED.test(v)) return ok(v);
    return no('not a colour — #1a1a2e, rgb(…), oklch(…) or a colour name');
  },
  fontstack(v) {
    const faces = v.split(',').map((s) => s.trim());
    if (faces.length > CONFIG.MODS.MAX_FAMILIES) return no(`at most ${CONFIG.MODS.MAX_FAMILIES} faces`);
    const bad = faces.find((f) => !FAMILY.test(f));
    if (bad !== undefined) return no(`"${bad}" is not a face name`);
    return ok(faces.join(', '));
  },
  enum(v, spec) {
    return no(`one of: ${spec.words.join(' ')}`);   // a listed word was already taken
  },
};

/**
 * Is `raw` a value a mod may write for `prop`? `{ ok, value }` with the value
 * normalised, or `{ ok: false, reason }` naming what was wrong in words a
 * model can act on. Where the browser can be asked (CSS.supports), it has
 * the last word, so a value the grammar admits but the browser would drop
 * is refused here rather than saved as a change that never happens.
 */
export function checkValue(prop, raw) {
  if (!own(PROPS, prop)) return no(`${prop} is not a property a mod may set`);
  if (typeof raw !== 'string' && typeof raw !== 'number') return no('not a string');
  const v = String(raw).trim();
  if (!v) return no('empty');
  if (v.length > CONFIG.MODS.MAX_VALUE) return no(`longer than ${CONFIG.MODS.MAX_VALUE} characters`);
  const spec = PROPS[prop];
  const r = spec.words && spec.words.includes(v.toLowerCase()) ? ok(v.toLowerCase()) : KINDS[spec.kind](v, spec);
  if (r.ok && typeof CSS !== 'undefined' && CSS.supports && !CSS.supports(prop, r.value))
    return no(`the browser does not accept ${r.value} for ${prop}`);
  return r;
}

/* What each kind looks like, in words a model can write to. Bare kind names
   ("lengths", "fontstack") left the model guessing, and every wrong guess
   cost a refused preview and another paid step. Said once per kind, not per
   property, and written from the patterns above, so they cannot promise a
   form the grammar refuses. */
const FORMS = {
  length: '0, or a number with px, rem, em, ch, %, vh or vw: 14px, 1.25rem, 50%',
  lengths: '1 to 4 lengths separated by spaces, as in CSS shorthand: 4px 8px',
  number: 'a plain number within min and max: 0.8',
  lineheight: 'a multiplier of at most 10 (1.4) or a length (20px)',
  colour: '#rgb, #rrggbb or #rrggbbaa, a function such as rgb(…), hsl(…) or oklch(…) with plain numbers ' +
          'inside (never var() or a nested function), or a colour name',
  fontstack: 'up to 8 family names separated by commas, quoted when they hold spaces; end with a generic ' +
             'family (sans-serif, serif, monospace) because any other face shows only where it is installed',
  enum: 'exactly one of the words listed for it',
};

/** The vocabulary as a model needs it: each property, its kind, the words it
 *  takes and its bounds, and what each kind looks like. Plain data — the AI
 *  door sends it as it stands. */
export function describe() {
  const out = {};
  for (const [prop, spec] of Object.entries(PROPS)) {
    const d = { kind: spec.kind };
    if (spec.words) d.words = spec.words;
    if (spec.negative) d.negative = true;
    if (spec.kind === 'number') Object.assign(d, { min: spec.min, max: spec.max });
    out[prop] = d;
  }
  return { props: out, kinds: FORMS, words: 'a word listed for a property is always taken as it stands',
           bounds: { px: CONFIG.MODS.PX, em: CONFIG.MODS.EM, pct: CONFIG.MODS.PCT } };
}
