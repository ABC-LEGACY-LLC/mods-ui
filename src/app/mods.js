/* ======================================================================
  MODS · APP — the doors into the mods layer

     src/mods/ knows how to hold a mod to the grammar, keep it and paint it.
     It knows nothing about the panel or the AI. This file is where the two
     faces reach it. The bar's chip and the 'mods' list (panel and side
     panel alike, through Controller.rows) and the AI door's mod_* commands
     all land on the functions below. There is one code path, so the panel
     and an AI cannot disagree about what is on the page.

     Authoring is the AI's in this first slice: it drafts a document,
     previews it on the real page, and saves it when the person agrees. The
     PERSON's controls are the ones that must exist from day one: seeing
     what changes this page, and taking any of it off. Both are on the
     panel, and both work with no AI connected.

     Mods apply whether or not the overlay is switched on. init() runs from
     boot before power is restored, because a page someone chose to change
     must look changed on every visit, not only while they are debugging it.
   ====================================================================== */
import { WebPanel } from '../ui/web-panel.js';
import { Engine } from '../mods/engine.js';
import { ModStore } from '../mods/store.js';
import { validateMod, appliesOn } from '../mods/doc.js';
import { describe } from '../mods/grammar.js';
import { ModsShare } from './mods-share.js';

let refused = [];
let elsewhere = 0;
let route = null;

function load() {
  const { mods, refused: r } = ModStore.all();
  refused = r;
  route = location.pathname;
  const here = mods.filter((m) => appliesOn(m, route));
  elsewhere = mods.length - here.length;
  Engine.watch(mods.length > 0 || refused.length > 0 || !!Engine.trial());
  Engine.use(here);
}

function announce() {
  const st = Engine.status();
  WebPanel.setMods?.({
    n: st.filter((m) => !m.preview).length,
    preview: st.some((m) => m.preview),
    trial: (Engine.trial() || {}).id || null,
    missed: st.reduce((k, m) => k + m.rules.filter((r) => r.state !== 'bound').length, 0),
  });
  ModsApp.onChange?.();
}

/** What an import did, said once, then shown: the store changed, so the
 *  page is painted from it again. */
function imported(r) {
  load();
  if (r) {
    const n = r.imported.length;
    WebPanel.flash?.(`${n} mod${n === 1 ? '' : 's'} imported` +
                     (r.refused.length ? ` · ${r.refused.length} refused by the grammar` : ''));
  }
  return r;
}
const refusedImport = (e) => { WebPanel.flash?.(`Import refused — ${e.message}`); };

/** A document as the author sent it, with `where` defaulted to THIS page:
 *  the narrowest scope is the safe one to assume. */
function prepared(raw) {
  const doc = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : raw;
  if (doc && typeof doc === 'object' && doc.where === undefined) doc.where = { path: location.pathname };
  const v = validateMod(doc);
  if (!v.ok) throw new Error(`mod refused — ${v.errors.join(' · ')}`);
  return v.mod;
}

/** One mod's status as plain data: elements stay on the page. Each rule
 *  carries what it SETS, so an author editing a kept mod sees what is there
 *  now. Without it, "a bit bigger" was drafted blind, and a preview under the
 *  same id replaced the kept mod with whatever subset the model remembered. */
const pack = (m) => ({
  id: m.id, label: m.label, where: m.where, preview: m.preview,
  rules: m.rules.map((r) => ({ target: r.target, ...(r.every ? { match: 'all' } : {}), set: r.set,
                               state: r.state, ...(r.n ? { matches: r.n } : {}),
                               ...(r.idle ? { idle: r.idle } : {}) })),
});
const statusOf = (id) => {
  const m = Engine.status().find((x) => x.id === id);
  return m ? pack(m) : null;
};

