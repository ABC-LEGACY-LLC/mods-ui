/* ======================================================================
  ONE STEP OVER ANTHROPIC'S MESSAGES API — through the official SDK.

     A step is one model call: the reply streams in (words appear as they
     are written), and what comes back is either the end of the turn or the
     tool calls to run before the next step. agent.js runs the loop and
     owns everything both providers share; this file knows only how
     Anthropic says it.

     A REFUSAL IS AN ANSWER. Opus and Sonnet are asked with server-side
     fallbacks (`fallbacks: "default"`), so a request one model's safety
     classifier declines is re-run on the model Anthropic recommends for
     that case, inside the same call. If the whole chain declines, the turn
     ends and the chat says so.
   ====================================================================== */
import Anthropic, { APIError, APIUserAbortError, APIConnectionError, AuthenticationError,
                    PermissionDeniedError, NotFoundError, RateLimitError, OverloadedError } from './sdk.js';
import { AI } from './config.js';
import { SYSTEM } from './prompt.js';
import { TOOLS } from './tools.js';

const P = AI.PROVIDERS.anthropic;

/** One step's request. The system prompt and tools never change, and
 *  `cache_control` caches everything up to the end of the history, so each
 *  step re-reads the conversation so far at the cached rate. */
function request(model, messages) {
  const m = P.models.find((x) => x.id === model) || P.models[0];
  return {
    model: m.id, max_tokens: AI.MAX_TOKENS, system: SYSTEM, tools: TOOLS, messages,
    cache_control: { type: 'ephemeral' },
    ...(m.fallbacks ? { betas: [AI.FALLBACK_BETA], fallbacks: 'default' } : {}),
  };
}

/** What went wrong, in words a person can act on. Typed errors, never the
 *  text of a message: an SDK's wording is not an interface. */
function explain(e) {
  if (e instanceof AuthenticationError) return 'The key was refused. Check it, or forget it and paste another.';
  if (e instanceof PermissionDeniedError) return 'This key may not use that model. Pick another, or check the key\'s workspace.';
  if (e instanceof NotFoundError) return 'That model is not available to this key. Pick another one.';
  if (e instanceof RateLimitError) return 'Too many requests on this key just now. Wait a moment and send again.';
  if (e instanceof OverloadedError) return 'Anthropic is overloaded right now. Try again in a little while.';
  if (e instanceof APIConnectionError) return 'Could not reach api.anthropic.com. Check the connection and send again.';
  if (e instanceof APIError) return `The API answered ${e.status ?? 'an error'}: ${e.message}`;
  return `The reply could not be read: ${String((e && e.message) || e)}`;
}

/** A talker for `key`, or null when this build carries no SDK. */
export function anthropic(key) {
  if (typeof Anthropic !== 'function') return null;
  /* dangerouslyAllowBrowser: the SDK refuses to run in a page by default,
     because a key shipped INSIDE a web page is everyone's key. This one is
     the person's own, typed into an extension page no website can read, and
     it is spent by them. Tracing is off: nothing here would collect it. */
  const client = new Anthropic({ apiKey: key, baseURL: P.host, dangerouslyAllowBrowser: true,
                                 openTelemetry: { traces: false, propagation: false } });
  return {
    /** The person's turn, as this API takes it: text, or text blocks. */
    user: (content) => ({ role: 'user', content }),

    /** One call. See agent.js for what a step answers. */
    async step(chat, model, on) {
      const stream = client.beta.messages.stream(request(model, chat.messages));
      chat.stream = stream;
      stream.on('text', (d) => on.text(d));
      stream.on('streamEvent', (ev) => {
        if (ev.type === 'content_block_start') on.phase(ev.content_block.type, ev.content_block.name);
      });
      let msg;
      try {
        msg = await stream.finalMessage();
      } catch (e) {
        if (e instanceof APIUserAbortError || stream.aborted) return { end: 'stopped' };
        // the SDK has already retried what was worth retrying: an API error is an answer
        if (e instanceof APIError) return { end: 'error', error: explain(e) };
        return { retry: true, error: explain(e) };   // unreadable, or cut off mid-stream
      }
      const base = { usage: msg.usage, model: msg.model };
      // a refusal can arrive mid-reply: the partial words are not an answer
      if (msg.stop_reason === 'refusal') return { ...base, end: 'refused' };
      const uses = msg.content.filter((b) => b.type === 'tool_use');
      // a tool input cut off at max_tokens can still parse; never run it
      if (msg.stop_reason === 'max_tokens' && uses.length) return { ...base, end: 'cut' };
      chat.messages.push({ role: 'assistant', content: msg.content });
      if (msg.stop_reason === 'pause_turn') return { ...base, again: true };
      if (!uses.length) return { ...base, end: msg.stop_reason === 'max_tokens' ? 'cut' : 'done', kept: true };
      return {
        ...base,
        calls: uses.map((b) => ({ id: b.id, name: b.name, input: b.input })),
        answer: (results) => chat.messages.push({ role: 'user', content: results.map((r) => ({
          type: 'tool_result', tool_use_id: r.id, content: r.content, ...(r.is_error ? { is_error: true } : {}) })) }),
      };
    },
  };
}
