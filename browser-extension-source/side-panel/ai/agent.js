/* ======================================================================
  ONE MESSAGE, RUN TO THE END — the chat's loop over the Messages API.

     The person writes; the model reads the page, drafts a mod, previews it,
     checks how it bound, fixes it, and says what it did. Each of those is a
     call to the API (streamed, so words appear as they are written) and
     zero or more commands on the page. The loop runs HERE, in the side
     panel, because the tools are the live page in the person's browser:
     there is nowhere else they could run.

     THE HISTORY ONLY GROWS. `chat.messages` is what the API is sent, and
     nothing in it is ever rewritten: an edited history invalidates the
     model's own thinking, which is carried back to it untouched. A reply
     that did not finish (stopped, refused, cut off, unreadable) is dropped
     whole rather than kept half-done, so the next request is always one the
     API accepts.

     A REFUSAL IS AN ANSWER. Opus and Sonnet are asked with server-side
     fallbacks (`fallbacks: "default"`), so a request one model's safety
     classifier declines is re-run on the model Anthropic recommends for
     that case, inside the same call. If the whole chain declines, the chat
     says so; it does not retry by itself.
   ====================================================================== */
import Anthropic, { APIError, APIUserAbortError, APIConnectionError, AuthenticationError,
                    PermissionDeniedError, NotFoundError, RateLimitError, OverloadedError } from './sdk.js';
import { AI } from './config.js';
import { SYSTEM } from './prompt.js';
import { TOOLS, run, beat } from './tools.js';

/** One step's request. The system prompt and tools never change, and
 *  `cache_control` caches everything up to the end of the history, so each
 *  step re-reads the conversation so far at the cached rate. */
function request(model, messages) {
  const m = AI.MODELS.find((x) => x.id === model) || AI.MODELS[0];
  return {
    model: m.id, max_tokens: AI.MAX_TOKENS, system: SYSTEM, tools: TOOLS, messages,
    cache_control: { type: 'ephemeral' },
    ...(m.fallbacks ? { betas: [AI.FALLBACK_BETA], fallbacks: 'default' } : {}),
  };
}

/** What went wrong, in words a person can act on. Typed errors, never the
 *  text of a message: an SDK's wording is not an interface. */
export function explain(e) {
  if (e instanceof AuthenticationError) return 'The key was refused. Check it, or forget it and paste another.';
  if (e instanceof PermissionDeniedError) return 'This key may not use that model. Pick another, or check the key\'s workspace.';
  if (e instanceof NotFoundError) return 'That model is not available to this key. Pick another one.';
  if (e instanceof RateLimitError) return 'Too many requests on this key just now. Wait a moment and send again.';
  if (e instanceof OverloadedError) return 'Anthropic is overloaded right now. Try again in a little while.';
  if (e instanceof APIConnectionError) return 'Could not reach api.anthropic.com. Check the connection and send again.';
  if (e instanceof APIError) return `The API answered ${e.status ?? 'an error'}: ${e.message}`;
  return `The reply could not be read: ${String((e && e.message) || e)}`;
}

/** Add one step's usage to the turn's running total. */
function tally(sum, u) {
  for (const k of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) {
    sum[k] = (sum[k] || 0) + ((u && u[k]) || 0);
  }
  return sum;
}

/**
 * Run the person's message to the end. `content` is the user turn (text, or
 * blocks); `on` is the view:
 *   text(delta)               words as they are written, for the step running
 *   phase(kind, name)         'start' a step, 'drop' its words (not kept), or
 *                             a block beginning: 'thinking', 'text', 'tool_use'
 *   tool(name, state, input, result)   'run', then 'ok' or 'bad'
 *   end({ outcome, error, usage, model, steps })
 * Never throws: every ending, good or bad, arrives at on.end.
 */
export async function turn(chat, content, { key, model, tab, on }) {
  if (typeof Anthropic !== 'function') {
    return on.end({ outcome: 'error', error: 'The AI library is missing from this build of the extension.' });
  }
  /* dangerouslyAllowBrowser: the SDK refuses to run in a page by default,
     because a key shipped INSIDE a web page is everyone's key. This one is
     the person's own, typed into an extension page no website can read, and
     it is spent by them. Tracing is off: nothing here would collect it. */
  const client = new Anthropic({ apiKey: key, baseURL: AI.HOST, dangerouslyAllowBrowser: true,
                                 openTelemetry: { traces: false, propagation: false } });
  chat.messages.push({ role: 'user', content });
  chat.stopped = false;
  const usage = {};
  let served = model, steps = 0, retries = 0;
  /* the page's AI chip, while this turn runs — and only while it runs */
  beat(tab, true);
  const pulse = setInterval(() => beat(tab, true), AI.BEAT_MS);
  const finish = (r) => {
    clearInterval(pulse);
    beat(tab, false);
    chat.stream = null;
    on.end({ usage, model: served, steps, ...r });
  };
  try {
    while (steps < AI.MAX_STEPS) {
      on.phase('start');
      const stream = client.beta.messages.stream(request(model, chat.messages));
      chat.stream = stream;
      stream.on('text', (d) => on.text(d));
      stream.on('streamEvent', (ev) => {
        if (ev.type === 'content_block_start') on.phase(ev.content_block.type, ev.content_block.name);
      });
      let msg;
      try {
        msg = await stream.finalMessage();
        retries = 0;
      } catch (e) {
        on.phase('drop');   // whatever this step wrote is not kept
        if (e instanceof APIUserAbortError || stream.aborted) return finish({ outcome: 'stopped' });
        if (e instanceof APIError || retries++ >= AI.RETRIES) return finish({ outcome: 'error', error: explain(e) });
        continue;   // unreadable or cut off mid-stream: ask that step again
      }
      steps++;
      tally(usage, msg.usage);
      served = msg.model || served;
      // a refusal can arrive mid-reply: the partial words are not an answer
      if (msg.stop_reason === 'refusal') { on.phase('drop'); return finish({ outcome: 'refused' }); }
      const uses = msg.content.filter((b) => b.type === 'tool_use');
      // a tool input cut off at max_tokens can still parse; never run it
      if (msg.stop_reason === 'max_tokens' && uses.length) { on.phase('drop'); return finish({ outcome: 'cut' }); }
      chat.messages.push({ role: 'assistant', content: msg.content });
      if (msg.stop_reason === 'pause_turn') continue;
      if (!uses.length) return finish({ outcome: msg.stop_reason === 'max_tokens' ? 'cut' : 'done' });
      const results = [];
      for (const b of uses) {
        on.tool(b.name, 'run', b.input);
        const r = await run(tab, b);
        on.tool(b.name, r.is_error ? 'bad' : 'ok', b.input, r);
        results.push({ type: 'tool_result', tool_use_id: b.id, content: r.content,
                       ...(r.is_error ? { is_error: true } : {}) });
      }
      chat.messages.push({ role: 'user', content: results });
      if (chat.stopped) return finish({ outcome: 'stopped' });
    }
    return finish({ outcome: 'steps' });
  } catch (e) {
    return finish({ outcome: 'error', error: explain(e) });
  }
}

/** Stop the turn now: the reply being written is dropped, nothing kept. */
export function stop(chat) {
  chat.stopped = true;
  try { chat.stream?.abort(); } catch { /* already over */ }
}