export const ModsApp = {
  /** Wired by boot: the list should follow a change. */
  onChange: null,

  init() {
    Engine.onChange = announce;
    // a single-page app changes route without a reload; which mods apply
    // depends on the path, so look again before every re-bind and on back/forward
    Engine.onSettle = () => { if (location.pathname !== route) load(); };
    addEventListener('popstate', () => Engine.onSettle());
    load();
  },

  /** The 'mods' view: one row per mod painted here, then any this build
   *  could not read. Activating a row pins the first element it changed. */
  rows() {
    const out = Engine.status().map((m) => {
      const bound = m.rules.filter((r) => r.state === 'bound');
      const lost = m.rules.filter((r) => r.state !== 'bound');
      const why = lost.map((r) => (r.state === 'ambiguous' ? `${r.target} matches ${r.n}`
        : r.state === 'too-many' ? `${r.target} matches ${r.n} — too broad to paint`
          : `${r.target} not found`));
      const n = m.rules.length;
      const els = bound.reduce((k, r) => k + r.n, 0);
      // a declaration the page overrides (or already shows) is named, not counted as a change
      const idle = bound.flatMap((r) => r.idle || []);
      const quiet = idle.length ? ` · ${idle.join(', ')} change${idle.length === 1 ? 's' : ''} nothing here` : '';
      return {
        tag: m.preview ? 'preview' : lost.length ? `${bound.length}/${n}` : 'on',
        label: m.label,
        detail: (lost.length ? why.join(' · ')
          : `${n} rule${n === 1 ? '' : 's'} on ${els} element${els === 1 ? '' : 's'} · ` +
            (m.where.path === '*' ? 'whole site' : 'this page')) + quiet,
        accent: m.preview ? 'review' : lost.length || idle.length ? 'warn' : undefined,
        el: bound.length ? bound[0].el : undefined,
        removable: true,
        rmTitle: m.preview ? 'Discard this preview — nothing was saved'
          : 'Remove this mod — the page goes back to how it was',
        mod: m.id, preview: m.preview,
      };
    });
    for (const r of refused) {
      out.push({ tag: 'refused', label: r.id, detail: r.why, accent: 'error', inert: true,
                 removable: true, rmTitle: 'Delete this mod — this build cannot read it', mod: r.id });
    }
    /* Files, the way mods travel between people. Export only when there is
       something to export; import always, because it is how a first mod can
       arrive with no AI at all. */
    const kept = Engine.status().filter((m) => !m.preview).length + elsewhere;
    if (kept) {
      out.push({ tag: '\u2913', label: 'Export this site\'s mods', action: 'export', activatable: true,
                 detail: `${kept} mod${kept === 1 ? '' : 's'} as a ZIP: mods.json and a README` });
    }
    out.push({ tag: '\u2912', label: 'Import a mods package', action: 'import', activatable: true,
               detail: 'a ZIP or mods.json exported for this site' });
    return out;
  },
  title() {
    const n = Engine.status().filter((m) => !m.preview).length;
    return { title: 'Mods',
             detail: `${n} on this page` + (elsewhere ? ` · ${elsewhere} elsewhere on this site` : '') +
                     ' · kept in this browser only' };
  },
  empty: () => (elsewhere
    ? `No mod changes this page — ${elsewhere} change${elsewhere === 1 ? 's' : ''} other pages of this site.`
    : 'No mod changes this page. An AI session can draft one; it is kept in this browser only.'),
  /** An Export or Import row was activated on the bar's list. (The side
   *  panel picks an import's file itself and arrives at importBase64.) */
  act(action) {
    if (action === 'export') {
      const z = ModsShare.download(Engine.status());
      WebPanel.flash?.(`${z.n} mod${z.n === 1 ? '' : 's'} exported — ${z.file}`);
    } else if (action === 'import') {
      ModsShare.pick().then(imported, refusedImport);
    }
  },
  importBase64: (b64) => ModsShare.fromBase64(b64).then(imported, refusedImport),
  /** The row's ✕: a preview is discarded, a kept mod is forgotten. */
  removeRow(row) {
    if (row.preview) ModsApp.discard();
    else ModsApp.remove(row.mod);
  },

  /* ---- the AI door's commands land here ---- */
  list: () => ({
    page: location.origin + location.pathname,
    mods: Engine.status().map(pack), elsewhere, refused,
    vocabulary: describe(),
  }),
  preview(raw) {
    const mod = prepared(raw);
    Engine.watch(true);
    Engine.preview(mod);
    return statusOf(mod.id);
  },
  /** Keep a mod: the one given, or the one on trial. */
  save(raw) {
    const trial = Engine.trial();
    const mod = raw !== undefined && raw !== null ? prepared(raw) : trial;
    if (!mod) throw new Error('nothing to save — send a mod, or preview one first');
    ModStore.put(mod);
    if (trial && trial.id === mod.id) Engine.preview(null);
    load();
    const here = appliesOn(mod, location.pathname);
    return { saved: mod.id, here, ...(here ? { status: statusOf(mod.id) } : {}) };
  },
  /** Every mod kept on this site as a package, with its README. */
  exported: () => ModsShare.build(Engine.status()),
  /** Keep the mods a package holds. Throws if the package cannot be used. */
  importPackage(raw) {
    let pkg = raw;
    if (typeof raw === 'string') {
      try { pkg = JSON.parse(raw); } catch { throw new Error('not valid JSON'); }
    }
    return imported(ModsShare.keep(pkg));
  },
  /** The PERSON's Keep or Discard, from the chat's card. It names the
   *  preview it was shown, and the page holds the truth: if that preview has
   *  been replaced or taken off since, nothing is kept in its place. */
  decide(id, keep) {
    const trial = Engine.trial();
    if (!trial || trial.id !== id) throw new Error('that preview is no longer on the page');
    return keep ? ModsApp.save() : ModsApp.discard();
  },
  discard() {
    const had = !!Engine.trial();
    Engine.preview(null);
    load();
    return { discarded: had };
  },
  remove(id) {
    const trial = Engine.trial();
    if (trial && trial.id === id) Engine.preview(null);
    const removed = ModStore.drop(id);
    load();
    return { removed };
  },
};
