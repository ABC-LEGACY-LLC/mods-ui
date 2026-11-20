/* ======================================================================
  MODS · STORE — the mods this browser keeps, per origin

     Through Store like everything else that persists, so it rides
     chrome.storage.local (the extension's own store, not the site's). One
     key per ORIGIN, holding a JSON list in priority order: the first mod is
     painted first, so a later one wins where two set the same property.

     Every document is validated again as it is read, because the grammar
     can tighten between builds. A document this build refuses is NOT
     dropped from storage. It is carried untouched and reported as refused,
     with its reason, so a later build that can read it again finds it
     where it was. An update must not take anything away; Settings.carried
     follows the same rule for settings.
   ====================================================================== */
import { CONFIG } from '../core/config.js';
import { Store } from '../core/state.js';
import { validateMod } from './doc.js';

const key = () => `${CONFIG.MODS.KEY}:${location.origin}`;

function raw() {
  try {
    const list = JSON.parse(Store.get(key()) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
const write = (list) => Store.set(key(), list.length ? JSON.stringify(list) : '');
const idOf = (doc) => (doc && typeof doc === 'object' ? doc.id : undefined);

export const ModStore = {
  /** Every mod kept for this origin: `{ mods, refused: [{ id, why }] }`. */
  all() {
    const mods = [], refused = [];
    for (const doc of raw()) {
      const v = validateMod(doc);
      if (v.ok) mods.push(v.mod);
      else refused.push({ id: typeof idOf(doc) === 'string' ? idOf(doc) : '(no id)', why: v.errors[0] });
    }
    return { mods, refused };
  },
  /** Keep `mod` (already validated). Replaces one with the same id IN PLACE,
   *  so editing a mod does not change which mods it outranks. */
  put(mod) {
    const list = raw();
    const i = list.findIndex((d) => idOf(d) === mod.id);
    if (i >= 0) list[i] = mod; else list.push(mod);
    write(list);
  },
  /** Forget the mod with this id, refused or not. True if one was there. */
  drop(id) {
    const list = raw();
    const kept = list.filter((d) => idOf(d) !== id);
    if (kept.length === list.length) return false;
    write(kept);
    return true;
  },
};
