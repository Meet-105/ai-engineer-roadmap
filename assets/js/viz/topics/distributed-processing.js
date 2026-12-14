/*
 * Distributed processing — visual explainers.
 * Mirrors the study guide: the enterprise platform (section 8), LLM gateway, throughput vs latency and
 * batching, provider rate limits, async pipelines, multi-tenancy and the RAG vs fine-tuning decision.
 * Timings, prices and relevance scores are illustrative unless they are quoted from the guide.
 */
import {
  html, useMemo, useRef, useState, Icon, cx, clamp,
  Diagram, FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Timeline, Legend,
  useAnimationFrame, useInView, PALETTE,
} from '../kit.js';
import { fmtInt, fmtPct, prefersReducedMotion } from '../../lib/util.js';

const dot = (color, size = 8) => html`<i aria-hidden="true" style=${{ width: `${size}px`, height: `${size}px`, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }}></i>`;
const StatGrid = ({ children }) => html`<div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>${children}</div>`;

/** Play/pause clock for manual animations; pauses off-screen and respects reduced motion. */
function useClock(total, { speed = 1, initial = 0 } = {}) {
  const [t, setT] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref);
  const tRef = useRef(t);
  tRef.current = t;
  useAnimationFrame((dt) => {
    const next = Math.min(total, tRef.current + (dt / 1000) * speed);
    tRef.current = next;
    setT(next);
    if (next >= total) setPlaying(false);
  }, playing && inView);
  return {
    ref,
    t: Math.min(t, total),
    playing,
    done: t >= total - 1e-9,
    play: () => {
      if (prefersReducedMotion()) {
        setT(total);
        return;
      }
      if (tRef.current >= total - 1e-9) setT(0);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    reset: () => {
      setPlaying(false);
      setT(0);
    },
    finish: () => {
      setPlaying(false);
      setT(Infinity);
    },
  };
}

function ClockButtons({ clock, label = 'Replay' }) {
  const text = clock.playing ? 'Pause' : clock.done ? label : clock.t > 0 ? 'Resume' : 'Play';
  return html`<${Button} icon=${clock.playing ? 'pause' : 'play'} variant="primary" onClick=${clock.playing ? clock.pause : clock.play}>${text}<//>
    <${Button} icon="rotate-ccw" variant="ghost" onClick=${clock.reset}>Reset<//>
    <${Button} icon="step-forward" variant="ghost" onClick=${clock.finish}>Skip to end<//>`;
}

/* ------------------------------------------------ 1. platform walkthrough + gateway */

const PLAT_NODES = [
  { id: 'users', x: 90, y: 140, w: 150, label: 'Users', sub: '100 tenants', icon: 'users', tone: 'muted' },
  { id: 'api', x: 285, y: 140, w: 160, label: 'Frontend / API', sub: 'authentication', icon: 'globe', tone: 'info' },
  { id: 'tenancy', x: 485, y: 140, w: 170, label: 'Tenancy + authz', sub: 'isolation · quotas', icon: 'lock', tone: 'pink' },
  { id: 'orch', x: 690, y: 140, w: 180, label: 'Orchestration', sub: 'RAG · agents · jobs', icon: 'workflow', tone: 'violet' },
  { id: 'gw', x: 900, y: 140, w: 190, h: 88, label: 'LLM Gateway', sub: 'routing · rate limits\ncaching · fallbacks\ncost tracking', icon: 'network', tone: 'accent' },
  { id: 'openai', x: 1110, y: 50, w: 140, label: 'OpenAI', sub: 'primary', icon: 'cloud', tone: 'ok' },
  { id: 'anthropic', x: 1110, y: 140, w: 140, label: 'Anthropic', sub: 'fallback', icon: 'cloud', tone: 'warn' },
  { id: 'selfhost', x: 1110, y: 230, w: 140, label: 'Self-hosted', sub: 'fine-tuned', icon: 'server', tone: 'blue' },
  { id: 'queue', x: 485, y: 292, w: 180, label: 'Redis / queues', sub: 'async + batch jobs', icon: 'inbox', tone: 'orange', shape: 'cylinder', h: 60 },
  { id: 'vdb', x: 690, y: 292, w: 170, label: 'Vector DB', sub: 'tenant_id filter', icon: 'database', tone: 'violet', shape: 'cylinder', h: 60 },
  { id: 'metrics', x: 900, y: 292, w: 190, label: 'Monitoring', sub: 'p95 · tokens/s · cost', icon: 'chart-line', tone: 'ok' },
];
const PLAT_EDGES = [
  { from: 'users', to: 'api' },
  { from: 'api', to: 'tenancy' },
  { from: 'tenancy', to: 'orch' },
  { from: 'orch', to: 'gw' },
  { from: 'orch', to: 'vdb', both: true },
  { from: 'orch', to: 'queue' },
  { from: 'gw', to: 'openai' },
  { from: 'gw', to: 'anthropic' },
  { from: 'gw', to: 'selfhost' },
  { from: 'gw', to: 'metrics', dashed: true },
];
const PLAT_STEPS = [
  { title: 'A request arrives', nodes: ['users', 'api'], edges: ['users>api'], body: 'One of 10,000 users across 100 organizations asks a question. The frontend/API authenticates the user before anything else happens.' },
  { title: 'Multi-tenancy: whose request is this?', nodes: ['api', 'tenancy'], edges: ['api>tenancy'], body: 'The tenant is derived from the authenticated identity — never from a tenant ID sent by the browser — and its permissions and quotas (for example 100 RPM per tenant) are applied.' },
  { title: 'Application orchestration', nodes: ['tenancy', 'orch'], edges: ['tenancy>orch'], body: 'The orchestrator picks the workflow: an interactive RAG pipeline, an agent workflow, or an offline batch job.' },
  { title: 'Async, tenant-scoped retrieval', nodes: ['orch', 'vdb'], edges: ['orch>vdb'], body: 'Async pipelines run vector search, BM25 and metadata lookups concurrently instead of one after another. Every query carries a tenant_id filter.' },
  { title: 'One door to every model: the LLM gateway', nodes: ['orch', 'gw'], edges: ['orch>gw'], body: 'Applications call a single interface. The gateway handles credentials, model routing, rate limiting, caching, retries, fallbacks, cost tracking and logging centrally.' },
  { title: 'Routing — and RAG vs fine-tuning', nodes: ['gw', 'openai', 'selfhost'], edges: ['gw>openai', 'gw>selfhost'], body: 'Questions over changing documents go to a general model with retrieved context (RAG); a specialized classification task can go to a fine-tuned model.' },
  { title: 'Rate limits and fallbacks', nodes: ['gw', 'anthropic'], edges: ['gw>anthropic'], body: 'When a provider answers 429 Too Many Requests, the gateway backs off with jitter, queues work, or routes compatible traffic to another provider with spare capacity.' },
  { title: 'Batch jobs stay off the hot path', nodes: ['orch', 'queue'], edges: ['orch>queue'], body: 'Bulk work — such as classifying 50,000 support tickets — goes to a durable queue and runs as batch jobs, trading latency for throughput without slowing interactive users.' },
  { title: 'Measure throughput, latency and cost', nodes: ['gw', 'metrics'], edges: ['gw>metrics'], body: 'Track TTFT, p95 latency, tokens per second, usage and cost per tenant. Never optimize throughput alone — users still feel latency.' },
];

