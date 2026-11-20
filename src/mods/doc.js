/* ======================================================================
  MODS · DOC — one mod, as stored, as exported, as an AI writes it

     {
       "format": 1,
       "id": "compact-loads",               // lowercase, digits, hyphens
       "label": "Compact loads table",      // 1–40 characters
       "description": "…",                  // optional, at most 160
       "where": { "path": "/loads" },        // this page only, or "*" for the whole site
       "rules": [
         { "target": "#loads > table", "set": { "font-size": "13px" } },
         { "target": "div.promo-banner", "set": { "display": "none" } },
         { "target": "td", "match": "all", "set": { "padding": "4px" } }
       ]
     }

     The ORIGIN is not in the document: a mod is stored under the origin it
     was saved on, so a mod for one site cannot be pointed at another. The
     export adds the origin for the reader's sake.

     `target` is an ADDRESS, the same kind U.selectorOf writes: the engine
     looks it up and binds the rule only when it names exactly one element.
     `"match": "all"` says the author MEANT many ("every cell of this
     table"): the rule then binds every element the target names, up to
     CONFIG.MODS.MAX_MATCH. It is a different claim, so it has to be said;
     an address that happens to match several elements is still ambiguous
     unless it says so.
     It is never written into a stylesheet. The engine stamps the element it
     found and writes its own selector for the stamp, so an address can only
     ever pick an element, never become CSS.

     Fields the engine does not read are refused, not ignored. A field
     nobody honours is a promise nobody keeps, and the person who wrote it
     (or the model) is better told than left to wonder why it did nothing.
   ====================================================================== */
import { CONFIG } from '../core/config.js';
import { checkValue } from './grammar.js';

export const MOD_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const FIELDS = ['format', 'id', 'label', 'description', 'where', 'rules'];
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Does the browser read `target` as a selector at all? Asked of an empty
 *  fragment, so the answer costs nothing and touches nothing. */
function parses(target) {
  try { document.createDocumentFragment().querySelector(target); return true; } catch { return false; }
}

function checkRule(rule, i, errors) {
  const at = `rules[${i}]`;
  if (!isRecord(rule)) { errors.push(`${at}: not an object`); return null; }
  for (const k of Object.keys(rule)) if (!['target', 'set', 'match'].includes(k)) errors.push(`${at}.${k}: not a field a rule has`);
  if (rule.match !== undefined && rule.match !== 'one' && rule.match !== 'all')
    errors.push(`${at}.match: "one" (the default) or "all"`);
  const t = typeof rule.target === 'string' ? rule.target.trim() : '';
  if (!t || t.length > CONFIG.MODS.MAX_TARGET) errors.push(`${at}.target: an address of 1–${CONFIG.MODS.MAX_TARGET} characters`);
  else if (/debug-overlay/.test(t)) errors.push(`${at}.target: the overlay's own elements are not the page's to change`);
  else if (!parses(t)) errors.push(`${at}.target: not a selector the browser can read`);
  if (!isRecord(rule.set)) { errors.push(`${at}.set: not an object`); return null; }
  const entries = Object.entries(rule.set);
  if (!entries.length || entries.length > CONFIG.MODS.MAX_PROPS)
    errors.push(`${at}.set: 1–${CONFIG.MODS.MAX_PROPS} declarations`);
  const set = {};
  for (const [prop, value] of entries) {
    const c = checkValue(prop, value);
    if (c.ok) set[prop] = c.value;
    else errors.push(`${at}.set.${prop}: ${c.reason}`);
  }
  return rule.match === 'all' ? { target: t, match: 'all', set } : { target: t, set };
}

/**
 * `{ ok, errors, mod }`: the mod as the engine may paint it (values
 * normalised, nothing else changed), or every reason it may not, each naming
 * its field. One bad value refuses the whole mod. A mod is something a
 * person decides to keep, and keeping nine-tenths of what they saw in
 * preview is not what they decided.
 */
export function validateMod(raw) {
  const errors = [];
  if (!isRecord(raw)) return { ok: false, errors: ['not an object'] };
  for (const k of Object.keys(raw)) if (!FIELDS.includes(k)) errors.push(`${k}: not a field a mod has`);
  if (raw.format !== 1) errors.push('format: must be 1');
  if (typeof raw.id !== 'string' || !MOD_ID.test(raw.id))
    errors.push('id: lowercase letters, digits and hyphens, 1–40, not starting with a hyphen');
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  if (!label || label.length > CONFIG.MODS.LABEL) errors.push(`label: 1–${CONFIG.MODS.LABEL} characters`);
  if (raw.description !== undefined &&
      (typeof raw.description !== 'string' || raw.description.length > CONFIG.MODS.DESCRIPTION))
    errors.push(`description: at most ${CONFIG.MODS.DESCRIPTION} characters`);
  const path = isRecord(raw.where) ? raw.where.path : undefined;
  if (typeof path !== 'string' || !(path === '*' || (path.startsWith('/') && path.length <= CONFIG.MODS.MAX_TARGET)))
    errors.push('where.path: "*" for the whole site, or a path starting with "/"');
  if (isRecord(raw.where)) for (const k of Object.keys(raw.where)) if (k !== 'path') errors.push(`where.${k}: not a field where has`);
  if (!Array.isArray(raw.rules) || !raw.rules.length || raw.rules.length > CONFIG.MODS.MAX_RULES) {
    errors.push(`rules: 1–${CONFIG.MODS.MAX_RULES} rules`);
    return { ok: false, errors };
  }
  const rules = raw.rules.map((r, i) => checkRule(r, i, errors));
  if (errors.length) return { ok: false, errors };
  const mod = { format: 1, id: raw.id, label, where: { path }, rules };
  if (raw.description) mod.description = raw.description;
  return { ok: true, errors: [], mod };
}

/** Does `mod` apply on `path`? Exact, or the whole site. */
export const appliesOn = (mod, path) => mod.where.path === '*' || mod.where.path === path;
