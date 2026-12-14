/*
 * "Calling an LLM API": a short starter that comes before the first study guide.
 * Written for this site; it is not one of the shared ChatGPT study guides.
 * Route: #/start[/<section id>]
 *
 * SDK usage follows OpenAI's official docs (quickstart, text generation, conversation state,
 * token counting, rate limits, error codes) and the openai-python README.
 */
import { html, useEffect, useMemo, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { useApp } from '../lib/app-context.js';
import { resolveSection } from '../lib/data.js';
import { href, topicHref } from '../lib/router.js';
import { cx, fmtInt, prefersReducedMotion } from '../lib/util.js';
import { CodeBlock } from '../genui/codeblock.js';
import { Badge, Bars, Button, Callout, Diagram, Legend, Segmented, Slider, Stat, StatRow, Timeline, Toggle, useUid } from '../viz/kit.js';

/** Example model name from OpenAI's developer quickstart; readers should use one their account can access. */
const MODEL = 'gpt-6.3-astra';

const SECTIONS = [
  { id: 'keys', title: 'Keep your API key secret' },
  { id: 'first-call', title: 'Make your first request' },
  { id: 'messages', title: 'Messages, roles and conversations' },
  { id: 'tokens', title: 'Tokens and the context window' },
  { id: 'cost', title: 'What a request costs' },
  { id: 'streaming', title: 'Streaming' },
  { id: 'errors', title: 'Errors and retries' },
  { id: 'next', title: 'Where to go next' },
];
const SECTION_IDS = new Set(SECTIONS.map((s) => s.id));
const domId = (id) => `start-${id}`;

/* ------------------------------------------------------------ code samples */

const CODE = {
  env: `# macOS / Linux: add this line to ~/.zshrc or ~/.bashrc to keep it
export OPENAI_API_KEY="your-api-key"

# Windows PowerShell: saved for new terminals
setx OPENAI_API_KEY "your-api-key"`,
  dotenv: `from dotenv import load_dotenv  # pip install python-dotenv

load_dotenv()  # copies OPENAI_API_KEY from .env into the environment`,
  install: `python -m venv .venv
source .venv/bin/activate        # Windows: .venv\\Scripts\\activate
pip install openai`,
  first: `from openai import OpenAI

client = OpenAI()  # reads OPENAI_API_KEY from the environment

response = client.responses.create(
    model="${MODEL}",
    input="Explain what an API rate limit is in one sentence.",
)

print(response.output_text)`,
  messages: `history = [
    {"role": "developer", "content": "Answer questions about our security docs in 2-3 sentences."},
    {"role": "user", "content": "What does CVSS measure?"},
]

response = client.responses.create(model="${MODEL}", input=history)
print(response.output_text)

history += response.output  # keep the model's reply in the conversation
history.append({"role": "user", "content": "Is a score of 9.8 critical?"})

response = client.responses.create(model="${MODEL}", input=history)
print(response.output_text)`,
  tokens: `# Before sending: the exact input-token count
count = client.responses.input_tokens.count(model="${MODEL}", input=history)
print(count.input_tokens)

# After a request: the tokens you were billed for
usage = response.usage
print(usage.input_tokens, usage.output_tokens, usage.total_tokens)
print(usage.output_tokens_details.reasoning_tokens)  # hidden reasoning, billed as output`,
  errors: `import openai
from openai import OpenAI

client = OpenAI(max_retries=3, timeout=30.0)  # defaults: 2 retries, 10-minute timeout

try:
    response = client.responses.create(model="${MODEL}", input="Hello!")
except openai.AuthenticationError:
    print("401: check your API key")  # retrying won't help
except openai.RateLimitError as err:
    print("429 after all retries:", err.code)  # a rate limit, or a quota/billing code
except openai.APIConnectionError:
    print("Network problem or timeout")
except openai.APIStatusError as err:
    print("API error", err.status_code)`,
  backoff: `import random
import time

import openai
from openai import OpenAI

client = OpenAI(max_retries=0)  # we retry ourselves, so turn the SDK's retries off


def should_retry(err):
    if isinstance(err, openai.RateLimitError):
        return err.code in ("rate_limit_exceeded", "slow_down")  # not quota or billing 429s
    return isinstance(err, (openai.InternalServerError, openai.APIConnectionError))


def create_with_backoff(max_attempts=5, base=1.0, cap=30.0, **request):
    for attempt in range(max_attempts):
        try:
            return client.responses.create(**request)
        except openai.APIError as err:
            if attempt == max_attempts - 1 or not should_retry(err):
                raise
            delay = random.uniform(0, min(cap, base * 2**attempt))  # backoff + full jitter
            if isinstance(err, openai.APIStatusError):
                retry_after = err.response.headers.get("retry-after", "")
                if retry_after.isdigit():
                    delay = max(delay, int(retry_after))  # never sooner than the server asks
            time.sleep(delay)`,
};

/* ------------------------------------------------------------ navigation helpers */

function scrollToSection(id, smooth) {
  const el = document.getElementById(domId(id));
  if (!el) return false;
  el.scrollIntoView({ behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto', block: 'start' });
  return true;
}

/** In-page links scroll without a hash change (the router would jump to the top first) but keep the URL shareable. */
function jumpTo(id) {
  return (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (!scrollToSection(id, true)) return;
    try {
      history.replaceState(history.state, '', href('start', id));
    } catch {
      /* the URL update is optional */
    }
    document.getElementById(`${domId(id)}-h`)?.focus({ preventScroll: true });
  };
}

/** Deep links (#/start/<section>) land on the section once the page has rendered. */
function useDeepLink(section) {
  useEffect(() => {
    if (!section || !SECTION_IDS.has(section)) return undefined;
    let expected = null;
    const pin = () => {
      if (expected !== null && Math.abs(window.scrollY - expected) > 4) return;
      if (scrollToSection(section, false)) expected = window.scrollY;
    };
    const frame = requestAnimationFrame(pin);
    const timers = [250, 700].map((ms) => setTimeout(pin, ms));
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [section]);
}

function useActiveSection() {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.scrollY + 160;
      let current = SECTIONS[0].id;
      for (const s of SECTIONS) {
        const el = document.getElementById(domId(s.id));
        if (el && el.getBoundingClientRect().top + window.scrollY <= line) current = s.id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return active;
}

/* ------------------------------------------------------------ shared pieces */

/** Links into the study guides; unknown topics and headings are skipped rather than shown broken. */
function GuideRefs({ items, title = 'Go deeper in the study guides' }) {
  const app = useApp();
  const rows = items
    .map(({ slug, sections = [], visual }) => {
      const topic = app.bySlug[slug];
      if (!topic) return null;
      const found = sections.map((q) => resolveSection(topic, q)).filter(Boolean);
      return { topic, visual, sections: found.filter((s, i) => found.findIndex((x) => x.id === s.id) === i) };
    })
    .filter(Boolean);
  if (!rows.length) return null;
  return html`<div class="guide-refs">
    <p class="guide-refs__title"><${Icon} name="book-open" size=${14} /> ${title}</p>
    <ul>
      ${rows.map(
        ({ topic, sections, visual }) => html`<li key=${topic.slug}>
          <a class="guide-refs__topic" href=${topicHref(topic.slug)}>Topic ${topic.order} · ${topic.title}</a>
          ${sections.map((s) => html`<a key=${s.id} class="chip" href=${topicHref(topic.slug, 'guide', s.id)}>${s.text}<span class="sr-only"> (${topic.title})</span></a>`)}
          ${visual && html`<a class="chip chip--visual" href=${topicHref(topic.slug, 'visual')}><${Icon} name="sparkles" size=${13} /> Visual explainer<span class="sr-only"> for ${topic.title}</span></a>`}
        </li>`,
      )}
    </ul>
  </div>`;
}

function DocSection({ id, n, title, children }) {
  return html`<section class="doc-section" id=${domId(id)} aria-labelledby=${`${domId(id)}-h`}>
    <h2 id=${`${domId(id)}-h`} tabindex="-1">${n}. ${title}</h2>
    ${children}
  </section>`;
}

function Widget({ icon, title, summary, children }) {
  const id = useUid('pw');
  return html`<section class="scene doc-widget" aria-labelledby=${id}>
    <header class="scene__head">
      <span class="scene__icon"><${Icon} name=${icon} size=${20} /></span>
      <div>
        <p class="scene__kicker">Try it</p>
        <h3 id=${id}>${title}</h3>
        ${summary && html`<p class="scene__summary">${summary}</p>`}
      </div>
    </header>
    <div class="scene__body">${children}</div>
  </section>`;
}

const Code = ({ lang = 'python', children }) => html`<${CodeBlock} language=${lang} content=${children} />`;
const C = ({ children }) => html`<code class="g-code">${children}</code>`;

/* ------------------------------------------------------------ 1. message builder */

const DEV_DEFAULT = 'Answer questions about our security docs in 2-3 sentences. If you are not sure, say so.';
const SCRIPT = [
  { q: 'What does CVSS measure?', a: 'CVSS, the Common Vulnerability Scoring System, rates how severe a software vulnerability is on a scale from 0 to 10, based on how it can be exploited and its impact on confidentiality, integrity and availability.' },
  { q: 'Is a score of 9.8 critical?', a: 'Yes. CVSS rates scores from 9.0 to 10.0 as Critical, so 9.8 is in the highest severity band.' },
  { q: 'What should we patch first?', a: 'Start with vulnerabilities known to be exploited in the wild, such as those in CISA’s Known Exploited Vulnerabilities catalog, on internet-facing systems, then work down by severity and by how important each asset is.' },
  { q: 'Summarise our chat in one sentence.', a: 'CVSS scores severity from 0 to 10, 9.8 counts as Critical, and exploited, internet-facing issues should be patched first.' },
];
const START_TURNS = [{ q: SCRIPT[0].q, a: SCRIPT[0].a }];
const FREE_REPLY = '(Simulated reply.) In your app this text arrives as response.output_text, and you add it to history before the next request.';
const MAX_TURNS = 6;
const KEEP_TURNS = 2;
/** OpenAI's rule of thumb for English: 1 token ≈ 4 characters. */
const estTokens = (text) => (text ? Math.max(1, Math.ceil(text.length / 4)) : 0);

function MessageBuilder() {
  const devId = useUid('mb-dev');
  const nextId = useUid('mb-next');
  const [dev, setDev] = useState(DEV_DEFAULT);
  const [turns, setTurns] = useState(START_TURNS);
  const [draft, setDraft] = useState(SCRIPT[1].q);
  const [keep, setKeep] = useState('all');

  const firstSent = (i) => (keep === 'all' ? 0 : Math.max(0, i - KEEP_TURNS));
  const devTokens = estTokens(dev);
  const historyTokens = (list) => list.reduce((acc, t) => acc + estTokens(t.q) + estTokens(t.a), 0);
  const requests = turns.map((t, i) => ({ input: devTokens + historyTokens(turns.slice(firstSent(i), i)) + estTokens(t.q), output: estTokens(t.a) }));
  const nextStart = firstSent(turns.length);
  const question = draft.trim();
  const nextInput = devTokens + historyTokens(turns.slice(nextStart)) + estTokens(question);
  const billed = requests.reduce((acc, r) => acc + r.input + r.output, 0);
  const largest = Math.max(1, ...requests.map((r) => r.input + r.output));
  const full = turns.length >= MAX_TURNS;
  const payload = [
    { role: 'developer', text: dev },
    ...turns.slice(nextStart).flatMap((t) => [{ role: 'user', text: t.q }, { role: 'assistant', text: t.a }]),
    { role: 'user', text: question, isNew: true },
  ];

  const send = (e) => {
    e.preventDefault();
    if (!question || full) return;
    const scripted = SCRIPT[turns.length];
    const answer = scripted && scripted.q.toLowerCase() === question.toLowerCase() ? scripted.a : FREE_REPLY;
    setTurns([...turns, { q: question, a: answer }]);
    setDraft(SCRIPT[turns.length + 1]?.q ?? '');
  };
  const reset = () => {
    setDev(DEV_DEFAULT);
    setTurns(START_TURNS);
    setDraft(SCRIPT[1].q);
    setKeep('all');
  };

  const bubble = (role, text, i, dropped) => html`<li key=${`${role}${i}`} class=${cx('mb-msg', `mb-msg--${role}`, dropped && 'is-dropped')}>
    <div class="mb-msg__head"><span>${role}</span><small>${dropped ? 'not sent next time · ' : ''}≈ ${estTokens(text)} tokens</small></div>
    <p>${text}</p>
  </li>`;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <div class="v-row" style=${{ gap: '8px' }}>
        <span class="doc-ctl-label" aria-hidden="true">History sent with each request</span>
        <${Segmented} label="History sent with each request" size="sm" value=${keep} onChange=${setKeep}
          options=${[{ value: 'all', label: 'Whole conversation' }, { value: 'last', label: `Last ${KEEP_TURNS} turns` }]} />
      </div>
      <${Button} icon="rotate-ccw" variant="ghost" size="sm" onClick=${reset}>Reset</${Button}>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="message-square" size=${14} /> Conversation (your history list)</p>
        <ol class="mb-chat">
          <li class="mb-msg mb-msg--developer">
            <div class="mb-msg__head"><label for=${devId}>developer</label><small>≈ ${devTokens} tokens · editable</small></div>
            <textarea id=${devId} rows="3" maxlength="300" value=${dev} onInput=${(e) => setDev(e.currentTarget.value)}></textarea>
          </li>
          ${turns.map((t, i) => [bubble('user', t.q, i, i < nextStart), bubble('assistant', t.a, i, i < nextStart)])}
        </ol>
        <form class="mb-form" onSubmit=${send}>
          <label class="sr-only" for=${nextId}>Next user message</label>
          <input id=${nextId} type="text" maxlength="240" autocomplete="off" value=${draft} disabled=${full}
            placeholder=${full ? 'Demo limit reached' : 'Type the next question…'} onInput=${(e) => setDraft(e.currentTarget.value)} />
          <button type="submit" class="vbtn vbtn--primary" disabled=${full || !question}><${Icon} name="send" size=${15} /> Send</button>
        </form>
        <p class="v-note">${full ? 'That’s the end of the demo — press Reset to start again.' : 'Replies are canned: this page never calls a real model.'}</p>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="send" size=${14} /> Request ${turns.length + 1} sends</p>
          <ol class="mb-payload" aria-label=${`Messages sent with request ${turns.length + 1}`}>
            ${payload.map(
              (m, i) => html`<li key=${i} class=${cx('mb-payload__row', `mb-role--${m.role}`, m.isNew && 'is-new')}>
                <span class="mb-payload__role">${m.role}</span>
                <span class=${cx('mb-payload__text', !m.text && 'is-empty')}>${m.text || 'your next question…'}</span>
                <span class="mb-payload__tok">≈ ${estTokens(m.text)}</span>
              </li>`,
            )}
          </ol>
          <p class="mb-payload__sum">${payload.length} messages · ≈ <strong>${fmtInt(nextInput)}</strong> input tokens</p>
        </div>
        <${StatRow}>
          <${Stat} label="Next request input" value=${`≈ ${fmtInt(nextInput)}`} hint="tokens" tone="accent" />
          <${Stat} label="Billed so far" value=${`≈ ${fmtInt(billed)}`} hint="input + output tokens" tone="info" />
        <//>
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> Tokens billed per request</p>
      <ol class="mb-bars">
        ${requests.map(
          (r, i) => html`<li key=${i} class="mb-bar">
            <span class="mb-bar__label">Request ${i + 1}</span>
            <span class="mb-bar__track" aria-hidden="true">
              <span class="mb-bar__in" style=${{ width: `${(r.input / largest) * 100}%` }}></span>
              <span class="mb-bar__out" style=${{ width: `${(r.output / largest) * 100}%` }}></span>
            </span>
            <span class="mb-bar__value">${fmtInt(r.input)} in + ${fmtInt(r.output)} out</span>
          </li>`,
        )}
      </ol>
      <div style=${{ marginTop: '10px' }}><${Legend} items=${[{ label: 'input: developer message + history + question', color: 'accent' }, { label: 'output: the reply', color: 'pink' }]} /></div>
    </div>
    <div aria-live="polite">
      ${keep === 'all'
        ? html`<${Callout} icon="trending-up" tone="warn" title="Each turn re-sends everything.">
            Request ${turns.length + 1} carries ≈ ${fmtInt(nextInput)} input tokens, against ≈ ${fmtInt(requests[0].input)} for request 1 — conversations get more expensive with every turn until you trim or summarise them.
          <//>`
        : html`<${Callout} icon="scissors" tone="info" title="Trimming keeps input flat.">
            Only the developer message and the last ${KEEP_TURNS} turns are sent, so cost stops growing — but the model can no longer see the older turns. Summarising them is the usual middle ground.
          <//>`}
    </div>
    <p class="v-note">Token counts are estimates (characters ÷ 4). Real counts also include a few formatting tokens per message.</p>
  </div>`;
}

/* ------------------------------------------------------------ 2. cost calculator */

const COST_PRESETS = [
  { value: 'chat', label: 'Chat reply', input: 1500, output: 400 },
  { value: 'rag', label: 'RAG answer', input: 6000, output: 500 },
  { value: 'summary', label: 'Summarise a report', input: 20000, output: 1000 },
  { value: 'classify', label: 'Classify a ticket', input: 600, output: 20 },
];
/** Illustrative defaults only: they deliberately match no real model's price list. */
const COST_DEFAULTS = { rpd: '2000', input: '1500', output: '400', reasoning: '0', priceIn: '1.20', priceOut: '4.80' };
const COST_LIMITS = { rpd: 100000000, input: 10000000, output: 1000000, reasoning: 1000000, priceIn: 10000, priceOut: 10000 };

function money(v) {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '$0';
  if (v < 0.01) return `$${Number(v.toPrecision(2)).toLocaleString('en-US', { maximumFractionDigits: 10 })}`;
  if (v < 1000) return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${Math.round(v).toLocaleString('en-US')}`;
}
const price = (v) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

function NumField({ label, value, onChange, step = 1, prefix, hint }) {
  const id = useUid('nf');
  return html`<div class="num-field">
    <label for=${id}>${label}</label>
    <div class="num-field__box">
      ${prefix && html`<span class="num-field__affix" aria-hidden="true">${prefix}</span>`}
      <input id=${id} type="number" inputmode="decimal" min="0" step=${step} value=${value} aria-describedby=${hint ? `${id}-hint` : undefined}
        onInput=${(e) => onChange(e.currentTarget.value)} />
    </div>
    ${hint && html`<small id=${`${id}-hint`}>${hint}</small>`}
  </div>`;
}

function CostCalculator() {
  const [f, setF] = useState(COST_DEFAULTS);
  const set = (key) => (value) => setF((s) => ({ ...s, [key]: value }));
  const num = (key) => {
    const v = parseFloat(f[key]);
    return Number.isFinite(v) && v > 0 ? Math.min(v, COST_LIMITS[key]) : 0;
  };
  const rpd = num('rpd');
  const inTok = num('input');
  const outTok = num('output') + num('reasoning');
  const pIn = num('priceIn');
  const pOut = num('priceOut');
  const inCost = (inTok * pIn) / 1e6;
  const outCost = (outTok * pOut) / 1e6;
  const perReq = inCost + outCost;
  const perDay = perReq * rpd;
  const preset = COST_PRESETS.find((p) => String(p.input) === f.input && String(p.output) === f.output)?.value ?? null;
  const applyPreset = (value) => {
    const p = COST_PRESETS.find((x) => x.value === value);
    if (p) setF((s) => ({ ...s, input: String(p.input), output: String(p.output) }));
  };

  return html`<div class="v-stack">
    <div class="v-row" style=${{ gap: '8px' }}>
      <span class="doc-ctl-label" aria-hidden="true">Typical request</span>
      <${Segmented} label="Typical request" size="sm" value=${preset} onChange=${applyPreset} options=${COST_PRESETS.map((p) => ({ value: p.value, label: p.label }))} />
    </div>
    <div class="cc-fields">
      <${NumField} label="Requests per day" value=${f.rpd} onChange=${set('rpd')} step="100" />
      <${NumField} label="Input tokens per request" value=${f.input} onChange=${set('input')} step="100" />
      <${NumField} label="Output tokens per request" value=${f.output} onChange=${set('output')} step="50" />
      <${NumField} label="Reasoning tokens per request" value=${f.reasoning} onChange=${set('reasoning')} step="100" hint="hidden; billed as output" />
      <${NumField} label="Price per 1M input tokens (USD)" value=${f.priceIn} onChange=${set('priceIn')} step="0.01" prefix="$" hint="example price only" />
      <${NumField} label="Price per 1M output tokens (USD)" value=${f.priceOut} onChange=${set('priceOut')} step="0.01" prefix="$" hint="example price only" />
    </div>
    <${StatRow}>
      <${Stat} label="Per request" value=${money(perReq)} />
      <${Stat} label="Per day" value=${money(perDay)} tone="accent" />
      <${Stat} label="Per month (30 days)" value=${money(perDay * 30)} tone="warn" />
      <${Stat} label="Tokens per day" value=${fmtInt((inTok + outTok) * rpd)} hint="input + output" />
    <//>
    <div class="v-formula cc-formula">
      <div>per request = (${fmtInt(inTok)} × ${price(pIn)} + ${fmtInt(outTok)} × ${price(pOut)}) ÷ 1,000,000 = <strong>${money(perReq)}</strong></div>
      <div>per day = ${money(perReq)} × ${fmtInt(rpd)} requests = <strong>${money(perDay)}</strong>; per month ≈ <strong>${money(perDay * 30)}</strong></div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="wallet" size=${14} /> Where the money goes each day</p>
      <${Bars} labelWidth="70px" items=${[
        { key: 'in', label: 'Input', value: inCost * rpd, valueLabel: money(inCost * rpd), color: 'accent' },
        { key: 'out', label: 'Output', value: outCost * rpd, valueLabel: money(outCost * rpd), color: 'pink' },
      ]} />
    </div>
    <${Callout} icon="info" tone="info" title="Example prices, not real ones.">
      The defaults aren’t any model’s actual rates. Check your provider’s pricing page — prices differ by model and change over time, and cached input tokens and batch jobs are usually billed at lower rates.
    <//>
  </div>`;
}

/* ------------------------------------------------------------ 3. retries and backoff */

const RT_SCENARIOS = [
  { value: 'rate', label: '429 rate limit', status: '429', retryable: true, recoverAt: 5, capacity: 2, marker: 'limit resets', note: 'A burst hit the rate limit. The window resets after 5 s and then admits 2 requests per second.' },
  { value: 'server', label: '500 server error', status: '500', retryable: true, recoverAt: 2, marker: 'server recovers', note: 'A brief problem on the provider’s side that clears after 2 s.' },
  { value: 'quota', label: '429 out of credits', status: '429', retryable: false, note: 'The error code is credit_balance_exhausted: waiting won’t add credits.' },
  { value: 'auth', label: '401 bad key', status: '401', retryable: false, note: 'The API key is wrong or revoked, so every attempt fails the same way.' },
];
const RT_STRATEGIES = [
  { value: 'none', label: 'No retries' },
  { value: 'now', label: 'Retry at once' },
  { value: 'expo', label: 'Exponential backoff' },
  { value: 'jitter', label: 'Backoff + jitter' },
];
const RT_CALL = 0.35; // seconds per request (illustrative)
const RT_BASE = 1;
const RT_CAP = 16;
const NICE = [5, 10, 15, 20, 30, 40, 60, 90, 120];
const niceCeil = (v) => NICE.find((n) => n >= v) ?? Math.ceil(v / 60) * 60;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Event-ordered simulation: once the provider recovers, all clients share its capacity. */
function simulateRetries({ scenario, strategy, clients, maxAttempts, checkFirst, seed }) {
  const sc = RT_SCENARIOS.find((s) => s.value === scenario);
  const rng = mulberry32(seed * 7919 + 17);
  const jitter = Array.from({ length: clients }, () => Array.from({ length: maxAttempts }, () => rng()));
  const cs = Array.from({ length: clients }, (_, i) => ({ next: i * 0.06, attempts: 0, done: false, ok: false, end: 0, segs: [] }));
  const used = {};
  let sent = 0;
  let errors = 0;
  let lateErrors = 0;
  for (;;) {
    let ci = -1;
    cs.forEach((c, i) => {
      if (!c.done && (ci < 0 || c.next < cs[ci].next)) ci = i;
    });
    if (ci < 0) break;
    const c = cs[ci];
    const t = c.next;
    c.attempts += 1;
    sent += 1;
    let ok = sc.retryable && t >= sc.recoverAt;
    if (ok && sc.capacity) {
      const bucket = Math.floor(t);
      used[bucket] = used[bucket] || 0;
      ok = used[bucket] < sc.capacity;
      if (ok) used[bucket] += 1;
    }
    c.segs.push({ start: t, end: t + RT_CALL, tone: ok ? 'ok' : 'bad', label: ok ? '200' : sc.status, title: `Attempt ${c.attempts} at ${t.toFixed(1)} s: ${ok ? '200 OK' : sc.status}` });
    if (ok) {
      Object.assign(c, { done: true, ok: true, end: t + RT_CALL });
      continue;
    }
    errors += 1;
    if (sc.retryable && t >= sc.recoverAt) lateErrors += 1;
    if (strategy === 'none' || c.attempts >= maxAttempts || (checkFirst && !sc.retryable)) {
      Object.assign(c, { done: true, end: t + RT_CALL });
      continue;
    }
    const ceiling = Math.min(RT_CAP, RT_BASE * 2 ** (c.attempts - 1));
    const wait = strategy === 'now' ? 0.1 : strategy === 'expo' ? ceiling : jitter[ci][c.attempts - 1] * ceiling;
    c.segs.push({ start: t + RT_CALL, end: t + RT_CALL + wait, ghost: true, tone: 'muted', label: `wait ${wait.toFixed(1)} s`, title: `Wait ${wait.toFixed(2)} s before attempt ${c.attempts + 1}` });
    c.next = t + RT_CALL + wait;
  }
  const succeeded = cs.filter((c) => c.ok).length;
  return { sc, cs, sent, errors, lateErrors, succeeded, lastOk: Math.max(0, ...cs.filter((c) => c.ok).map((c) => c.end)), end: Math.max(...cs.map((c) => c.end)) };
}

function retryVerdict(r, { strategy, checkFirst, clients }) {
  const { sc } = r;
  const what = sc.value === 'auth' ? 'a bad key' : 'an empty credit balance';
  if (!sc.retryable) {
    if (checkFirst || strategy === 'none') return { tone: 'ok', icon: 'check-circle', title: 'Fail fast.', text: `Waiting won’t fix ${what}, so the client stops after one request and reports the error — someone has to fix the key or the billing.` };
    return { tone: 'bad', icon: 'alert-triangle', title: `${fmtInt(r.sent)} requests, all doomed.`, text: `Retrying cannot fix ${what}; it only repeats the same error and delays the real fix. Check the status and error code before retrying.` };
  }
  if (strategy === 'none') return { tone: 'bad', icon: 'x-circle', title: 'A temporary error became a user-facing failure.', text: `${sc.status} errors like this one are usually transient — a retry after a short pause would have succeeded.` };
  if (r.succeeded < clients) {
    return strategy === 'now'
      ? { tone: 'bad', icon: 'alert-triangle', title: `${clients - r.succeeded} of ${clients} gave up.`, text: 'Instant retries burned every attempt while the API was still refusing — and failed requests can count against your limits.' }
      : { tone: 'warn', icon: 'alert-triangle', title: `${clients - r.succeeded} of ${clients} gave up.`, text: 'Allow more attempts, or add jitter so the retries stop colliding.' };
  }
  if (strategy === 'now') return { tone: 'warn', icon: 'alert-triangle', title: `Succeeded — after ${fmtInt(r.errors)} errors.`, text: 'Hammering the API while it is failing wastes requests and can prolong a rate limit; waiting would have needed far fewer attempts.' };
  if (strategy === 'expo' && clients > 1 && r.lateErrors > 0) return { tone: 'warn', icon: 'users', title: 'Retries arrive in lockstep.', text: `Clients that failed together waited the same time and retried together, so ${r.lateErrors} requests collided again after the ${sc.value === 'rate' ? 'limit reset' : 'recovery'}. Add jitter.` };
  return {
    tone: 'ok',
    icon: 'check-circle',
    title: `${clients > 1 ? `All ${clients} clients` : 'The request'} succeeded by ${r.lastOk.toFixed(1)} s.`,
    text: strategy === 'jitter' ? `Random waits spread the retries out${clients > 1 ? `, so only ${r.lateErrors} request${r.lateErrors === 1 ? '' : 's'} collided after the reset` : ''}.` : 'Growing waits gave the API time to recover.',
  };
}

function RetryTimeline() {
  const [scenario, setScenario] = useState('rate');
  const [strategy, setStrategy] = useState('expo');
  const [clients, setClients] = useState(5);
  const [maxAttempts, setMaxAttempts] = useState(6);
  const [checkFirst, setCheckFirst] = useState(true);
  const [seed, setSeed] = useState(1);
  const sim = useMemo(() => simulateRetries({ scenario, strategy, clients, maxAttempts, checkFirst, seed }), [scenario, strategy, clients, maxAttempts, checkFirst, seed]);
  const verdict = retryVerdict(sim, { strategy, checkFirst, clients });
  const total = niceCeil(sim.end + 0.5);
  const rows = sim.cs.map((c, i) => ({ key: i, label: clients === 1 ? 'Your app' : `Client ${i + 1}`, segments: c.segs }));

  return html`<div class="v-stack">
    <div class="rt-controls">
      <div>
        <span class="doc-ctl-label" aria-hidden="true">What went wrong</span>
        <${Segmented} label="What went wrong" size="sm" value=${scenario} onChange=${setScenario} options=${RT_SCENARIOS.map((s) => ({ value: s.value, label: s.label }))} />
      </div>
      <div>
        <span class="doc-ctl-label" aria-hidden="true">How the client retries</span>
        <${Segmented} label="How the client retries" size="sm" value=${strategy} onChange=${setStrategy} options=${RT_STRATEGIES} />
      </div>
    </div>
    <div class="ctl-row">
      <div>
        <span class="doc-ctl-label" aria-hidden="true">Clients hitting the API</span>
        <${Segmented} label="Clients hitting the API" size="sm" value=${clients} onChange=${setClients} options=${[{ value: 1, label: '1 client' }, { value: 5, label: '5 clients' }]} />
      </div>
      <${Slider} label="Max attempts" min=${1} max=${8} value=${maxAttempts} onChange=${setMaxAttempts} hint="the OpenAI SDK default is 3 (2 retries)" />
      <${Toggle} label="Check the error before retrying" hint="401s and billing 429s stop at once" checked=${checkFirst} onChange=${setCheckFirst} />
    </div>
    <p class="v-note" style=${{ marginTop: 0 }}>${sim.sc.note}</p>
    <div class="v-panel rt-panel">
      <${Timeline} rows=${rows} total=${total} unit="s" labelWidth="70px"
        markers=${sim.sc.recoverAt ? [{ at: sim.sc.recoverAt, label: sim.sc.marker, tone: 'ok' }] : []} />
      <div class="v-row" style=${{ justifyContent: 'space-between', marginTop: '10px' }}>
        <${Legend} items=${[{ label: '200 OK', color: 'ok' }, { label: `${sim.sc.status} error`, color: 'bad' }, { label: 'waiting', color: 'muted' }]} />
        ${strategy === 'jitter' && html`<${Button} icon="dices" size="sm" onClick=${() => setSeed(seed + 1)}>Re-roll the random waits</${Button}>`}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Requests sent" value=${fmtInt(sim.sent)} />
      <${Stat} label="Errors received" value=${fmtInt(sim.errors)} tone=${sim.errors ? 'bad' : undefined} />
      <${Stat} label="Succeeded" value=${`${sim.succeeded} / ${clients}`} tone=${sim.succeeded === clients ? 'ok' : 'warn'} />
      <${Stat} label="Last success" value=${sim.succeeded ? `${sim.lastOk.toFixed(1)} s` : '—'} />
    <//>
    ${strategy === 'expo' && html`<div class="v-formula">wait = min(${RT_CAP} s, ${RT_BASE} s × 2^(attempt − 1)) → 1, 2, 4, 8, 16 s</div>`}
    ${strategy === 'jitter' && html`<div class="v-formula">wait = random(0, min(${RT_CAP} s, ${RT_BASE} s × 2^(attempt − 1)))</div>`}
    <div aria-live="polite"><${Callout} icon=${verdict.icon} tone=${verdict.tone} title=${verdict.title}>${verdict.text}<//></div>
    <p class="v-note">Simulated: each request takes ${RT_CALL} s and all timings are illustrative.</p>
  </div>`;
}

/* ------------------------------------------------------------ static content */

const CALL_NODES = [
  { id: 'code', x: 120, y: 66, w: 180, label: 'Your Python code', sub: 'OpenAI SDK + API key', icon: 'code', tone: 'accent' },
  { id: 'api', x: 445, y: 66, w: 190, label: 'Responses API', sub: 'auth · rate limits · billing', icon: 'cloud', tone: 'info' },
  { id: 'model', x: 765, y: 66, w: 190, label: 'Model', sub: 'reads & writes tokens', icon: 'brain', tone: 'violet' },
];
const CALL_EDGES = [
  { from: 'code', to: 'api', label: 'request', curve: -24 },
  { from: 'api', to: 'code', label: 'response', curve: -24 },
  { from: 'api', to: 'model', label: 'input tokens', curve: -24 },
  { from: 'model', to: 'api', label: 'output tokens', curve: -24 },
];

const ROLES = [
  { role: 'developer', tone: 'var(--warn)', text: 'Your instructions: persona, rules, output format. They take priority over user messages. Older APIs and many other providers call this role system; the Responses API accepts both.' },
  { role: 'user', tone: 'var(--accent-2)', text: 'What the person typed, plus any context you add for them, such as retrieved documents.' },
  { role: 'assistant', tone: 'var(--accent)', text: 'The model’s earlier replies, sent back so it can see the conversation so far.' },
];

const ERRORS = [
  { status: '400', name: 'Bad request', what: 'A parameter is invalid or the input is too long.', retry: false, how: 'Fix the request.' },
  { status: '401', name: 'Unauthorized', what: 'The API key is missing, wrong or revoked.', retry: false, how: 'Check OPENAI_API_KEY.' },
  { status: '403', name: 'Forbidden', what: 'Not allowed — for example an unsupported region or a missing permission.', retry: false, how: 'Check access.' },
  { status: '429', name: 'Rate limited', what: 'Too many requests or tokens per minute.', retry: true, how: 'Back off; honour Retry-After.' },
  { status: '429', name: 'Quota or billing', what: 'Out of credits or over a spend limit (an error code such as credit_balance_exhausted).', retry: false, how: 'Fix billing first.' },
  { status: '500 / 503', name: 'Server error', what: 'A problem on the provider’s side, or the model is overloaded.', retry: true, how: 'Wait and retry.' },
  { status: '—', name: 'Timeout', what: 'The connection failed or the request took too long.', retry: true, how: 'Retry, with a limit.' },
];

const NEXT = [
  { slug: 'llm-fundamentals', why: 'What tokens, context windows and sampling settings really are.', sections: ['2. Tokenization and token counting', '5. Context windows', '7. Temperature and Top-p'] },
  { slug: 'prompting-and-model-capabilities', why: 'Developer prompts, structured outputs, function calling, streaming and prompt caching.', sections: ['2. System Prompts', '4. Structured Outputs', '5. Function Calling', '6. Streaming', '7. Prompt Caching'] },
  { slug: 'caching-and-model-routing', why: 'Token budgets, fallbacks when a provider fails, model routing and time to first token.', sections: ['5. Token budgets', '2. Fallbacks', '1. Model routing', '7. Time to First Token'] },
  { slug: 'distributed-processing', why: 'Provider rate limits, LLM gateways and async pipelines for real traffic.', sections: ['3. Provider Rate Limits', '2. LLM Gateway', '5. Async Pipelines'] },
  { slug: 'reliability-and-observability', why: 'Cost per request, cost optimisation and tools that are safe to retry.', sections: ['5. Cost Per Request', '6. Cost Optimization', '3. Idempotent Tools'] },
  { slug: 'agent-security-and-governance', why: 'Secrets management, abuse rate limits and the rest of production security.', sections: ['1. Secrets Management', '9. Abuse Rate Limits'] },
];

function NextCards() {
  const app = useApp();
  const cards = NEXT.map((n) => ({ ...n, topic: app.bySlug[n.slug] })).filter((n) => n.topic);
  return html`<div class="next-grid">
    ${cards.map(({ topic, why, sections }) => {
      const phase = app.phaseById[topic.phase];
      const found = sections.map((q) => resolveSection(topic, q)).filter(Boolean);
      return html`<article key=${topic.slug} class="next-card" style=${{ '--phase': phase?.color }}>
        <p class="next-card__kicker"><span class="phase-dot"></span>Topic ${topic.order}${phase ? ` · ${phase.title}` : ''}</p>
        <h3><a href=${topicHref(topic.slug)}>${topic.title}</a></h3>
        <p class="next-card__why">${why}</p>
        ${found.length > 0 && html`<div class="next-card__links">${found.map((s) => html`<a key=${s.id} class="chip" href=${topicHref(topic.slug, 'guide', s.id)}>${s.text}<span class="sr-only"> (${topic.title})</span></a>`)}</div>`}
        <a class="next-card__visual" href=${topicHref(topic.slug, 'visual')}><${Icon} name="sparkles" size=${14} /> Visual explainer<span class="sr-only"> for ${topic.title}</span></a>
      </article>`;
    })}
  </div>`;
}

/* ------------------------------------------------------------ page */

export function PrimerPage({ section }) {
  const app = useApp();
  const first = app.topics[0];
  const active = useActiveSection();
  useDeepLink(section);
  useEffect(() => {
    document.title = 'Calling an LLM API — AI Engineer Roadmap 2.0';
  }, []);

  return html`<article class="doc-page" style=${{ '--phase': 'var(--accent)' }}>
    <header class="topic-hero doc-hero">
      <div class="topic-hero__inner">
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="#/">Roadmap</a><${Icon} name="chevron-right" size=${13} /><span>Start here</span>
        </nav>
        <h1>Calling an LLM API</h1>
        <p class="written-badge"><${Icon} name="info" size=${14} /> Written for this site · not part of the ChatGPT study guides</p>
        <p class="doc-hero__lead">
          Never called a model from code? This short starter takes you from an API key to a multi-turn, cost-aware, retry-safe request in Python — the groundwork the study guides assume.
        </p>
        <div class="topic-hero__meta">
          <span><${Icon} name="clock" size=${14} />≈ 12 min read</span>
          <span><${Icon} name="code" size=${14} />Python 3.10+ · OpenAI Python SDK</span>
          <span><${Icon} name="mouse-pointer-click" size=${14} />3 interactive widgets</span>
        </div>
        <div class="doc-hero__ctas">
          <a class="btn btn--primary" href=${href('start', 'first-call')} onClick=${jumpTo('first-call')}><${Icon} name="play" size=${15} /> Make your first request</a>
          ${first && html`<a class="btn" href=${topicHref(first.slug)}>Skip to Topic ${first.order}: ${first.title} <${Icon} name="arrow-right" size=${15} /></a>`}
        </div>
      </div>
    </header>

    <div class="guide-layout">
      <nav class="toc" aria-label="On this page">
        <p class="toc__title"><${Icon} name="list" size=${14} /> On this page</p>
        <ol>
          ${SECTIONS.map(
            (s, i) => html`<li key=${s.id} class="lvl-2">
              <a href=${href('start', s.id)} class=${cx(active === s.id && 'is-active')} aria-current=${active === s.id ? 'location' : undefined} onClick=${jumpTo(s.id)}>${i + 1}. ${s.title}</a>
            </li>`,
          )}
        </ol>
      </nav>

      <div class="doc">
        <nav class="doc-chipnav" aria-label="Sections on this page">
          ${SECTIONS.map((s, i) => html`<a key=${s.id} class="chip" href=${href('start', s.id)} onClick=${jumpTo(s.id)}>${i + 1}. ${s.title}</a>`)}
        </nav>
        <p class="doc-intro">
          The examples use OpenAI’s official Python SDK and its Responses API. In the study guides you’ll meet two of OpenAI’s text APIs: the Responses API in the prompting and caching guides, and the older Chat Completions API in the two serving guides, a format that local model servers such as vLLM accept too. Other providers work the same way: a secret key, a model name, input messages, tokens, per-token prices and HTTP errors.
        </p>

        <${DocSection} id="keys" n=${1} title=${SECTIONS[0].title}>
          <p>Every request carries a secret API key that identifies your account — and bills it. (API usage is billed separately from any ChatGPT subscription.) Anyone holding the key can spend your credits, so treat it like a password.</p>
          <ol>
            <li>Create a key in your provider’s dashboard — for OpenAI, on the <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">API keys page</a>.</li>
            <li>Store it in an environment variable. The official SDKs read <${C}>OPENAI_API_KEY<//> automatically, so the key never appears in your code.</li>
          </ol>
          <${Code} lang="bash">${CODE.env}<//>
          <p>In a project you can keep the key in a <${C}>.env<//> file instead: add <${C}>.env<//> to <${C}>.gitignore<//> before your first commit, then load it with python-dotenv.</p>
          <${Code}>${CODE.dotenv}<//>
          <div class="dodont">
            <div class="dodont__col" style=${{ '--tone': 'var(--ok)' }}>
              <h3><${Icon} name="check-circle" size=${16} /> Do</h3>
              <ul>
                <li>Use environment variables locally and a secrets manager in production.</li>
                <li>Create separate keys per project and environment, with spend limits.</li>
                <li>Call the API from your backend, never from the browser.</li>
                <li>Rotate keys regularly and when people leave the project.</li>
              </ul>
            </div>
            <div class="dodont__col" style=${{ '--tone': 'var(--bad)' }}>
              <h3><${Icon} name="x-circle" size=${16} /> Don’t</h3>
              <ul>
                <li>Hard-code keys in source files or notebooks.</li>
                <li>Commit <${C}>.env<//> files, or paste keys into tickets, chats or prompts.</li>
                <li>Ship keys inside web or mobile apps — anyone can extract them.</li>
                <li>Share one key across teams and services.</li>
              </ul>
            </div>
          </div>
          <${Callout} icon="alert-triangle" tone="warn" title="Leaked a key?">
            Revoke it in the dashboard and create a new one immediately. Deleting it from your code or git history isn’t enough — copies may already exist.
          <//>
          <${GuideRefs} items=${[{ slug: 'agent-security-and-governance', sections: ['1. Secrets Management'] }]} />
        <//>

        <${DocSection} id="first-call" n=${2} title=${SECTIONS[1].title}>
          <p>Install the official SDK (Python 3.10 or newer) in a virtual environment:</p>
          <${Code} lang="bash">${CODE.install}<//>
          <p>Then send a request with the Responses API:</p>
          <${Code}>${CODE.first}<//>
          <figure class="doc-figure">
            <${Diagram} nodes=${CALL_NODES} edges=${CALL_EDGES} width=${880} height=${132} minWidth=${560}
              label="One API call: your code sends the model name, input and key to the Responses API; the model reads input tokens and generates output tokens; you get output_text and usage back." />
            <figcaption>The SDK sends your model name and input with your key; the API checks the key and your rate limits; the model reads the input tokens and generates output tokens; you get the text back plus a usage record — which is what you’re billed for.</figcaption>
          </figure>
          <ul>
            <li><${C}>model<//> picks the model. <${C}>${MODEL}<//> is the example in OpenAI’s quickstart; use any model your account can access (see the provider’s models page), and pin a dated snapshot in production so behaviour doesn’t change under you.</li>
            <li><${C}>input<//> is a plain string or a list of messages (next section).</li>
            <li><${C}>response.output_text<//> is the SDK’s shortcut that joins all the text the model produced; the full <${C}>response.output<//> list can also hold tool calls and reasoning items.</li>
            <li><${C}>response.usage<//> holds the token counts you’re billed for (section 4).</li>
          </ul>
          <${Callout} icon="lightbulb" tone="accent" title="Not using OpenAI?">
            Other providers follow the same pattern — key, model name, messages in, text and usage out — and many inference servers, including self-hosted ones such as vLLM and Ollama, offer OpenAI-compatible endpoints.
          <//>
          <${GuideRefs} items=${[{ slug: 'local-and-hosted-model-serving', sections: ['1. API vs Self-Hosting'] }, { slug: 'high-performance-inference', sections: ['2. vLLM'] }]} />
        <//>

        <${DocSection} id="messages" n=${3} title=${SECTIONS[2].title}>
          <p>Instead of a single string, <${C}>input<//> can be a list of messages, each with a role:</p>
          <div class="role-grid">
            ${ROLES.map((r) => html`<div key=${r.role} class="role-card" style=${{ '--tone': r.tone }}><code>${r.role}</code><p>${r.text}</p></div>`)}
          </div>
          <p>The model keeps no memory between requests — every call starts from scratch. To hold a conversation, keep a history list, append each reply and the next question, and send the whole list every time:</p>
          <${Code}>${CODE.messages}<//>
          <p>For one-off instructions you can pass <${C}>instructions="…"<//> instead of a developer message; it applies to that request only. You can also let the API chain turns with <${C}>previous_response_id=response.id<//> — but the earlier turns are still billed as input tokens on every request.</p>
          <${Widget} icon="message-circle" title="Watch the history grow" summary="Send a few turns and see what each request actually contains — and how many tokens it costs.">
            <${MessageBuilder} />
          <//>
          <${GuideRefs} items=${[
            { slug: 'prompting-and-model-capabilities', sections: ['2. System Prompts', '3. Few-Shot Prompting'] },
            { slug: 'agent-fundamentals', sections: ['7. Short-term Memory', '10. Context Compaction'] },
          ]} />
        <//>

        <${DocSection} id="tokens" n=${4} title=${SECTIONS[3].title}>
          <p>Models read and write <strong>tokens</strong> — chunks of text, not words. In English, 1 token is about 4 characters or ¾ of a word (100 tokens ≈ 75 words); code and many other languages need more tokens for the same text.</p>
          <ul>
            <li><strong>Input tokens</strong> — everything you send: the developer message, the history, retrieved documents, tool definitions.</li>
            <li><strong>Output tokens</strong> — everything the model generates, including the hidden reasoning tokens of reasoning models.</li>
            <li><strong>Context window</strong> — the most tokens one request can hold. Input, output and reasoning must all fit; each model’s page lists its limit.</li>
          </ul>
          <p>Count before you send, and read the real numbers afterwards:</p>
          <${Code}>${CODE.tokens}<//>
          <p>Cap generation with <${C}>max_output_tokens<//>. The cap includes reasoning tokens, so if it’s too low you get a response whose status is <${C}>incomplete<//> — and you still pay for the tokens generated. Leave headroom.</p>
          <${GuideRefs} items=${[
            { slug: 'llm-fundamentals', sections: ['2. Tokenization and token counting', '5. Context windows'], visual: true },
            { slug: 'caching-and-model-routing', sections: ['5. Token budgets'] },
          ]} />
        <//>

        <${DocSection} id="cost" n=${5} title=${SECTIONS[4].title}>
          <p>Providers charge per token, quoted per million tokens, with separate prices for input and output — output usually costs several times more. For one request:</p>
          <div class="v-formula doc-formula">cost = input tokens × input price ÷ 1,000,000 + output tokens × output price ÷ 1,000,000</div>
          <p>Multiply by requests per day and you have your bill. Reasoning tokens count as output tokens.</p>
          <${Widget} icon="wallet" title="Estimate a feature’s monthly bill" summary="Edit the traffic, token counts and prices — every number here is yours to change.">
            <${CostCalculator} />
          <//>
          <p>The cheapest tokens are the ones you never send:</p>
          <ul>
            <li>Send less: trim old turns and retrieve fewer, shorter chunks.</li>
            <li>Generate less: ask for concise answers and cap <${C}>max_output_tokens<//>.</li>
            <li>Reuse: keep long, stable instructions at the start of the prompt so prompt caching can bill them at the cheaper cached-input rate.</li>
            <li>Route: send easy requests to a smaller, cheaper model.</li>
          </ul>
          <${GuideRefs} items=${[
            { slug: 'reliability-and-observability', sections: ['5. Cost Per Request', '6. Cost Optimization'], visual: true },
            { slug: 'prompting-and-model-capabilities', sections: ['7. Prompt Caching'] },
            { slug: 'caching-and-model-routing', sections: ['1. Model routing'] },
          ]} />
        <//>

        <${DocSection} id="streaming" n=${6} title=${SECTIONS[5].title}>
          <p>Add <${C}>stream=True<//> and the API sends the answer as it’s generated: loop over the events and print each <${C}>response.output_text.delta<//>, so people watch the reply appear instead of waiting for all of it — same tokens, same cost.</p>
          <${GuideRefs} items=${[
            { slug: 'prompting-and-model-capabilities', sections: ['6. Streaming'], visual: true },
            { slug: 'caching-and-model-routing', sections: ['6. Streaming responses', '7. Time to First Token'], visual: true },
          ]} />
        <//>

        <${DocSection} id="errors" n=${7} title=${SECTIONS[6].title}>
          <p>Network calls fail: keys get revoked, traffic spikes hit rate limits, providers have bad minutes. The status code tells you whether trying again can help.</p>
          <div class="err-wrap">
            <table class="err-table">
              <caption class="sr-only">HTTP errors from LLM APIs and whether to retry them</caption>
              <thead><tr><th scope="col">Status</th><th scope="col">What it means</th><th scope="col">Retry?</th></tr></thead>
              <tbody>
                ${ERRORS.map((e) => html`<tr key=${`${e.status}${e.name}`}>
                  <th scope="row"><span class="err-table__code">${e.status}</span><small>${e.name}</small></th>
                  <td>${e.what}</td>
                  <td><${Badge} tone=${e.retry ? 'ok' : 'bad'}>${e.retry ? 'Yes' : 'No'}<//><small>${e.how}</small></td>
                </tr>`)}
              </tbody>
            </table>
          </div>
          <p>The OpenAI SDK already retries connection errors, 408, 409, 429 and 5xx responses twice, with exponential backoff. Set your own limits and handle whatever is left:</p>
          <${Code}>${CODE.errors}<//>
          <h3>Exponential backoff with jitter</h3>
          <p>If you schedule retries yourself — say, in a queue worker — wait longer after each failure (1 s, 2 s, 4 s … up to a cap) and randomise each wait (jitter) so clients that failed together don’t retry together. Turn the SDK’s retries off so the two layers don’t multiply, and never retry sooner than a <${C}>Retry-After<//> header asks:</p>
          <${Code}>${CODE.backoff}<//>
          <${Widget} icon="refresh-cw" title="Retry a failing request" summary="Pick an error and a retry strategy, then watch five clients recover — or not.">
            <${RetryTimeline} />
          <//>
          <${Callout} icon="repeat" tone="accent" title="Only retry what is safe to repeat.">
            Reading is always safe. A retried call that creates a ticket or sends an email must not do it twice — make such operations idempotent.
          <//>
          <${GuideRefs} items=${[
            { slug: 'distributed-processing', sections: ['3. Provider Rate Limits'], visual: true },
            { slug: 'caching-and-model-routing', sections: ['2. Fallbacks'], visual: true },
            { slug: 'reliability-and-observability', sections: ['3. Idempotent Tools'] },
          ]} />
        <//>

        <${DocSection} id="next" n=${8} title=${SECTIONS[7].title}>
          <p>You’re ready for the study guides when you can:</p>
          <ul class="doc-checks">
            <li><${Icon} name="check" size=${16} /> keep an API key out of your code and your repository;</li>
            <li><${Icon} name="check" size=${16} /> send a multi-turn conversation and read its token usage;</li>
            <li><${Icon} name="check" size=${16} /> estimate what a feature will cost per month;</li>
            <li><${Icon} name="check" size=${16} /> say which errors to retry — and why retries need jitter.</li>
          </ul>
          <p>Each of these grows into a topic of its own:</p>
          <${NextCards} />
          <div class="doc-hero__ctas">
            ${first && html`<a class="btn btn--primary" href=${topicHref(first.slug)}><${Icon} name="play" size=${15} /> Start Topic ${first.order}: ${first.title}</a>`}
            <a class="btn" href=${href('capstone')}><${Icon} name="flag" size=${15} /> See the capstone project</a>
          </div>
        <//>
      </div>
    </div>
  </article>`;
}
