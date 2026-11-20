/* ======================================================================
  THE CHAT'S TUNABLES — the side panel's own.

     They cannot live in src/core/config.js. That file carries build-time
     placeholders (__VERSION__ and friends) that build.js substitutes once
     per bundle, so importing it here would ship a second copy of them,
     left unsubstituted.
   ====================================================================== */
export const AI = {
  /* Where the person's choices are kept: THIS page's localStorage, which is
     the extension's own origin. No web page and no content script can read
     it — the same place the AI session's token already lives. */
  KEY: 'debug-overlay-ai',
  /* The one host the key is ever sent to. Passed to the client explicitly,
     so nothing else can choose a host for it: an SDK that resolves a base
     URL from a profile or the environment never gets to here. */
  HOST: 'https://api.anthropic.com',
  /* What the picker offers, best first; the first is the default. The SERVER
     re-runs a declined request on a fallback model when `fallbacks` is sent,
     and Haiku has none — a list of fallbacks for it is a 400. */
  MODELS: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'best', fallbacks: true },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'faster', fallbacks: true },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'fastest, cheapest', fallbacks: false },
  ],
  FALLBACK_BETA: 'server-side-fallback-2026-07-01',
  MAX_TOKENS: 16000,   // one reply: the model's thinking, its words and the mod together
  /* Model calls one message may take (read, draft, preview, fix, preview
     again …) before the chat stops and says so. A loop that ran on would
     spend the person's money on their key with nobody asking it to. */
  MAX_STEPS: 10,
  /* How often a running turn re-asserts itself to the page's AI chip. The
     page forgets a session after CONFIG.AI.STALE (45 s) without one, so
     this is three beats inside that window, like the worker's BEAT. */
  BEAT_MS: 15000,
  /* An unreadable reply (a tool input that did not parse, a connection cut
     mid-stream) is asked again this many times in a row, then reported. */
  RETRIES: 2,
  /* How long a Keep or Discard waits for the page to answer before the card
     says it did not. A page mid-reload has no port to answer on. */
  DECIDE_MS: 5000,
};
