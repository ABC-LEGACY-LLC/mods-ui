/* ======================================================================
  THE PERSON'S KEY AND MODEL — kept here, sent one place.

     The chat runs on the person's OWN Anthropic API key, typed into this
     panel by hand. It is kept in this page's localStorage, the extension's
     own origin: no web page can read it, and neither can the content script
     that runs inside one. It is sent to AI.HOST and nowhere else, and it is
     never written into a page, a log or a message to the page.

     A Claude SUBSCRIPTION is not a way in, and that is not ours to change.
     Anthropic's terms let no third party collect, store or pass on a
     Claude.ai sign-in or session token, so a token shaped like one is
     refused here with the reason, rather than accepted and stored. Someone
     with a subscription and Claude Code already has a door: the AI session
     below, over MCP, signed in through Anthropic's own flow.
   ====================================================================== */
import { AI } from './config.js';

const read = () => {
  try { return JSON.parse(localStorage.getItem(AI.KEY) || '{}') || {}; } catch { return {}; }
};
const write = (s) => {
  try { localStorage.setItem(AI.KEY, JSON.stringify(s)); return true; } catch { return false; }
};

/** Why `raw` cannot be used as an API key, or '' if it can. A key that only
 *  LOOKS wrong is let through: the API is the judge of a key, and a format
 *  check here would refuse the day Anthropic changes the format. These are
 *  the shapes that are certainly not one. */
export function keyProblem(raw) {
  const k = String(raw || '').trim();
  if (!k) return 'paste a key first';
  if (/\s/.test(k)) return 'a key has no spaces in it — paste it again';
  if (/^sk-ant-(oat|ort|sid)/i.test(k)) {
    return 'that is a Claude sign-in token, not an API key. This chat needs an API key from ' +
           'console.anthropic.com — a subscription cannot be used here';
  }
  if (/^sk-ant-admin/i.test(k)) return 'that is an Admin API key; it cannot send messages — use an ordinary API key';
  return '';
}

const known = (id) => AI.MODELS.some((m) => m.id === id);

export const Prefs = {
  key: () => (typeof read().key === 'string' ? read().key : ''),
  /** Keep a key. Returns the reason it was not kept, or ''. */
  setKey(raw) {
    const why = keyProblem(raw);
    if (why) return why;
    return write({ ...read(), key: String(raw).trim() }) ? '' : 'this browser would not store it';
  },
  forget() { const s = read(); delete s.key; write(s); },
  model: () => (known(read().model) ? read().model : AI.MODELS[0].id),
  setModel(id) { if (known(id)) write({ ...read(), model: id }); },
};
