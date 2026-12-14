/*
 * Reliability and observability — visual explainers.
 * Mirrors the study guide: the production architecture (section 7), context management, queue-based
 * agents, idempotent tools, observability, cost per request and cost optimization.
 * Timings, prices and rates are illustrative unless they are quoted from the guide.
 */
import {
  html, useEffect, useMemo, useRef, useState, Icon, cx, clamp, tone,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Legend,
  useAnimationFrame, useInView, PALETTE,
} from '../kit.js';
import { fmtInt, fmtMoney, fmtPct, prefersReducedMotion } from '../../lib/util.js';

const dot = (color, size = 8) => html`<i aria-hidden="true" style=${{ width: `${size}px`, height: `${size}px`, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }}></i>`;
const StatGrid = ({ children }) => html`<div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>${children}</div>`;
const money = (v) => (v >= 1 ? fmtMoney(v) : `$${parseFloat(v.toFixed(v >= 0.01 ? 3 : 4))}`);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------ 1. the production architecture */

const SYS_NODES = [
  { id: 'user', x: 95, y: 84, w: 170, label: 'User request', sub: 'investigate vulns', icon: 'user', tone: 'muted' },
  { id: 'api', x: 300, y: 84, w: 170, label: 'API gateway', sub: 'auth · request ID', icon: 'shield', tone: 'info' },
  { id: 'queue', x: 505, y: 84, w: 170, h: 58, label: 'Message queue', sub: 'durable tasks', icon: 'inbox', tone: 'orange', shape: 'cylinder' },
  { id: 'worker', x: 710, y: 84, w: 170, label: 'Agent worker', sub: 'context + state', icon: 'cog', tone: 'violet' },
  { id: 'research', x: 930, y: 84, w: 170, label: 'Research agent', sub: 'RAG retrieval', icon: 'file-search', tone: 'accent' },
  { id: 'analysis', x: 930, y: 164, w: 170, label: 'Analysis agent', sub: 'risk analysis', icon: 'brain', tone: 'accent' },
  { id: 'incident', x: 930, y: 244, w: 170, label: 'Incident agent', sub: 'ServiceNow tools', icon: 'wrench', tone: 'accent' },
  { id: 'summary', x: 930, y: 324, w: 170, label: 'Summary agent', sub: 'final response', icon: 'file-text', tone: 'accent' },
  { id: 'tool', x: 710, y: 244, w: 170, label: 'Idempotent tool', sub: 'key: req-123', icon: 'key-round', tone: 'ok' },
  { id: 'store', x: 710, y: 324, w: 170, h: 58, label: 'Result storage', sub: 'status · results', icon: 'database', tone: 'blue', shape: 'cylinder' },
  { id: 'done', x: 505, y: 324, w: 170, label: 'User notified', sub: 'poll / SSE', icon: 'bell', tone: 'pink' },
  { id: 'obs', x: 300, y: 418, w: 490, h: 48, label: 'Observability layer', sub: 'logs · metrics · traces · tokens · errors', icon: 'scan-eye', tone: 'warn', shape: 'pill' },
  { id: 'cost', x: 820, y: 418, w: 490, h: 48, label: 'Cost optimization layer', sub: 'routing · caching · budgets · batching', icon: 'wallet', tone: 'ok', shape: 'pill' },
];
const SYS_EDGES = [
  { from: 'user', to: 'api' },
  { from: 'api', to: 'user', curve: -60, label: 'task_id', dashed: true },
  { from: 'api', to: 'queue' },
  { from: 'queue', to: 'worker' },
  { from: 'worker', to: 'research' },
  { from: 'research', to: 'analysis' },
  { from: 'analysis', to: 'incident' },
  { from: 'incident', to: 'tool' },
  { from: 'incident', to: 'summary' },
  { from: 'summary', to: 'store' },
  { from: 'store', to: 'done' },
];
const ALL_STAGES = ['user', 'api', 'queue', 'worker', 'research', 'analysis', 'incident', 'summary', 'tool', 'store', 'done'];
const SYS_STEPS = [
  { title: 'The user submits a task', nodes: ['user', 'api'], edges: ['user>api'], body: '“Investigate critical vulnerabilities.” The API gateway authenticates the user, validates the request and attaches a request ID that every later log line and span will carry.' },
  { title: 'Queue it and acknowledge immediately', nodes: ['user', 'api', 'queue'], edges: ['api>queue', 'api>user'], body: 'The task is persisted to a message queue and the API returns {"task_id": …, "status": "queued"} at once — nobody waits on an HTTP request while agents work.' },
  { title: 'A worker picks the task up', nodes: ['queue', 'worker'], edges: ['queue>worker'], body: 'An independent worker consumes the task, loads the conversation context, restores state from a checkpoint and applies the token budget — context management.' },
  { title: 'Agents do the work', nodes: ['worker', 'research', 'analysis'], edges: ['worker>research', 'research>analysis'], body: 'The research agent retrieves documents (RAG) and the analysis agent assesses risk. Every LLM call adds tokens, latency and cost.' },
  { title: 'Side effects go through an idempotent tool', nodes: ['analysis', 'incident', 'tool'], edges: ['analysis>incident', 'incident>tool'], body: 'Creating a ServiceNow incident changes the outside world. With an idempotency key, a retried call returns the existing incident instead of creating a duplicate.' },
  { title: 'Summarize and store the result', nodes: ['incident', 'summary', 'store'], edges: ['incident>summary', 'summary>store'], body: 'The summary agent writes the final answer. Task status, results and conversation state are stored, then the queue message is acknowledged.' },
  { title: 'The user receives the result', nodes: ['store', 'done'], edges: ['store>done'], body: 'The client polls with its task ID or receives the result over a WebSocket or Server-Sent Events.' },
  { title: 'Observability spans every stage', nodes: ['obs', ...ALL_STAGES], edges: [], body: 'Logs say what happened, metrics say how often and how much, and traces show the whole path — tool executions, token usage, errors and latency at each step.' },
  { title: 'Cost optimization spans every stage', nodes: ['cost', ...ALL_STAGES], edges: [], body: 'Model routing, caching, token budgets, batch processing and cost tracking keep the cost of each successful request under control without hurting quality.' },
];

function SystemScene() {
  return html`<${FlowStepper} nodes=${SYS_NODES} edges=${SYS_EDGES} steps=${SYS_STEPS} width=${1100} height=${456} minWidth=${760} label="Production agent system" />`;
}

/* ------------------------------------------------ 2. context management */

const TURN_TOKENS = 1600;
const WINDOW_128K = 128000;
const FACTS = [
  { turn: 2, label: 'Vector database: Chroma', short: 'Chroma' },
  { turn: 4, label: 'Embeddings: HuggingFace', short: 'HuggingFace' },
  { turn: 6, label: 'Generation: OpenAI model', short: 'OpenAI' },
  { turn: 9, label: 'Built: chunking + vector retrieval', short: 'pipeline' },
  { turn: 12, label: 'Exact bug: embedding dims 384 ≠ 768', short: '384 ≠ 768', exact: true },
];
const STRATEGIES = [
  { value: 'all', label: 'Send everything' },
  { value: 'window', label: 'Recent messages only' },
  { value: 'summary', label: 'Summary + recent' },
  { value: 'memory', label: 'Summary + recent + retrieval' },
];
const PRICE_IN = 0.5;

function contextPlan(turns, strategy, pin) {
  const recent = Math.min(turns, 2);
  const older = turns - recent;
  const parts = [{ key: 'system', label: 'System instructions', tokens: 2000, color: PALETTE[5] }];
  if (strategy === 'all') parts.push({ key: 'history', label: 'Full history', tokens: turns * TURN_TOKENS, color: PALETTE[1] });
  else {
    if (older > 0 && strategy !== 'window') parts.push({ key: 'summary', label: 'Conversation summary', tokens: 3000, color: PALETTE[7] });
    if (older > 0 && strategy === 'memory') parts.push({ key: 'memory', label: 'Retrieved memories', tokens: 5000, color: PALETTE[2] });
    parts.push({ key: 'recent', label: 'Recent messages', tokens: recent * TURN_TOKENS, color: PALETTE[1] });
  }
  parts.push({ key: 'question', label: 'New question', tokens: 200, color: PALETTE[3] });
  parts.push({ key: 'output', label: 'Reserved output', tokens: 2000, color: PALETTE[4] });
  const total = parts.reduce((a, p) => a + p.tokens, 0);
  const fits = total <= WINDOW_128K;
  const facts = FACTS.map((f) => {
    if (f.turn > turns) return { ...f, state: 'future' };
    if (!fits) return { ...f, state: 'rejected' };
    if (strategy === 'all' || f.turn > turns - recent) return { ...f, state: 'verbatim' };
    if (strategy === 'window') return { ...f, state: 'dropped' };
    if (strategy === 'memory') return { ...f, state: 'verbatim' };
    return { ...f, state: f.exact && !pin ? 'lossy' : 'summary' };
  });
  return { parts, total, fits, facts };
}