const GW_APPS = [
  { id: 'chat', label: 'Chatbot', icon: 'message-circle' },
  { id: 'sum', label: 'Summarizer', icon: 'file-text' },
  { id: 'search', label: 'Doc search', icon: 'search' },
];
const GW_PROVIDERS = [
  { id: 'p1', label: 'OpenAI' },
  { id: 'p2', label: 'Anthropic' },
  { id: 'p3', label: 'Gemini' },
];
const GW_PROBLEMS = ['Different API implementations', 'Multiple API keys and credentials', 'No centralized cost tracking', 'Difficult provider switching', 'Duplicated retry logic', 'Inconsistent logging', 'Difficult rate-limit management'];
const GW_DUTIES = ['Authentication', 'Model routing', 'Rate limiting', 'Caching', 'Retries', 'Fallbacks', 'Cost tracking', 'Logging'];

function gatewayGraph(withGw) {
  const nodes = [
    ...GW_APPS.map((a, i) => ({ id: a.id, x: 90, y: 36 + i * 74, w: 150, h: 48, label: a.label, icon: a.icon, tone: 'info' })),
    ...GW_PROVIDERS.map((p, i) => ({ id: p.id, x: 550, y: 36 + i * 74, w: 140, h: 48, label: p.label, icon: 'cloud', tone: 'ok' })),
  ];
  let edges;
  if (withGw) {
    nodes.push({ id: 'gw', x: 320, y: 110, w: 150, h: 70, label: 'LLM Gateway', sub: 'one interface', icon: 'network', tone: 'accent' });
    edges = [...GW_APPS.map((a) => ({ from: a.id, to: 'gw' })), ...GW_PROVIDERS.map((p) => ({ from: 'gw', to: p.id }))];
  } else {
    edges = GW_APPS.flatMap((a) => GW_PROVIDERS.map((p) => ({ from: a.id, to: p.id, tone: 'bad' })));
  }
  return { nodes, edges };
}

function PlatformScene() {
  const [withGw, setWithGw] = useState(true);
  const g = useMemo(() => gatewayGraph(withGw), [withGw]);
  return html`<div class="v-stack">
    <${FlowStepper} nodes=${PLAT_NODES} edges=${PLAT_EDGES} steps=${PLAT_STEPS} width=${1200} height=${336} minWidth=${760} label="Enterprise AI platform request flow" />
    <div class="v-panel">
      <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="network" size=${14} /> Why a gateway? Three apps, three providers</p>
        <${Segmented} label="Gateway" size="sm" value=${withGw} onChange=${setWithGw} options=${[{ value: false, label: 'Without gateway' }, { value: true, label: 'With an LLM gateway' }]} />
      </div>
      <div class="v-split">
        <${Diagram} nodes=${g.nodes} edges=${g.edges} width=${640} height=${222} minWidth=${460} label=${withGw ? 'Apps call one gateway' : 'Every app calls every provider'} />
        <div class="v-stack" aria-live="polite">
          <${StatGrid}>
            <${Stat} label="Integrations to maintain" value=${withGw ? '3 + 3' : '3 × 3 = 9'} tone=${withGw ? 'ok' : 'bad'} />
            <${Stat} label="Places holding API keys" value=${withGw ? '1' : '3'} hint=${withGw ? 'the gateway' : 'every app'} tone=${withGw ? 'ok' : 'bad'} />
          <//>
          <div>
            <p class="v-small" style=${{ margin: '0 0 6px', fontWeight: 600 }}>${withGw ? 'Handled once, in the gateway:' : 'Problems without a gateway:'}</p>
            <div class="v-row" style=${{ gap: '6px' }}>
              ${(withGw ? GW_DUTIES : GW_PROBLEMS).map((x) => html`<span key=${x} class="v-chip" style=${{ fontSize: '12.5px', padding: '3px 9px' }}>
                <span style=${{ color: withGw ? 'var(--ok)' : 'var(--bad)', display: 'inline-flex' }}><${Icon} name=${withGw ? 'check' : 'x'} size=${13} /></span>${x}</span>`)}
            </div>
          </div>
        </div>
      </div>
      <p class="v-note">Gateways such as LiteLLM, Portkey, Kong AI Gateway or Cloudflare AI Gateway let you switch providers without rewriting every integration.</p>
    </div>
  </div>`;
}

/* ------------------------------------------------ 2. throughput vs latency: batching */

const BATCH_SIZES = [1, 2, 4, 8, 16, 32, 64];
const BATCH_T0 = 0.3;
const BATCH_K = 0.02;
const batchTime = (b) => BATCH_T0 + BATCH_K * b;

function batchStats(b, lambda) {
  const tb = batchTime(b);
  const cap = b / tb;
  const overloaded = cap < lambda;
  const fill = (b - 1) / lambda;
  return {
    tb,
    cap,
    overloaded,
    fill,
    avg: overloaded ? Infinity : (b - 1) / (2 * lambda) + tb,
    util: overloaded ? 1 : (lambda * tb) / b,
    throughput: Math.min(lambda, cap),
  };
}

const JOB_SIZES = [
  { size: 10, effect: 'More jobs, lower failure blast radius' },
  { size: 100, effect: 'Moderate overhead' },
  { size: 500, effect: 'Better amortization of job overhead' },
  { size: 5000, effect: 'Potentially large jobs, harder recovery' },
];
const TICKETS = 50000;

