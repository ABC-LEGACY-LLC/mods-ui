/* ======================================================================
  MODS · SHARE — a package as a FILE: out as a download, in from a picker

     Split out of app/mods.js because it is a second job: moving bytes
     between the page and the person's disk. app/mods.js stays the one door
     into the mods layer and calls this. It does not call back, so the two
     never import each other.

     OUT needs no permission. A blob link with `download` is how any page
     hands a person a file, and it works whether the click came from the
     bar or the side panel.

     IN is the one place a browser insists on a person. A file picker opens
     only from a click in the document that owns it. So an import started on
     the bar picks here, and one started in the side panel picks there and
     sends the bytes (`fromBase64`). Either way the bytes arrive as someone
     else's text, and mods/pack.js holds every mod in them to the grammar
     again before anything is kept.
   ====================================================================== */
import { CONFIG } from '../core/config.js';
import { ModStore } from '../mods/store.js';
import { pack, readme, unpack, fileName } from '../mods/pack.js';
import { zip, unzip } from '../mods/zip.js';

const ZIP_MAGIC = [0x50, 0x4b];   // "PK", the first bytes of every ZIP
const ACCEPT = '.zip,.json,application/zip,application/json';
const host = () => document.getElementById(CONFIG.ROOT_ID) || document.body || document.documentElement;

export const ModsShare = {
  /** The package for every mod kept on this site, its README and its file
   *  name. `status` is the engine's view of this page, for the README. */
  build(status) {
    const { mods } = ModStore.all();
    const pkg = pack(mods, { origin: location.origin, version: CONFIG.VERSION,
                             exported: new Date().toISOString() });
    return { file: fileName(location.origin), package: pkg, readme: readme(pkg, status) };
  },

  /** Hand the package to the browser as a ZIP download. */
  download(status) {
    const b = ModsShare.build(status);
    const enc = new TextEncoder();
    const data = zip([['mods.json', enc.encode(JSON.stringify(b.package, null, 2) + '\n')],
                      ['README.md', enc.encode(b.readme)]]);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = b.file;
    a.hidden = true;
    host().append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url));
    return { file: b.file, n: b.package.mods.length };
  },

  /** A file's bytes → the parsed package: mods.json from a ZIP, or a bare
   *  JSON file. Throws with a reason a person can read. */
  async read(bytes) {
    if (bytes.length > CONFIG.MODS.MAX_PACKAGE) throw new Error('larger than a package may be');
    let json = bytes;
    if (bytes[0] === ZIP_MAGIC[0] && bytes[1] === ZIP_MAGIC[1]) {
      json = (await unzip(bytes)).get('mods.json');
      if (!json) throw new Error('no mods.json inside — not a mods package');
    }
    try { return JSON.parse(new TextDecoder().decode(json)); } catch { throw new Error('mods.json is not valid JSON'); }
  },

  /** Keep every mod in a package that passes the grammar, in place of one
   *  with the same id. Throws if the package as a whole cannot be used. */
  keep(raw) {
    const { mods, refused, errors } = unpack(raw, location.origin);
    if (errors.length) throw new Error(errors[0]);
    const had = new Set(ModStore.all().mods.map((m) => m.id));
    for (const m of mods) ModStore.put(m);
    return { imported: mods.map((m) => m.id), replaced: mods.filter((m) => had.has(m.id)).map((m) => m.id), refused };
  },

  /** Ask the person for a file, from the click that started the import.
   *  Resolves what was kept, or null if they chose nothing. */
  pick() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = ACCEPT;
      input.hidden = true;
      const done = () => input.remove();
      input.addEventListener('cancel', () => { done(); resolve(null); });
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0];
        done();
        if (!f) { resolve(null); return; }
        try { resolve(ModsShare.keep(await ModsShare.read(new Uint8Array(await f.arrayBuffer())))); }
        catch (e) { reject(e); }
      });
      host().append(input);
      input.click();
    });
  },

  /** The side panel picked the file with its own click and sent its bytes. */
  async fromBase64(b64) {
    const bin = atob(String(b64 || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return ModsShare.keep(await ModsShare.read(bytes));
  },
};
