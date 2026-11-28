/* ======================================================================
  THE CHAT, DRAWN — one function per kind of line in the log.

     Everything here is TEXT. A reply is the model's words, and those words
     were written by a model that had just read a page somebody else wrote,
     so nothing a reply says ever becomes markup: every string goes in by
     textContent, and the only HTML is the structure built right here.

     The log is a list of items (chat.js owns them), each drawn into one
     node and patched in place as it changes: words stream into one, a tool
     line turns from "reading…" to a tick, a card turns from Keep/Discard to
     what the person chose.
   ====================================================================== */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/* What a tool line says, before and after. The model's own words carry the
   reasoning; these say what was DONE to the page, which is the part a
   person needs to be able to check. */
const TOOL_WORDS = {
  mods: ['checking the mods on this site…', () => 'read the mods on this site and their vocabulary'],
  page: ['reading the page…', (r) => (r && Array.isArray(r.parts)
    ? `read the page — ${r.parts.length} parts, ${(r.repeats || []).length} repeated components`
    : 'read the page')],
  mod_preview: ['previewing a mod…', (r) => `previewed “${(r && r.label) || 'a mod'}” on the page`],
  mod_discard: ['taking the preview off…', () => 'took the preview off the page'],
};

/** How a preview bound, in one line: what was painted, on how much, and
 *  what was not. */
export function bindingOf(status) {
  const rules = (status && status.rules) || [];
  const bound = rules.filter((r) => r.state === 'bound');
  const els = bound.reduce((k, r) => k + (r.matches || 1), 0);
  const lost = rules.length - bound.length;
  // a property the page overrides, or already shows, is not a change: say so
  const idle = bound.flatMap((r) => r.idle || []);
  return `${rules.length} rule${rules.length === 1 ? '' : 's'} · ` +
    `${bound.length} painted on ${els} element${els === 1 ? '' : 's'}` +
    (lost ? ` · ${lost} found no single element, not painted` : '') +
    (idle.length ? ` · ${idle.join(', ')} change${idle.length === 1 ? 's' : ''} nothing here` : '');
}

const CARD_WORDS = {
  trial: 'On the page now. Not kept until you say so.',
  keeping: 'Keeping…',
  discarding: 'Taking it off…',
  kept: 'Kept. It is painted on every visit from now on; take it off any time from the Mods list.',
  discarded: 'Discarded. The page is back as it was.',
  replaced: 'Replaced by the newer draft below.',
  gone: 'No longer on the page, so there is nothing to keep.',
};

function drawCard(item, on) {
  const n = el('div', 'card');
  n.append(el('div', 'ttl', item.label), el('div', 'det', item.detail), el('div', 'st'));
  const row = el('div', 'acts');
  const keep = el('button', 'mini keep', 'Keep');
  const drop = el('button', 'mini', 'Discard');
  keep.addEventListener('click', () => on.decide(item, true));
  drop.addEventListener('click', () => on.decide(item, false));
  row.append(keep, drop);
  n.append(row);
  return n;
}

export const View = {
  bindingOf,

  /** A fresh node for `item`, remembered on it so later patches find it. */
  draw(item, on) {
    let n;
    if (item.kind === 'card') n = drawCard(item, on);
    else n = el('div', item.kind);
    item.node = n;
    View.patch(item);
    return n;
  },

  /** Bring `item`'s node up to date with the item. */
  patch(item) {
    const n = item.node;
    if (!n) return;
    if (item.kind === 'tool') {
      const w = TOOL_WORDS[item.name] || [`${item.name}…`, () => item.name];
      n.dataset.state = item.state;
      n.textContent = item.state === 'run' ? w[0]
        : item.state === 'ok' ? '✓ ' + w[1](item.result)
          : `✗ ${item.name} refused — ${item.error || 'no reason given'}`;
      n.title = n.textContent;
    } else if (item.kind === 'card') {
      n.dataset.state = item.state;
      n.querySelector('.st').textContent = item.error ? `${item.error}` : CARD_WORDS[item.state] || '';
      n.querySelector('.acts').hidden = item.state !== 'trial';
    } else {
      if (item.tone) n.dataset.tone = item.tone;
      n.textContent = item.text;
    }
  },

  /** Tokens as a person reads them: 940, 12.3k. */
  tokens: (n) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n || 0)),
};