function BatchingScene() {
  const [b, setB] = useState(32);
  const [lambda, setLambda] = useState(20);
  const [job, setJob] = useState(500);
  const all = BATCH_SIZES.map((x) => ({ b: x, ...batchStats(x, lambda) }));
  const cur = all.find((x) => x.b === b);
  const finite = all.filter((x) => !x.overloaded).map((x) => x.avg);
  const latMax = Math.max(1, ...finite) * 1.05;
  const best = all.filter((x) => !x.overloaded).sort((p, q) => p.avg - q.avg)[0];
  const jobInfo = JOB_SIZES.find((j) => j.size === job);
  const logMax = Math.log10(TICKETS / JOB_SIZES[0].size);

  return html`<div class="v-stack">
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="cpu" size=${14} /> Online serving — how many requests should share one GPU batch?</p>
      <div class="ctl-row">
        <div>
          <div class="ctl__top"><label>Batch size</label></div>
          <${Segmented} label="Batch size" size="sm" value=${b} onChange=${setB} options=${BATCH_SIZES.map((x) => ({ value: x, label: String(x) }))} />
        </div>
        <${Slider} label="Incoming traffic" min=${2} max=${45} value=${lambda} onChange=${setLambda} format=${(x) => `${x} req/s`} hint="requests arriving per second" />
      </div>
      <div class="v-grid" style=${{ '--cols': 2, marginTop: '14px' }}>
        <div>
          <p class="v-small" style=${{ margin: '0 0 8px', fontWeight: 600 }}>Max throughput (requests/s) — red = slower than traffic</p>
          <${Bars} labelWidth="58px" max=${Math.max(...all.map((x) => x.cap), lambda)} items=${all.map((x) => ({ key: x.b, label: `B = ${x.b}`, value: x.cap, valueLabel: x.cap.toFixed(1), color: x.overloaded ? 'bad' : 'ok', highlight: x.b === b }))} />
        </div>
        <div>
          <p class="v-small" style=${{ margin: '0 0 8px', fontWeight: 600 }}>Average latency per request — ∞ = backlog keeps growing</p>
          <${Bars} labelWidth="58px" max=${latMax} items=${all.map((x) => ({ key: x.b, label: `B = ${x.b}`, value: x.overloaded ? latMax : x.avg, valueLabel: x.overloaded ? '∞' : `${x.avg.toFixed(2)} s`, color: x.overloaded ? 'bad' : x === best ? 'ok' : 'warn', highlight: x.b === b }))} />
        </div>
      </div>
      <div style=${{ marginTop: '14px' }} aria-live="polite">
        ${cur.overloaded
          ? html`<${Callout} icon="alert-triangle" tone="bad" title=${`Batch size ${b} cannot keep up.`}>
              Requests arrive at ${lambda}/s but batches of ${b} finish only ${cur.cap.toFixed(1)}/s, so the queue grows by about ${(lambda - cur.cap).toFixed(1)} requests every second and latency climbs without limit.
            <//>`
          : html`<div>
              <${Timeline} total=${Math.ceil((cur.fill + cur.tb) * 2) / 2} ticks=${4} unit="s" labelWidth="96px" rows=${[
                { label: 'First request', segments: [...(cur.fill > 0 ? [{ start: 0, end: cur.fill, label: `waits ${cur.fill.toFixed(2)} s`, title: `waits ${cur.fill.toFixed(2)} s for ${b - 1} more requests`, tone: 'warn', ghost: true }] : []), { start: cur.fill, end: cur.fill + cur.tb, label: 'processing', tone: 'accent' }] },
                { label: `Last (#${b})`, segments: [{ start: cur.fill, end: cur.fill + cur.tb, label: 'processing', tone: 'accent' }] },
                { label: 'GPU', segments: [{ start: cur.fill, end: cur.fill + cur.tb, label: `one batch of ${b}`, tone: 'ok' }] },
              ]} />
              <p class="v-note">Each batch costs ${Math.round(BATCH_T0 * 1000)} ms of fixed overhead + ${Math.round(BATCH_K * 1000)} ms per request (illustrative), so bigger batches amortize the overhead — but the first request waits for the batch to fill.</p>
            </div>`}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Max throughput" value=${`${cur.cap.toFixed(1)}/s`} hint=${`batch of ${b} every ${Math.round(cur.tb * 1000)} ms`} tone="ok" />
      <${Stat} label="Average latency" value=${cur.overloaded ? '∞' : `${cur.avg.toFixed(2)} s`} hint=${cur.overloaded ? 'backlog grows' : 'fill wait + processing'} tone=${cur.overloaded ? 'bad' : 'warn'} />
      <${Stat} label="GPU busy" value=${fmtPct(cur.util)} hint="share of time processing" tone="accent" />
      <${Stat} label="Best batch at this traffic" value=${best ? `B = ${best.b}` : 'none'} hint=${best ? `${best.avg.toFixed(2)} s average` : 'add capacity'} />
    <//>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="package" size=${14} /> Offline batch inference — classify the guide’s 50,000 support tickets</p>
      <div class="v-row" style=${{ justifyContent: 'space-between' }}>
        <${Segmented} label="Records per batch job" size="sm" value=${job} onChange=${setJob} options=${JOB_SIZES.map((j) => ({ value: j.size, label: `${fmtInt(j.size)} per job` }))} />
        <span class="v-formula" style=${{ padding: '6px 10px', whiteSpace: 'normal' }}>${`NumberOfBatches = ${fmtInt(TICKETS)} / ${fmtInt(job)} = ${fmtInt(TICKETS / job)}`}</span>
      </div>
      <div class="v-grid" style=${{ '--cols': 2, marginTop: '12px' }}>
        <div>
          <p class="v-small" style=${{ margin: '0 0 8px', fontWeight: 600 }}>Jobs to submit, track and reconcile</p>
          <${Bars} labelWidth="64px" max=${logMax} items=${JOB_SIZES.map((j) => ({ key: j.size, label: fmtInt(j.size), value: Math.log10(TICKETS / j.size), valueLabel: fmtInt(TICKETS / j.size), highlight: j.size === job, color: j.size === job ? 'accent' : 'muted' }))} />
        </div>
        <div>
          <p class="v-small" style=${{ margin: '0 0 8px', fontWeight: 600 }}>Records to redo if one job fails</p>
          <${Bars} labelWidth="64px" max=${Math.log10(5000)} items=${JOB_SIZES.map((j) => ({ key: j.size, label: fmtInt(j.size), value: Math.log10(j.size), valueLabel: fmtInt(j.size), highlight: j.size === job, color: j.size === job ? 'bad' : 'muted' }))} />
        </div>
      </div>
      <p class="v-note">Log-scaled bars. ${fmtInt(job)} per job: ${jobInfo.effect.toLowerCase()}. The right size also depends on provider limits, payload size and token consumption.</p>
    </div>
    <${Callout} icon="scale" title="Throughput vs latency:">
      batching raises throughput (work per second) but can raise latency (time per request). Use batch jobs for offline work and synchronous calls when a user is waiting — and never optimize throughput alone.
    <//>
  </div>`;
}

/* ------------------------------------------------ 3. provider rate limits */

const RL = { rpm: 60, tpm: 100000, window: 60, end: 150, dt: 0.1, bucket: 5 };
const RL_STRATEGIES = [
  { value: 'naive', label: 'Send immediately' },
  { value: 'backoff', label: 'Retry: backoff + jitter' },
  { value: 'queue', label: 'Queue + token budget' },
];
const RL_TOKENS = [1000, 2500, 10000];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rolling 60-second window for RPM and TPM; the client follows one of three strategies. */
function simulateRateLimits(perMin, tokens, strategy) {
  const rand = mulberry32(perMin * 7919 + tokens);
  const reqs = Array.from({ length: perMin }, (_, i) => ({ arrive: (i * 60) / perMin, next: (i * 60) / perMin, attempts: 0, status: 'pending', done: null }));
  const nb = Math.ceil(RL.end / RL.bucket);
  const okB = new Array(nb).fill(0);
  const errB = new Array(nb).fill(0);
  const usage = [];
  const acc = [];
  const queue = [];
  let head = 0;
  let qi = 0;
  let arrived = 0;
  let winCount = 0;
  let rejects = 0;
  const steps = Math.round(RL.end / RL.dt);
  for (let s = 0; s <= steps; s += 1) {
    const t = s * RL.dt;
    const bi = Math.min(nb - 1, Math.floor(t / RL.bucket));
    while (head < acc.length && acc[head] <= t - RL.window + 1e-9) {
      winCount -= 1;
      head += 1;
    }
    const allowed = () => winCount + 1 <= RL.rpm && (winCount + 1) * tokens <= RL.tpm;
    const accept = (r) => {
      acc.push(t);
      winCount += 1;
      r.status = 'ok';
      r.done = t;
      okB[bi] += 1;
    };
    if (strategy === 'queue') {
      while (arrived < reqs.length && reqs[arrived].arrive <= t + 1e-9) queue.push(reqs[arrived++]);
      while (qi < queue.length && allowed()) {
        const r = queue[qi++];
        r.attempts = 1;
        accept(r);
      }
    } else {
      for (const r of reqs) {
        if (r.status !== 'pending' || r.next > t + 1e-9) continue;
        r.attempts += 1;
        if (allowed()) accept(r);
        else {
          rejects += 1;
          errB[bi] += 1;
          if (strategy === 'naive' || r.attempts >= 5) {
            r.status = 'failed';
            r.done = t;
          } else r.next = t + Math.min(30, 2 ** (r.attempts - 1)) + rand();
        }
      }
    }
    if (s % 10 === 0) usage.push(winCount);
  }
  const ok = reqs.filter((r) => r.status === 'ok');
  const waited = ok.filter((r) => r.done - r.arrive > 0.15);
  return {
    okB,
    errB,
    usage,
    ok: ok.length,
    waited: waited.length,
    failed: reqs.filter((r) => r.status === 'failed').length,
    pending: reqs.filter((r) => r.status === 'pending').length,
    rejects,
    avgWait: ok.length ? ok.reduce((a, r) => a + r.done - r.arrive, 0) / ok.length : 0,
  };
}

