/*
 * Caching and model routing — visual explainers.
 * Mirrors the study guide: the production pipeline (section 8), model routing, fallbacks,
 * semantic vs prefix caching, token budgets, streaming and time to first token.
 * Prices, latencies and similarity scores are illustrative unless they are quoted from the guide.
 */
import {
  html, useMemo, useRef, useState, Icon, cx, clamp, tone,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Timeline, Legend,
  useAnimationFrame, useInView, PALETTE,
} from '../kit.js';
import { fmtInt, fmtMoney, fmtPct, prefersReducedMotion } from '../../lib/util.js';

const dot = (color, size = 8) => html`<i aria-hidden="true" style=${{ width: `${size}px`, height: `${size}px`, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }}></i>`;
const listReset = { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' };
const StatGrid = ({ children }) => html`<div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>${children}</div>`;

/* ------------------------------------------------ 1. production pipeline */

const PIPE_NODES = [
  { id: 'user', x: 100, y: 56, w: 180, label: 'User question', sub: '“Explain leave policy”', tone: 'muted' },
  { id: 'sem', x: 320, y: 56, w: 180, label: 'Semantic cache', sub: 'similar question?', icon: 'search', tone: 'info' },
  { id: 'rag', x: 540, y: 56, w: 180, label: 'RAG retrieval', sub: 'retrieve + rerank', icon: 'file-search', tone: 'violet' },
  { id: 'budget', x: 760, y: 56, w: 180, label: 'Token budget', sub: 'fit the context', icon: 'gauge', tone: 'warn' },
  { id: 'prefix', x: 980, y: 56, w: 180, label: 'Prefix caching', sub: 'reuse prompt prefix', icon: 'layers', tone: 'blue' },
  { id: 'router', x: 980, y: 216, w: 180, label: 'Model router', sub: 'pick a model tier', icon: 'split', tone: 'accent' },
  { id: 'fallback', x: 760, y: 216, w: 180, label: 'Fallback manager', sub: 'retry or switch', icon: 'shield', tone: 'bad' },
  { id: 'stream', x: 540, y: 216, w: 180, label: 'Streaming (SSE)', sub: 'measure TTFT', icon: 'activity', tone: 'ok' },
  { id: 'answer', x: 320, y: 216, w: 180, label: 'Answer on screen', sub: 'token by token', icon: 'message-square', tone: 'pink' },
  { id: 'monitor', x: 100, y: 216, w: 180, label: 'Monitoring', sub: 'p95 TTFT · hit rate', icon: 'chart-line', tone: 'orange' },
];
const PIPE_EDGES = [
  { from: 'user', to: 'sem' },
  { from: 'sem', to: 'rag' },
  { from: 'sem', to: 'answer', label: 'hit → cached answer', tone: 'ok' },
  { from: 'rag', to: 'budget' },
  { from: 'budget', to: 'prefix' },
  { from: 'prefix', to: 'router' },
  { from: 'router', to: 'fallback' },
  { from: 'fallback', to: 'stream' },
  { from: 'stream', to: 'answer' },
  { from: 'answer', to: 'monitor', dashed: true },
];
const PIPE_STEPS = [
  { title: 'A user asks a question', nodes: ['user'], edges: [], body: 'An employee asks the enterprise RAG chatbot “Explain our company’s leave policy.” Each stage that follows changes the cost, the reliability or how quickly the answer appears.' },
  { title: 'Semantic cache: hit or miss?', nodes: ['user', 'sem', 'answer'], edges: ['user>sem', 'sem>answer'], body: 'The question is embedded and compared with cached questions. If a similar-enough question has a safe, reusable answer, it is returned straight away — no LLM call. Monitor the hit rate and false hits.' },
  { title: 'Miss → RAG retrieval', nodes: ['sem', 'rag'], edges: ['sem>rag'], body: 'On a miss, retrieve the relevant company documents and rerank them. If answers depend on current permissions or changing documents, retrieval may need to run before the cache check — the order depends on your application.' },
  { title: 'Token budget manager', nodes: ['rag', 'budget'], edges: ['rag>budget'], body: 'Make sure system instructions, history, retrieved context and the output allowance all fit inside the model’s limits — trim, rerank or compress when they don’t. Monitor input/output tokens and truncation rate.' },
  { title: 'Prefix caching', nodes: ['budget', 'prefix'], edges: ['budget>prefix'], body: 'Stable instructions and documents go first, so the provider can reuse computation for an identical prompt prefix. Monitor cached input tokens and the prefix-cache hit rate.' },
  { title: 'Model router', nodes: ['prefix', 'router'], edges: ['prefix>router'], body: 'Pick a model by task complexity, cost and latency: a policy lookup may suit a mid-tier model, deep analysis the advanced one. Monitor routing accuracy and cost per route.' },
  { title: 'Fallback manager', nodes: ['router', 'fallback'], edges: ['router>fallback'], body: 'Call the chosen provider. Timeouts, rate limits and outages trigger a retry with backoff or a switch to a backup model or provider. Monitor the fallback and recovery rates.' },
  { title: 'Stream the answer', nodes: ['fallback', 'stream', 'answer'], edges: ['fallback>stream', 'stream>answer'], body: 'Output is streamed (for example over Server-Sent Events) so text appears as soon as the first token arrives — that moment defines time to first token (TTFT).' },
  { title: 'Measure everything', nodes: ['stream', 'answer', 'monitor'], edges: ['answer>monitor'], body: 'Track p50/p95/p99 TTFT, tokens per second, cache hit rate, fallback rate and token usage. Without measurements you cannot tell whether each technique is paying off.' },
];

function PipelineScene() {
  return html`<${FlowStepper} nodes=${PIPE_NODES} edges=${PIPE_EDGES} steps=${PIPE_STEPS} width=${1080} height=${272} minWidth=${700} label="Production request pipeline" />`;
}

/* ------------------------------------------------ 2. model routing */

const TIERS = [
  { label: 'Small model', short: 'Small', cost: 0.0004, latency: 0.6, color: PALETTE[3] },
  { label: 'Mid-tier model', short: 'Mid-tier', cost: 0.003, latency: 1.5, color: PALETTE[1] },
  { label: 'Advanced model', short: 'Advanced', cost: 0.02, latency: 4, color: PALETTE[0] },
];
const ROUTER_COST = 0.0001;
const ROUTER_LATENCY = 0.15;
const DAILY = 10000;
const ROUTE_REQUESTS = [
  { q: 'Hello, how are you?', tier: 0, kind: 'Greeting' },
  { q: 'What is your order status?', tier: 0, kind: 'Short FAQ' },
  { q: 'Summarize this document.', tier: 1, kind: 'Summarization' },
  { q: 'Explain why my payment failed.', tier: 1, kind: 'Explanation' },
  { q: 'Analyze this complex financial report.', tier: 2, kind: 'Complex reasoning' },
];
const MIXES = [
  { value: 'simple', label: 'Mostly simple', mix: [0.7, 0.2, 0.1] },
  { value: 'balanced', label: 'Balanced', mix: [0.5, 0.3, 0.2] },
  { value: 'complex', label: 'Mostly complex', mix: [0.2, 0.3, 0.5] },
];
const POLICIES = [
  { value: 'single', label: 'Advanced model for everything' },
  { value: 'router', label: 'Router (classify first)' },
  { value: 'cascade', label: 'Cascade (escalate)' },
];
const POLICY_NOTES = {
  single: 'Simple to build, but greetings and FAQs pay advanced-model prices and wait for an advanced model.',
  router: 'A cheap classifier picks the tier, so most traffic lands on faster, cheaper models. Misroutes either waste money or under-serve hard requests — measure routing accuracy.',
  cascade: 'No classifier needed: start with the cheapest model and escalate when the answer is insufficient. Hard requests pay for every model they pass through, in money and in time.',
};

function routeEconomics(policy, mix, acc) {
  let cost = 0;
  let latency = 0;
  let misses = 0;
  const calls = [0, 0, 0];
  mix.forEach((share, t) => {
    if (policy === 'single') {
      cost += share * TIERS[2].cost;
      latency += share * TIERS[2].latency;
      calls[2] += share;
    } else if (policy === 'cascade') {
      for (let s = 0; s <= t; s += 1) {
        cost += share * TIERS[s].cost;
        latency += share * TIERS[s].latency;
        calls[s] += share;
      }
    } else {
      TIERS.forEach((tier, s) => {
        const p = s === t ? acc : (1 - acc) / 2;
        cost += share * p * tier.cost;
        latency += share * p * tier.latency;
        calls[s] += share * p;
        if (s < t) misses += share * p;
      });
    }
  });
  if (policy === 'router') {
    cost += ROUTER_COST;
    latency += ROUTER_LATENCY;
  }
  return { cost, latency, calls, misses };
}

function TierChip({ tier, state = 'final' }) {
  const t = TIERS[tier];
  return html`<span class=${cx('v-chip', state === 'final' && 'is-on')} style=${{ '--tone': t.color, fontSize: '12.5px', padding: '2px 8px', ...(state === 'fail' ? { color: 'var(--muted)', borderStyle: 'dashed' } : {}) }}>
    ${dot(t.color)}${t.short}${state === 'fail' ? ' ✕' : ' ✓'}
  </span>`;
}

const arrow = html`<span class="v-muted" aria-hidden="true" style=${{ display: 'inline-flex' }}><${Icon} name="arrow-right" size=${13} /></span>`;

function RouteFor({ policy, tier, acc }) {
  if (policy === 'single') return html`<${TierChip} tier=${2} />`;
  if (policy === 'cascade') {
    return html`${Array.from({ length: tier + 1 }, (_, s) => html`<span key=${s} style=${{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      ${s > 0 && arrow}<${TierChip} tier=${s} state=${s < tier ? 'fail' : 'final'} />
    </span>`)}`;
  }
  return html`<span class="v-chip" style=${{ fontSize: '12.5px', padding: '2px 8px' }}><${Icon} name="split" size=${13} />Router</span>
    ${arrow}<${TierChip} tier=${tier} />
    ${acc < 1 && html`<span class="v-small v-muted">${Math.round(acc * 100)}% of the time</span>`}`;
}

function RoutingScene() {
  const [policy, setPolicy] = useState('router');
  const [mixId, setMixId] = useState('balanced');
  const [acc, setAcc] = useState(0.95);
  const mix = MIXES.find((m) => m.value === mixId).mix;
  const r = routeEconomics(policy, mix, acc);
  const base = routeEconomics('single', mix, 1);
  const saving = 1 - r.cost / base.cost;
  const worst = policy === 'cascade' ? TIERS.reduce((a, t) => a + t.latency, 0) : null;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div>
        <div class="ctl__top"><label>Routing policy</label></div>
        <${Segmented} label="Routing policy" value=${policy} onChange=${setPolicy} options=${POLICIES} />
      </div>
      <div>
        <div class="ctl__top"><label>Traffic mix (simple / medium / complex)</label></div>
        <${Segmented} label="Traffic mix" size="sm" value=${mixId} onChange=${setMixId}
          options=${MIXES.map((m) => ({ value: m.value, label: `${m.label} · ${m.mix.map((x) => Math.round(x * 100)).join('/')}` }))} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="route" size=${14} /> The guide’s support-chatbot requests</p>
        <ul style=${listReset}>
          ${ROUTE_REQUESTS.map((req) => html`<li key=${req.q} class="v-row" style=${{ justifyContent: 'space-between', gap: '8px', padding: '8px 10px', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <span style=${{ flex: '1 1 200px', minWidth: 0, lineHeight: 1.35 }}>
              <span style=${{ display: 'block' }}>“${req.q}”</span>
              <span class="v-small v-muted">${req.kind}</span>
            </span>
            <span class="v-row" style=${{ gap: '6px' }}><${RouteFor} policy=${policy} tier=${req.tier} acc=${acc} /></span>
          </li>`)}
        </ul>
        ${policy === 'router'
          ? html`<div style=${{ marginTop: '12px' }}>
              <${Slider} label="Router accuracy" min=${0.6} max=${1} step=${0.01} value=${acc} onChange=${setAcc} format=${(v) => fmtPct(v)}
                hint="Misrouted requests go to one of the other two tiers at random." />
            </div>`
          : html`<p class="v-note">${policy === 'cascade' ? 'Assumes a reliable check decides when an answer is insufficient and must escalate.' : 'Every request uses the most capable — and most expensive — model.'}</p>`}
      </div>
      <div class="v-stack">
        <${StatGrid}>
          <${Stat} label="Cost per day" value=${fmtMoney(r.cost * DAILY)} hint=${`${fmtInt(DAILY)} requests`} tone="accent" />
          <${Stat} label="Saved vs all-advanced" value=${fmtPct(Math.max(0, saving))} hint=${`baseline ${fmtMoney(base.cost * DAILY)}/day`} tone="ok" />
          <${Stat} label="Average latency" value=${`${r.latency.toFixed(2)} s`} hint=${worst ? `complex requests: ${worst.toFixed(1)} s` : policy === 'router' ? `incl. ${ROUTER_LATENCY * 1000} ms router` : 'every request'} tone="warn" />
          <${Stat} label="Under-served / day" value=${fmtInt(r.misses * DAILY)} hint="hard request → too-small model" tone=${r.misses > 0 ? 'bad' : undefined} />
        <//>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> Model calls per day</p>
          <${Bars} labelWidth="110px" items=${TIERS.map((t, i) => ({ key: t.short, label: t.label, value: r.calls[i] * DAILY, color: t.color, valueLabel: fmtInt(r.calls[i] * DAILY) }))} max=${DAILY} />
          <p class="v-note">Illustrative prices per request: small ${fmtMoney(TIERS[0].cost, 4)}, mid-tier ${fmtMoney(TIERS[1].cost, 3)}, advanced ${fmtMoney(TIERS[2].cost, 2)}.</p>
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title=${POLICIES.find((p) => p.value === policy).label + ':'}>${POLICY_NOTES[policy]}<//>
  </div>`;
}

/* ------------------------------------------------ 3. fallbacks */

const PROVIDERS = [
  { name: 'OpenAI advanced model', short: 'OpenAI', role: 'Primary', latency: 2 },
  { name: 'Anthropic model', short: 'Anthropic', role: 'Secondary', latency: 2.4 },
  { name: 'Hosted open-source model', short: 'Hosted OSS', role: 'Emergency fallback', latency: 3 },
];
const FAILURES = [
  { value: 'ok', label: 'Healthy' },
  { value: 'rate', label: '429 burst' },
  { value: 'down', label: 'Timing out' },
  { value: 'auth', label: 'Bad API key' },
];
const FALLBACK_PRESETS = [
  { label: 'Guide example: primary times out', statuses: ['down', 'ok', 'ok'], retry: false },
  { label: 'Short rate-limit burst', statuses: ['rate', 'ok', 'ok'], retry: true },
  { label: 'Outage + retries', statuses: ['down', 'ok', 'ok'], retry: true },
  { label: 'Everything down', statuses: ['down', 'down', 'down'], retry: false },
  { label: 'Invalid API key', statuses: ['auth', 'ok', 'ok'], retry: true },
];

/** Mirrors the guide's loop: retry transient errors (backoff 1 s, 2 s), then move to the next provider. */
function runFallback(statuses, retry, fallback, timeoutS) {
  const steps = [];
  let t = 0;
  let calls = 0;
  const chain = fallback ? PROVIDERS.length : 1;
  for (let p = 0; p < chain; p += 1) {
    const st = statuses[p];
    const tries = retry ? 3 : 1;
    for (let a = 0; a < tries; a += 1) {
      calls += 1;
      const tag = a ? `retry ${a}` : p ? `fallback ${p}` : 'first call';
      if (st === 'ok' || (st === 'rate' && a > 0)) {
        steps.push({ p, start: t, end: t + PROVIDERS[p].latency, kind: 'ok', short: 'answer', text: 'response received', tag });
        t += PROVIDERS[p].latency;
        return { outcome: 'ok', provider: p, t, steps, calls };
      }
      const err = st === 'rate'
        ? { dur: 0.3, short: '429', text: '429 Too Many Requests', transient: true }
        : st === 'down'
          ? { dur: timeoutS, short: 'timeout', text: `timed out after ${timeoutS} s`, transient: true }
          : { dur: 0.3, short: '401', text: '401 invalid API key', transient: false };
      steps.push({ p, start: t, end: t + err.dur, kind: 'fail', short: err.short, text: err.text, tag });
      t += err.dur;
      if (!err.transient) return { outcome: 'fatal', provider: p, t, steps, calls };
      if (a < tries - 1) {
        const wait = 2 ** a;
        steps.push({ p, start: t, end: t + wait, kind: 'wait', short: `wait ${wait}s`, text: `backoff — wait ${wait} s`, tag: 'sleep' });
        t += wait;
      }
    }
  }
  return { outcome: 'exhausted', provider: null, t, steps, calls };
}

function fallbackMessage(run, retry) {
  if (run.outcome === 'fatal') {
    return { tone: 'bad', icon: 'x-circle', title: 'Failed fast.', text: 'An invalid API key is a permanent error, so retrying cannot help. The guide’s loop only moves on for rate-limit, timeout and provider-unavailable errors — fix the credentials and alert.' };
  }
  if (run.outcome === 'exhausted') {
    return { tone: 'bad', icon: 'alert-triangle', title: 'All providers failed.', text: 'Return a graceful error or use a task fallback (for example a simpler rule-based answer) instead of crashing.' };
  }
  const primaryWaste = run.steps.filter((s) => s.p === 0 && s.kind !== 'ok').reduce((a, s) => a + s.end - s.start, 0);
  if (run.provider === 0 && run.calls === 1) return { tone: 'ok', icon: 'check-circle', title: 'Primary healthy.', text: 'No retry or fallback needed — the router’s first choice answered.' };
  if (run.provider === 0) return { tone: 'ok', icon: 'repeat', title: 'Retry fixed it.', text: 'The failure was temporary, so retrying the same provider after a short backoff succeeded — no need to switch models.' };
  if (retry && primaryWaste > 6) {
    return { tone: 'warn', icon: 'timer', title: `Fallback worked, but ${primaryWaste.toFixed(1)} s were spent retrying an outage.`, text: 'Retries suit temporary failures; when the primary cannot serve requests, switch sooner. A circuit breaker stops calling a provider that keeps failing.' };
  }
  return { tone: 'ok', icon: 'shield-check', title: `Fallback to the ${PROVIDERS[run.provider].role.toLowerCase()}.`, text: 'The request was rerouted to another provider and the user still got an answer.' };
}

function FallbackScene() {
  const [statuses, setStatuses] = useState(['down', 'ok', 'ok']);
  const [retry, setRetry] = useState(false);
  const [fallback, setFallback] = useState(true);
  const [timeoutS, setTimeoutS] = useState(4);
  const run = useMemo(() => runFallback(statuses, retry, fallback, timeoutS), [statuses, retry, fallback, timeoutS]);
  const setStatus = (i, v) => setStatuses((s) => s.map((x, j) => (j === i ? v : x)));
  const applyPreset = (p) => {
    setStatuses(p.statuses);
    setRetry(p.retry);
    setFallback(true);
  };
  const chain = fallback ? PROVIDERS : PROVIDERS.slice(0, 1);
  const total = Math.max(4, Math.ceil(run.t * 1.18 + 0.4));
  const rows = chain.map((pr, i) => ({
    key: pr.short,
    label: pr.short,
    segments: run.steps.filter((s) => s.p === i).map((s) => ({
      start: s.start, end: s.end, label: s.short, ghost: s.kind === 'wait', title: `${pr.name}: ${s.text}`,
      tone: s.kind === 'ok' ? 'ok' : s.kind === 'fail' ? 'bad' : 'muted',
    })),
  }));
  const msg = fallbackMessage(run, retry);
  const answered = run.outcome === 'ok';
  const lineColor = (k) => (k === 'ok' ? 'var(--ok)' : k === 'fail' ? 'var(--bad)' : 'var(--muted)');

  return html`<div class="v-stack">
    <div class="v-row" role="group" aria-label="Failure scenarios">
      <span class="v-small v-muted">Try:</span>
      ${FALLBACK_PRESETS.map((p) => html`<${Button} key=${p.label} size="sm" onClick=${() => applyPreset(p)}>${p.label}<//>`)}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="server" size=${14} /> Provider chain and what each one is doing</p>
        <div class="v-stack" style=${{ gap: '10px' }}>
          ${PROVIDERS.map((pr, i) => {
            const unused = i > 0 && !fallback;
            return html`<div key=${pr.short} class="v-row" style=${{ justifyContent: 'space-between', gap: '8px' }}>
              <div style=${{ minWidth: 0 }}>
                <strong style=${{ fontSize: '14px', color: unused ? 'var(--muted)' : 'var(--text)' }}>${i + 1}. ${pr.name}</strong>
                <div class="v-small v-muted">${pr.role}${unused ? ' · not used (fallback off)' : ''}</div>
              </div>
              <${Segmented} label=${`${pr.name} status`} size="sm" value=${statuses[i]} onChange=${(v) => setStatus(i, v)} options=${FAILURES} />
            </div>`;
          })}
        </div>
      </div>
      <div class="v-stack">
        <${Toggle} label="Retry transient errors" hint="same provider · up to 2 retries · wait 1 s, then 2 s" checked=${retry} onChange=${setRetry} />
        <${Toggle} label="Fall back to the next provider" hint="Primary → Secondary → Emergency" checked=${fallback} onChange=${setFallback} />
        <${Slider} label="Request timeout" min=${1} max=${10} step=${1} value=${timeoutS} onChange=${setTimeoutS} format=${(v) => `${v} s`} hint="how long to wait before giving up on a call" />
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="clock" size=${14} /> What happens to one request</p>
      <${Timeline} rows=${rows} total=${total} unit="s" labelWidth="92px"
        markers=${[{ at: run.t, label: `${run.t.toFixed(1)} s`, tone: answered ? 'ok' : 'bad' }]} />
      <ol class="v-code" style=${{ listStyle: 'none', marginTop: '12px', maxHeight: 'none' }} aria-label="Attempt log">
        ${run.steps.map((s, i) => html`<li key=${i} style=${{ color: lineColor(s.kind) }}>${`${s.start.toFixed(1).padStart(5)} s  ${PROVIDERS[s.p].short.padEnd(10)} ${s.kind === 'wait' ? '…' : s.kind === 'ok' ? '✓' : '✕'} ${s.kind === 'wait' ? s.text : `${s.tag}: ${s.text}`}`}</li>`)}
        <li style=${{ color: answered ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 }}>${`${run.t.toFixed(1).padStart(5)} s  `}${answered ? `Response returned to user (${PROVIDERS[run.provider].name})` : run.outcome === 'fatal' ? 'raise AuthenticationError — not retried' : 'raise Exception("All providers failed")'}</li>
      </ol>
    </div>
    <${StatRow}>
      <${Stat} label="Answered by" value=${answered ? PROVIDERS[run.provider].short : 'Nobody'} hint=${answered ? PROVIDERS[run.provider].role : 'request failed'} tone=${answered ? 'ok' : 'bad'} />
      <${Stat} label=${answered ? 'Time to answer' : 'Time to failure'} value=${`${run.t.toFixed(1)} s`} tone="warn" />
      <${Stat} label="Provider calls" value=${run.calls} hint=${`${run.steps.filter((s) => s.kind === 'wait').length} backoff waits`} />
      <${Stat} label="Fallback used" value=${run.steps.some((s) => s.p > 0) ? 'Yes' : 'No'} hint="switched provider/model" />
    <//>
    <div aria-live="polite"><${Callout} icon=${msg.icon} tone=${msg.tone} title=${msg.title}>${msg.text}<//></div>
  </div>`;
}

/* ------------------------------------------------ 4. semantic cache vs prefix cache */

const ASKER = 'User B';
const CACHE_ENTRIES = [
  { id: 'ml', q: 'What is machine learning?', note: 'general answer' },
  { id: 'order', q: 'Can I cancel my order?', note: 'order policy' },
  { id: 'salary', q: 'What is my salary?', note: 'private to User A', owner: 'User A' },
  { id: 'stock', q: 'What is the current stock price?', note: 'cached 3 h ago', volatile: true },
];
const QUERIES = [
  { id: 'q1', q: 'Can you explain machine learning?', sims: { ml: 0.97, order: 0.21, salary: 0.12, stock: 0.15 }, reuse: 'ml' },
  { id: 'q2', q: 'Explain the concept of ML.', sims: { ml: 0.93, order: 0.17, salary: 0.1, stock: 0.12 }, reuse: 'ml' },
  { id: 'q3', q: 'What is deep learning?', sims: { ml: 0.75, order: 0.14, salary: 0.11, stock: 0.18 } },
  { id: 'q4', q: 'What is our leave policy?', sims: { ml: 0.4, order: 0.33, salary: 0.36, stock: 0.09 } },
  { id: 'q5', q: 'Can I cancel my subscription?', sims: { ml: 0.16, order: 0.92, salary: 0.13, stock: 0.11 } },
  { id: 'q6', q: 'What is my salary?', sims: { ml: 0.1, order: 0.12, salary: 0.99, stock: 0.15 } },
  { id: 'q7', q: 'What is the stock price right now?', sims: { ml: 0.12, order: 0.1, salary: 0.14, stock: 0.96 }, volatile: true },
];
const VERDICTS = {
  correct: { label: 'Correct hit', tone: 'ok', icon: 'check-circle', text: 'Same meaning — the cached answer is returned and the LLM call is skipped.' },
  false: { label: 'False hit', tone: 'bad', icon: 'x-circle', text: 'Similar wording, different question — the user receives the wrong cached answer. A threshold alone is not enough.' },
  leak: { label: 'Data leak', tone: 'bad', icon: 'shield-alert', text: 'User A’s private answer is served to User B. Use tenant/user-aware cache keys and authorization checks.' },
  stale: { label: 'Stale answer', tone: 'warn', icon: 'clock', text: 'A 3-hour-old price is reused for live data. Skip (or expire) the cache for time-sensitive questions.' },
  missed: { label: 'Missed reuse', tone: 'warn', icon: 'alert-triangle', text: 'A genuine paraphrase scored below the threshold, so the LLM is called again for an answer we already had.' },
  miss: { label: 'Correct miss', tone: 'info', icon: 'send', text: 'Nothing is similar enough — call the LLM, then store the new question and answer.' },
  fresh: { label: 'Cache bypassed', tone: 'info', icon: 'refresh-cw', text: 'Time-sensitive question — skip the cache and fetch fresh data.' },
};

function cacheDecision(q, threshold, scoped, fresh) {
  const visible = (e) => !(scoped && e.owner && e.owner !== ASKER) && !(fresh && e.volatile);
  const ranked = CACHE_ENTRIES.filter(visible).map((e) => ({ e, s: q.sims[e.id] })).sort((a, b) => b.s - a.s);
  const best = ranked[0] || null;
  if (fresh && q.volatile) return { kind: 'bypass', verdict: 'fresh', best, visible };
  if (best && best.s >= threshold) {
    const verdict = best.e.id === q.reuse ? 'correct' : best.e.owner ? 'leak' : best.e.volatile ? 'stale' : 'false';
    return { kind: 'hit', verdict, best, visible };
  }
  return { kind: 'miss', verdict: q.reuse && q.sims[q.reuse] < threshold ? 'missed' : 'miss', best, visible };
}

/** Cosine similarity drawn as an angle: inside the shaded wedge means similarity ≥ threshold. */
function AngleGauge({ sim, threshold }) {
  const O = { x: 24, y: 182 };
  const R = 156;
  const rad = (d) => (d * Math.PI) / 180;
  const pt = (d, r = R) => ({ x: O.x + r * Math.cos(rad(d)), y: O.y - r * Math.sin(rad(d)) });
  const deg = (c) => (Math.acos(clamp(c, -1, 1)) * 180) / Math.PI;
  const edge = pt(deg(threshold));
  const inside = sim != null && sim >= threshold;
  const bd = sim != null ? deg(sim) : null;
  const tip = bd != null ? pt(bd, R - 8) : null;
  const mid = bd != null ? pt(bd, R * 0.62) : null;
  const lab = mid ? { x: mid.x - 13 * Math.sin(rad(bd)), y: mid.y - 13 * Math.cos(rad(bd)) } : null;
  const ticks = [1, 0.9, 0.7, 0.5, 0];
  const vColor = inside ? 'var(--ok)' : 'var(--muted)';
  return html`<svg viewBox="0 0 228 206" role="img" style=${{ width: '100%', display: 'block' }}
    aria-label=${sim != null ? `Best match similarity ${sim.toFixed(2)}, threshold ${threshold.toFixed(2)}` : 'Cache skipped'}>
    <path d=${`M${O.x + R},${O.y} A${R},${R} 0 0 0 ${O.x},${O.y - R}`} fill="none" style=${{ stroke: 'var(--border-strong)' }} stroke-dasharray="3 4" />
    <path d=${`M${O.x},${O.y} L${O.x + R},${O.y} A${R},${R} 0 0 0 ${edge.x},${edge.y} Z`} style=${{ fill: 'color-mix(in srgb, var(--ok) 16%, transparent)', stroke: 'color-mix(in srgb, var(--ok) 55%, transparent)' }} />
    ${ticks.map((c) => {
      const p = pt(deg(c), R + 13);
      return html`<text key=${c} x=${p.x} y=${p.y + 4} text-anchor="middle" style=${{ fill: 'var(--muted)', font: '600 11px var(--font-sans)' }}>${c.toFixed(1)}</text>`;
    })}
    <line x1=${O.x} y1=${O.y} x2=${O.x + R - 6} y2=${O.y} style=${{ stroke: 'var(--text-2)' }} stroke-width="3" stroke-linecap="round" />
    <text x=${O.x + 2} y=${O.y + 19} style=${{ fill: 'var(--text-2)', font: '600 12px var(--font-sans)' }}>new question</text>
    ${tip && html`<g>
      <line x1=${O.x} y1=${O.y} x2=${tip.x} y2=${tip.y} style=${{ stroke: vColor }} stroke-width="3" stroke-linecap="round" />
      <circle cx=${tip.x} cy=${tip.y} r="5" style=${{ fill: vColor }} />
      <text x=${lab.x} y=${lab.y} text-anchor="middle" style=${{ fill: inside ? 'var(--ok)' : 'var(--text-2)', font: '700 12px var(--font-sans)', paintOrder: 'stroke', stroke: 'var(--surface-2)', strokeWidth: '4px', strokeLinejoin: 'round' }}>${sim.toFixed(2)}</text>
    </g>`}
  </svg>`;
}

function SimRow({ entry, sim, threshold, shown, best }) {
  const above = sim >= threshold;
  const color = !shown ? 'var(--border-strong)' : above ? 'var(--ok)' : 'var(--muted)';
  return html`<div style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(60px, 1fr) 38px', gap: '8px', alignItems: 'center' }}>
    <div style=${{ minWidth: 0, fontSize: '13.5px', lineHeight: 1.35 }}>
      <span style=${{ fontWeight: best ? 700 : 500, color: shown ? 'var(--text)' : 'var(--muted)' }}>${entry.q}</span>
      <div class="v-small v-muted" style=${{ fontSize: '12px' }}>${!shown ? html`<${Icon} name="lock" size=${11} /> not searchable here` : entry.note}</div>
    </div>
    <div style=${{ position: 'relative', height: '10px', borderRadius: '5px', background: 'var(--surface-3)', opacity: shown ? 1 : 0.45 }}>
      <div style=${{ width: `${sim * 100}%`, height: '100%', borderRadius: '5px', background: color, transition: 'width .3s' }}></div>
      <div title="threshold" style=${{ position: 'absolute', top: '-4px', bottom: '-4px', left: `${threshold * 100}%`, width: '2px', background: 'var(--text)' }}></div>
    </div>
    <span class="v-mono" style=${{ textAlign: 'right', fontSize: '12.5px', color: shown ? 'var(--text)' : 'var(--muted)' }}>${sim.toFixed(2)}</span>
  </div>`;
}

const PROMPT_BLOCKS = {
  system: { label: 'System instructions', short: 'System', tokens: 1200, stable: true, min: 58 },
  policies: { label: 'Security policies + format', short: 'Policies', tokens: 800, stable: true, min: 62 },
  docs: { label: 'Company documentation', short: 'Company docs', tokens: 8000, stable: true, min: 36 },
  time: { label: 'Timestamp', short: 'Time', tokens: 12, stable: false },
  question: { label: 'User question', short: 'Question', tokens: 20, stable: false },
};
const LAYOUTS = {
  good: ['system', 'policies', 'docs', 'time', 'question'],
  bad: ['time', 'question', 'system', 'policies', 'docs'],
};

function prefixReuse(layout) {
  let reused = 0;
  let open = true;
  const blocks = LAYOUTS[layout].map((k) => {
    const b = PROMPT_BLOCKS[k];
    if (!b.stable) open = false;
    const hit = open && b.stable;
    if (hit) reused += b.tokens;
    return { key: k, ...b, hit };
  });
  const total = blocks.reduce((a, b) => a + b.tokens, 0);
  return { blocks, reused, total };
}

function PromptStrip({ blocks, mode, label }) {
  return html`<div>
    <div class="v-small v-muted" style=${{ marginBottom: '4px' }}>${label}</div>
    <div style=${{ display: 'flex', gap: '3px', borderRadius: '9px', overflow: 'hidden' }}>
      ${blocks.map((b) => {
        const reused = mode === 'second' && b.hit;
        const bg = mode === 'skipped' ? 'var(--surface-3)' : reused
          ? 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--ok) 30%, var(--surface)) 0 6px, color-mix(in srgb, var(--ok) 14%, var(--surface)) 6px 12px)'
          : `color-mix(in srgb, ${b.stable ? 'var(--accent)' : 'var(--warn)'} 32%, var(--surface))`;
        return html`<div key=${b.key} title=${`${b.label}: ${fmtInt(b.tokens)} tokens${mode === 'second' ? (b.hit ? ' — reused from cache' : ' — computed') : ''}`}
          style=${{ flex: b.stable ? `${b.tokens} 1 0px` : '0 0 auto', minWidth: b.stable ? `${b.min}px` : 0, height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px',
            background: bg, fontSize: '11px', fontWeight: 600, color: 'var(--text)' }}>
          <span style=${{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${b.short}</span>
        </div>`;
      })}
    </div>
  </div>`;
}

function CacheScene() {
  const [sel, setSel] = useState(1);
  const [threshold, setThreshold] = useState(0.9);
  const [scoped, setScoped] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [layout, setLayout] = useState('good');
  const decisions = useMemo(() => QUERIES.map((q) => cacheDecision(q, threshold, scoped, fresh)), [threshold, scoped, fresh]);
  const q = QUERIES[sel];
  const d = decisions[sel];
  const v = VERDICTS[d.verdict];
  const pre = prefixReuse(layout);
  const hits = decisions.filter((x) => x.kind === 'hit').length;
  const unsafe = decisions.filter((x) => ['false', 'leak', 'stale'].includes(x.verdict)).length;
  const missed = decisions.filter((x) => x.verdict === 'missed').length;
  const llmRuns = QUERIES.length - hits;
  const skipped = d.kind === 'hit';

  return html`<div class="v-stack">
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="message-circle" size=${14} /> ${ASKER} asks… (dot = outcome with current settings)</p>
      <div class="v-row" role="group" aria-label="Incoming questions" style=${{ gap: '6px' }}>
        ${QUERIES.map((item, i) => html`<button key=${item.id} type="button" class=${cx('v-chip', sel === i && 'is-on')} aria-pressed=${sel === i}
          onClick=${() => setSel(i)} style=${{ '--tone': 'var(--phase)', cursor: 'pointer' }}>
          ${dot(tone(VERDICTS[decisions[i].verdict].tone))}${item.q}
        </button>`)}
      </div>
    </div>
    <div class="ctl-row">
      <${Slider} label="Similarity threshold" min=${0.7} max=${0.99} step=${0.01} value=${threshold} onChange=${setThreshold} format=${(x) => x.toFixed(2)} hint="the guide’s example uses 0.90" />
      <${Toggle} label="User-aware cache keys" hint="only search entries this user may see" checked=${scoped} onChange=${setScoped} />
      <${Toggle} label="Skip time-sensitive questions" hint="never reuse live data" checked=${fresh} onChange=${setFresh} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="search" size=${14} /> Level 1 · Semantic cache — reuse the answer</p>
        <div style=${{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center' }}>
          <div style=${{ flex: '1 1 190px', maxWidth: '250px' }}>
            <${AngleGauge} sim=${d.kind === 'bypass' ? null : d.best?.s ?? null} threshold=${threshold} />
            <p class="v-note" style=${{ marginTop: '2px' }}>Similarity = cos(angle) between the two embeddings. Shaded wedge = at or above the threshold.</p>
          </div>
          <div class="v-stack" style=${{ flex: '999 1 260px', gap: '10px' }}>
            ${CACHE_ENTRIES.map((e) => html`<${SimRow} key=${e.id} entry=${e} sim=${q.sims[e.id]} threshold=${threshold} shown=${d.visible(e)} best=${d.best?.e.id === e.id} />`)}
          </div>
        </div>
        <div aria-live="polite" style=${{ marginTop: '12px' }}>
          <${Callout} icon=${v.icon} tone=${v.tone} title=${`${v.label}${d.best && d.kind !== 'bypass' ? ` (best match ${d.best.s.toFixed(2)})` : ''}.`}>${v.text}<//>
        </div>
      </div>
      <div class="v-panel" style=${{ display: 'grid', gap: '12px', alignContent: 'start' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="layers" size=${14} /> Level 2 · Prefix cache — reuse the computation</p>
        <${Segmented} label="Prompt layout" size="sm" value=${layout} onChange=${setLayout}
          options=${[{ value: 'good', label: 'Stable first, dynamic last' }, { value: 'bad', label: 'Timestamp + question first' }]} />
        <${PromptStrip} blocks=${pre.blocks} mode=${skipped ? 'skipped' : 'first'} label="Earlier request (any user) — processed and cached" />
        <${PromptStrip} blocks=${pre.blocks} mode=${skipped ? 'skipped' : 'second'} label="This request — same stable content, new question" />
        ${skipped
          ? html`<p class="v-small" style=${{ margin: 0 }}><strong>Skipped:</strong> the semantic cache answered, so no prompt is sent and no inference runs at all.</p>`
          : html`<div>
              <p class="v-small" style=${{ margin: 0 }} aria-live="polite">
                <strong>${fmtInt(pre.reused)}</strong> of ${fmtInt(pre.total)} prompt tokens reused · <strong>${fmtInt(pre.total - pre.reused)}</strong> to compute.
                ${pre.reused ? ' The model still generates a brand-new answer.' : ' The very first tokens differ, so nothing after them can be reused.'}
              </p>
              <${Legend} items=${[{ label: 'reused from cache', color: 'var(--ok)' }, { label: 'stable content', color: 'var(--accent)' }, { label: 'dynamic content', color: 'var(--warn)' }]} />
            </div>`}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Cache hits (7 questions)" value=${`${hits} / ${QUERIES.length}`} hint=${`${llmRuns} LLM calls still needed`} tone="accent" />
      <${Stat} label="Wrong or unsafe answers" value=${unsafe} hint="false hits, leaks, stale data" tone=${unsafe ? 'bad' : 'ok'} />
      <${Stat} label="Missed reuse" value=${missed} hint="valid paraphrases below threshold" tone=${missed ? 'warn' : undefined} />
      <${Stat} label="Prompt reused on a miss" value=${fmtPct(pre.reused / pre.total, 1)} hint="via the prefix cache" tone="info" />
    <//>
    <${Callout} icon="git-compare" title="Semantic vs prefix caching:">
      a semantic cache matches <em>meaning</em> and returns a previous answer (the LLM can be skipped). A prefix cache matches an <em>identical token prefix</em> and reuses prompt computation — inference still runs and a new answer is generated. Similarity scores here are illustrative.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. token budgets */

const LIMIT = 32000;
const GUIDE_BUDGETS = [
  { key: 'system', label: 'System instructions', budget: 3000, color: PALETTE[0] },
  { key: 'history', label: 'Conversation history', budget: 5000, color: PALETTE[1] },
  { key: 'retrieval', label: 'Retrieved documents', budget: 12000, color: PALETTE[2] },
  { key: 'user', label: 'User question', budget: 2000, color: PALETTE[3] },
  { key: 'output', label: 'Output allowance', budget: 4000, color: PALETTE[4] },
];
const RELEVANT_RAW = [2, 6, 11, 17];
const RELEVANT_RERANKED = [1, 2, 3, 4];

function BudgetScene() {
  const [topK, setTopK] = useState(20);
  const [chunk, setChunk] = useState(2000);
  const [rerank, setRerank] = useState(false);
  const [compress, setCompress] = useState(false);
  const [summarize, setSummarize] = useState(false);
  const relevant = rerank ? RELEVANT_RERANKED : RELEVANT_RAW;
  const kept = relevant.filter((r) => r <= topK).length;
  const used = {
    system: 3000,
    history: summarize ? 1500 : 9000,
    retrieval: Math.round(topK * chunk * (compress ? 0.6 : 1)),
    user: 600,
    output: 4000,
  };
  const input = used.system + used.history + used.retrieval + used.user;
  const total = input + used.output;
  const fits = total <= LIMIT;
  const scale = Math.max(total, LIMIT);
  const overBudget = GUIDE_BUDGETS.filter((b) => used[b.key] > b.budget);
  let verdict;
  if (!fits) verdict = { tone: 'bad', icon: 'alert-triangle', title: `Over the window by ${fmtInt(total - LIMIT)} tokens.`, text: 'Reduce top-k, use smaller chunks, compress the context or summarize old turns.' };
  else if (kept < RELEVANT_RAW.length) verdict = { tone: 'warn', icon: 'filter', title: `Fits — but only ${kept} of ${RELEVANT_RAW.length} relevant chunks survived.`, text: 'Cutting top-k without reranking throws away useful evidence. Rerank first, then keep the best.' };
  else if (overBudget.length) verdict = { tone: 'warn', icon: 'list-checks', title: 'Fits, but some parts exceed their budget.', text: `${overBudget.map((b) => b.label).join(' and ')} — enforce per-component budgets so one part cannot crowd out the others.` };
  else verdict = { tone: 'ok', icon: 'check-circle', title: 'Fits, keeps every relevant chunk and respects each budget.', text: `${fmtInt(LIMIT - total)} tokens of headroom remain as a safety margin.` };

  return html`<div class="v-stack">
    <div class="ctl-row">
      <${Slider} label="1 · Top-k retrieved" min=${1} max=${20} value=${topK} onChange=${setTopK} format=${(x) => `${x} chunks`} hint="the guide starts at 20 documents" />
      <div>
        <div class="ctl__top"><label>2 · Chunk size</label></div>
        <${Segmented} label="Chunk size" size="sm" value=${chunk} onChange=${setChunk}
          options=${[{ value: 2000, label: 'Whole doc · 2,000' }, { value: 1000, label: '1,000' }, { value: 500, label: '500' }]} />
      </div>
    </div>
    <div class="v-row" style=${{ gap: '10px 22px' }}>
      <${Toggle} label="3 · Rerank first" hint="best chunks move to the top" checked=${rerank} onChange=${setRerank} />
      <${Toggle} label="4 · Compress context" hint="drop irrelevant sentences (≈40%)" checked=${compress} onChange=${setCompress} />
      <${Toggle} label="5 · Summarize old turns" hint="9,000 → 1,500 tokens" checked=${summarize} onChange=${setSummarize} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="file-search" size=${14} /> Retrieved chunks in rank order — ${kept} of ${RELEVANT_RAW.length} relevant ones kept</p>
      <div style=${{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        ${Array.from({ length: 20 }, (_, i) => {
          const rank = i + 1;
          const isRel = relevant.includes(rank);
          const inK = rank <= topK;
          return html`<span key=${rank} title=${`Rank ${rank}${isRel ? ' · relevant' : ''}${inK ? ' · sent' : ' · dropped'}`}
            style=${{ width: '32px', height: '32px', borderRadius: '8px', display: 'inline-grid', placeItems: 'center', fontSize: '12px', fontWeight: 700,
              border: `1.5px ${inK ? 'solid' : 'dashed'} ${isRel ? 'var(--ok)' : 'var(--border-strong)'}`,
              background: isRel ? `color-mix(in srgb, var(--ok) ${inK ? 30 : 10}%, var(--surface))` : inK ? 'var(--surface-3)' : 'transparent',
              color: inK ? 'var(--text)' : 'var(--muted)' }}>${isRel ? '★' : rank}</span>`;
        })}
      </div>
      <p class="v-note">★ = chunk that actually answers the question. Solid = sent to the model, dashed = dropped by top-k. Relevance positions are illustrative.</p>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> 32,000-token context window</p>
      <div style=${{ position: 'relative', height: '34px', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface-3)', display: 'flex' }}>
        ${GUIDE_BUDGETS.map((b) => html`<div key=${b.key} title=${`${b.label}: ${fmtInt(used[b.key])}`} style=${{ width: `${(used[b.key] / scale) * 100}%`, background: b.color, transition: 'width .3s' }}></div>`)}
        ${!fits && html`<div title="Does not fit" style=${{ position: 'absolute', top: 0, bottom: 0, left: `${(LIMIT / scale) * 100}%`, right: 0,
          background: 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--bad) 55%, transparent) 0 6px, transparent 6px 12px)' }}></div>`}
        <div style=${{ position: 'absolute', top: 0, bottom: 0, left: `calc(${(LIMIT / scale) * 100}% - 2px)`, width: '3px', background: fits ? 'var(--ok)' : 'var(--bad)' }} title="Context limit"></div>
      </div>
      <div style=${{ display: 'grid', gap: '6px', marginTop: '12px', maxWidth: '640px' }} role="table" aria-label="Token budgets">
        <div role="row" class="v-small v-muted" style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) 1fr 1fr 28px', gap: '8px', fontWeight: 600 }}>
          <span role="columnheader">Component</span><span role="columnheader" style=${{ textAlign: 'right' }}>Budget</span><span role="columnheader" style=${{ textAlign: 'right' }}>This request</span><span></span>
        </div>
        ${GUIDE_BUDGETS.map((b) => {
          const ok = used[b.key] <= b.budget;
          return html`<div key=${b.key} role="row" style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) 1fr 1fr 28px', gap: '8px', alignItems: 'center', fontSize: '13.5px' }}>
            <span role="cell" style=${{ display: 'flex', gap: '8px', alignItems: 'center', minWidth: 0 }}>${dot(b.color, 10)}${b.label}</span>
            <span role="cell" class="v-mono" style=${{ textAlign: 'right' }}>${fmtInt(b.budget)}</span>
            <span role="cell" class="v-mono" style=${{ textAlign: 'right', color: ok ? 'var(--text)' : 'var(--bad)', fontWeight: ok ? 500 : 700 }}>${fmtInt(used[b.key])}</span>
            <span role="cell" aria-label=${ok ? 'within budget' : 'over budget'} style=${{ color: ok ? 'var(--ok)' : 'var(--bad)', display: 'inline-flex' }}><${Icon} name=${ok ? 'check' : 'x'} size=${15} /></span>
          </div>`;
        })}
      </div>
      <p class="v-note">Budgets come from the guide’s <code>TOKEN_LIMIT = 32000</code> example (3,000 + 5,000 + 12,000 + 2,000 + 4,000 = 26,000 reserved). Usage values are illustrative.</p>
    </div>
    <${StatRow}>
      <${Stat} label="Tokens incl. output allowance" value=${fmtInt(total)} hint=${`limit ${fmtInt(LIMIT)}`} tone=${fits ? 'ok' : 'bad'} />
      <${Stat} label="Input tokens" value=${fmtInt(input)} hint="drive cost and prefill time" />
      <${Stat} label="Relevant chunks kept" value=${`${kept} / ${RELEVANT_RAW.length}`} tone=${kept === RELEVANT_RAW.length ? 'ok' : 'warn'} />
      <${Stat} label="Input cost / 1K requests" value=${fmtMoney(input / 1000)} hint="at an illustrative $1 per 1M input tokens" />
    <//>
    <div aria-live="polite"><${Callout} icon=${verdict.icon} tone=${verdict.tone} title=${verdict.title}>${verdict.text}<//></div>
  </div>`;
}

/* ------------------------------------------------ 6. streaming and TTFT */

const STREAM_TEXT = 'A transformer is a neural network architecture that reads every token of the input together. It uses self-attention mechanisms to understand relationships between tokens, letting each word weigh every other word in the context. Stacked attention and feed-forward layers refine these representations, and the model then predicts one token at a time, appending each until the answer is complete.'.split(' ');
const LOADS = [
  { value: 0.05, label: 'Quiet' },
  { value: 0.3, label: 'Normal' },
  { value: 1.5, label: 'Busy' },
];
const PREFILL_RATE = 8000;

/** Play/pause clock for manual animations; pauses off-screen and respects reduced motion. */
function useClock(total, initial) {
  const [t, setT] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref);
  const tRef = useRef(t);
  tRef.current = t;
  useAnimationFrame((dt) => {
    const next = Math.min(total, tRef.current + dt / 1000);
    tRef.current = next;
    setT(next);
    if (next >= total) setPlaying(false);
  }, playing && inView);
  const play = () => {
    if (prefersReducedMotion()) {
      setT(total);
      return;
    }
    if (tRef.current >= total - 1e-6) setT(0);
    setPlaying(true);
  };
  return { ref, t: Math.min(t, total), setT: (v) => { setPlaying(false); setT(v); }, playing, play, pause: () => setPlaying(false), reset: () => { setPlaying(false); setT(0); } };
}

function ChatPane({ title, icon, children, status }) {
  return html`<div class="v-panel" style=${{ display: 'grid', gap: '8px', alignContent: 'start', minHeight: '178px', background: 'var(--surface)' }}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name=${icon} size=${14} /> ${title}</p>
      <span class="v-small v-muted">${status}</span>
    </div>
    <div style=${{ fontSize: '14px', lineHeight: 1.55, color: 'var(--text-2)' }}>${children}</div>
  </div>`;
}

function StreamingScene() {
  const [load, setLoad] = useState(0.3);
  const [retrieval, setRetrieval] = useState(true);
  const [caching, setCaching] = useState(false);
  const [inputTokens, setInputTokens] = useState(8000);
  const [outTokens, setOutTokens] = useState(100);
  const [tps, setTps] = useState(16.5);
  const prefill = (caching ? 0.2 : 1) * (inputTokens / PREFILL_RATE);
  const parts = [
    { key: 'net', label: 'Network', value: 0.1, color: PALETTE[5] },
    { key: 'queue', label: 'Queue', value: load, color: PALETTE[2] },
    { key: 'rag', label: 'Retrieval', value: retrieval ? 0.5 : 0, color: PALETTE[1] },
    { key: 'prefill', label: 'Prefill', value: prefill, color: PALETTE[0] },
    { key: 'first', label: 'First token', value: 0.05, color: PALETTE[3] },
    { key: 'ret', label: 'Return', value: 0.05, color: PALETTE[4] },
  ];
  const ttft = parts.reduce((a, p) => a + p.value, 0);
  const genTime = (outTokens - 1) / tps;
  const total = ttft + genTime;
  const clock = useClock(total, 4);
  const t = clock.t;
  const shownTokens = t < ttft ? 0 : Math.min(outTokens, 1 + Math.floor((t - ttft) * tps));
  const words = Math.round((shownTokens / outTokens) * STREAM_TEXT.length);
  const done = t >= total - 1e-6;
  const axis = Math.ceil(total * 1.04);

  return html`<div class="v-stack" ref=${clock.ref}>
    <div class="v-panel" style=${{ fontSize: '14.5px' }}>
      Prompt: <span class="v-mono">“Explain how a transformer architecture works.”</span>
      <span class="v-muted v-small"> — the same answer, delivered two ways.</span>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <${ChatPane} title="Without streaming" icon="clock" status=${done ? `shown at ${total.toFixed(1)} s` : 'waiting…'}>
        ${done ? STREAM_TEXT.join(' ') : html`<span class="v-muted"><${Icon} name="loader-circle" size=${14} /> Generating complete response… (${t.toFixed(1)} s)</span>`}
      <//>
      <${ChatPane} title="With streaming" icon="activity" status=${`${shownTokens} / ${outTokens} tokens`}>
        ${shownTokens === 0
          ? html`<span class="v-muted"><${Icon} name="loader-circle" size=${14} /> Waiting for the first token…</span>`
          : html`<span>${STREAM_TEXT.slice(0, Math.max(1, words)).join(' ')}${!done && html`<span aria-hidden="true" style=${{ color: 'var(--phase)', fontWeight: 700 }}> ▍</span>`}</span>`}
      <//>
    </div>
    <div class="v-row">
      <${Button} icon=${clock.playing ? 'pause' : 'play'} variant="primary" onClick=${clock.playing ? clock.pause : clock.play}>${clock.playing ? 'Pause' : done ? 'Replay' : 'Play'}<//>
      <${Button} icon="rotate-ccw" variant="ghost" onClick=${clock.reset}>Reset<//>
      <div style=${{ flex: '1 1 220px' }}>
        <${Slider} label="Time since request" min=${0} max=${Math.round(total * 10) / 10} step=${0.1} value=${Math.round(t * 10) / 10} onChange=${clock.setT} format=${(x) => `${x.toFixed(1)} s`} />
      </div>
    </div>
    <${Timeline} total=${axis} unit="s" labelWidth="104px" rows=${[
      { label: 'No streaming', segments: [{ start: 0, end: total, label: 'user sees nothing', tone: 'muted', ghost: true }, { start: total, end: axis, label: '', tone: 'ok' }] },
      { label: 'Streaming', segments: [{ start: 0, end: ttft, label: 'TTFT', tone: 'warn', ghost: true }, { start: ttft, end: total, label: 'tokens stream in', tone: 'ok' }] },
    ]} markers=${[{ at: ttft, label: `TTFT ${ttft.toFixed(1)} s`, tone: 'warn' }, { at: t, label: '', tone: 'accent' }]} />
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="timer" size=${14} /> What adds up to time to first token</p>
        <div style=${{ display: 'flex', height: '30px', borderRadius: '9px', overflow: 'hidden', background: 'var(--surface-3)' }}>
          ${parts.filter((p) => p.value > 0).map((p) => html`<div key=${p.key} title=${`${p.label}: ${(p.value * 1000).toFixed(0)} ms`} style=${{ width: `${(p.value / ttft) * 100}%`, background: p.color, transition: 'width .3s' }}></div>`)}
        </div>
        <div class="legend" style=${{ marginTop: '8px' }}>
          ${parts.map((p) => html`<span key=${p.key}><i style=${{ background: p.color, opacity: p.value > 0 ? 1 : 0.3 }}></i>${p.label} · ${p.value > 0 ? `${(p.value * 1000).toFixed(0)} ms` : 'off'}</span>`)}
        </div>
        <div class="ctl-row" style=${{ marginTop: '12px' }}>
          <div>
            <div class="ctl__top"><label>Provider load (queueing)</label></div>
            <${Segmented} label="Provider load" size="sm" value=${load} onChange=${setLoad} options=${LOADS} />
          </div>
          <${Slider} label="Input prompt size" min=${1000} max=${32000} step=${1000} value=${inputTokens} onChange=${setInputTokens} format=${(x) => `${fmtInt(x)} tok`} hint=${`prefill ≈ ${fmtInt(PREFILL_RATE)} tokens/s (illustrative)`} />
        </div>
        <div class="v-row" style=${{ marginTop: '10px', gap: '10px 22px' }}>
          <${Toggle} label="Retrieval before generation" hint="RAG search + rerank ≈ 500 ms" checked=${retrieval} onChange=${setRetrieval} />
          <${Toggle} label="Prompt caching" hint="80% of the prompt is a cached prefix" checked=${caching} onChange=${setCaching} />
        </div>
        <div class="v-formula" style=${{ marginTop: '12px', whiteSpace: 'normal' }}>TTFT = T_network + T_queue + T_prefill + T_first-token + T_return</div>
        <p class="v-note">Retrieval or tool calls that run before generation add to TTFT too.</p>
      </div>
      <div class="v-stack">
        <${Slider} label="Output length" min=${20} max=${400} step=${10} value=${outTokens} onChange=${setOutTokens} format=${(x) => `${x} tokens`} />
        <${Slider} label="Generation speed after the first token" min=${5} max=${80} step=${0.5} value=${tps} onChange=${setTps} format=${(x) => `${x} tok/s`} />
        <${StatGrid}>
          <${Stat} label="TTFT" value=${`${ttft.toFixed(2)} s`} hint="first visible text when streaming" tone="warn" />
          <${Stat} label="Total latency" value=${`${total.toFixed(2)} s`} hint="same with or without streaming" tone="accent" />
          <${Stat} label="TPOT" value=${`${((genTime / Math.max(1, outTokens - 1)) * 1000).toFixed(1)} ms`} hint="(total − TTFT) / (N − 1)" />
          <${Stat} label="Tokens / second" value=${tps.toFixed(1)} hint="(N − 1) / (total − TTFT)" tone="ok" />
        <//>
        <p class="v-note">Defaults reproduce the guide: TTFT 2 s, 99 more tokens in 6 s, total 8 s, TPOT ≈ 60.6 ms, ≈ 16.5 tokens/s.</p>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Streaming changes delivery, not the work:">
      both panes finish at the same moment. The guide’s Assistant A (TTFT 0.5 s, total 8 s) feels faster in chat than Assistant B (TTFT 3 s, total 6 s), while batch processing cares more about total time.
    <//>
  </div>`;
}

export default [
  { id: 'pipeline', title: 'Follow one question through the production pipeline', icon: 'workflow', summary: 'Step through the guide’s enterprise RAG chatbot: semantic cache → retrieval → token budget → prefix cache → router → fallbacks → streaming → monitoring.', guide: ['8. How all these concepts work together', '10. What should you monitor'], Component: PipelineScene },
  { id: 'routing', title: 'Route each request to the cheapest suitable model', icon: 'split', summary: 'Compare one-model-for-everything, a classifier router and a cascade on the guide’s support-chatbot requests, and watch cost, latency and quality risk change.', guide: ['1. Model routing', '9. Important differences'], Component: RoutingScene },
  { id: 'fallbacks', title: 'Retry, fall back or fail fast', icon: 'shield', summary: 'Break providers on purpose and see how retries with exponential backoff and a provider fallback chain decide whether — and when — the user gets an answer.', guide: ['2. Fallbacks'], Component: FallbackScene },
  { id: 'caches', title: 'Semantic cache vs prefix cache', icon: 'database', summary: 'Send paraphrases, look-alikes and private questions through a semantic cache, then see how much of the prompt a prefix cache can reuse when the LLM still has to run.', guide: ['3. Semantic caching', '4. Prefix caching'], Component: CacheScene },
  { id: 'token-budget', title: 'Make a RAG request fit its token budget', icon: 'gauge', summary: 'Start with the guide’s 20 × 2,000-token retrieval that overflows a 32K window and apply its five strategies until the request fits without losing evidence.', guide: ['5. Token budgets'], Component: BudgetScene },
  { id: 'streaming', title: 'Streaming responses and time to first token', icon: 'timer', summary: 'Play the same answer with and without streaming, then change load, prompt size, retrieval and caching to see what TTFT is made of.', guide: ['6. Streaming responses', '7. Time to First Token'], Component: StreamingScene },
];
