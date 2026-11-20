/* ======================================================================
  THE CHAT — the person asks, an AI drafts, the person decides.

     One conversation per TAB, held here, so a reload does not lose it (the
     side panel outlives the page, the same property the timeline relies
     on) and switching tabs shows that tab's own. A turn drives the tab it
     STARTED on, whatever the panel shows by the time it finishes: a mod
     drafted for one page must not be previewed on another.

     A new SITE in the same tab starts a new conversation. Every address in
     the old one was written for a page that is no longer there.

     THE DECISION IS THE PERSON'S, and it travels the way every other click
     in this panel does: a bridge command over the port, answered by the
     page (modDecide → modDecided). It never goes through the AI door, so
     the page's AI chip never claims the person's own Keep. The model hears
     about it at the start of the next message, in plain words.
   ====================================================================== */
import { Protocol } from '../../../src/core/protocol.js';
import { AI } from './config.js';
import { Prefs } from './prefs.js';
import { turn, stop } from './agent.js';
import { View } from './view.js';

const $ = (s) => document.querySelector(s);
const chats = new Map();      // tab id → { messages, items, origin, busy, notes }
let tabId = null, origin = '', pinned = 0, powered = false, post = () => {};

const chatOf = (tab) => {
  let c = chats.get(tab);
  if (!c) { c = { messages: [], items: [], origin: '', busy: false, notes: [] }; chats.set(tab, c); }
  return c;
};
const shown = (c) => c === chats.get(tabId);

const on = {
  /** Keep or Discard on a card: the page holds the truth, so ask it. */
  decide(item, keep) {
    item.state = keep ? 'keeping' : 'discarding';
    item.error = '';
    View.patch(item);
    post(Protocol.cmd('modDecide', item.id, keep));
    // a page mid-reload answers nothing; say so rather than wait for ever
    setTimeout(() => {
      if (item.state === 'keeping' || item.state === 'discarding') {
        item.state = 'trial';
        item.error = 'The page did not answer. Try again once it has loaded.';
        View.patch(item);
      }
    }, AI.DECIDE_MS);
  },
};

function add(c, item) {
  c.items.push(item);
  if (shown(c)) {
    const log = $('#chatLog');
    log.querySelector('.hint')?.remove();   // the example has done its job
    log.append(View.draw(item, on));
    log.scrollTop = log.scrollHeight;
  }
  return item;
}
function drop(c, item) {
  const i = c.items.indexOf(item);
  if (i >= 0) c.items.splice(i, 1);
  item.node?.remove();
}

/** The models the key in use can reach, in the picker, and whose they are
 *  in the line that says where a message goes. Redrawn whenever the key
 *  changes, so the picker never offers a model the key cannot use. */
function models() {
  const p = AI.PROVIDERS[Prefs.provider()];
  const pick = $('#chatModel');
  pick.textContent = '';
  for (const m of (p ? p.models : [])) pick.append(Object.assign(document.createElement('option'),
    { value: m.id, textContent: `${m.label} — ${m.note}` }));
  pick.value = Prefs.model();
  $('#chatTo').textContent = p ? p.label : 'the provider';
}

/** Draw the whole panel for the tab in view: setup, or the log and box. */
function render() {
  const has = !!Prefs.key();
  $('#chatSetup').hidden = has;
  $('#chatMain').hidden = !has;
  models();
  const log = $('#chatLog');
  log.textContent = '';
  const c = tabId != null ? chatOf(tabId) : null;
  if (c) for (const item of c.items) log.append(View.draw(item, on));
  if (c && !c.items.length) log.append(Object.assign(document.createElement('div'), {
    className: 'hint', textContent: 'Say what to change on this page, e.g. “make the table rows more compact”. ' +
      'To point at something, pin it on the page first: the AI reads your pins as “this”.' }));
  log.scrollTop = log.scrollHeight;
  controls();
  pins();
}
/** The pins on the page in view, which the model reads as "this" — only
 *  while the overlay is on, because only then is any pin on screen. */
