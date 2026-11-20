/* ======================================================================
  THE PERSON'S KEY AND MODEL — kept here, sent one place.

     The chat runs on the person's OWN API key, from Anthropic or from
     OpenAI, typed into this panel by hand. It is kept in this page's
     localStorage, the extension's own origin: no web page can read it, and
     neither can the content script that runs inside one. It is sent to its
     own provider's host and nowhere else, and it is never written into a
     page, a log or a message to the page.

     A SUBSCRIPTION is not a way in, and that is not ours to change.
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

/** Whose key this is, read off the key: Anthropic's start sk-ant-, and
 *  OpenAI's every other sk- (project, service-account and legacy keys). */
export const providerOf = (key) => (/^sk-ant-/i.test(key) ? 'anthropic' : /^sk-/i.test(key) ? 'openai' : null);

/** Why `raw` cannot be used as an API key, or '' if it can. Beyond whose it
 *  is, the provider is the judge of a key: a stricter format check here
 *  would refuse the day a provider changes its format. */
export function keyProblem(raw) {
  const k = String(raw || '').trim();
  if (!k) return 'paste a key first';
  if (/\s/.test(k)) return 'a key has no spaces in it — paste it again';
  if (/^sk-ant-(oat|ort|sid)/i.test(k)) {
    return 'that is a Claude sign-in token, not an API key. This chat needs an API key from ' +
           'console.anthropic.com — a subscription cannot be used here';
  }
  if (/^sk-ant-admin/i.test(k)) return 'that is an Admin API key; it cannot send messages — use an ordinary API key';
  if (/^sk-admin-/i.test(k)) return 'that is an OpenAI admin key; it cannot send messages — use a project API key';
  if (!providerOf(k)) {
    return 'that is not an API key from Anthropic (sk-ant-…) or OpenAI (sk-…). A sign-in or session ' +
           'token from a chat app cannot be used here';
  }
  return '';
}

const modelsOf = (provider) => (AI.PROVIDERS[provider] || { models: [] }).models;

export const Prefs = {
  key: () => (typeof read().key === 'string' ? read().key : ''),
  /** The provider of the key in use, or null with no key. */
  provider: () => providerOf(Prefs.key()),
  /** Keep a key. Returns the reason it was not kept, or ''. */
  setKey(raw) {
    const why = keyProblem(raw);
    if (why) return why;
    return write({ ...read(), key: String(raw).trim() }) ? '' : 'this browser would not store it';
  },
  forget() { const s = read(); delete s.key; write(s); },
  /** The chosen model, if it is one of this provider's; else its first. */
  model() {
    const list = modelsOf(Prefs.provider());
    const chosen = (read().models || {})[Prefs.provider()];
    return (list.find((m) => m.id === chosen) || list[0] || {}).id || '';
  },
  setModel(id) {
    const p = Prefs.provider();
    if (!modelsOf(p).some((m) => m.id === id)) return;
    const s = read();
    write({ ...s, models: { ...(s.models || {}), [p]: id } });
  },
};
