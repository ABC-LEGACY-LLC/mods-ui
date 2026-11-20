/* ======================================================================
  ONE STEP OVER OPENAI'S RESPONSES API — for a person whose key is OpenAI's.

     The same step anthropic.js takes, said the way OpenAI says it.

     NO SDK, on purpose. The official `openai` package is 393 KB minified,
     as heavy as the Anthropic block, for one endpoint whose stream is a
     list of named events. side-panel.js ships three times over (both
     packages and the installer's embed), so this is a fetch and a small
     event reader instead. Every name and shape below was checked against
     the types of the official package (openai 7.52.0) and OpenAI's own
     guides, not remembered; test.js plays the stream back in that shape.

     STATELESS: `store: false`, so the conversation is not kept on OpenAI's
     side (the default keeps it for 30 days). Stateless means the history
     travels with every request, and OpenAI's rule for that is exact: send
     the original input and EVERY output item of each response, in order,
     then the new items. The model's reasoning items come back with their
     encrypted content in this mode, and a function call sent back without
     the reasoning that produced it is refused. So `output` is appended as
     it arrived, whole, and never filtered.
   ====================================================================== */
import { AI } from './config.js';
import { SYSTEM } from './prompt.js';
import { TOOLS } from './tools.js';

const P = AI.PROVIDERS.openai;

/* The same four tools, as function tools. Not `strict`: strict mode wants
   every object closed and every field required, and a mod document is an
   open object that the page's grammar judges instead. */
const FUNCTIONS = TOOLS.map((t) => ({ type: 'function', name: t.name, description: t.description,
                                      parameters: t.input_schema, strict: false }));

/* what a starting output item means for the status line */
const PHASE = { reasoning: 'thinking', function_call: 'tool_use', message: 'text' };

/** The stream's events, parsed: blocks separated by a blank line, each
 *  with a `data:` JSON payload carrying its own `type`. */
async function* events(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n');
    for (let cut = buf.indexOf('\n\n'); cut >= 0; cut = buf.indexOf('\n\n')) {
      const data = buf.slice(0, cut).split('\n').filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).replace(/^ /, '')).join('\n');
      buf = buf.slice(cut + 2);
      if (!data || data === '[DONE]') continue;
      try { yield JSON.parse(data); } catch { /* a line that is not an event */ }
    }
  }
}

/** An HTTP failure, in words a person can act on, and whether it is worth
 *  asking again. Read from the status and the error's code, never its text. */
async function failure(res) {
  let e = {};
  try { e = ((await res.json()) || {}).error || {}; } catch { /* not JSON */ }
  const s = res.status;
  if (s === 401) return { end: 'error', error: 'The key was refused. Check it, or forget it and paste another.' };
  if (s === 403) return { end: 'error', error: 'This key may not use that model. Pick another, or check the key\'s project.' };
  if (s === 404) return { end: 'error', error: 'That model is not available to this key. Pick another one.' };
  if (s === 429 && (e.code === 'insufficient_quota' || e.type === 'insufficient_quota')) {
    return { end: 'error', error: 'This key has no credit left. Add credit at platform.openai.com, then send again.' };
  }
  if (s === 429) return { retry: true, wait: true, error: 'Too many requests on this key just now. Wait a moment and send again.' };
  if (s >= 500) return { retry: true, wait: true, error: `OpenAI answered ${s}. Try again in a little while.` };
  return { end: 'error', error: `The API answered ${s}: ${e.message || res.statusText || 'no reason given'}` };
}

/** Usage in the field names the chat counts with. OpenAI's input_tokens
 *  INCLUDE the cached ones; Anthropic's do not, so they are split here. */
function usageOf(u) {
  const cached = (u && u.input_tokens_details && u.input_tokens_details.cached_tokens) || 0;
  return { input_tokens: Math.max(0, ((u && u.input_tokens) || 0) - cached),
           cache_read_input_tokens: cached, output_tokens: (u && u.output_tokens) || 0 };
}

/** A call's arguments: the object they parse to, or the raw text when they
 *  do not, which tools.js then answers as INVALID_JSON without running it. */
function argsOf(raw) {
  try { return JSON.parse(raw || '{}'); } catch { return String(raw); }
}

/** A talker for `key`. */
export function openai(key) {
  return {
    /** The person's turn: text, or text blocks (a decision note first). */
    user: (content) => ({ role: 'user', content: typeof content === 'string' ? content
      : content.map((b) => ({ type: 'input_text', text: b.text })) }),

    /** One call. See agent.js for what a step answers. */
    async step(chat, model, on) {
      const ctl = new AbortController();
      chat.stream = { abort: () => ctl.abort() };
      let res;
      try {
        res = await fetch(`${P.host}/v1/responses`, {
          method: 'POST',
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model, instructions: SYSTEM, input: chat.messages, tools: FUNCTIONS,
                                 stream: true, store: false, max_output_tokens: AI.MAX_OUTPUT }),
          signal: ctl.signal,
        });
      } catch {
        return ctl.signal.aborted ? { end: 'stopped' }
          : { retry: true, wait: true, error: 'Could not reach api.openai.com. Check the connection and send again.' };
      }
      if (!res.ok) return failure(res);
      let final = null, failed = '';
      try {
        for await (const ev of events(res.body)) {
          if (ev.type === 'response.output_text.delta') on.text(ev.delta || '');
          else if (ev.type === 'response.output_item.added') on.phase(PHASE[ev.item && ev.item.type] || 'text', ev.item && ev.item.name);
          else if (ev.type === 'response.completed' || ev.type === 'response.incomplete') final = ev.response;
          else if (ev.type === 'response.failed') failed = (ev.response && ev.response.error && ev.response.error.message) || 'the reply failed';
          else if (ev.type === 'error') failed = ev.message || 'the stream reported an error';
        }
      } catch {
        if (ctl.signal.aborted) return { end: 'stopped' };
        return { retry: true, error: 'The reply was cut off mid-stream.' };
      }
      if (ctl.signal.aborted) return { end: 'stopped' };
      if (failed) return { end: 'error', error: `OpenAI could not finish the reply: ${failed}` };
      if (!final) return { retry: true, error: 'The reply ended before it finished.' };
      const base = { usage: usageOf(final.usage), model: final.model };
      const out = Array.isArray(final.output) ? final.output : [];
      const reason = final.status === 'incomplete' ? ((final.incomplete_details || {}).reason || 'incomplete') : '';
      const refused = out.some((i) => i.type === 'message' && (i.content || []).some((c) => c.type === 'refusal'));
      if (refused || reason === 'content_filter') return { ...base, end: 'refused' };
      const calls = out.filter((i) => i.type === 'function_call');
      // a call cut off at the output limit can still parse; never run it
      if (reason && calls.length) return { ...base, end: 'cut' };
      chat.messages.push(...out);
      if (!calls.length) return { ...base, end: reason ? 'cut' : 'done', kept: true };
      return {
        ...base,
        calls: calls.map((c) => ({ id: c.call_id, name: c.name, input: argsOf(c.arguments) })),
        answer: (results) => chat.messages.push(...results.map((r) => ({
          type: 'function_call_output', call_id: r.id, output: r.content }))),
      };
    },
  };
}