function pins() {
  const line = $('#chatPins');
  const n = powered ? pinned : 0;
  line.hidden = !n;
  line.textContent = n ? `${n} element${n === 1 ? '' : 's'} pinned on the page — ` +
    `the AI reads ${n === 1 ? 'it' : 'them'} as “this”.` : '';
}
function controls() {
  const c = tabId != null ? chats.get(tabId) : null;
  const busy = !!(c && c.busy);
  $('#chatSend').hidden = busy;
  $('#chatStop').hidden = !busy;
  $('#chatNew').disabled = busy;
  if (!busy) $('#chatStatus').textContent = '';
}
const status = (c, text) => { if (shown(c)) $('#chatStatus').textContent = text; };

/** A tool line, and for a preview that bound, the card the person decides on. */
function toolSeen(c, name, state, input, r, live) {
  if (state === 'run') { live.tool = add(c, { kind: 'tool', name, state }); return; }
  const t = live.tool || add(c, { kind: 'tool', name, state });
  Object.assign(t, { state, result: r && r.result, error: r && r.is_error ? r.content : '' });
  View.patch(t);
  live.tool = null;
  if (name !== 'mod_preview' || state !== 'ok' || !r.result) return;
  for (const old of c.items) {
    if (old.kind === 'card' && old.state === 'trial') { old.state = 'replaced'; View.patch(old); }
  }
  add(c, { kind: 'card', id: r.result.id, label: r.result.label, state: 'trial',
           detail: View.bindingOf(r.result) });
}

const ENDINGS = {
  stopped: 'Stopped. Nothing it was writing was kept.',
  refused: 'The model declined this request. Try asking for the change another way.',
  cut: 'The reply was cut off before it finished. Ask again, perhaps for a smaller change.',
  steps: `It took ${AI.MAX_STEPS} steps without finishing, so the chat stopped it. Say what to try next.`,
};

async function send() {
  const box = $('#chatIn');
  const text = box.value.trim();
  if (!text || tabId == null) return;
  const c = chatOf(tabId);
  if (c.busy) return;
  if (c.origin && origin && c.origin !== origin) {
    c.messages = [];
    c.notes = [];
    add(c, { kind: 'note', text: `A different site (${origin.replace(/^\w+:\/\//, '')}) — a new conversation.` });
  }
  if (origin) c.origin = origin;
  /* each provider keeps its history in its own shape, so a conversation
     cannot cross from one to the other: the new key starts a new one */
  const provider = Prefs.provider();
  if (c.provider && c.provider !== provider) {
    c.messages = [];
    c.notes = [];
    add(c, { kind: 'note', text: `A key from ${AI.PROVIDERS[provider].label} — a new conversation.` });
  }
  c.provider = provider;
  box.value = '';
  const content = c.notes.length ? [{ type: 'text', text: c.notes.join('\n') }, { type: 'text', text }] : text;
  c.notes = [];
  add(c, { kind: 'me', text });
  c.busy = true;
  if (shown(c)) controls();
  const live = { words: null, tool: null };
  await turn(c, content, { key: Prefs.key(), provider, model: Prefs.model(), tab: tabId, on: {
    text(d) {
      if (!live.words) live.words = add(c, { kind: 'ai', text: '' });
      live.words.text += d;
      View.patch(live.words);
      if (shown(c)) $('#chatLog').scrollTop = $('#chatLog').scrollHeight;
    },
    phase(kind, name) {
      if (kind === 'start' || kind === 'drop') {
        if (kind === 'drop' && live.words) drop(c, live.words);
        live.words = null;
      }
      status(c, kind === 'thinking' || kind === 'redacted_thinking' ? 'thinking…'
        : kind === 'tool_use' ? `deciding to use ${name}…` : kind === 'text' ? 'writing…' : 'waiting for the model…');
    },
    tool: (name, state, input, r) => toolSeen(c, name, state, input, r, live),
    end(r) {
      c.busy = false;
      if (r.outcome === 'error') add(c, { kind: 'note', tone: 'bad', text: r.error });
      else if (ENDINGS[r.outcome]) add(c, { kind: 'note', tone: r.outcome === 'stopped' ? '' : 'bad', text: ENDINGS[r.outcome] });
      const u = r.usage || {};
      if (r.steps) {
        // a provider may answer with a dated id ("…-2026-10-26") for the one asked for
        const m = Object.values(AI.PROVIDERS).flatMap((p) => p.models)
          .find((x) => r.model === x.id || String(r.model).startsWith(x.id + '-'));
        add(c, { kind: 'usage', text: `${m ? m.label : r.model} · ${r.steps} step${r.steps === 1 ? '' : 's'} · ` +
          `${View.tokens((u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0))} in` +
          (u.cache_read_input_tokens ? ` (${View.tokens(u.cache_read_input_tokens)} cached)` : '') +
          ` · ${View.tokens(u.output_tokens)} out` });
      }
      if (shown(c)) controls();
    },
  } });
}

