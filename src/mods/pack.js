/* ======================================================================
  MODS · PACK — mods as a file one person hands another

     {
       "kind": "debug-overlay-mods",   // what the file is, before anything is believed
       "format": 1,                    // the shape of THIS object, not of a mod
       "origin": "https://example.com",// the site the mods were made on
       "exported": "2026-11-20T09:30:00.000Z",
       "by": "Debug Overlay v3.8.205",
       "source": "export",             // how the file came to be
       "mods": [ …mod documents, exactly as mods/doc.js holds them… ]
     }

     Sharing by file comes first, and a shared gallery may come later. The
     format is shaped so that a gallery needs no second one. `kind` and
     `format` let any reader refuse what it cannot read, by name. `origin`
     ties the mods to the site their addresses were written for. `source`
     is the provenance a gallery would extend (who published it, how it was
     checked); today it is only ever "export".

     A PACKAGE IS SOMEONE ELSE'S TEXT. Every mod in it goes through
     validateMod again, exactly like a document typed by an AI, and a
     package made for another site is refused whole: an address means
     nothing on a page it was not written for.
   ====================================================================== */
import { CONFIG } from '../core/config.js';
import { validateMod } from './doc.js';

export const PACKAGE_KIND = 'debug-overlay-mods';
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The package for `mods`, kept on `origin`. */
export const pack = (mods, { origin, version, exported }) => ({
  kind: PACKAGE_KIND, format: 1, origin, exported, by: `Debug Overlay v${version}`,
  source: 'export', mods,
});

/** The file name a package downloads under: the site's host, so two
 *  sites' exports never land on one name. */
export const fileName = (origin) =>
  `mods-${String(origin).replace(/^[a-z]+:\/\//i, '').replace(/[^a-z0-9.-]+/gi, '-')}.zip`;

const cell = (s) => String(s).replace(/\|/g, '\\|');

/**
 * The README beside mods.json: what each mod changes, where, and what the
 * page made of it when it was exported, for a person deciding whether to
 * import it. `status` is the engine's view of this page (mods painted
 * elsewhere on the site have none).
 */
export function readme(pkg, status) {
  const seen = new Map(status.map((m) => [m.id, m]));
  const n = pkg.mods.length;
  const out = [
    `# Mods for ${pkg.origin}`, '',
    `Exported ${pkg.exported.slice(0, 10)} from ${pkg.by}. ${n} mod${n === 1 ? '' : 's'}.`, '',
    `To use them: open ${pkg.origin} with Debug Overlay installed, open the Mods list ` +
    '(the side panel, or the MOD chip on the bar) and choose "Import a mods package". ' +
    'Every value is checked again on import; one the grammar does not admit is refused.', '',
  ];
  for (const m of pkg.mods) {
    const st = seen.get(m.id);
    out.push(`## ${m.label} (\`${m.id}\`)`, '');
    if (m.description) out.push(m.description, '');
    out.push(`Where: ${m.where.path === '*' ? 'every page of the site' : m.where.path}`, '',
             '| Target | Sets | On export |', '| --- | --- | --- |');
    m.rules.forEach((r, i) => {
      const sets = Object.entries(r.set).map(([p, v]) => `${p}: ${v}`).join('; ');
      const s = st && st.rules[i];
      const was = !s ? 'not on the exporting page'
        : s.state === 'ambiguous' ? `matched ${s.n} elements, not applied`
          : s.state === 'too-many' ? `matched ${s.n} elements, too broad, not applied`
            : s.state === 'bound' && r.match === 'all' ? `bound to ${s.n} elements` : s.state;
      out.push(`| \`${cell(r.target)}\` | ${cell(sets)} | ${was} |`);
    });
    out.push('');
  }
  return out.join('\n');
}

/**
 * `raw` (the parsed mods.json) → `{ mods, refused, errors }`. `errors` are
 * reasons the PACKAGE cannot be used at all; `refused` names each mod that
 * failed the grammar, with its first reason. The rest are ready to keep.
 */
export function unpack(raw, origin) {
  if (!isRecord(raw) || raw.kind !== PACKAGE_KIND) return { mods: [], refused: [], errors: ['not a Debug Overlay mods package'] };
  if (raw.format !== 1) return { mods: [], refused: [], errors: [`package format ${raw.format} — this build reads format 1`] };
  if (raw.origin !== origin) return { mods: [], refused: [], errors: [`made for ${raw.origin}; this page is ${origin}`] };
  if (!Array.isArray(raw.mods) || !raw.mods.length || raw.mods.length > CONFIG.MODS.MAX_PACKAGE_MODS) {
    return { mods: [], refused: [], errors: [`a package holds 1–${CONFIG.MODS.MAX_PACKAGE_MODS} mods`] };
  }
  const mods = [], refused = [];
  for (const doc of raw.mods) {
    const v = validateMod(doc);
    if (v.ok) mods.push(v.mod);
    else refused.push({ id: isRecord(doc) && typeof doc.id === 'string' ? doc.id : '(no id)', why: v.errors[0] });
  }
  return { mods, refused, errors: [] };
}
