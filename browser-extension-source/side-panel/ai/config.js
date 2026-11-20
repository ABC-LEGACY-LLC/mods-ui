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
  /* WHO THE KEY BELONGS TO decides everything after it: the one host it is
     ever sent to (passed to the client explicitly, so nothing else can
     choose one), the models on offer, best first (the first is the
     default), and where a person gets a key. The provider is read off the
     key itself, so there is no second setting that could disagree with it.

     Anthropic's SERVER re-runs a declined request on a fallback model when
     `fallbacks` is sent, and Haiku has none (a list of fallbacks for it is
     a 400). OpenAI's models are the Responses API's, whose tool calling the
     stronger two require. Prices change, so none is written here: the chat
     shows what each reply cost in tokens instead. */
  PROVIDERS: {
    anthropic: {
      label: 'Anthropic', host: 'https://api.anthropic.com', keys: 'console.anthropic.com',
      models: [
        { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'recommended', fallbacks: true },
        { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'faster, cheaper', fallbacks: true },
        { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'fastest, cheapest', fallbacks: false },
      ],
    },
    openai: {
      label: 'OpenAI', host: 'https://api.openai.com', keys: 'platform.openai.com',
      models: [
        { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', note: 'recommended' },
        { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', note: 'faster, cheaper' },
        { id: 'gpt-6-luna', label: 'GPT-6 Luna', note: 'fastest, cheapest' },
      ],
    },
  },
  FALLBACK_BETA: 'server-side-fallback-2026-07-01',
  MAX_TOKENS: 16000,   // one Anthropic reply: the model's thinking, its words and the mod together
  /* One OpenAI reply. It counts the model's reasoning too, and OpenAI's own
     guidance is to leave at least 25 000 for reasoning and output. */
  MAX_OUTPUT: 25000,
  /* Model calls one message may take (read, draft, preview, fix, preview
     again …) before the chat stops and says so. A loop that ran on would
     spend the person's money on their key with nobody asking it to. */
  MAX_STEPS: 10,
  /* How often a running turn re-asserts itself to the page's AI chip. The
     page forgets a session after CONFIG.AI.STALE (45 s) without one, so
     this is three beats inside that window, like the worker's BEAT. */
  BEAT_MS: 15000,
  /* A step that failed in a way worth asking again (an unreadable stream, a
     connection cut mid-reply, an overloaded server) is asked again this
     many times in a row, waiting RETRY_MS longer each time, then reported. */
  RETRIES: 2,
  RETRY_MS: 1000,
  /* How long a Keep or Discard waits for the page to answer before the card
     says it did not. A page mid-reload has no port to answer on. */
  DECIDE_MS: 5000,
};