const FACT_STATE = {
  verbatim: { icon: 'check-circle', color: 'var(--ok)', text: 'sent exactly' },
  summary: { icon: 'check-circle', color: 'var(--ok)', text: 'kept in summary' },
  lossy: { icon: 'alert-triangle', color: 'var(--warn)', text: 'summary says “a dimension mismatch” — numbers lost' },
  dropped: { icon: 'x-circle', color: 'var(--bad)', text: 'dropped — the model forgot' },
  rejected: { icon: 'x-circle', color: 'var(--bad)', text: 'request rejected — too long' },
  future: { icon: 'circle', color: 'var(--muted)', text: 'not mentioned yet' },
};

function ContextScene() {
  const [turns, setTurns] = useState(40);
  const [strategy, setStrategy] = useState('summary');
  const [pin, setPin] = useState(false);
  const plan = contextPlan(turns, strategy, pin);
  const scale = Math.max(plan.total, WINDOW_128K);
  const known = plan.facts.filter((f) => f.state === 'verbatim' || f.state === 'summary').length;
  const mentioned = plan.facts.filter((f) => f.state !== 'future').length;
  const recent = Math.min(turns, 2);
  const turnState = (i) => {
    if (strategy === 'all') return plan.fits ? 'sent' : 'over';
    if (i >= turns - recent) return 'sent';
    return strategy === 'window' ? 'dropped' : 'summarized';
  };
  const turnBg = { sent: 'var(--accent-2)', over: 'var(--bad)', summarized: 'color-mix(in srgb, #a78bfa 55%, var(--surface))', dropped: 'var(--border-strong)' };
  const inputTokens = plan.total - 2000;

  return html`<div class="v-stack">
    <div class="ctl-row">
      <${Slider} label="Conversation length" min=${2} max=${125} value=${turns} onChange=${setTurns} format=${(x) => `${x} turns · ${fmtInt(x * TURN_TOKENS)} tok`} hint=${`≈ ${fmtInt(TURN_TOKENS)} tokens per turn (illustrative)`} />
      <div>
        <div class="ctl__top"><label>Context strategy</label></div>
        <${Segmented} label="Context strategy" size="sm" value=${strategy} onChange=${setStrategy} options=${STRATEGIES} />
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="message-square" size=${14} /> The conversation — what happens to each turn</p>
      <div role="img" aria-label=${`${turns} turns`} style=${{ display: 'flex', gap: turns > 60 ? '0' : '2px', height: '30px', alignItems: 'stretch', position: 'relative' }}>
        ${Array.from({ length: turns }, (_, i) => {
          const fact = FACTS.find((f) => f.turn === i + 1);
          return html`<div key=${i} title=${`Turn ${i + 1}: ${turnState(i)}${fact ? ` · ${fact.label}` : ''}`}
            style=${{ flex: '1 1 0', minWidth: 0, borderRadius: turns > 60 ? 0 : '3px', background: turnBg[turnState(i)], position: 'relative' }}>
            ${fact && html`<span style=${{ position: 'absolute', left: '50%', top: '-7px', transform: 'translateX(-50%)', width: '9px', height: '9px', borderRadius: '50%', background: 'var(--warn)', border: '2px solid var(--surface-2)' }}></span>`}
          </div>`;
        })}
      </div>
      <div class="v-row" style=${{ justifyContent: 'space-between', marginTop: '8px' }}>
        <${Legend} items=${[{ label: 'sent verbatim', color: 'var(--accent-2)' }, { label: 'folded into summary', color: '#a78bfa' }, { label: 'dropped', color: 'var(--border-strong)' }, { label: 'turn with a key fact', color: 'warn' }]} />
        <span class="v-small v-muted">turn 1 → turn ${turns}</span>
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> One request vs a 128K-token context window</p>
        <div style=${{ position: 'relative', height: '32px', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface-3)', display: 'flex' }}>
          ${plan.parts.map((p) => html`<div key=${p.key} title=${`${p.label}: ${fmtInt(p.tokens)}`} style=${{ width: `${(p.tokens / scale) * 100}%`, background: p.color, transition: 'width .3s' }}></div>`)}
          <div style=${{ position: 'absolute', top: 0, bottom: 0, left: `calc(${(WINDOW_128K / scale) * 100}% - 2px)`, width: '3px', background: plan.fits ? 'var(--ok)' : 'var(--bad)' }} title="128K limit"></div>
        </div>
        <div class="legend" style=${{ marginTop: '8px' }}>
          ${plan.parts.map((p) => html`<span key=${p.key}><i style=${{ background: p.color }}></i>${p.label} · ${fmtInt(p.tokens)}</span>`)}
        </div>
        <div style=${{ marginTop: '12px' }}>
          <${StatGrid}>
            <${Stat} label="Tokens per request" value=${fmtInt(plan.total)} hint=${plan.fits ? 'fits in 128K' : `${fmtInt(plan.total - WINDOW_128K)} over the window`} tone=${plan.fits ? 'ok' : 'bad'} />
            <${Stat} label="Input cost per request" value=${money((inputTokens * PRICE_IN) / 1e6)} hint="at the guide’s $0.50 / 1M input" tone="accent" />
          <//>
        </div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="brain" size=${14} /> What the model knows for “Why is retrieval still poor?”</p>
        <ul style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
          ${plan.facts.map((f) => {
            const st = FACT_STATE[f.state];
            return html`<li key=${f.label} style=${{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr)', gap: '8px', alignItems: 'start' }}>
              <span style=${{ color: st.color, display: 'inline-flex', marginTop: '2px' }}><${Icon} name=${st.icon} size=${16} /></span>
              <span style=${{ fontSize: '13.5px', lineHeight: 1.4, color: f.state === 'future' ? 'var(--muted)' : 'var(--text)' }}>${f.label} <span class="v-muted v-small">· turn ${f.turn} — ${st.text}</span></span>
            </li>`;
          })}
        </ul>
        ${strategy === 'summary' && html`<div style=${{ marginTop: '10px' }}><${Toggle} label="Pin exact identifiers in the summary" hint="IDs, numbers, decisions and constraints" checked=${pin} onChange=${setPin} /></div>`}
      </div>
    </div>
    <div aria-live="polite">
      <${Callout} icon=${!plan.fits ? 'alert-triangle' : known === mentioned ? 'check-circle' : 'lightbulb'} tone=${!plan.fits ? 'bad' : known === mentioned ? 'ok' : 'warn'}
        title=${!plan.fits ? 'Too long to send.' : `${known} of ${mentioned} key facts available.`}>
        ${!plan.fits
          ? 'The history alone exceeds the window — the guide’s 200K-token conversation vs a 128K model. Select and compress instead of sending everything.'
          : strategy === 'all'
            ? 'Everything fits for now, but every request re-sends the whole history: cost and latency grow with each turn.'
            : strategy === 'window'
              ? 'Cheap and small, but early decisions silently disappear — the model no longer knows the stack or the exact bug.'
              : strategy === 'summary'
                ? pin ? 'Summary plus recent turns keeps the essentials, with exact identifiers pinned so they are not distorted.' : 'Summaries are lossy: the gist survives but exact identifiers can be distorted. Pin the facts that must stay exact.'
                : 'Recent turns plus a summary plus retrieved memories: long-running agents keep exact facts without carrying the whole history.'}
      <//>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. queue-based agents */

const Q_MAX_ATTEMPTS = 5;
const Q_LIMIT = 30;

function createQueueSim(seed) {
  return { t: 0, rand: mulberry32(seed), nextId: 1, nextArrival: 0, queue: [], slots: [], waiting: [], done: 0, dlq: [], retries: 0, rejected: 0, history: [], lastSample: -1, log: [], completions: [] };
}

function qLog(sim, text, kind) {
  sim.log.unshift({ id: `${sim.t.toFixed(2)}-${sim.log.length}-${text}`, t: sim.t, text, kind });
  if (sim.log.length > 5) sim.log.length = 5;
}

function stepQueueSim(sim, dt, p) {
  const end = sim.t + dt;
  while (sim.t < end - 1e-9) {
    const h = Math.min(0.05, end - sim.t);
    sim.t += h;
    const t = sim.t;
    while (sim.nextArrival <= t) {
      const task = { id: sim.nextId, attempts: 0, poison: sim.rand() < p.poison };
      sim.nextId += 1;
      if (p.backpressure && sim.queue.length >= Q_LIMIT) {
        sim.rejected += 1;
        qLog(sim, `#${task.id} rejected — queue full (backpressure)`, 'warn');
      } else sim.queue.push(task);
      sim.nextArrival += -Math.log(1 - sim.rand()) / p.lambda;
    }
    for (let i = sim.waiting.length - 1; i >= 0; i -= 1) {
      if (sim.waiting[i].due <= t) {
        sim.queue.push(sim.waiting[i].task);
        sim.waiting.splice(i, 1);
      }
    }
    while (sim.slots.length < p.workers) sim.slots.push(null);
    for (let w = 0; w < sim.slots.length; w += 1) {
      const job = sim.slots[w];
      if (!job || job.end > t) continue;
      const { task } = job;
      task.attempts += 1;
      if (!task.poison && sim.rand() >= p.fail) {
        sim.done += 1;
        sim.completions.push(t);
        qLog(sim, `#${task.id} done → ack, result stored`, 'ok');
      } else if (task.attempts >= Q_MAX_ATTEMPTS) {
        sim.dlq.push(task);
        qLog(sim, `#${task.id} failed ${Q_MAX_ATTEMPTS}× → dead-letter queue`, 'bad');
      } else {
        const delay = Math.min(8, 0.5 * 2 ** (task.attempts - 1)) + sim.rand() * 0.3;
        sim.waiting.push({ task, due: t + delay });
        sim.retries += 1;
        qLog(sim, `#${task.id} got 503 → retry in ${delay.toFixed(1)} s`, 'warn');
      }
      sim.slots[w] = null;
    }
    while (sim.slots.length > p.workers && sim.slots[sim.slots.length - 1] === null) sim.slots.pop();
    for (let w = 0; w < Math.min(sim.slots.length, p.workers); w += 1) {
      if (!sim.slots[w] && sim.queue.length) {
        const task = sim.queue.shift();
        const dur = 0.7 + sim.rand() * 0.6;
        sim.slots[w] = { task, start: t, end: t + dur };
      }
    }
    if (t - sim.lastSample >= 0.5) {
      sim.history.push(sim.queue.length);
      if (sim.history.length > 120) sim.history.shift();
      sim.lastSample = t;
    }
  }
  sim.completions = sim.completions.filter((x) => x > sim.t - 10);
}