function BucketChart({ okB, errB, t }) {
  const max = Math.max(1, ...okB.map((v, i) => v + errB[i]));
  const pct = (v) => `${(v / RL.end) * 100}%`;
  return html`<div>
    <div style=${{ position: 'relative', height: '150px', display: 'flex', alignItems: 'flex-end', gap: '2px', borderBottom: '1px solid var(--border-strong)' }}
      role="img" aria-label="Accepted requests and 429 responses per 5-second interval">
      ${okB.map((v, i) => {
        const e = errB[i];
        const from = i * RL.bucket;
        return html`<div key=${i} title=${`${from}–${from + RL.bucket} s: ${v} accepted, ${e} × 429`}
          style=${{ flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', opacity: from < t ? 1 : 0.12 }}>
          <div style=${{ height: `${(e / max) * 100}%`, background: 'var(--bad)', borderRadius: '3px 3px 0 0' }}></div>
          <div style=${{ height: `${(v / max) * 100}%`, background: 'var(--ok)', borderRadius: e ? 0 : '3px 3px 0 0' }}></div>
        </div>`;
      })}
      <div style=${{ position: 'absolute', top: 0, bottom: 0, left: pct(60), borderLeft: '2px dashed var(--muted)' }}>
        <span class="v-small v-muted" style=${{ position: 'absolute', top: '2px', left: '6px', whiteSpace: 'nowrap', fontSize: '11.5px', padding: '1px 6px', borderRadius: '6px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>new requests stop</span>
      </div>
      <div aria-hidden="true" style=${{ position: 'absolute', top: '-4px', bottom: '-4px', left: pct(t), width: '2px', background: 'var(--accent)' }}></div>
    </div>
    <div style=${{ position: 'relative', height: '18px' }}>
      ${[0, 30, 60, 90, 120, 150].map((x, i, arr) => html`<span key=${x} class="v-muted" style=${{ position: 'absolute', left: pct(x), transform: i === 0 ? 'none' : i === arr.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)', fontSize: '11px' }}>${x}s</span>`)}
    </div>
  </div>`;
}

const RL_NOTES = {
  naive: (r) => ({ tone: r.failed ? 'bad' : 'ok', icon: r.failed ? 'x-circle' : 'check-circle', title: r.failed ? `${r.failed} requests failed with 429.` : 'Everything fit inside the limits.', text: 'Requests are fired on arrival. Once the rolling minute holds 60 requests (or 100,000 tokens), the provider rejects the rest with HTTP 429 Too Many Requests.' }),
  backoff: (r) => ({ tone: r.failed ? 'warn' : 'ok', icon: 'repeat', title: `${r.rejects} × 429, ${r.failed} gave up after 5 attempts.`, text: 'Each retry waits min(30, 2ⁿ) s plus random jitter, so retries spread out instead of arriving in sync. Respect Retry-After headers when the provider sends them.' }),
  queue: (r) => ({ tone: r.pending ? 'warn' : 'ok', icon: 'list', title: r.pending ? `No 429s — but ${r.pending} requests are still queued at 150 s.` : 'No 429s at all.', text: 'The client checks remaining RPM/TPM before sending (admission control), so requests wait in the queue instead of failing. A queue smooths bursts; it does not add capacity.' }),
};

function RateLimitScene() {
  const [perMin, setPerMin] = useState(100);
  const [tokens, setTokens] = useState(1000);
  const [strategy, setStrategy] = useState('naive');
  const sim = useMemo(() => simulateRateLimits(perMin, tokens, strategy), [perMin, tokens, strategy]);
  const clock = useClock(RL.end, { speed: 12, initial: RL.end });
  const t = clock.t;
  const showPeak = clock.done && !clock.playing;
  const used = showPeak ? Math.max(0, ...sim.usage) : sim.usage[Math.min(sim.usage.length - 1, Math.floor(t))] || 0;
  const tpmBound = Math.floor(RL.tpm / tokens) < RL.rpm;
  const effective = Math.min(RL.rpm, Math.floor(RL.tpm / tokens));
  const level = (x) => (x >= 0.98 ? 'bad' : x >= 0.8 ? 'warn' : 'ok');
  const note = RL_NOTES[strategy](sim);

  return html`<div class="v-stack" ref=${clock.ref}>
    <div class="v-row" style=${{ gap: '8px 14px' }}>
      <span class="v-small v-muted">The guide’s provider limits:</span>
      <span class="v-chip"><strong>RPM</strong> 60</span>
      <span class="v-chip"><strong>TPM</strong> 100,000</span>
      <span class="v-chip"><strong>Concurrent</strong> 10</span>
    </div>
    <div class="ctl-row">
      <${Slider} label="Requests sent in the first minute" min=${20} max=${200} step=${10} value=${perMin} onChange=${setPerMin} format=${(x) => `${x}`} hint="evenly spread over 60 s" />
      <div>
        <div class="ctl__top"><label>Tokens per request</label></div>
        <${Segmented} label="Tokens per request" size="sm" value=${tokens} onChange=${setTokens} options=${RL_TOKENS.map((x) => ({ value: x, label: fmtInt(x) }))} />
      </div>
      <div>
        <div class="ctl__top"><label>Client strategy</label></div>
        <${Segmented} label="Client strategy" size="sm" value=${strategy} onChange=${setStrategy} options=${RL_STRATEGIES} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> Accepted vs 429 per 5 seconds</p>
        <${BucketChart} okB=${sim.okB} errB=${sim.errB} t=${t} />
        <div class="v-row" style=${{ justifyContent: 'space-between', marginTop: '8px' }}>
          <${Legend} items=${[{ label: 'accepted', color: 'ok' }, { label: '429 Too Many Requests', color: 'bad' }]} />
          <div class="v-row" style=${{ gap: '6px' }}><${ClockButtons} clock=${clock} label="Replay the minute" /></div>
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> ${showPeak ? 'Busiest rolling 60-second window' : `Rolling 60-second window at t = ${Math.floor(t)} s`}</p>
          <${Bars} labelWidth="84px" max=${1} items=${[
            { key: 'rpm', label: 'RPM used', value: used / RL.rpm, valueLabel: `${used}/60`, color: level(used / RL.rpm) },
            { key: 'tpm', label: 'TPM used', value: (used * tokens) / RL.tpm, valueLabel: fmtPct((used * tokens) / RL.tpm), color: level((used * tokens) / RL.tpm) },
          ]} />
          <p class="v-note">${tpmBound ? `TPM binds first: 100,000 / ${fmtInt(tokens)} = ${effective} requests per minute, even though RPM allows 60.` : 'RPM binds first: at most 60 requests in any rolling minute.'}</p>
        </div>
        <${StatGrid}>
          <${Stat} label="Succeeded" value=${`${sim.ok} / ${perMin}`} hint=${`${sim.waited} after waiting or retrying`} tone="ok" />
          <${Stat} label="429 responses" value=${fmtInt(sim.rejects)} tone=${sim.rejects ? 'bad' : undefined} />
          <${Stat} label=${strategy === 'queue' ? 'Still queued at 150 s' : 'Failed for good'} value=${strategy === 'queue' ? sim.pending : sim.failed} tone=${(strategy === 'queue' ? sim.pending : sim.failed) ? 'warn' : undefined} />
          <${Stat} label="Average wait" value=${`${sim.avgWait.toFixed(1)} s`} hint="for successful requests" />
        <//>
      </div>
    </div>
    ${strategy === 'backoff' && html`<div class="v-formula" style=${{ whiteSpace: 'normal' }}>WaitTime = min(MaxWait, BaseWait × 2ⁿ) + jitter   →   1 s, 2 s, 4 s, 8 s …</div>`}
    ${strategy === 'queue' && html`<div class="v-formula" style=${{ whiteSpace: 'normal' }}>if estimated_tokens > remaining_token_budget: wait in the queue</div>`}
    <div aria-live="polite"><${Callout} icon=${note.icon} tone=${note.tone} title=${note.title}>${note.text} Window accounting here is illustrative — real providers can differ.<//></div>
  </div>`;
}

/* ------------------------------------------------ 4. async pipelines */

const DOC_SECONDS = 3;
const ASYNC_MODES = [
  { value: 'seq', label: 'Sequential awaits' },
  { value: 'gather', label: 'asyncio.gather' },
  { value: 'sem', label: 'gather + Semaphore' },
];
const ASYNC_CODE = {
  seq: (n) => `for doc_id in range(1, ${n + 1}):\n    # one at a time, ~3 s each\n    result = await fetch_document(doc_id)`,
  gather: (n) => `tasks = [fetch_document(i) for i in range(1, ${n + 1})]\n# all ${n} calls wait together\nresults = await asyncio.gather(*tasks)`,
  sem: (n, k) => `semaphore = asyncio.Semaphore(${k})\n\nasync def limited(doc_id):\n    async with semaphore:  # max ${k} in flight\n        return await fetch_document(doc_id)\n\ndocs = range(1, ${n + 1})\nresults = await asyncio.gather(*(limited(d) for d in docs))`,
};

function asyncSchedule(n, mode, k) {
  return Array.from({ length: n }, (_, i) => {
    if (mode === 'seq') return { start: i * DOC_SECONDS, end: (i + 1) * DOC_SECONDS, queued: false };
    if (mode === 'gather') return { start: 0, end: DOC_SECONDS, queued: false };
    const wave = Math.floor(i / k);
    return { start: wave * DOC_SECONDS, end: (wave + 1) * DOC_SECONDS, queued: wave > 0 };
  });
}

function RunTimeline({ tasks, total, now }) {
  const pct = (v) => `${clamp(v / total, 0, 1) * 100}%`;
  const segs = Math.max(1, Math.min(6, Math.round(total / DOC_SECONDS)));
  const ticks = Array.from({ length: segs + 1 }, (_, i) => (total / segs) * i);
  return html`<div style=${{ display: 'grid', gap: '5px' }}>
    ${tasks.map((tk, i) => {
      const active = now >= tk.start && now < tk.end;
      return html`<div key=${i} style=${{ display: 'grid', gridTemplateColumns: '54px minmax(0, 1fr)', gap: '8px', alignItems: 'center' }}>
        <span class="v-small" style=${{ color: active ? 'var(--text)' : 'var(--muted)', fontWeight: active ? 700 : 500 }}>Doc ${i + 1}</span>
        <div style=${{ position: 'relative', height: '20px', borderRadius: '6px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          ${tk.queued && html`<div title="waiting for a free semaphore slot" style=${{ position: 'absolute', top: '3px', bottom: '3px', left: 0, width: pct(Math.min(now, tk.start)), borderRadius: '4px',
            background: 'repeating-linear-gradient(45deg, color-mix(in srgb, var(--warn) 30%, transparent) 0 5px, transparent 5px 10px)' }}></div>`}
          <div style=${{ position: 'absolute', top: '3px', bottom: '3px', left: pct(tk.start), width: pct(tk.end - tk.start), borderRadius: '4px', border: '1px dashed var(--border-strong)' }}></div>
          <div style=${{ position: 'absolute', top: '3px', bottom: '3px', left: pct(tk.start), width: pct(clamp(now - tk.start, 0, tk.end - tk.start)), borderRadius: '4px',
            background: PALETTE[i % PALETTE.length] }}></div>
        </div>
      </div>`;
    })}
    <div style=${{ display: 'grid', gridTemplateColumns: '54px minmax(0, 1fr)', gap: '8px' }}>
      <span></span>
      <div style=${{ position: 'relative', height: '16px' }}>
        ${ticks.map((v, i) => html`<span key=${i} class="v-muted" style=${{ position: 'absolute', left: pct(v), fontSize: '11px', transform: i === 0 ? 'none' : i === ticks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>${Math.round(v * 10) / 10}s</span>`)}
      </div>
    </div>
  </div>`;
}

const RAG_STAGES = [
  { key: 'embed', label: 'Embed query', ms: 40, group: 'pre' },
  { key: 'vector', label: 'Vector search', ms: 60, group: 'par' },
  { key: 'bm25', label: 'BM25 search', ms: 50, group: 'par' },
  { key: 'meta', label: 'Metadata lookup', ms: 30, group: 'par' },
  { key: 'rerank', label: 'Merge + rerank', ms: 100, group: 'post' },
];
const LLM_MS = 1500;

function ragSchedule(concurrent) {
  let t = 0;
  const out = {};
  out.embed = [0, 40];
  t = 40;
  if (concurrent) {
    for (const s of RAG_STAGES.filter((x) => x.group === 'par')) out[s.key] = [t, t + s.ms];
    t += Math.max(...RAG_STAGES.filter((x) => x.group === 'par').map((x) => x.ms));
  } else {
    for (const s of RAG_STAGES.filter((x) => x.group === 'par')) {
      out[s.key] = [t, t + s.ms];
      t += s.ms;
    }
  }
  out.rerank = [t, t + 100];
  return { spans: out, retrieval: t + 100 };
}

function AsyncScene() {
  const [n, setN] = useState(3);
  const [mode, setMode] = useState('gather');
  const [k, setK] = useState(5);
  const [concurrentRag, setConcurrentRag] = useState(true);
  const tasks = asyncSchedule(n, mode, k);
  const total = Math.max(...tasks.map((x) => x.end));
  const seqTotal = n * DOC_SECONDS;
  const clock = useClock(total, { speed: 3, initial: Infinity });
  const now = clock.t;
  const inFlight = tasks.filter((x) => now >= x.start && now < x.end).length;
  const maxFlight = mode === 'seq' ? 1 : mode === 'gather' ? n : Math.min(n, k);
  const rag = ragSchedule(concurrentRag);
  const ragSeq = ragSchedule(false);
  const ragTotal = rag.retrieval + LLM_MS;

  return html`<div class="v-stack" ref=${clock.ref}>
    <div class="ctl-row">
      <div>
        <div class="ctl__top"><label>How the calls are awaited</label></div>
        <${Segmented} label="Execution mode" size="sm" value=${mode} onChange=${(v) => { setMode(v); clock.finish(); }} options=${ASYNC_MODES} />
      </div>
      <${Slider} label="Documents (3 s LLM call each)" min=${1} max=${12} value=${n} onChange=${(v) => { setN(v); clock.finish(); }} format=${(x) => `${x}`} />
      ${mode === 'sem' && html`<${Slider} label="Semaphore limit" min=${1} max=${8} value=${k} onChange=${(v) => { setK(v); clock.finish(); }} format=${(x) => `${x} at once`} hint="concurrency control, like Semaphore(5)" />`}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="clock" size=${14} /> t = ${now.toFixed(1)} s · ${inFlight} call${inFlight === 1 ? '' : 's'} in flight</p>
          <div class="v-row" style=${{ gap: '6px' }}><${ClockButtons} clock=${clock} label="Run again" /></div>
        </div>
        <${RunTimeline} tasks=${tasks} total=${Math.max(total, DOC_SECONDS)} now=${now} />
        ${mode === 'sem' && n > k && html`<p class="v-note">Hatched = created by gather() but waiting for a free semaphore slot.</p>`}
      </div>
      <div class="v-stack">
        <${StatGrid}>
          <${Stat} label="Total time" value=${`${total} s`} hint=${mode === 'seq' ? `${n} × 3 s` : mode === 'gather' ? 'slowest single call' : `${Math.ceil(n / k)} waves × 3 s`} tone="accent" />
          <${Stat} label="Speed-up" value=${`${(seqTotal / total).toFixed(1)}×`} hint=${`vs ${seqTotal} s sequential`} tone="ok" />
          <${Stat} label="Max calls in flight" value=${maxFlight} hint="what the provider sees" tone=${maxFlight > 10 ? 'warn' : undefined} />
          <${Stat} label="CPU cores needed" value="1" hint="the event loop waits on network I/O" />
        <//>
        <pre class="v-code" aria-label="Python equivalent" style=${{ maxHeight: 'none' }}>${ASYNC_CODE[mode](n, k)}</pre>
      </div>
    </div>
    <div class="v-panel">
      <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '6px' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="git-branch" size=${14} /> Async RAG pipeline — retrieval phase</p>
        <${Toggle} label="Run the three lookups concurrently" checked=${concurrentRag} onChange=${setConcurrentRag} />
      </div>
      <${Timeline} total=${300} unit="ms" ticks=${6} labelWidth="118px" rows=${RAG_STAGES.map((s, i) => ({
        key: s.key, label: s.label,
        segments: [{ start: rag.spans[s.key][0], end: rag.spans[s.key][1], label: `${s.ms} ms`, tone: s.group === 'par' ? PALETTE[1 + i] : 'muted', title: `${s.label}: ${s.ms} ms` }],
      }))} />
      <${StatRow}>
        <${Stat} label="Retrieval phase" value=${`${rag.retrieval} ms`} hint=${concurrentRag ? `was ${ragSeq.retrieval} ms sequential` : 'one after another'} tone="accent" />
        <${Stat} label="+ LLM generation" value=${`${fmtInt(LLM_MS)} ms`} hint="from the guide’s latency table" />
        <${Stat} label="End-to-end" value=${`${fmtInt(ragTotal)} ms`} hint=${concurrentRag ? `${fmtPct((ragSeq.retrieval - rag.retrieval) / (ragSeq.retrieval + LLM_MS), 1)} faster than sequential` : 'all lookups in sequence'} tone="ok" />
      <//>
      <p class="v-note">Embedding (40 ms), vector search (60 ms), reranking (100 ms) and LLM inference (1,500 ms) come from the guide; BM25 and metadata timings are illustrative. Concurrency only shortens the parallel part — here the LLM call still dominates.</p>
    </div>
    <${Callout} icon="alert-triangle" tone="warn" title="Not a job system:">
      <code>asyncio.gather()</code> keeps tasks in memory — if the server restarts, unfinished work is lost. Use a durable queue (for example Celery with Redis or RabbitMQ) for long-running jobs, and remember async is about waiting efficiently, not parallel computation.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. multi-tenancy */

const TENANTS = [
  { id: 'A', key: 'tenant_A', name: 'Northwind Labs', color: PALETTE[0], model: 'GPT model', budget: '1M tokens / month' },
  { id: 'B', key: 'tenant_B', name: 'Acme Technologies', color: PALETTE[1], model: 'Claude model', budget: '2M tokens / month' },
  { id: 'C', key: 'tenant_C', name: 'Global Solutions', color: PALETTE[2], model: 'Self-hosted model', budget: '500K tokens / month' },
];
const T_DOCS = [
  { id: 'a1', tenant: 'A', title: 'HR leave policy' },
  { id: 'a2', tenant: 'A', title: 'Employee handbook' },
  { id: 'a3', tenant: 'A', title: 'Security runbook' },
  { id: 'b1', tenant: 'B', title: 'Customer records' },
  { id: 'b2', tenant: 'B', title: 'Product manual' },
  { id: 'b3', tenant: 'B', title: 'Q3 financial report' },
  { id: 'c1', tenant: 'C', title: 'Onboarding guide' },
  { id: 'c2', tenant: 'C', title: 'Support FAQ' },
  { id: 'c3', tenant: 'C', title: 'Pricing policy' },
];
const T_QUERIES = [
  { value: 'leave', label: 'What is our leave policy?', rel: { a1: 0.91, a2: 0.78, c1: 0.62, c3: 0.41, c2: 0.38, b2: 0.24, b1: 0.2, a3: 0.18, b3: 0.12 } },
  { value: 'finance', label: 'Summarize the latest financial report', rel: { b3: 0.93, c3: 0.57, b1: 0.52, a2: 0.31, c2: 0.22, b2: 0.2, a1: 0.14, c1: 0.12, a3: 0.1 } },
  { value: 'security', label: 'How do we handle security incidents?', rel: { a3: 0.92, c2: 0.58, b2: 0.46, a2: 0.4, b1: 0.25, c1: 0.24, b3: 0.13, a1: 0.12, c3: 0.1 } },
];
const PATTERNS = [
  { value: 'shared', label: 'Shared tables + tenant_id', pros: 'Lowest infrastructure cost · easier maintenance', cons: 'Requires strict tenant filtering and authorization' },
  { value: 'schema', label: 'Separate schemas', pros: 'Better logical separation · schema-level organization', cons: 'More complicated migrations and operations' },
  { value: 'db', label: 'Database per tenant', pros: 'Strongest isolation · independent backup and recovery', cons: 'Highest infrastructure and operational cost' },
];
const tenantById = (id) => TENANTS.find((t) => t.id === id);

function TenantDoc({ doc, rank, leak }) {
  const tn = tenantById(doc.tenant);
  return html`<div title=${`${tn.name}: ${doc.title}${rank ? ` — retrieved #${rank}` : ''}`}
    style=${{ position: 'relative', padding: '6px 8px', borderRadius: '8px', fontSize: '12.5px', lineHeight: 1.3, minWidth: 0,
      border: `1.5px solid ${leak ? 'var(--bad)' : rank ? tn.color : 'var(--border)'}`,
      background: rank ? `color-mix(in srgb, ${leak ? 'var(--bad)' : tn.color} 18%, var(--surface))` : 'var(--surface)', color: rank ? 'var(--text)' : 'var(--muted)' }}>
    <span style=${{ display: 'flex', gap: '6px', alignItems: 'center' }}>${dot(tn.color)}<span style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${doc.title}</span></span>
    ${rank && html`<span style=${{ position: 'absolute', top: '-8px', right: '-6px', minWidth: '18px', height: '18px', borderRadius: '9px', display: 'grid', placeItems: 'center', padding: '0 4px',
      fontSize: '11px', fontWeight: 800, color: 'var(--surface)', background: leak ? 'var(--bad)' : 'var(--text)' }}>${leak ? '!' : rank}</span>`}
  </div>`;
}

function TenancyScene() {
  const [user, setUser] = useState('A');
  const [query, setQuery] = useState('leave');
  const [filter, setFilter] = useState(true);
  const [source, setSource] = useState('auth');
  const [attack, setAttack] = useState(false);
  const [pattern, setPattern] = useState('shared');
  const target = user === 'B' ? 'C' : 'B';
  const claimed = attack ? target : user;
  const effective = source === 'auth' ? user : claimed;
  const q = T_QUERIES.find((x) => x.value === query);
  const scoped = pattern !== 'shared' || filter;
  const candidates = T_DOCS.filter((d) => !scoped || d.tenant === effective);
  const results = [...candidates].sort((a, b) => q.rel[b.id] - q.rel[a.id]).slice(0, 3);
  const rankOf = Object.fromEntries(results.map((d, i) => [d.id, i + 1]));
  const leaks = results.filter((d) => d.tenant !== user);
  const me = tenantById(user);
  const pat = PATTERNS.find((p) => p.value === pattern);
  const groups = pattern === 'shared' ? [{ key: 'all', title: 'documents table (shared)', docs: T_DOCS }] : TENANTS.map((t) => ({ key: t.id, title: pattern === 'schema' ? `schema ${t.key}` : `db_${t.key}`, docs: T_DOCS.filter((d) => d.tenant === t.id), tenant: t }));
  const searchCall = pattern === 'shared'
    ? `vector_db.search(query_embedding, filter=${filter ? `{"tenant_id": "tenant_${effective}"}` : 'None'})`
    : pattern === 'schema' ? `search(schema="tenant_${effective}", query_embedding)` : `connect("db_tenant_${effective}").search(query_embedding)`;

  return html`<div class="v-stack">
    <div class="ctl-row">
      <div>
        <div class="ctl__top"><label>Signed-in user belongs to</label></div>
        <${Segmented} label="Signed-in tenant" size="sm" value=${user} onChange=${setUser} options=${TENANTS.map((t) => ({ value: t.id, label: `${t.id} · ${t.name}` }))} />
      </div>
      <div>
        <div class="ctl__top"><label>Question</label></div>
        <${Segmented} label="Question" size="sm" value=${query} onChange=${setQuery} options=${T_QUERIES.map((x) => ({ value: x.value, label: x.label }))} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="database" size=${14} /> Shared vector database — ${pat.label.toLowerCase()}</p>
        <div style=${{ display: 'grid', gap: '10px' }}>
          ${groups.map((g) => html`<div key=${g.key} style=${{ border: `1px ${pattern === 'shared' ? 'solid' : 'dashed'} ${g.tenant ? g.tenant.color : 'var(--border-strong)'}`, borderRadius: '10px', padding: '12px 10px 10px' }}>
            <div class="v-small v-mono v-muted" style=${{ marginBottom: '8px' }}>${g.title}</div>
            <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px' }}>
              ${g.docs.map((d) => html`<${TenantDoc} key=${d.id} doc=${d} rank=${rankOf[d.id]} leak=${rankOf[d.id] && d.tenant !== user} />`)}
            </div>
          </div>`)}
        </div>
        <div class="v-code" style=${{ marginTop: '12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>${source === 'body' ? `POST /chat {"question": "…", "tenant_id": "tenant_${claimed}"}\n` : `POST /chat {"question": "…"}   # tenant from the auth token: tenant_${user}\n`}${`results = ${searchCall}`}</div>
      </div>
      <div class="v-stack">
        <${Segmented} label="Isolation pattern" size="sm" value=${pattern} onChange=${setPattern} options=${PATTERNS.map((p) => ({ value: p.value, label: p.label }))} />
        <p class="v-small" style=${{ margin: 0 }}><span style=${{ color: 'var(--ok)' }}>+</span> ${pat.pros}<br /><span style=${{ color: 'var(--bad)' }}>−</span> ${pat.cons}</p>
        ${pattern === 'shared'
          ? html`<${Toggle} label="Filter retrieval by tenant_id" hint="metadata filter on every query" checked=${filter} onChange=${setFilter} />`
          : html`<p class="v-small v-muted" style=${{ margin: 0 }}><${Icon} name="info" size=${13} /> No metadata filter needed — each tenant’s data lives in its own ${pattern === 'schema' ? 'schema' : 'database'}, so the query goes to the tenant it is pointed at.</p>`}
        <div>
          <div class="ctl__top"><label>Where does tenant_id come from?</label></div>
          <${Segmented} label="Tenant ID source" size="sm" value=${source} onChange=${setSource} options=${[{ value: 'auth', label: 'Auth token (server)' }, { value: 'body', label: 'Request body (browser)' }]} />
        </div>
        <${Toggle} label=${`Malicious user edits tenant_id to tenant_${target}`} hint="a tampered request from the browser" checked=${attack} onChange=${setAttack} />
        <div class="v-panel" style=${{ background: 'var(--surface)' }}>
          <p class="v-panel__title"><${Icon} name="sliders-horizontal" size=${14} /> ${me.name} configuration</p>
          <div class="v-small" style=${{ display: 'grid', gap: '4px' }}>
            <span>Model: <strong>${me.model}</strong></span>
            <span>Token budget: <strong>${me.budget}</strong></span>
            <span>Rate limit: <strong>100 RPM per tenant</strong></span>
            <span>Knowledge base: <strong>own collection</strong> · cost: <strong>separate invoice</strong></span>
          </div>
          <p class="v-note">Examples from the guide’s tenant-configuration table; tenant B and C values are illustrative.</p>
        </div>
      </div>
    </div>
    <div aria-live="polite">
      ${leaks.length
        ? html`<${Callout} icon="shield-alert" tone="bad" title=${`Data leak: ${leaks.length} of 3 results belong to another tenant.`}>
            ${!scoped ? 'Without a tenant filter, similarity alone decides — and other companies’ documents are “relevant” too.' : 'The backend trusted the tenant_id sent by the browser. Derive the tenant from the authenticated user and validate authorization on every request (PostgreSQL row-level security adds a database-level guard).'}
          <//>`
        : html`<${Callout} icon="shield-check" tone="ok" title=${`Isolated: every result belongs to ${me.name}.`}>
            ${attack && source === 'auth' ? 'The tampered tenant_id was ignored because the tenant comes from the auth token.' : 'Retrieval is scoped to the requesting tenant — the infrastructure is shared, the data is not.'}
          <//>`}
    </div>
  </div>`;
}

/* ------------------------------------------------ 6. RAG vs fine-tuning */

const NEEDS = [
  { id: 'latest', label: 'Answer from latest company documents', rec: 'rag' },
  { id: 'cite', label: 'Answer with document citations', rec: 'rag' },
  { id: 'changing', label: 'Frequently changing information', rec: 'rag' },
  { id: 'customer', label: 'Retrieve customer-specific information', rec: 'rag' },
  { id: 'json', label: 'Consistent JSON output', rec: 'structured' },
  { id: 'classify', label: 'Specialized classification', rec: 'ft' },
  { id: 'style', label: 'Learn a particular writing style', rec: 'ft' },
];
const NEED_PRESETS = [
  { label: 'HR policy assistant', needs: ['latest', 'cite', 'changing'] },
  { label: 'ServiceNow vulnerability categorization', needs: ['classify', 'json'] },
  { label: 'ServiceNow AI Vulnerability Assistant', needs: ['latest', 'changing', 'classify', 'style'] },
];
const DECISION_NODES = [
  { id: 'kb', x: 100, y: 52, w: 170, label: 'Knowledge base', sub: 'PDFs · docs · DBs', icon: 'book-open', tone: 'info' },
  { id: 'ret', x: 330, y: 52, w: 170, label: 'Retrieval', sub: 'search + rerank', icon: 'file-search', tone: 'info' },
  { id: 'q', x: 100, y: 140, w: 170, label: 'User question', icon: 'user', tone: 'muted' },
  { id: 'llm', x: 580, y: 140, w: 170, label: 'LLM', sub: 'base or fine-tuned', icon: 'brain', tone: 'accent' },
  { id: 'ans', x: 800, y: 140, w: 150, label: 'Answer', sub: 'final response', icon: 'message-square', tone: 'ok' },
  { id: 'data', x: 100, y: 228, w: 170, label: 'Training data', sub: 'labelled examples', icon: 'table', tone: 'warn' },
  { id: 'ft', x: 330, y: 228, w: 170, label: 'Fine-tuning', sub: 'updates weights', icon: 'sliders-horizontal', tone: 'warn' },
];
const DECISION_EDGES = [
  { from: 'kb', to: 'ret' },
  { from: 'q', to: 'ret' },
  { from: 'ret', to: 'llm', label: 'context at inference' },
  { from: 'q', to: 'llm' },
  { from: 'data', to: 'ft' },
  { from: 'ft', to: 'llm', label: 'new weights' },
  { from: 'llm', to: 'ans' },
];
const PATHS = {
  rag: { nodes: ['kb', 'ret', 'q', 'llm', 'ans'], edges: ['kb>ret', 'q>ret', 'ret>llm', 'q>llm', 'llm>ans'] },
  ft: { nodes: ['data', 'ft', 'q', 'llm', 'ans'], edges: ['data>ft', 'ft>llm', 'q>llm', 'llm>ans'] },
  hybrid: { nodes: ['kb', 'ret', 'q', 'llm', 'ans', 'data', 'ft'], edges: ['kb>ret', 'q>ret', 'ret>llm', 'q>llm', 'data>ft', 'ft>llm', 'llm>ans'] },
  structured: { nodes: ['q', 'llm', 'ans'], edges: ['q>llm', 'llm>ans'] },
  none: { nodes: [], edges: [] },
};
const VERDICT_TEXT = {
  rag: { title: 'RAG', tone: 'info', icon: 'file-search', text: 'Supply current, private knowledge at inference time — update the knowledge base instead of retraining, and cite sources.' },
  ft: { title: 'Fine-tuning may help', tone: 'warn', icon: 'sliders-horizontal', text: 'Adapt behavior through training — formats, conventions, style or specialized classification. Evaluate it against prompting first.' },
  hybrid: { title: 'Hybrid: RAG + fine-tuning', tone: 'accent', icon: 'merge', text: 'RAG provides the current information; fine-tuning helps the model learn how to handle the task.' },
  structured: { title: 'Structured outputs first', tone: 'ok', icon: 'code', text: 'For consistent JSON, start with structured outputs; fine-tune only if that is not enough.' },
  none: { title: 'Pick some requirements', tone: 'muted', icon: 'list-checks', text: 'Toggle the requirements on the left, or start from one of the guide’s examples.' },
};
const COMPARE = [
  ['Main purpose', 'Provide external knowledge', 'Adapt model behavior'],
  ['Changes model weights', 'No', 'Yes'],
  ['Updating information', 'Update knowledge base', 'Often requires additional training'],
  ['Citations', 'Can provide source citations', 'Not inherently'],
  ['Best for', 'Private, changing knowledge', 'Specialized tasks and behavior'],
];

function decide(sel) {
  const rag = NEEDS.some((n) => n.rec === 'rag' && sel.has(n.id));
  const ft = NEEDS.some((n) => n.rec === 'ft' && sel.has(n.id));
  const json = sel.has('json');
  const key = rag && ft ? 'hybrid' : rag ? 'rag' : ft ? 'ft' : json ? 'structured' : 'none';
  return { key, rag, ft, json };
}

function DecisionScene() {
  const [sel, setSel] = useState(() => new Set(NEED_PRESETS[0].needs));
  const toggle = (id) => setSel((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const d = decide(sel);
  const v = VERDICT_TEXT[d.key];
  const path = PATHS[d.key];
  const hi = d.key === 'hybrid' ? 'both' : d.key === 'rag' ? 'rag' : d.key === 'ft' ? 'ft' : null;

  return html`<div class="v-stack">
    <div class="v-row" role="group" aria-label="Examples from the guide">
      <span class="v-small v-muted">Examples:</span>
      ${NEED_PRESETS.map((p) => html`<${Button} key=${p.label} size="sm" onClick=${() => setSel(new Set(p.needs))}>${p.label}<//>`)}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="list-checks" size=${14} /> Requirements (the guide’s decision table)</p>
        <div style=${{ display: 'grid', gap: '6px' }}>
          ${NEEDS.map((n) => {
            const on = sel.has(n.id);
            const tag = n.rec === 'rag' ? 'RAG' : n.rec === 'ft' ? 'Fine-tuning' : 'Structured outputs';
            return html`<button key=${n.id} type="button" aria-pressed=${on} onClick=${() => toggle(n.id)} class=${cx('v-chip', on && 'is-on')}
              style=${{ '--tone': 'var(--phase)', cursor: 'pointer', justifyContent: 'space-between', width: '100%', textAlign: 'left', padding: '8px 10px' }}>
              <span style=${{ display: 'flex', gap: '8px', alignItems: 'center', minWidth: 0 }}>
                <span style=${{ display: 'inline-flex', color: on ? 'var(--phase)' : 'var(--muted)' }}><${Icon} name=${on ? 'check-circle-filled' : 'circle'} size=${16} /></span>${n.label}
              </span>
              <span class="v-small" style=${{ whiteSpace: 'nowrap', color: on ? 'var(--text-2)' : 'var(--muted)' }}>→ ${tag}</span>
            </button>`;
          })}
        </div>
      </div>
      <div class="v-stack">
        <div aria-live="polite"><${Callout} icon=${v.icon} tone=${v.tone} title=${`${v.title}.`}>${v.text}${d.json && d.key !== 'structured' ? ' For the JSON requirement, try structured outputs before fine-tuning.' : ''}<//></div>
        <div style=${{ display: 'grid', gap: '6px', fontSize: '13px' }} role="table" aria-label="RAG vs fine-tuning">
          <div role="row" style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '8px', fontWeight: 700 }}>
            <span role="columnheader" class="v-muted">Factor</span>
            <span role="columnheader" style=${{ color: hi === 'rag' || hi === 'both' ? 'var(--accent-2)' : 'var(--text)' }}>RAG</span>
            <span role="columnheader" style=${{ color: hi === 'ft' || hi === 'both' ? 'var(--warn)' : 'var(--text)' }}>Fine-tuning</span>
          </div>
          ${COMPARE.map((row) => html`<div key=${row[0]} role="row" style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border)' }}>
            <span role="cell" class="v-muted">${row[0]}</span>
            <span role="cell" style=${{ color: hi === 'ft' ? 'var(--muted)' : 'var(--text)' }}>${row[1]}</span>
            <span role="cell" style=${{ color: hi === 'rag' ? 'var(--muted)' : 'var(--text)' }}>${row[2]}</span>
          </div>`)}
        </div>
      </div>
    </div>
    <${Diagram} nodes=${DECISION_NODES} edges=${DECISION_EDGES} width=${900} height=${270} minWidth=${640} active=${path.nodes} activeEdges=${path.edges} label=${`Architecture for: ${v.title}`} />
    <${Callout} icon="alert-triangle" tone="warn" title="Rule of thumb from the guide:">
      do not fine-tune a model just to give it access to frequently changing information — and don’t expect RAG alone to fix behavior problems when retrieval is already good.
    <//>
  </div>`;
}

export default [
  { id: 'platform', title: 'Follow a request through the enterprise AI platform', icon: 'network', summary: 'Step through the guide’s architecture — tenancy, orchestration, the LLM gateway, providers and monitoring — then compare three apps with and without a gateway.', guide: ['8. How all seven topics work together', '2. LLM Gateway'], Component: PlatformScene },
  { id: 'batching', title: 'Batching: more throughput, more waiting', icon: 'scale', summary: 'Pick a GPU batch size and a traffic level to see throughput rise while latency moves the other way, then size offline batch jobs for 50,000 tickets.', guide: ['1. Throughput vs Latency', '4. Batch Inference'], Component: BatchingScene },
  { id: 'rate-limits', title: 'Hit the provider’s rate limits', icon: 'gauge', summary: 'Send a minute of traffic against the guide’s 60 RPM / 100,000 TPM limits and compare firing blindly, exponential backoff with jitter and a token-aware queue.', guide: ['3. Provider Rate Limits'], Component: RateLimitScene },
  { id: 'async', title: 'Sequential vs concurrent LLM calls', icon: 'git-branch', summary: 'Run the guide’s 3-second document calls one by one, with asyncio.gather, or behind a semaphore, then make a RAG pipeline’s lookups concurrent.', guide: ['5. Async Pipelines'], Component: AsyncScene },
  { id: 'tenancy', title: 'Keep tenants’ data apart', icon: 'lock', summary: 'Retrieve from a shared vector database as different tenants, switch isolation patterns, and see what a missing filter or a tampered tenant_id leaks.', guide: ['6. Multi-tenancy'], Component: TenancyScene },
  { id: 'rag-vs-ft', title: 'RAG, fine-tuning or both?', icon: 'git-compare', summary: 'Tick your requirements from the guide’s decision table and see which architecture — RAG, fine-tuning, hybrid or structured outputs — fits.', guide: ['7. RAG vs Fine-tuning'], Component: DecisionScene },
];
