/* ======================================================================
  ONE MESSAGE, RUN TO THE END — the chat's loop, whoever's key it is.

     The person writes; the model reads the page, drafts a mod, previews it,
     checks how it bound, fixes it, and says what it did. Each of those is
     a STEP (one model call, streamed) followed by zero or more commands on
     the page. The loop runs HERE, in the side panel, because the tools are
     the live page in the person's browser: there is nowhere else they
     could run. anthropic.js and openai.js each take one step their own
     way; everything that must not differ between them lives in this file.

     THE HISTORY ONLY GROWS. `chat.messages` is what the provider is sent,
     and nothing in it is ever rewritten: an edited history invalidates the
     model's own thinking, which is carried back to it untouched. A reply
     that did not finish (stopped, refused, cut off, unreadable) is dropped
     whole, from the screen and from the history, so the next request is
     always one the provider accepts.

     WHAT A STEP ANSWERS:
       { end, kept?, error? }        the turn is over; `kept` when the reply
                                     joined the history, so its words stay
       { retry: true, error, wait? } ask this step again (`wait`: back off)
       { again: true }               the reply paused; carry on
       { calls, answer(results) }    run these on the page, then answer them
     with `usage` and `model` on every step a model actually replied to.
   ====================================================================== */
import { AI } from './config.js';
import { run, beat } from './tools.js';
import { anthropic } from './anthropic.js';
import { openai } from './openai.js';

const TALKERS = { anthropic, openai };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Add one step's usage to the turn's running total. */
function tally(sum, u) {
  for (const k of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']) {
    sum[k] = (sum[k] || 0) + ((u && u[k]) || 0);
  }
  return sum;
}

/**
 * Run the person's message to the end. `content` is the user turn (text, or
 * text blocks); `on` is the view:
 *   text(delta)               words as they are written, for the step running
 *   phase(kind, name)         'start' a step, 'drop' its words (not kept), or
 *                             a part beginning: 'thinking', 'text', 'tool_use'
 *   tool(name, state, input, result)   'run', then 'ok' or 'bad'
 *   end({ outcome, error, usage, model, steps })
 * Never throws: every ending, good or bad, arrives at on.end.
 */
export async function turn(chat, content, { key, provider, model, tab, on }) {
  const talk = TALKERS[provider] ? TALKERS[provider](key) : null;
  if (!talk) {
    return on.end({ outcome: 'error', error: provider in TALKERS
      ? 'The AI library is missing from this build of the extension.'
      : 'This key belongs to no provider the chat knows.' });
  }
  chat.messages.push(talk.user(content));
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
      if (chat.stopped) return finish({ outcome: 'stopped' });
      on.phase('start');
      const s = await talk.step(chat, model, on);
      if (s.usage) { steps++; tally(usage, s.usage); }
      if (s.model) served = s.model;
      if (s.retry) {
        on.phase('drop');   // whatever this step wrote is not kept
        if (retries++ >= AI.RETRIES) return finish({ outcome: 'error', error: s.error });
        if (s.wait) await sleep(AI.RETRY_MS * retries);
        continue;
      }
      retries = 0;
      if (s.end) {
        if (!s.kept) on.phase('drop');
        return finish({ outcome: s.end, error: s.error });
      }
      if (s.again) continue;
      const results = [];
      for (const c of s.calls) {
        on.tool(c.name, 'run', c.input);
        const r = await run(tab, c);
        on.tool(c.name, r.is_error ? 'bad' : 'ok', c.input, r);
        results.push({ id: c.id, content: r.content, is_error: !!r.is_error });
      }
      s.answer(results);
    }
    return finish({ outcome: 'steps' });
  } catch (e) {
    return finish({ outcome: 'error', error: `Something went wrong in the chat: ${String((e && e.message) || e)}` });
  }
}

/** Stop the turn now: the reply being written is dropped, nothing kept. */
export function stop(chat) {
  chat.stopped = true;
  try { chat.stream?.abort(); } catch { /* already over */ }
}