function Sparkline({ values, max }) {
  const n = Math.max(2, values.length);
  const pts = values.map((v, i) => `${(i / (n - 1)) * 300},${58 - (v / max) * 54}`).join(' ');
  return html`<div style=${{ position: 'relative' }}>
    <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Queue depth over the last minute" style=${{ width: '100%', height: '64px', display: 'block' }}>
      <polyline points=${`0,58 ${pts} ${((values.length - 1) / (n - 1)) * 300},58`} style=${{ fill: 'color-mix(in srgb, var(--phase) 16%, transparent)', stroke: 'none' }} />
      <polyline points=${pts} vector-effect="non-scaling-stroke" style=${{ fill: 'none', stroke: 'var(--phase)', strokeWidth: 2 }} />
    </svg>
  </div>`;
}

const taskChip = (task, tint) => html`<span key=${task.id} title=${`Task #${task.id}${task.attempts ? ` · ${task.attempts} failed attempt${task.attempts > 1 ? 's' : ''}` : ''}`}
  style=${{ width: '14px', height: '14px', borderRadius: '4px', display: 'inline-block', background: tint || (task.attempts ? 'var(--warn)' : 'var(--accent-2)') }}></span>`;

function QueueScene() {
  const [lambda, setLambda] = useState(3.5);
  const [workers, setWorkers] = useState(6);
  const [fail, setFail] = useState(0.15);
  const [poison, setPoison] = useState(0.05);
  const [backpressure, setBackpressure] = useState(false);
  const params = { lambda, workers, fail, poison, backpressure };
  const simRef = useRef(null);
  if (!simRef.current) {
    simRef.current = createQueueSim(11);
    stepQueueSim(simRef.current, 25, params);
  }
  const [, setFrame] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const wrapRef = useRef(null);
  const inView = useInView(wrapRef);
  const acc = useRef(0);
  useAnimationFrame((dt) => {
    stepQueueSim(simRef.current, dt / 1000, params);
    acc.current += dt;
    if (acc.current >= 50) {
      acc.current = 0;
      setFrame((x) => x + 1);
    }
  }, playing && inView);
  const sim = simRef.current;
  const redraw = () => setFrame((x) => x + 1);
  const step = () => {
    stepQueueSim(sim, 1, params);
    redraw();
  };
  const reset = () => {
    simRef.current = createQueueSim(11);
    redraw();
  };
  const busy = sim.slots.filter(Boolean).length;
  const throughput = sim.completions.length / Math.min(10, Math.max(1, sim.t));
  const h = sim.history;
  const recentAvg = h.slice(-10).reduce((a, b) => a + b, 0) / Math.max(1, h.slice(-10).length);
  const prevAvg = h.slice(-30, -20).reduce((a, b) => a + b, 0) / Math.max(1, h.slice(-30, -20).length);
  const growing = sim.queue.length > 15 && recentAvg > prevAvg + 2;
  const shownQueue = sim.queue.slice(0, 40);
  let msg;
  if (growing) msg = { tone: 'bad', icon: 'trending-up', title: 'The queue keeps growing.', text: `Tasks arrive faster than ${workers} workers can finish them (like the guide’s 100/s arriving vs 30/s processed). Add workers, limit concurrency, prioritize — or turn on backpressure to reject or defer excess work.` };
  else if (backpressure && sim.rejected) msg = { tone: 'warn', icon: 'ban', title: `Backpressure rejected ${sim.rejected} tasks.`, text: 'Capping the queue protects downstream services and keeps waiting times bounded; clients are told to retry later instead of piling up work.' };
  else if (sim.dlq.length) msg = { tone: 'info', icon: 'archive', title: `${sim.dlq.length} tasks are in the dead-letter queue.`, text: `Tasks that failed ${Q_MAX_ATTEMPTS} times are parked for manual inspection instead of retrying forever; transient 503s are retried with exponential backoff and jitter.` };
  else msg = { tone: 'ok', icon: 'check-circle', title: 'Healthy.', text: 'Workers pull tasks, acknowledge them after success and retry transient errors with backoff.' };

  return html`<div class="v-stack" ref=${wrapRef}>
    <div class="ctl-row">
      <${Slider} label="Tasks arriving" min=${1} max=${12} step=${0.5} value=${lambda} onChange=${setLambda} format=${(x) => `${x}/s`} />
      <${Slider} label="Workers" min=${1} max=${10} value=${workers} onChange=${setWorkers} format=${(x) => `${x} · ≈${x}/s`} hint="each task takes ≈1 s" />
      <${Slider} label="Transient failures (503)" min=${0} max=${0.5} step=${0.05} value=${fail} onChange=${setFail} format=${(x) => fmtPct(x)} />
      <${Slider} label="Bad tasks (always fail)" min=${0} max=${0.2} step=${0.01} value=${poison} onChange=${setPoison} format=${(x) => fmtPct(x)} />
    </div>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Toggle} label=${`Backpressure: reject new tasks when ${Q_LIMIT} are waiting`} checked=${backpressure} onChange=${setBackpressure} />
      <div class="v-row" style=${{ gap: '6px' }}>
        <${Button} icon=${playing ? 'pause' : 'play'} variant="primary" onClick=${() => setPlaying((x) => !x)}>${playing ? 'Pause' : 'Play'}<//>
        <${Button} icon="step-forward" onClick=${step} title="Advance one simulated second">+1 s<//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${reset}>Reset<//>
      </div>
    </div>
    <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="send" size=${14} /> 1 · API</p>
        <p class="v-small" style=${{ margin: '0 0 6px' }}>Accepts <strong>${lambda}</strong> tasks/s and immediately returns:</p>
        <pre class="v-code" style=${{ fontSize: '11.5px', padding: '8px' }}>${`{"task_id": "task_${12345 + sim.nextId}",\n "status": "queued"}`}</pre>
        ${backpressure && html`<p class="v-small" style=${{ margin: '8px 0 0', color: 'var(--warn)' }}>${sim.rejected} rejected (queue full)</p>`}
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="inbox" size=${14} /> 2 · Queue · ${sim.queue.length} waiting</p>
        <div style=${{ display: 'flex', flexWrap: 'wrap', gap: '4px', minHeight: '40px', alignContent: 'flex-start' }}>
          ${shownQueue.map((task) => taskChip(task))}
          ${sim.queue.length > shownQueue.length && html`<span class="v-small v-muted">+${sim.queue.length - shownQueue.length}</span>`}
          ${sim.queue.length === 0 && html`<span class="v-small v-muted">empty</span>`}
        </div>
        <p class="v-note">Amber = a retry coming back after backoff (${sim.waiting.length} waiting out a delay).</p>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="cog" size=${14} /> 3 · Workers · ${busy}/${workers} busy</p>
        <div style=${{ display: 'grid', gap: '5px' }}>
          ${Array.from({ length: Math.max(workers, sim.slots.length) }, (_, w) => sim.slots[w] || null).map((job, w) => {
            const frac = job ? clamp((sim.t - job.start) / (job.end - job.start), 0, 1) : 0;
            const extra = w >= workers;
            return html`<div key=${w} title=${extra ? 'Removed worker finishing its last task' : undefined} style=${{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) 54px', gap: '6px', alignItems: 'center', fontSize: '12px' }}>
              <span class="v-muted">W${w + 1}</span>
              <div style=${{ height: '8px', borderRadius: '4px', background: 'var(--surface-3)', overflow: 'hidden', opacity: extra ? 0.45 : 1 }}>
                <div style=${{ width: `${frac * 100}%`, height: '100%', background: job && job.task.attempts ? 'var(--warn)' : 'var(--phase)' }}></div>
              </div>
              <span class="v-mono" style=${{ fontSize: '11px', textAlign: 'right', color: job && !extra ? 'var(--text)' : 'var(--muted)' }}>${job ? `#${job.task.id}` : 'idle'}</span>
            </div>`;
          })}
        </div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="flag" size=${14} /> 4 · Outcomes</p>
        <div class="v-small" style=${{ display: 'grid', gap: '6px' }}>
          <span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>${dot('var(--ok)')} Done + acked: <strong>${fmtInt(sim.done)}</strong></span>
          <span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>${dot('var(--warn)')} Retries so far: <strong>${fmtInt(sim.retries)}</strong></span>
          <span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>${dot('var(--bad)')} Dead-letter queue: <strong>${sim.dlq.length}</strong></span>
        </div>
        <div style=${{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>${sim.dlq.slice(-16).map((task) => taskChip(task, 'var(--bad)'))}</div>
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-line" size=${14} /> Queue depth — last minute (scale 0–${Math.max(10, ...h.slice(-120))})</p>
        <${Sparkline} values=${h.slice(-120)} max=${Math.max(10, ...h.slice(-120))} />
        <ul class="v-code" aria-label="Recent events" style=${{ listStyle: 'none', marginTop: '10px', maxHeight: 'none', minHeight: '112px' }}>
          ${sim.log.map((e) => html`<li key=${e.id} style=${{ color: e.kind === 'ok' ? 'var(--ok)' : e.kind === 'bad' ? 'var(--bad)' : 'var(--warn)' }}>${`${e.t.toFixed(1).padStart(6)} s  ${e.text}`}</li>`)}
        </ul>
      </div>
      <div class="v-stack">
        <${StatGrid}>
          <${Stat} label="Queue depth" value=${sim.queue.length} hint=${`${sim.waiting.length} more in backoff`} tone=${growing ? 'bad' : 'accent'} />
          <${Stat} label="Throughput" value=${`${throughput.toFixed(1)}/s`} hint="completed, last 10 s" tone="ok" />
          <${Stat} label="Retries" value=${fmtInt(sim.retries)} hint=${`backoff 0.5 s × 2ⁿ + jitter`} tone="warn" />
          <${Stat} label="Dead-lettered" value=${sim.dlq.length} hint=${`after ${Q_MAX_ATTEMPTS} failed attempts`} tone=${sim.dlq.length ? 'bad' : undefined} />
        <//>
        <${Callout} icon=${msg.icon} tone=${msg.tone} title=${msg.title}>${msg.text}<//>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. idempotent tools */

const LANE_TONE = { Agent: 'accent', Tool: 'info', ServiceNow: 'violet', Network: 'bad', Queue: 'orange', 'Worker A': 'blue', 'Worker B': 'pink', Store: 'ok' };

function runIdempotency(scenario, useKey, sameKey, atomic) {
  const events = [];
  const incidents = [];
  const store = new Map();
  const push = (lane, text, mood) => events.push({ lane, text, mood, count: incidents.length });
  const create = (by) => {
    const id = `INC${1001 + incidents.length}`;
    incidents.push({ id, by });
    return id;
  };
  if (scenario === 'timeout') {
    const call = (who, key) => {
      if (key && store.has(key)) {
        push('Tool', `${key} seen before → return existing ${store.get(key)}`, 'ok');
        return store.get(key);
      }
      if (key) push('Tool', `${key} not seen → execute`);
      const inc = create(who);
      push('ServiceNow', `${inc} created`, incidents.length > 1 ? 'bad' : 'ok');
      if (key) {
        store.set(key, inc);
        push('Tool', `save ${key} → ${inc}`);
      }
      return inc;
    };
    const k1 = useKey ? 'req-123' : null;
    push('Agent', `create_incident(${k1 ? 'idempotency_key="req-123"' : 'no key'})`);
    call('first call', k1);
    push('Network', 'response lost — the agent sees a timeout', 'bad');
    const k2 = useKey ? (sameKey ? 'req-123' : 'req-456') : null;
    push('Agent', `assumes failure → retries (${k2 ? `key "${k2}"` : 'no key'})`, 'warn');
    const inc = call('retry', k2);
    push('Agent', `receives ${inc}`, incidents.length > 1 ? 'bad' : 'ok');
  } else {
    push('Queue', 'delivers the same task twice (at-least-once delivery)', 'warn');
    if (!useKey) {
      push('ServiceNow', `${create('Worker A')} created by Worker A`);
      push('ServiceNow', `${create('Worker B')} created by Worker B`, 'bad');
    } else if (!atomic) {
      push('Worker A', 'look up req-123 → not found');
      push('Worker B', 'look up req-123 → not found (A has not saved yet)', 'warn');
      push('ServiceNow', `${create('Worker A')} created by Worker A`);
      push('ServiceNow', `${create('Worker B')} created by Worker B`, 'bad');
      push('Store', 'both save req-123 — too late, the duplicate exists', 'bad');
    } else {
      push('Worker A', 'INSERT req-123 (status = in_progress) ✓');
      push('Worker B', 'INSERT req-123 → unique-constraint violation → wait', 'ok');
      const inc = create('Worker A');
      push('ServiceNow', `${inc} created by Worker A`, 'ok');
      push('Store', `req-123 → ${inc} (status = done)`);
      push('Worker B', `returns the stored result ${inc}`, 'ok');
    }
  }
  return { events, incidents };
}

const TOOL_OPS = [
  { id: 'get', label: 'Get incident details', need: 'Naturally idempotent', tone: 'ok', outcome: 'Three reads return the same incident — no side effects.' },
  { id: 'search', label: 'Search knowledge articles', need: 'Naturally idempotent', tone: 'ok', outcome: 'Three identical result lists — nothing changes.' },
  { id: 'close', label: 'Update incident state to Closed', need: 'Can be idempotent', tone: 'info', outcome: 'Closed after the first call and still Closed after the third — same final state.' },
  { id: 'create', label: 'Create incident', need: 'Requires protection', tone: 'warn', outcome: 'INC1001, INC1002 and INC1003 — three incidents for one request.' },
  { id: 'email', label: 'Send email', need: 'Protect against duplicate sends', tone: 'warn', outcome: 'The recipient gets the same email three times.' },
  { id: 'pay', label: 'Make payment', need: 'Critical', tone: 'bad', outcome: 'The customer is charged three times.' },
  { id: 'delete', label: 'Delete resource', need: 'Requires careful design', tone: 'warn', outcome: 'The first call deletes; the retries find nothing to delete — design what “already deleted” should return.' },
];

function IdempotencyScene() {
  const [scenario, setScenario] = useState('timeout');
  const [useKey, setUseKey] = useState(false);
  const [sameKey, setSameKey] = useState(true);
  const [atomic, setAtomic] = useState(false);
  const [shown, setShown] = useState(Infinity);
  const [op, setOp] = useState('create');
  const run = useMemo(() => runIdempotency(scenario, useKey, sameKey, atomic), [scenario, useKey, sameKey, atomic]);
  const total = run.events.length;
  const visible = Math.min(shown, total);
  const count = visible ? run.events[visible - 1].count : 0;
  const final = run.incidents.length;
  const change = (fn) => (v) => {
    fn(v);
    setShown(Infinity);
  };
  const opInfo = TOOL_OPS.find((o) => o.id === op);
  let verdict;
  if (final === 1) verdict = { tone: 'ok', icon: 'check-circle', title: 'One logical request → one incident.', text: scenario === 'timeout' ? 'The retry carried the same idempotency key, so the tool returned the stored result instead of executing again.' : 'The unique constraint let only one worker reserve the key; the other returned the stored result.' };
  else if (scenario === 'timeout' && useKey && !sameKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate — the retry used a new key.', text: 'A new key means a new operation. Generate the key once per logical operation and reuse it on every retry.' };
  else if (scenario === 'dup' && useKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate despite the key.', text: 'Check-then-insert is a race: both workers passed the lookup before either saved. Use a unique constraint or reservation in the same transaction.' };
  else verdict = { tone: 'bad', icon: 'x-circle', title: 'One logical request created two incidents.', text: 'Without an idempotency key the tool cannot tell a retry from a new request.' };

  return html`<div class="v-stack">
    <div class="ctl-row">
      <div>
        <div class="ctl__top"><label>What goes wrong</label></div>
        <${Segmented} label="Failure scenario" size="sm" value=${scenario} onChange=${change(setScenario)}
          options=${[{ value: 'timeout', label: 'Response times out → agent retries' }, { value: 'dup', label: 'Queue delivers the task twice' }]} />
      </div>
      <div class="v-stack" style=${{ gap: '8px' }}>
        <${Toggle} label="Send an idempotency key" checked=${useKey} onChange=${change(setUseKey)} />
        ${scenario === 'timeout'
          ? html`<${Toggle} label="Retry reuses the same key" hint="instead of generating a new one" checked=${sameKey} onChange=${change(setSameKey)} />`
          : html`<${Toggle} label="Atomic unique constraint on the key" hint="reserve the key inside a transaction" checked=${atomic} onChange=${change(setAtomic)} />`}
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list" size=${14} /> Step ${visible} of ${total}</p>
          <div class="v-row" style=${{ gap: '6px' }}>
            <button type="button" class="vbtn vbtn--icon" aria-label="Previous step" disabled=${visible <= 1} onClick=${() => setShown(Math.max(1, visible - 1))}><${Icon} name="step-back" size=${16} /></button>
            <button type="button" class="vbtn vbtn--icon" aria-label="Next step" disabled=${visible >= total} onClick=${() => setShown(visible + 1)}><${Icon} name="step-forward" size=${16} /></button>
            <${Button} size="sm" icon="rotate-ccw" onClick=${() => setShown(1)}>Step through<//>
            <${Button} size="sm" variant="ghost" onClick=${() => setShown(Infinity)}>Show all<//>
          </div>
        </div>
        <ol style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' }} aria-live="polite">
          ${run.events.slice(0, visible).map((e, i) => html`<li key=${`${scenario}-${i}`} style=${{ display: 'grid', gridTemplateColumns: '22px 108px minmax(0, 1fr)', gap: '8px', alignItems: 'center', fontSize: '13.5px',
            padding: '6px 8px', borderRadius: '8px', background: i === visible - 1 ? 'var(--surface)' : 'transparent', border: `1px solid ${i === visible - 1 ? 'var(--border-strong)' : 'transparent'}` }}>
            <span class="v-muted v-small">${i + 1}</span>
            <span style=${{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '1px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap',
              color: 'var(--text-2)', background: `color-mix(in srgb, ${tone(LANE_TONE[e.lane])} 15%, transparent)` }}>${dot(tone(LANE_TONE[e.lane]), 7)}${e.lane}</span>
            <span style=${{ color: e.mood === 'bad' ? 'var(--bad)' : e.mood === 'ok' ? 'var(--ok)' : e.mood === 'warn' ? 'var(--warn)' : 'var(--text)', minWidth: 0 }}>${e.text}</span>
          </li>`)}
        </ol>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="database" size=${14} /> ServiceNow incidents for this one request</p>
          <div class="v-row" style=${{ minHeight: '34px' }}>
            ${run.incidents.slice(0, count).map((inc, i) => html`<span key=${inc.id} class="v-chip is-on" style=${{ '--tone': i ? 'var(--bad)' : 'var(--ok)' }}>${inc.id}<span class="v-small" style=${{ color: 'var(--text-2)' }}>${inc.by}</span></span>`)}
            ${count === 0 && html`<span class="v-small v-muted">none yet</span>`}
          </div>
        </div>
        <div aria-live="polite"><${Callout} icon=${verdict.icon} tone=${verdict.tone} title=${verdict.title}>${verdict.text}<//></div>
        ${scenario === 'dup' && useKey && html`<div class="v-formula" style=${{ whiteSpace: 'normal' }}>idempotency_key VARCHAR(255) PRIMARY KEY — a second INSERT of req-123 fails instead of running the tool again</div>`}
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="repeat" size=${14} /> Which tools need protection? Run one three times without a key</p>
      <div class="v-row" role="group" aria-label="Tool operations" style=${{ gap: '6px' }}>
        ${TOOL_OPS.map((o) => html`<button key=${o.id} type="button" class=${cx('v-chip', op === o.id && 'is-on')} aria-pressed=${op === o.id} onClick=${() => setOp(o.id)}
          style=${{ '--tone': tone(o.tone), cursor: 'pointer' }}>${dot(tone(o.tone))}${o.label}</button>`)}
      </div>
      <p style=${{ margin: '10px 0 0', fontSize: '14px' }} aria-live="polite"><span class="vbadge" style=${{ '--tone': tone(opInfo.tone) }}>${opInfo.need}</span> ${opInfo.outcome}</p>
    </div>
    <${Callout} icon="lightbulb" title="At-least-once + idempotency ≈ exactly-once effects:">
      at-least-once delivery may duplicate messages, at-most-once may lose them. Exactly-once across distributed services is hard, so design important tools to tolerate retries and duplicates.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. observability */

const MODEL = 'gpt-4.1-mini';

function buildTrace(fail) {
  const spans = [
    { id: 'orch', name: 'Orchestrator agent', depth: 1, start: 0, dur: 500, kind: 'llm', attrs: { model: MODEL, input_tokens: 1200, output_tokens: 350 } },
    { id: 'aws', name: 'AWS search tool', depth: 1, start: 500, dur: 2000, kind: 'tool', attrs: { tool: 'aws_search', assets_scanned: 412 } },
    { id: 'vuln', name: 'Vulnerability analysis', depth: 1, start: 2500, dur: 6000, kind: 'llm', attrs: { model: MODEL, input_tokens: 9800, output_tokens: 1400 } },
  ];
  let t = 8500;
  if (fail) {
    spans.push({ id: 'risk', name: 'Risk classification', depth: 1, start: t, dur: 8000, kind: 'llm', attrs: { model: MODEL, retries: 1, status: 'ok after retry' } });
    spans.push({ id: 'risk-1', name: 'LLM call · attempt 1', depth: 2, start: t, dur: 5000, kind: 'error', attrs: { error: 'timeout', status: 'error' } });
    spans.push({ id: 'risk-w', name: 'retry backoff', depth: 2, start: t + 5000, dur: 1000, kind: 'wait', attrs: { backoff_ms: 1000 } });
    spans.push({ id: 'risk-2', name: 'LLM call · attempt 2', depth: 2, start: t + 6000, dur: 2000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 8000;
  } else {
    spans.push({ id: 'risk', name: 'Risk classification', depth: 1, start: t, dur: 3000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 3000;
  }
  spans.push({ id: 'inc', name: 'Incident creation tool', depth: 1, start: t, dur: 3000, kind: 'tool', attrs: { tool: 'servicenow.create_incident', idempotency_key: 'req-123' } });
  spans.push({ id: 'final', name: 'Final response', depth: 1, start: t + 3000, dur: 500, kind: 'llm', attrs: { model: MODEL, input_tokens: 3200, output_tokens: 600 } });
  const total = t + 3500;
  return [{ id: 'root', name: 'User request', depth: 0, start: 0, dur: total, kind: 'request', attrs: { request_id: 'req-123', status: 'success' } }, ...spans];
}

const SPAN_COLOR = { request: 'var(--muted)', llm: 'var(--accent)', tool: 'var(--accent-2)', error: 'var(--bad)', wait: 'var(--warn)' };
const clockTime = (ms) => `10:00:${String(Math.floor(ms / 1000)).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;

function traceLogs(spans, fail) {
  const lines = [{ t: 0, level: 'INFO', text: 'Request received' }];
  for (const s of spans.filter((x) => x.depth === 1)) {
    if (s.id === 'risk' && fail) {
      lines.push({ t: s.start, level: 'INFO', text: 'LLM request started (risk classification)' });
      lines.push({ t: s.start + 5000, level: 'ERROR', text: 'LLM request failed: timeout' });
      lines.push({ t: s.start + 6000, level: 'WARN', text: 'Retry started (attempt 2)' });
      lines.push({ t: s.start + 8000, level: 'INFO', text: 'LLM request completed' });
    } else lines.push({ t: s.start, level: 'INFO', text: `${s.name} started` });
  }
  const root = spans[0];
  lines.push({ t: root.dur, level: 'INFO', text: `Response sent — ${(root.dur / 1000).toFixed(1)} s total` });
  return lines;
}

const LAT_RAND = mulberry32(2024);
const RAW_LATENCIES = Array.from({ length: 1250 }, () => {
  if (LAT_RAND() < 0.02) return 8 + LAT_RAND() * 9;
  const u1 = Math.max(1e-9, LAT_RAND());
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * LAT_RAND());
  return 1.1 * Math.exp(0.417 * z);
}).sort((a, b) => a - b);
// Scale the synthetic sample so its P95 matches the guide's example dashboard (P95 = 2.4 s).
const LATENCIES = RAW_LATENCIES.map((v) => (v * 2.4) / RAW_LATENCIES[Math.floor(0.95 * RAW_LATENCIES.length)]);
const pctile = (p) => LATENCIES[Math.min(LATENCIES.length - 1, Math.floor(p * LATENCIES.length))];

function LatencyHistogram({ mark }) {
  const maxX = 21;
  const bins = Array.from({ length: maxX * 2 }, () => 0);
  for (const v of LATENCIES) bins[Math.min(bins.length - 1, Math.floor(v * 2))] += 1;
  const maxB = Math.max(...bins);
  const pct = (x) => `${(x / maxX) * 100}%`;
  const p50 = pctile(0.5);
  const p95 = pctile(0.95);
  const markers = [
    { x: p50, label: `P50 ${p50.toFixed(1)}s`, c: 'var(--text-2)' },
    { x: p95, label: `P95 ${p95.toFixed(1)}s`, c: 'var(--warn)' },
    { x: mark / 1000, label: 'this request', c: 'var(--bad)', right: true },
  ];
  return html`<div role="img" aria-label=${`Latency histogram: P50 ${p50.toFixed(1)} s, P95 ${p95.toFixed(1)} s, this request ${(mark / 1000).toFixed(1)} s`}>
    <div style=${{ position: 'relative', height: '58px' }} aria-hidden="true">
      ${markers.map((m, i) => html`<span key=${i} style=${{ position: 'absolute', top: `${i * 18}px`, left: pct(m.x), transform: m.right ? 'translateX(calc(-100% - 6px))' : 'translateX(6px)',
        whiteSpace: 'nowrap', fontSize: '11px', fontWeight: 700, color: m.c }}>${m.label}</span>`)}
      ${markers.map((m, i) => html`<span key=${`l${i}`} style=${{ position: 'absolute', top: `${i * 18 + 2}px`, bottom: 0, left: pct(m.x), borderLeft: `2px ${i === 2 ? 'solid' : 'dashed'} ${m.c}` }}></span>`)}
    </div>
    <div style=${{ position: 'relative', height: '110px', display: 'flex', alignItems: 'flex-end', gap: '1px', borderBottom: '1px solid var(--border-strong)' }}>
      ${bins.map((b, i) => html`<div key=${i} title=${`${i / 2}–${i / 2 + 0.5} s: ${b} requests`} style=${{ flex: '1 1 0', minWidth: 0, height: `${Math.max(b ? 2 : 0, (Math.sqrt(b) / Math.sqrt(maxB)) * 100)}%`, background: i / 2 >= p95 ? 'var(--warn)' : 'var(--accent-2)', borderRadius: '2px 2px 0 0' }}></div>`)}
      ${markers.map((m, i) => html`<span key=${`b${i}`} aria-hidden="true" style=${{ position: 'absolute', top: 0, bottom: 0, left: pct(m.x), borderLeft: `2px ${i === 2 ? 'solid' : 'dashed'} ${m.c}` }}></span>`)}
    </div>
    <div style=${{ position: 'relative', height: '16px' }} aria-hidden="true">
      ${[0, 5, 10, 15, 20].map((x, i) => html`<span key=${x} class="v-muted" style=${{ position: 'absolute', left: pct(x), transform: i ? 'translateX(-50%)' : 'none', fontSize: '11px' }}>${x}s</span>`)}
    </div>
  </div>`;
}

function ObservabilityScene() {
  const [lens, setLens] = useState('traces');
  const [fail, setFail] = useState(false);
  const [sel, setSel] = useState('vuln');
  const spans = useMemo(() => buildTrace(fail), [fail]);
  const root = spans[0];
  const total = root.dur;
  const leaves = spans.filter((s) => s.depth === 1);
  const bottleneck = leaves.reduce((a, b) => (b.dur > a.dur ? b : a));
  const selected = spans.find((s) => s.id === sel) || spans[0];
  const parent = selected.depth === 0 ? '—' : selected.depth === 1 ? 'User request' : 'Risk classification';
  const logs = traceLogs(spans, fail);
  const pct = (v) => `${(v / total) * 100}%`;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Observability lens" value=${lens} onChange=${setLens} options=${[
        { value: 'logs', label: 'Logs · what happened', icon: 'file-text' },
        { value: 'metrics', label: 'Metrics · how much', icon: 'chart-line' },
        { value: 'traces', label: 'Traces · how', icon: 'waypoints' },
      ]} />
      <${Toggle} label="Inject a failure" hint="risk classification’s LLM call times out once" checked=${fail} onChange=${(v) => { setFail(v); if (!v && sel.startsWith('risk-')) setSel('risk'); }} />
    </div>
    <div class="v-panel" style=${{ fontSize: '14px' }}>
      <strong>Request req-123:</strong> “Find all critical vulnerabilities in my AWS environment and create incidents for them.” — took <strong>${(total / 1000).toFixed(1)} s</strong>. Where did the time go?
    </div>
    ${lens === 'traces' && html`<div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="waypoints" size=${14} /> Trace waterfall — one row per span (click one)</p>
        <div style=${{ display: 'grid', gap: '4px' }}>
          ${spans.map((s) => html`<button key=${s.id} type="button" aria-pressed=${sel === s.id} onClick=${() => setSel(s.id)}
            style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 150px) minmax(0, 1fr)', gap: '10px', alignItems: 'center', width: '100%', padding: '3px 6px', border: '1px solid', borderColor: sel === s.id ? 'var(--border-strong)' : 'transparent', borderRadius: '8px', background: sel === s.id ? 'var(--surface)' : 'transparent', color: 'var(--text)', textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
            <span style=${{ fontSize: '12.5px', paddingLeft: `${s.depth * 12}px`, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: s.depth ? 500 : 700, color: s.kind === 'error' ? 'var(--bad)' : 'inherit' }}>${s.name}</span>
            <span style=${{ position: 'relative', height: '18px' }}>
              <span style=${{ position: 'absolute', top: '2px', bottom: '2px', left: pct(s.start), width: pct(s.dur), minWidth: '3px', borderRadius: '4px',
                background: s.kind === 'wait' ? 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--warn) 45%, transparent) 0 5px, transparent 5px 10px)' : `color-mix(in srgb, ${SPAN_COLOR[s.kind]} ${s.depth ? 75 : 35}%, transparent)`,
                outline: s.id === bottleneck.id ? '2px solid var(--warn)' : 'none', outlineOffset: '1px' }}></span>
              <span class="v-mono" style=${{ position: 'absolute', top: '1px', fontSize: '11px', whiteSpace: 'nowrap', color: 'var(--text-2)', ...(s.depth === 0 ? { left: '6px' } : s.start + s.dur > total * 0.75 ? { right: `calc(${pct(total - s.start)} + 6px)` } : { left: `calc(${pct(s.start + s.dur)} + 6px)` }) }}>${fmtInt(s.dur)} ms</span>
            </span>
          </button>`)}
        </div>
        <${Legend} items=${[{ label: 'LLM call', color: 'var(--accent)' }, { label: 'tool call', color: 'var(--accent-2)' }, { label: 'error', color: 'var(--bad)' }, { label: 'bottleneck (outlined)', color: 'var(--warn)' }]} />
      </div>
      <div class="v-stack">
        <div class="v-panel" aria-live="polite">
          <p class="v-panel__title"><${Icon} name="scan-eye" size=${14} /> Span: ${selected.name}</p>
          <${StatGrid}>
            <${Stat} label="Duration" value=${`${fmtInt(selected.dur)} ms`} hint=${`${fmtPct(selected.dur / total)} of the trace`} tone=${selected.id === bottleneck.id ? 'warn' : 'accent'} />
            <${Stat} label="Status" value=${selected.kind === 'error' ? 'error' : 'ok'} hint=${`starts at +${fmtInt(selected.start)} ms`} tone=${selected.kind === 'error' ? 'bad' : 'ok'} />
          <//>
          <pre class="v-code" style=${{ marginTop: '10px', maxHeight: 'none' }}>${[`span_id: ${selected.id}`, `parent: ${parent}`, ...Object.entries(selected.attrs || {}).map(([k, v]) => `${k}: ${v}`)].join('\n')}</pre>
        </div>
        <${Callout} icon="target" tone="warn" title=${`Bottleneck: ${bottleneck.name}.`}>${fmtInt(bottleneck.dur)} of ${fmtInt(total)} ms (${fmtPct(bottleneck.dur / total)}). A trace is the whole request; each operation is a span with a start, end, status and parent.<//>
      </div>
    </div>`}
    ${lens === 'logs' && html`<div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="file-text" size=${14} /> Log lines for request_id = req-123</p>
        <ol class="v-code" style=${{ listStyle: 'none', maxHeight: 'none' }}>
          ${logs.map((l, i) => html`<li key=${i} style=${{ color: l.level === 'ERROR' ? 'var(--bad)' : l.level === 'WARN' ? 'var(--warn)' : 'var(--text-2)' }}>${`${clockTime(l.t)}  ${l.level.padEnd(5)}  ${l.text}`}</li>`)}
        </ol>
      </div>
      <div class="v-stack">
        <p class="v-small" style=${{ margin: 0, fontWeight: 600 }}>One structured event (JSON):</p>
        <pre class="v-code" style=${{ maxHeight: 'none' }}>${JSON.stringify({ request_id: 'req-123', event: 'llm_call_completed', model: MODEL, input_tokens: 1200, output_tokens: 350, latency_ms: 1250, status: 'success' }, null, 2)}</pre>
        <${Callout} icon="file-text" title="Logs answer “what happened?”">${fail ? 'The ERROR and retry lines show exactly what failed — but not how often it happens across all requests.' : 'Individual events in order — ideal for investigating one request. Turn on the failure to see it surface.'}<//>
      </div>
    </div>`}
    ${lens === 'metrics' && html`<div class="v-stack">
      <${StatRow}>
        <${Stat} label="Request success rate" value="98.5%" tone="ok" />
        <${Stat} label="P95 latency" value="2.4s" tone="warn" />
        <${Stat} label="Requests / hour" value="1,250" tone="accent" />
        <${Stat} label="Average cost / request" value="$0.018" tone="info" />
      <//>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> Latency of 1,250 requests in the last hour (illustrative, √-scaled)</p>
        <${LatencyHistogram} mark=${total} />
      </div>
      <${Callout} icon="chart-line" title="Metrics answer “how much / how often?”">Aggregates such as P95 latency, error rate, tokens and cost per request reveal trends — the guide’s example values above are illustrative. They tell you this request sits far in the tail, not why; open its trace for that.<//>
    </div>`}
  </div>`;
}

/* ------------------------------------------------ 6. cost per request + optimization */

const COST_FIXED = [
  { key: 'embed', label: 'Embedding API', cost: 0.001, color: PALETTE[5], cached: true },
  { key: 'rerank', label: 'Reranking API', cost: 0.002, color: PALETTE[2] },
  { key: 'vdb', label: 'Vector database', cost: 0.001, color: PALETTE[3] },
  { key: 'ext', label: 'External API calls', cost: 0.003, color: PALETTE[4] },
  { key: 'infra', label: 'Infrastructure', cost: 0.002, color: PALETTE[6], cached: true },
];
const OPTIMIZATIONS = [
  { key: 'routing', label: 'Model routing', hint: '60% of calls → small model, 10× cheaper' },
  { key: 'cache', label: 'Semantic caching', hint: '25% of requests answered from cache' },
  { key: 'prompt', label: 'Prompt optimization', hint: 'input tokens −40%' },
  { key: 'length', label: 'Response length limits', hint: 'output tokens −30%' },
  { key: 'prefix', label: 'Prefix caching', hint: 'half the input billed at 50%' },
  { key: 'agents', label: 'Fewer agent calls', hint: 'merge agents, use Python: −40% calls' },
];
const REQUESTS_PER_DAY = 10000;

function costParts(p, opt) {
  const tin = p.tin * (opt.prompt ? 0.6 : 1);
  const tout = p.tout * (opt.length ? 0.7 : 1);
  const blend = opt.routing ? 0.4 + 0.6 * 0.1 : 1;
  const calls = opt.agents ? Math.max(1, Math.round(p.calls * 0.6)) : p.calls;
  const hit = opt.cache ? 0.25 : 0;
  const llmIn = (calls * tin * p.pin * blend * (opt.prefix ? 0.75 : 1)) / 1e6;
  const llmOut = (calls * tout * p.pout * blend) / 1e6;
  const parts = [
    { key: 'in', label: 'LLM input tokens', value: (1 - hit) * llmIn, color: PALETTE[0] },
    { key: 'out', label: 'LLM output tokens', value: (1 - hit) * llmOut, color: PALETTE[1] },
    ...COST_FIXED.map((c) => ({ key: c.key, label: c.label, value: c.cached ? c.cost : (1 - hit) * c.cost, color: c.color })),
  ];
  return { parts, total: parts.reduce((a, x) => a + x.value, 0), calls, tin, tout };
}

function CostBar({ label, parts, scale }) {
  return html`<div style=${{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) 70px', gap: '10px', alignItems: 'center' }}>
    <span class="v-small" style=${{ fontWeight: 600 }}>${label}</span>
    <div style=${{ display: 'flex', height: '26px', borderRadius: '8px', overflow: 'hidden', background: 'var(--surface-3)' }}>
      ${parts.map((x) => html`<div key=${x.key} title=${`${x.label}: ${money(x.value)}`} style=${{ width: `${(x.value / scale) * 100}%`, background: x.color, transition: 'width .3s' }}></div>`)}
    </div>
    <span class="v-mono" style=${{ textAlign: 'right', fontSize: '12.5px' }}>${money(parts.reduce((a, x) => a + x.value, 0))}</span>
  </div>`;
}

function CostScene() {
  const [tin, setTin] = useState(10000);
  const [tout, setTout] = useState(2000);
  const [pin, setPin] = useState(0.5);
  const [pout, setPout] = useState(2);
  const [calls, setCalls] = useState(1);
  const [success, setSuccess] = useState(0.9);
  const [opt, setOpt] = useState({});
  const p = { tin, tout, pin, pout, calls };
  const before = costParts(p, {});
  const after = costParts(p, opt);
  const anyOpt = OPTIMIZATIONS.some((o) => opt[o.key]);
  const llmOne = (tin * pin) / 1e6 + (tout * pout) / 1e6;
  const saving = 1 - after.total / before.total;
  const flip = (k) => (v) => setOpt((o) => ({ ...o, [k]: v }));
  const isDefault = tin === 10000 && tout === 2000 && pin === 0.5 && pout === 2 && calls === 1;

  return html`<div class="v-stack">
    <div class="ctl-row" style=${{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
      <${Slider} label="Input tokens per LLM call" min=${1000} max=${50000} step=${1000} value=${tin} onChange=${setTin} format=${(x) => fmtInt(x)} />
      <${Slider} label="Output tokens per LLM call" min=${200} max=${10000} step=${100} value=${tout} onChange=${setTout} format=${(x) => fmtInt(x)} />
      <${Slider} label="LLM calls per request" min=${1} max=${20} value=${calls} onChange=${setCalls} format=${(x) => `${x}`} />
      <${Slider} label="Input price per 1M tokens" min=${0.05} max=${5} step=${0.05} value=${pin} onChange=${setPin} format=${(x) => `$${x.toFixed(2)}`} />
      <${Slider} label="Output price per 1M tokens" min=${0.1} max=${20} step=${0.1} value=${pout} onChange=${setPout} format=${(x) => `$${x.toFixed(2)}`} />
      <${Slider} label="Requests that succeed" min=${0.5} max=${1} step=${0.01} value=${success} onChange=${setSuccess} format=${(x) => fmtPct(x)} />
    </div>
    <p class="v-note" style=${{ margin: 0 }}>A multi-agent request can trigger 5, 10 or even 20 LLM calls, and failed attempts still cost money — the guide’s example: $10 for 100 requests with 90 successes is $0.10 per attempt but $0.1111 per success.</p>
    <div class="v-formula" style=${{ whiteSpace: 'normal' }}>
      C_LLM = (${fmtInt(tin)} × $${pin.toFixed(2)} + ${fmtInt(tout)} × $${pout.toFixed(2)}) / 1,000,000 = <strong>${money(llmOne)}</strong> per call
      ${' '}· C_request = ${calls} × C_LLM + tools & infrastructure = <strong>${money(before.total)}</strong>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="wallet" size=${14} /> Where one request’s money goes</p>
      <div style=${{ display: 'grid', gap: '10px' }}>
        <${CostBar} label="Before" parts=${before.parts} scale=${before.total} />
        ${anyOpt
          ? html`<${CostBar} label="After" parts=${after.parts} scale=${before.total} />`
          : html`<p class="v-small v-muted" style=${{ margin: 0 }}>Switch on optimizations below to compare an optimized request.</p>`}
      </div>
      <div class="legend" style=${{ marginTop: '10px' }}>
        ${before.parts.map((x) => html`<span key=${x.key}><i style=${{ background: x.color }}></i>${x.label} · ${money(x.value)}</span>`)}
      </div>
      ${isDefault && html`<p class="v-note">Defaults reproduce the guide: input $0.005 + output $0.004 = $0.009 for the LLM, $0.018 for the complete request.</p>`}
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="sliders-horizontal" size=${14} /> Optimizations (illustrative effects)</p>
      <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px 18px' }}>
        ${OPTIMIZATIONS.map((o) => html`<${Toggle} key=${o.key} label=${o.label} hint=${o.key === 'agents' && calls === 1 ? 'needs more than one LLM call' : o.hint} checked=${!!opt[o.key]} onChange=${flip(o.key)} />`)}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Cost per request" value=${money(after.total)} hint=${anyOpt ? `was ${money(before.total)}` : 'C_request = Σ Cᵢ'} tone="accent" />
      <${Stat} label="Per successful request" value=${money(after.total / success)} hint=${`÷ ${fmtPct(success)} success`} tone="warn" />
      <${Stat} label="Per day" value=${fmtMoney(after.total * REQUESTS_PER_DAY)} hint=${`${fmtInt(REQUESTS_PER_DAY)} requests/day`} tone="info" />
      <${Stat} label="Saved" value=${fmtPct(Math.max(0, saving), 1)} hint=${anyOpt ? `${fmtMoney((before.total - after.total) * REQUESTS_PER_DAY)}/day` : 'turn on optimizations'} tone="ok" />
    <//>
    <div aria-live="polite">
      <${Callout} icon="scale" title=${anyOpt ? `${fmtMoney(before.total * REQUESTS_PER_DAY)} → ${fmtMoney(after.total * REQUESTS_PER_DAY)} per day.` : 'Measure the whole request, not one LLM call.'}>
        ${anyOpt
          ? 'The guide’s example went from $180 to $65 a day (63.9% less) by combining techniques like these. Re-evaluate answer quality after each change — savings that degrade answers are not a successful optimization.'
          : 'Embeddings, reranking, vector search, external APIs and infrastructure add as much as the LLM tokens here. Failures and retries raise the cost per successful request too.'}
      <//>
    </div>
  </div>`;
}

export default [
  { id: 'system', title: 'Follow a task through a production agent system', icon: 'workflow', summary: 'Step through the guide’s architecture: API gateway → queue → worker → agents → idempotent tool → result storage, wrapped in observability and cost optimization.', guide: ['7. How all six concepts work together'], Component: SystemScene },
  { id: 'context', title: 'Decide what the model gets to see', icon: 'brain', summary: 'Grow a conversation past a 128K window and compare sending everything, recent turns only, a summary and retrieved memories — in tokens, cost and remembered facts.', guide: ['1. Context Management'], Component: ContextScene },
  { id: 'queue', title: 'Queue-based agents: workers, retries and a dead-letter queue', icon: 'inbox', summary: 'Watch tasks flow from the API through a queue to workers; change arrival rate, workers and failure rates to see backoff, dead-lettering and backpressure.', guide: ['2. Queue-Based Agents'], Component: QueueScene },
  { id: 'idempotency', title: 'Retry a “create incident” tool safely', icon: 'key-round', summary: 'Step through a timed-out call and a duplicate delivery with and without an idempotency key, then see which tools need protection.', guide: ['3. Idempotent Tools'], Component: IdempotencyScene },
  { id: 'observability', title: 'Logs, metrics and traces for one slow request', icon: 'scan-eye', summary: 'Inspect the guide’s 15-second multi-agent request through each pillar, find the bottleneck span and inject a failure to see how it surfaces.', guide: ['4. Observability'], Component: ObservabilityScene },
  { id: 'cost', title: 'Price one request, then cut the bill', icon: 'dollar-sign', summary: 'Use the guide’s token-cost formula to price a complete request, scale it to multi-agent calls and failures, then switch on optimizations.', guide: ['5. Cost Per Request', '6. Cost Optimization'], Component: CostScene },
];