export const Chat = {
  /** `post` sends a bridge command to the page this panel is connected to. */
  init(opts) {
    post = opts.post;
    const pick = $('#chatModel');
    pick.addEventListener('change', () => Prefs.setModel(pick.value));
    $('#chatKeySave').addEventListener('click', () => {
      const why = Prefs.setKey($('#chatKey').value);
      $('#chatKeySt').textContent = why;
      $('#chatKeySt').className = why ? 'bad' : '';
      if (!why) { $('#chatKey').value = ''; render(); }
    });
    $('#chatForget').addEventListener('click', () => {
      for (const c of chats.values()) if (c.busy) stop(c);
      Prefs.forget();
      render();
    });
    $('#chatNew').addEventListener('click', () => { if (tabId != null && !chatOf(tabId).busy) { chats.delete(tabId); render(); } });
    $('#chatSend').addEventListener('click', send);
    $('#chatStop').addEventListener('click', () => { const c = chats.get(tabId); if (c && c.busy) stop(c); });
    $('#chatIn').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    chrome.tabs.onRemoved?.addListener((id) => { const c = chats.get(id); if (c && c.busy) stop(c); chats.delete(id); });
    render();
  },
  /** The panel follows the person's eyes; so does the chat it shows. */
  bind(tab) {
    if (tab === tabId) return;
    tabId = tab;
    origin = '';   // the new tab's page says whose it is when it connects; until then, nobody's
    pinned = 0;    // and how many pins it holds, and whether they show
    powered = false;
    render();
  },
  /** Whose page this connection speaks for. */
  page(o) { origin = String(o || ''); },
  /** How many pins that page holds, and whether its overlay is on. */
  pins(n) { pinned = Number(n) || 0; pins(); },
  power(v) { powered = !!v; pins(); },
  /** The page's mods state: a card whose preview is no longer the one on
   *  trial cannot be kept any more, whoever took it off. */
  mods(m) {
    const trial = (m && m.trial) || null;
    const c = tabId != null ? chats.get(tabId) : null;
    if (!c) return;
    for (const item of c.items) {
      if (item.kind === 'card' && item.state === 'trial' && item.id !== trial) { item.state = 'gone'; View.patch(item); }
    }
  },
  /** The page's answer to a Keep or Discard. */
  decided(id, keep, error) {
    const c = tabId != null ? chats.get(tabId) : null;
    const item = c && [...c.items].reverse().find((x) => x.kind === 'card' && x.id === id &&
                                                     (x.state === 'keeping' || x.state === 'discarding'));
    if (!item) return;
    if (error) { item.state = 'gone'; item.error = error; View.patch(item); return; }
    item.state = keep ? 'kept' : 'discarded';
    View.patch(item);
    c.notes.push(keep ? `[The person pressed Keep on “${item.label}” (${id}). It is kept for this site now.]`
                      : `[The person pressed Discard on “${item.label}” (${id}). It is off the page and not kept.]`);
  },
};
