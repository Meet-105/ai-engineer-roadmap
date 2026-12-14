import {
  html, useState, useMemo, useRef, useEffect, Icon, cx,
  Diagram, FlowStepper, Segmented, Toggle, Button, Slider, Stat, StatRow, Callout, Bars, Legend,
  useInView, useAnimationFrame, PALETTE, tone,
} from '../kit.js';
import { fmtInt, fmtNum, fmtMoney, prefersReducedMotion } from '../../lib/util.js';

// Code samples wrap instead of scrolling, so they never become unfocusable scroll regions.
const CODE = { overflowWrap: 'anywhere', maxHeight: 'none' };
const SUBHEAD = { margin: '0 0 4px', fontSize: '12px', fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase', color: 'var(--muted)' };
const TABLE = { width: '100%', borderCollapse: 'collapse', fontSize: '13.5px', fontVariantNumeric: 'tabular-nums' };
const TH = { textAlign: 'left', fontWeight: 600, color: 'var(--muted)', fontSize: '12px', padding: '6px 8px', borderBottom: '1px solid var(--border)' };
const TD = { padding: '6px 8px', borderBottom: '1px solid var(--border)' };
const WRAP = { whiteSpace: 'normal' };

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

/** Horizontal scroll container that becomes a keyboard-focusable region only while its content overflows. */
function ScrollX({ label, children }) {
  const ref = useRef(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setOver(el.scrollWidth > el.clientWidth + 1);
    measure();
    if (!('ResizeObserver' in window)) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return html`<div ref=${ref} style=${{ overflowX: 'auto' }} tabindex=${over ? 0 : undefined} role=${over ? 'region' : undefined}
    aria-label=${over ? `${label} (scrolls horizontally)` : undefined}>${children}</div>`;
}

/* ------------------------------------------------ 1. how the six fit together */

const SYS_NODES = [
  { id: 'users', x: 85, y: 115, w: 140, h: 56, label: 'Global users', sub: 'worldwide', icon: 'users', tone: 'muted' },
  { id: 'glb', x: 285, y: 115, w: 180, h: 56, label: 'Global LB / DNS', sub: 'health · geo routing', icon: 'globe', tone: 'info' },
  { id: 'regA', x: 520, y: 60, w: 180, h: 56, label: 'Mumbai (A)', sub: 'app · RAG · agents', icon: 'map-pin', tone: 'accent' },
  { id: 'regB', x: 520, y: 170, w: 180, h: 56, label: 'Singapore (B)', sub: 'app · RAG · agents', icon: 'map-pin', tone: 'accent' },
  { id: 'gw', x: 712, y: 115, w: 150, h: 56, label: 'LLM gateway', sub: 'retry · fallback', icon: 'route', tone: 'warn' },
  { id: 'openai', x: 885, y: 40, w: 130, h: 50, label: 'OpenAI', sub: 'primary', tone: 'ok' },
  { id: 'anthropic', x: 885, y: 115, w: 130, h: 50, label: 'Anthropic', sub: 'secondary', tone: 'ok' },
  { id: 'gemini', x: 885, y: 190, w: 130, h: 50, label: 'Gemini', sub: 'tertiary', tone: 'ok' },
  { id: 'shadow', x: 712, y: 240, w: 150, h: 56, label: 'Shadow model', sub: 'new model · logs only', tone: 'violet' },
  { id: 'slo', x: 120, y: 345, w: 200, h: 52, label: 'Latency SLOs', sub: 'p95 · error budget', icon: 'timer', tone: 'pink' },
  { id: 'drift', x: 360, y: 345, w: 200, h: 52, label: 'Drift monitoring', sub: 'PSI · quality · feedback', icon: 'activity', tone: 'pink' },
  { id: 'shadowM', x: 600, y: 345, w: 200, h: 52, label: 'Shadow traffic', sub: 'compare before switch', icon: 'git-compare', tone: 'pink' },
  { id: 'cost', x: 840, y: 345, w: 200, h: 52, label: 'Cost dashboards', sub: 'spend · cost/request', icon: 'dollar-sign', tone: 'pink' },
];
const SYS_EDGES = [
  { from: 'users', to: 'glb' },
  { from: 'glb', to: 'regA', label: '60%' },
  { from: 'glb', to: 'regB', label: '40%' },
  { from: 'regA', to: 'gw' },
  { from: 'regB', to: 'gw' },
  { from: 'gw', to: 'openai' },
  { from: 'gw', to: 'anthropic', dashed: true },
  { from: 'gw', to: 'gemini', dashed: true },
  { from: 'gw', to: 'shadow', dashed: true, label: 'async copy' },
];
const SYS_STEPS = [
  { title: 'The normal request path', nodes: ['users', 'glb', 'regA', 'gw', 'openai'], edges: ['users>glb', 'glb>regA', 'regA>gw', 'gw>openai'],
    body: 'A support question reaches the global load balancer, which routes it by health and geography to Mumbai. The LLM gateway calls the primary provider.' },
  { title: 'Shadow a new model', nodes: ['gw', 'shadow', 'shadowM'], edges: ['gw>shadow'],
    body: 'A sampled copy of the request goes to the candidate model in parallel. Its answer is logged and compared — it never reaches the user.' },
  { title: 'Watch for drift', nodes: ['regA', 'regB', 'drift'], edges: [],
    body: 'Both regions report input, embedding, retrieval and feedback statistics. When users start asking about new products or in new languages, the distributions shift and an alert fires.' },
  { title: 'Hold latency SLOs', nodes: ['gw', 'openai', 'slo'], edges: ['gw>openai'],
    body: 'Time to first token and total latency are measured as percentiles. “Responses take 10 seconds” becomes a P95 breach that burns error budget — and a trace shows which step is slow.' },
  { title: 'Mumbai goes down', nodes: ['users', 'glb', 'regB', 'gw'], edges: ['users>glb', 'glb>regB', 'regB>gw'],
    body: 'Health checks fail and the load balancer fails over to Singapore — which must have spare capacity, a recent vector index and replicated conversation state.' },
  { title: 'OpenAI becomes unavailable', nodes: ['regB', 'gw', 'anthropic'], edges: ['regB>gw', 'gw>anthropic'],
    body: 'Timeouts open the gateway’s circuit breaker and requests route to Anthropic. Responses are normalized to the same contract; idempotency keys stop duplicate side effects.' },
  { title: 'The bill jumps', nodes: ['cost', 'gw', 'openai', 'anthropic', 'shadow'], edges: [],
    body: 'Every call reports tokens and cost by model, user and workflow — so a sudden increase points straight at the expensive workflow (shadow traffic and fallbacks cost money too).' },
];

function SystemScene() {
  return html`<${FlowStepper} nodes=${SYS_NODES} edges=${SYS_EDGES} steps=${SYS_STEPS} width=${960} height=${385} label="Production AI system: reliability and monitoring" />`;
}

/* ------------------------------------------------ 2. shadow traffic */

const SH_NODES = [
  { id: 'user', x: 80, y: 140, w: 130, h: 56, label: 'User', sub: 'live request', icon: 'user', tone: 'muted' },
  { id: 'router', x: 270, y: 140, w: 160, h: 56, label: 'Traffic router', sub: 'mirrors a sample', icon: 'split', tone: 'info' },
  { id: 'prod', x: 520, y: 60, w: 190, h: 56, label: 'Production model', sub: 'GPT-4.1', icon: 'server', tone: 'accent' },
  { id: 'shadow', x: 520, y: 220, w: 190, h: 56, label: 'Shadow model', sub: 'candidate', icon: 'git-compare', tone: 'violet' },
  { id: 'resp', x: 790, y: 60, w: 170, h: 56, label: 'Response → user', sub: 'only from prod', icon: 'message-square', tone: 'ok' },
  { id: 'logs', x: 790, y: 220, w: 170, h: 60, shape: 'cylinder', label: 'Evaluation logs', sub: 'both outputs', icon: 'database', tone: 'warn' },
];
const SH_EDGES = [
  { from: 'user', to: 'router' },
  { from: 'router', to: 'prod' },
  { from: 'prod', to: 'resp' },
  { from: 'router', to: 'shadow', dashed: true, label: 'async copy' },
  { from: 'shadow', to: 'logs' },
  { from: 'prod', to: 'logs', dashed: true, label: 'logged too' },
];
const SH_BY_ID = Object.fromEntries(SH_NODES.map((n) => [n.id, n]));

function edgePoint(n, toward) {
  const dx = toward.x - n.x;
  const dy = toward.y - n.y;
  const s = 1 / Math.max(Math.abs(dx) / (n.w / 2), Math.abs(dy) / (n.h / 2));
  return { x: n.x + dx * s, y: n.y + dy * s };
}
const segment = (a, b) => [edgePoint(SH_BY_ID[a], SH_BY_ID[b]), edgePoint(SH_BY_ID[b], SH_BY_ID[a])];
const LIVE_PATH = [segment('user', 'router'), segment('router', 'prod'), segment('prod', 'resp')];
const SHADOW_PATH = [segment('router', 'shadow'), segment('shadow', 'logs')];
const SEG_MS = 650;

function pointOn(path, p) {
  const k = Math.min(path.length - 1, Math.floor(p * path.length));
  const f = p * path.length - k;
  const [a, b] = path[k];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

const CANDIDATES = {
  cheaper: { label: 'Cheaper model', quality: 4.05, latency: 650, tokens: 410, cost: 1.2, halluc: 0.045, json: 0.97, tool: 0.93 },
  newer: { label: 'Newer model (GPT-5.x)', quality: 4.45, latency: 1100, tokens: 520, cost: 5.2, halluc: 0.02, json: 0.995, tool: 0.97 },
};
const PROD = { quality: 4.2, latency: 900, tokens: 420, cost: 4.0, halluc: 0.03, json: 0.99, tool: 0.95 };
const METRICS = [
  { key: 'quality', label: 'Answer quality (judge, 1–5)', fmt: (v) => v.toFixed(2), better: 'up' },
  { key: 'latency', label: 'Latency (mean)', fmt: (v) => `${fmtInt(v)} ms`, better: 'down' },
  { key: 'tokens', label: 'Tokens per answer', fmt: (v) => fmtInt(v), better: 'down' },
  { key: 'cost', label: 'Cost per 1K requests', fmt: (v) => fmtMoney(v), better: 'down' },
  { key: 'halluc', label: 'Hallucination rate', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'down' },
  { key: 'json', label: 'JSON validity', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'tool', label: 'Tool-call accuracy', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
];

function sampleMetrics(base, rnd) {
  const n = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  return {
    quality: Math.min(5, Math.max(1, base.quality + n() * 0.9)),
    latency: Math.max(150, base.latency * (1 + n() * 0.35)),
    tokens: Math.max(60, base.tokens * (1 + n() * 0.3)),
    cost: base.cost * (1 + n() * 0.3),
    halluc: rnd() < base.halluc ? 1 : 0,
    json: rnd() < base.json ? 1 : 0,
    tool: rnd() < base.tool ? 1 : 0,
  };
}
const emptyAgg = () => ({ n: 0, prod: Object.fromEntries(METRICS.map((m) => [m.key, 0])), cand: Object.fromEntries(METRICS.map((m) => [m.key, 0])) });
function accumulate(a, count, cand, rnd) {
  const next = { n: a.n + count, prod: { ...a.prod }, cand: { ...a.cand } };
  for (let i = 0; i < count; i += 1) {
    const p = sampleMetrics(PROD, rnd);
    const q = sampleMetrics(cand, rnd);
    METRICS.forEach((m) => { next.prod[m.key] += p[m.key]; next.cand[m.key] += q[m.key]; });
  }
  return next;
}
const WARM = 40;

function DotsLayer({ running, rate, sample, onLive, onShadow }) {
  const [dots, setDots] = useState([]);
  const st = useRef({ next: 0, id: 0, dots: [] });
  useAnimationFrame((_, now) => {
    const s = st.current;
    if (!s.next) s.next = now;
    while (now >= s.next) {
      const refund = Math.random() < 1 / 6;
      s.dots.push({ id: (s.id += 1), kind: 'live', t0: s.next, refund });
      if (Math.random() < sample) s.dots.push({ id: (s.id += 1), kind: 'shadow', t0: s.next + SEG_MS, refund });
      s.next += 1000 / rate;
    }
    s.dots = s.dots.filter((d) => {
      const total = (d.kind === 'live' ? LIVE_PATH.length : SHADOW_PATH.length) * SEG_MS;
      if (now - d.t0 < total) return true;
      if (d.kind === 'live') onLive(d); else onShadow(d);
      return false;
    });
    setDots(s.dots.map((d) => ({ ...d, p: Math.max(0, (now - d.t0) / ((d.kind === 'live' ? LIVE_PATH.length : SHADOW_PATH.length) * SEG_MS)) })));
  }, running);
  useEffect(() => { if (!running) st.current.next = 0; }, [running]);
  return html`<g aria-hidden="true">
    ${dots.filter((d) => d.p > 0).map((d) => {
      const pt = pointOn(d.kind === 'live' ? LIVE_PATH : SHADOW_PATH, Math.min(0.999, d.p));
      return html`<circle key=${d.id} cx=${pt.x} cy=${pt.y} r=${d.refund ? 6 : 5}
        style=${{ fill: d.refund ? 'var(--warn)' : d.kind === 'live' ? 'var(--phase)' : '#a78bfa', stroke: 'var(--surface)', strokeWidth: 1.5 }} />`;
    })}
  </g>`;
}

function ShadowScene() {
  const ref = useRef(null);
  const inView = useInView(ref);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [sample, setSample] = useState(0.25);
  const [cand, setCand] = useState('cheaper');
  const [noSideEffects, setNoSideEffects] = useState(true);
  const rnd = useMemo(() => mulberry32(7), []);
  const [stats, setStats] = useState({ served: WARM * 4, mirrored: WARM, dupes: 0 });
  const [agg, setAgg] = useState(() => accumulate(emptyAgg(), WARM, CANDIDATES.cheaper, rnd));
  const c = CANDIDATES[cand];
  const addSamples = (count, a) => accumulate(a, count, c, rnd);
  const onLive = () => setStats((s) => ({ ...s, served: s.served + 1 }));
  const onShadow = (d) => {
    setStats((s) => ({ ...s, mirrored: s.mirrored + 1, dupes: s.dupes + (d.refund && !noSideEffects ? 1 : 0) }));
    setAgg((a) => addSamples(1, a));
  };
  const fastForward = () => {
    const mirrored = Math.round(10000 * sample);
    setStats((s) => ({ served: s.served + 10000, mirrored: s.mirrored + mirrored, dupes: s.dupes + (noSideEffects ? 0 : Math.round(mirrored / 6)) }));
    setAgg((a) => addSamples(mirrored, a));
  };
  const reset = () => { setStats({ served: 0, mirrored: 0, dupes: 0 }); setAgg(emptyAgg()); };
  const pickCand = (v) => { setCand(v); setAgg(accumulate(emptyAgg(), WARM, CANDIDATES[v], rnd)); setStats({ served: WARM * 4, mirrored: WARM, dupes: 0 }); };
  const mean = (side, k) => (agg.n ? agg[side][k] / agg.n : null);
  const nodes = useMemo(() => SH_NODES.map((n) => (n.id === 'shadow' ? { ...n, sub: cand === 'cheaper' ? 'cheaper candidate' : 'GPT-5.x candidate' } : n)), [cand]);

  let verdict = null;
  if (agg.n >= 30) {
    const dq = mean('cand', 'quality') - mean('prod', 'quality');
    const dc = mean('cand', 'cost') / mean('prod', 'cost') - 1;
    verdict = dq < -0.05
      ? { tone: 'warn', title: `Quality ${dq.toFixed(2)}, cost ${dc < 0 ? '' : '+'}${Math.round(dc * 100)}%.`, text: 'Review the requests where the candidate scored low before migrating any traffic.' }
      : { tone: 'ok', title: `Quality ${dq >= 0 ? '+' : ''}${dq.toFixed(2)}, cost ${dc < 0 ? '' : '+'}${Math.round(dc * 100)}%.`, text: dc > 0 ? 'Better answers, higher bill — decide whether the gain is worth it.' : 'Comparable quality for less money — a candidate for gradual migration.' };
  }

  return html`<div class="v-stack" ref=${ref}>
    <div class="v-row" style=${{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div><p style=${SUBHEAD}>Candidate in the shadow</p>
        <${Segmented} label="Candidate model" size="sm" value=${cand} onChange=${pickCand} options=${Object.entries(CANDIDATES).map(([value, x]) => ({ value, label: x.label }))} /></div>
      <div class="v-row" style=${{ gap: '6px' }}>
        <button type="button" class="vbtn vbtn--icon" onClick=${() => setPlaying(!playing)} aria-label=${playing ? 'Pause traffic' : 'Play traffic'}><${Icon} name=${playing ? 'pause' : 'play'} size=${16} /></button>
        <${Button} icon="step-forward" size="sm" onClick=${fastForward}>Mirror 10,000 requests<//>
        <${Button} icon="rotate-ccw" size="sm" variant="ghost" onClick=${reset}>Reset<//>
      </div>
    </div>
    <${Diagram} nodes=${nodes} edges=${SH_EDGES} width=${900} height=${280} minWidth=${600} label="Shadow traffic architecture">
      <${DotsLayer} running=${playing && inView} rate=${1.6} sample=${sample} onLive=${onLive} onShadow=${onShadow} />
    <//>
    <div class="ctl-row">
      <${Slider} label="Sampling rate" min=${0} max=${1} step=${0.05} value=${sample} onChange=${setSample} format=${(v) => `${Math.round(v * 100)}%`} hint="share of requests copied to the shadow" />
      <${Toggle} label="Disable side effects in the shadow" hint="no real refunds, emails or writes from copies" checked=${noSideEffects} onChange=${setNoSideEffects} />
    </div>
    <${StatRow}>
      <${Stat} label="Served to users" value=${fmtInt(stats.served)} hint="always by production" />
      <${Stat} label="Mirrored copies" value=${fmtInt(stats.mirrored)} tone="violet" hint="shadow answers shown: 0" />
      <${Stat} label="Extra API spend" value=${fmtMoney((stats.mirrored * c.cost) / 1000)} tone="warn" hint=${`+${Math.round(((sample * c.cost) / PROD.cost) * 100)}% on top of production`} />
      <${Stat} label="Duplicate refunds" value=${fmtInt(stats.dupes)} tone=${stats.dupes ? 'bad' : 'ok'} hint=${noSideEffects ? 'side effects disabled' : 'copies executed real refunds!'} />
    <//>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="table" size=${14} /> What to compare · ${fmtInt(agg.n)} paired answers</p>
        <${ScrollX} label="Model comparison table"><table style=${TABLE}>
          <thead><tr><th style=${TH}>Metric</th><th style=${{ ...TH, textAlign: 'right' }}>Production</th><th style=${{ ...TH, textAlign: 'right' }}>Shadow</th></tr></thead>
          <tbody>${METRICS.map((m) => {
            const a = mean('prod', m.key);
            const b = mean('cand', m.key);
            const better = a != null && (m.better === 'up' ? b > a : b < a);
            return html`<tr key=${m.key}>
              <td style=${TD}>${m.label}</td>
              <td style=${{ ...TD, textAlign: 'right' }}>${a == null ? '—' : m.fmt(a)}</td>
              <td style=${{ ...TD, textAlign: 'right', fontWeight: 600, color: a == null ? 'inherit' : better ? 'var(--ok)' : 'var(--bad)' }}>${b == null ? '—' : m.fmt(b)}</td>
            </tr>`;
          })}</tbody>
        </table><//>
        <p class="v-note">Simulated, illustrative metrics — few samples are noisy; more copies converge.</p>
      </div>
      <div class="v-stack">
        <div aria-live="polite">${verdict
          ? html`<${Callout} icon=${verdict.tone === 'ok' ? 'check-circle' : 'alert-triangle'} tone=${verdict.tone} title=${verdict.title}>${verdict.text}<//>`
          : html`<${Callout} icon="info" tone="info" title="Collecting evidence.">Let traffic flow or mirror 10,000 requests to compare the two models on real production inputs.<//>`}</div>
        ${!noSideEffects && html`<${Callout} icon="alert-triangle" tone="bad" title="Side effects are live.">Mirrored refund requests (amber dots) run twice — once for real, once in the shadow. Disable payments, emails and writes in the shadow environment.<//>`}
        <p class="v-small" style=${{ margin: 0, color: 'var(--text-2)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px' }}>Dots:
          ${[['var(--phase)', 'live request'], ['#a78bfa', 'shadow copy'], ['var(--warn)', 'refund request (a side effect)']].map(([c, l]) => html`<span key=${l} style=${{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span aria-hidden="true" style=${{ width: '10px', height: '10px', borderRadius: '50%', background: c, flexShrink: 0 }}></span>${l}</span>`)}
        </p>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. drift monitoring */

const DRIFT_SETS = [
  { value: 'data', label: 'Data drift', title: 'Fraud model · transaction amount', bins: ['₹0–1,000', '₹1,000–10,000', 'Above ₹10,000'],
    base: [0.6, 0.3, 0.1], cur: [0.2, 0.4, 0.4], from: '2024 training data', to: '2026 traffic' },
  { value: 'prediction', label: 'Prediction drift', title: 'Risk classifier · predicted label', bins: ['Low risk', 'Medium risk', 'High risk'],
    base: [0.8, 0.15, 0.05], cur: [0.3, 0.3, 0.4], from: 'previous outputs', to: 'after deployment changes' },
  { value: 'llm', label: 'LLM input drift', title: 'Support chatbot · question topics (illustrative)', bins: ['Account', 'Billing', 'Basic product', 'New products', 'Other languages', 'Uploaded documents'],
    base: [0.36, 0.3, 0.24, 0.04, 0.03, 0.03], cur: [0.2, 0.17, 0.14, 0.22, 0.14, 0.13], from: 'launch', to: 'six months later' },
  { value: 'concept', label: 'Concept drift', title: 'Fraud model · inputs look the same', bins: ['₹0–1,000', '₹1,000–10,000', 'Above ₹10,000'],
    base: [0.6, 0.3, 0.1], cur: [0.6, 0.3, 0.1], from: 'training', to: 'today', concept: true },
];
const REMEDIATION = ['Investigate', 'Evaluate', 'Retrain or update', 'Validate', 'Deploy'];
const EPS = 1e-4;
const psiTerms = (E, A) => E.map((e, i) => {
  const a = Math.max(EPS, A[i]);
  const ee = Math.max(EPS, e);
  return (a - ee) * Math.log(a / ee);
});

function DriftScene() {
  const [setId, setSetId] = useState('data');
  const [shift, setShift] = useState(1);
  const [rebased, setRebased] = useState(null);
  const [remStep, setRemStep] = useState(-1);
  const ds = DRIFT_SETS.find((d) => d.value === setId);
  const current = ds.base.map((b, i) => b + (ds.cur[i] - b) * shift);
  const baseline = rebased || ds.base;
  const terms = psiTerms(baseline, current);
  const psi = terms.reduce((a, b) => a + b, 0);
  const level = psi < 0.1 ? 'ok' : psi < 0.25 ? 'warn' : 'bad';
  const accuracy = ds.concept ? (rebased ? 0.95 : 0.95 - 0.17 * shift) : null;
  const conceptAlarm = ds.concept && !rebased && shift > 0.25;

  useEffect(() => {
    if (remStep < 0 || remStep >= REMEDIATION.length) return undefined;
    const t = setTimeout(() => {
      if (remStep === REMEDIATION.length - 1) { setRebased(current); setRemStep(REMEDIATION.length); } else setRemStep(remStep + 1);
    }, 420);
    return () => clearTimeout(t);
  }, [remStep]);

  const pick = (v) => { setSetId(v); setRebased(null); setRemStep(-1); setShift(1); };
  const remediate = () => {
    if (prefersReducedMotion()) { setRebased(current); setRemStep(REMEDIATION.length); } else setRemStep(0);
  };
  const changeShift = (v) => { setShift(v); setRebased(null); setRemStep(-1); };
  const status = ds.concept
    ? conceptAlarm ? { tone: 'bad', icon: 'alert-triangle', title: 'Inputs look stable — the model is not.', text: `PSI stays at ${psi.toFixed(3)}, yet accuracy fell to ${(accuracy * 100).toFixed(0)}%. Fraud patterns changed; only labels, quality metrics or user feedback reveal concept drift.` }
      : rebased ? { tone: 'ok', icon: 'check-circle', title: 'Retrained and validated.', text: 'The model learned the new fraud patterns from recent labelled data; accuracy is back (illustrative).' }
        : { tone: 'ok', icon: 'check-circle', title: 'Nothing visible yet.', text: 'Input distributions match the baseline. Keep tracking outcome-based metrics too.' }
    : level === 'ok' ? { tone: 'ok', icon: 'check-circle', title: 'Normal — continue monitoring.', text: rebased ? 'The validated, retrained model now uses recent data as its reference.' : 'Production looks like the baseline.' }
      : level === 'warn' ? { tone: 'warn', icon: 'search', title: 'Worth investigating.', text: 'A moderate shift. Check whether quality metrics moved too before acting.' }
        : { tone: 'bad', icon: 'bell', title: 'Drift detected — alert and investigate.', text: `The distribution moved from ${ds.from} to ${ds.to}. A shift is a signal, not proof the model is wrong.` };

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <${Segmented} label="Drift type" size="sm" value=${setId} onChange=${pick} options=${DRIFT_SETS.map((d) => ({ value: d.value, label: d.label }))} />
      <div style=${{ minWidth: '240px', flex: '0 1 320px' }}>
        <${Slider} label="Shift since baseline" min=${0} max=${1} step=${0.05} value=${shift} onChange=${changeShift} format=${(v) => `${Math.round(v * 100)}%`}
          hint=${`0% = ${ds.from} · 100% = ${ds.to}`} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> ${ds.title}</p>
        <div style=${{ display: 'grid', gap: '10px' }}>
          ${ds.bins.map((bin, i) => html`<div key=${bin} style=${{ display: 'grid', gridTemplateColumns: 'minmax(92px, 130px) minmax(0, 1fr) 70px', gap: '4px 10px', alignItems: 'center' }}>
            <span style=${{ fontSize: '13px', gridRow: 'span 2' }}>${bin}</span>
            <span style=${{ height: '9px', borderRadius: '5px', background: 'var(--surface-3)', overflow: 'hidden' }}>
              <span style=${{ display: 'block', height: '100%', width: `${baseline[i] * 100}%`, background: 'var(--muted)', transition: 'width .3s' }}></span></span>
            <span class="v-mono" style=${{ fontSize: '12px', color: 'var(--muted)', textAlign: 'right' }}>E ${(baseline[i] * 100).toFixed(0)}%</span>
            <span style=${{ height: '9px', borderRadius: '5px', background: 'var(--surface-3)', overflow: 'hidden' }}>
              <span style=${{ display: 'block', height: '100%', width: `${current[i] * 100}%`, background: 'var(--phase)', transition: 'width .3s' }}></span></span>
            <span class="v-mono" style=${{ fontSize: '12px', textAlign: 'right' }}>A ${(current[i] * 100).toFixed(0)}%</span>
          </div>`)}
        </div>
        <div style=${{ marginTop: '10px' }}><${Legend} items=${[{ label: `E · expected baseline (${rebased ? 'new reference' : ds.from})`, color: 'var(--muted)' }, { label: `A · actual production (${ds.to})`, color: 'var(--phase)' }]} /></div>
        <div class="v-formula" style=${{ marginTop: '10px', whiteSpace: 'normal' }}>PSI = Σ (Aᵢ − Eᵢ) · ln(Aᵢ / Eᵢ) = ${terms.map((t) => t.toFixed(3)).join(' + ')} = <strong>${psi.toFixed(3)}</strong></div>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Population Stability Index" value=${psi.toFixed(3)} tone=${ds.concept ? 'ok' : level} hint="0.1 / 0.25 are common guidelines — calibrate" />
          ${ds.concept && html`<${Stat} label="Model accuracy (needs labels)" value=${`${(accuracy * 100).toFixed(0)}%`} tone=${conceptAlarm ? 'bad' : 'ok'} hint="illustrative" />`}
        <//>
        <div>
          <div style=${{ position: 'relative', height: '12px', borderRadius: '6px', overflow: 'hidden', display: 'flex' }} aria-hidden="true">
            <span style=${{ width: '20%', background: 'color-mix(in srgb, var(--ok) 55%, transparent)' }}></span>
            <span style=${{ width: '30%', background: 'color-mix(in srgb, var(--warn) 55%, transparent)' }}></span>
            <span style=${{ width: '50%', background: 'color-mix(in srgb, var(--bad) 55%, transparent)' }}></span>
            <span style=${{ position: 'absolute', top: 0, bottom: 0, width: '3px', background: 'var(--text)', left: `calc(${Math.min(1, psi / 0.5) * 100}% - 1.5px)`, transition: 'left .3s' }}></span>
          </div>
          <div class="v-row" style=${{ justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--muted)', marginTop: '3px' }}><span>0</span><span>0.1</span><span>0.25</span><span>0.5+</span></div>
        </div>
        <div aria-live="polite"><${Callout} icon=${status.icon} tone=${status.tone} title=${status.title}>${status.text}<//></div>
        <div class="v-panel">
          <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '8px' }}>
            <span class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="wrench" size=${14} /> Remediation</span>
            <${Button} icon="play" size="sm" onClick=${remediate} disabled=${(level === 'ok' && !conceptAlarm) || (remStep >= 0 && remStep < REMEDIATION.length)}>Run it<//>
          </div>
          <div class="v-row" style=${{ gap: '6px' }}>
            ${REMEDIATION.map((r, i) => html`<span key=${r} class=${cx('v-chip', remStep === i && 'is-on')}
              style=${{ '--tone': 'var(--phase)', fontSize: '12.5px', color: remStep >= i ? 'var(--text)' : 'var(--muted)', borderStyle: remStep >= i ? 'solid' : 'dashed' }}>
              <span style=${{ color: remStep > i ? 'var(--ok)' : 'var(--muted)', display: 'inline-flex' }}><${Icon} name=${remStep > i ? 'check' : 'circle'} size=${12} /></span>${r}</span>`)}
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. latency SLOs */

const KNOTS = [[0, 0.3], [0.5, 1.0], [0.9, 2.0], [0.95, 3.0], [0.99, 8.0], [1, 15]];
function quantileFn(u) {
  for (let i = 1; i < KNOTS.length; i += 1) {
    const [u1, v1] = KNOTS[i];
    const [u0, v0] = KNOTS[i - 1];
    if (u <= u1) return v0 * (v1 / v0) ** ((u - u0) / (u1 - u0));
  }
  return KNOTS[KNOTS.length - 1][1];
}
const BASE_LAT = Array.from({ length: 1000 }, (_, i) => quantileFn((i + 1) / 1000));
const SLOW_RANK = (() => {
  const r = mulberry32(42);
  return BASE_LAT.map(() => r());
})();
const PCTS = [{ p: 50, tone: 'ok' }, { p: 90, tone: 'info' }, { p: 95, tone: 'warn' }, { p: 99, tone: 'bad' }];
const pctOf = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
const STAGES_MS = [
  { key: 'gw', label: 'API gateway', ms: 50 },
  { key: 'emb', label: 'Embedding generation', ms: 100 },
  { key: 'vec', label: 'Vector retrieval', ms: 150 },
  { key: 'llm', label: 'LLM processing', ms: 700 },
];
const BIN = 0.25;
const MAX_S = 10;

function Histogram({ lat, threshold, pcts }) {
  const W = 720;
  const H = 210;
  const L = 34;
  const B = 28;
  const n = MAX_S / BIN + 1;
  const counts = new Array(n).fill(0);
  lat.forEach((v) => { counts[Math.min(n - 1, Math.floor(v / BIN))] += 1; });
  const max = Math.max(...counts);
  const bw = (W - L - 10) / n;
  const x = (s) => L + (Math.min(s, MAX_S + BIN) / BIN) * bw;
  const y = (c) => H - B - (c / max) * (H - B - 34);
  return html`<${ScrollX} label="Latency histogram">
    <svg viewBox=${`0 0 ${W} ${H}`} style=${{ width: '100%', minWidth: '520px', display: 'block' }} role="img" aria-label="Latency histogram of 1,000 requests">
      ${counts.map((c, i) => html`<rect key=${i} x=${L + i * bw + 1} y=${y(c)} width=${Math.max(1, bw - 2)} height=${H - B - y(c)} rx="2"
        style=${{ fill: i * BIN >= threshold ? 'var(--bad)' : 'var(--phase)', opacity: i * BIN >= threshold ? 0.75 : 0.85 }} />`)}
      <line x1=${L} x2=${W - 8} y1=${H - B} y2=${H - B} style=${{ stroke: 'var(--border-strong)' }} />
      ${[0, 2, 4, 6, 8, 10].map((s) => html`<text key=${s} x=${x(s) + (s === 10 ? bw / 2 : 0)} y=${H - B + 16} text-anchor="middle" style=${{ fill: 'var(--muted)', font: '500 11px var(--font-sans)' }}>${s === 10 ? '10s+' : `${s}s`}</text>`)}
      <text x=${L - 6} y=${y(max) + 4} text-anchor="end" style=${{ fill: 'var(--muted)', font: '500 11px var(--font-sans)' }}>${max}</text>
      <line x1=${x(threshold)} x2=${x(threshold)} y1="14" y2=${H - B} style=${{ stroke: 'var(--warn)', strokeWidth: 2, strokeDasharray: '5 4' }} />
      <text x=${x(threshold) + 5} y="14" style=${{ fill: 'var(--warn)', font: '700 11px var(--font-sans)' }}>SLO ${threshold.toFixed(1)}s</text>
      ${pcts.map((q, i) => html`<g key=${q.p}>
        <line x1=${x(q.v)} x2=${x(q.v)} y1=${30 + i * 13} y2=${H - B} style=${{ stroke: tone(q.tone), strokeWidth: 1.5, opacity: 0.9 }} />
        <text x=${x(q.v) + 4} y=${38 + i * 13} style=${{ fill: tone(q.tone), font: '700 11px var(--font-sans)' }}>P${q.p}</text>
      </g>`)}
    </svg>
  <//>`;
}

function LatencyScene() {
  const [target, setTarget] = useState(95);
  const [threshold, setThreshold] = useState(3);
  const [slowShare, setSlowShare] = useState(0);
  const [extraMs, setExtraMs] = useState(0);
  const [tab, setTab] = useState('budget');
  const lat = useMemo(() => BASE_LAT.map((v, i) => v + extraMs / 1000 + (SLOW_RANK[i] < slowShare ? 4 : 0)), [slowShare, extraMs]);
  const sorted = useMemo(() => [...lat].sort((a, b) => a - b), [lat]);
  const pcts = PCTS.map((q) => ({ ...q, v: pctOf(sorted, q.p) }));
  const mean = lat.reduce((a, b) => a + b, 0) / lat.length;
  const within = lat.filter((v) => v <= threshold).length / lat.length;
  const measured = pctOf(sorted, target);
  const met = measured <= threshold + 1e-9;

  return html`<div class="v-stack">
    <div class="ctl-row">
      <div><p style=${SUBHEAD}>Latency SLO</p>
        <${Segmented} label="SLO percentile" size="sm" value=${target} onChange=${setTarget} options=${[50, 90, 95, 99].map((p) => ({ value: p, label: `P${p}` }))} /></div>
      <${Slider} label="Threshold" min=${0.5} max=${10} step=${0.5} value=${threshold} onChange=${setThreshold} format=${(v) => `${v.toFixed(1)} s`} hint=${`P${target} must be at or below this`} />
      <${Slider} label="Slow-provider share" min=${0} max=${0.2} step=${0.01} value=${slowShare} onChange=${setSlowShare} format=${(v) => `${Math.round(v * 100)}%`} hint="these requests take +4 s" />
      <${Slider} label="Retrieval slowdown" min=${0} max=${1000} step=${50} value=${extraMs} onChange=${setExtraMs} format=${(v) => `+${v} ms`} hint="added to every request" />
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> 1,000 requests · the guide’s P50 1 s / P90 2 s / P95 3 s / P99 8 s</p>
        <${Histogram} lat=${lat} threshold=${threshold} pcts=${pcts} />
        <${StatRow}>
          ${pcts.filter((q) => q.p !== 90).map((q) => html`<${Stat} key=${q.p} label=${`P${q.p}`} value=${`${q.v.toFixed(1)} s`} tone=${q.tone} />`)}
          <${Stat} label="Average" value=${`${mean.toFixed(1)} s`} hint="hides the slow tail" />
        <//>
      </div>
      <div class="v-stack">
        <div aria-live="polite"><${Callout} icon=${met ? 'check-circle' : 'alert-triangle'} tone=${met ? 'ok' : 'bad'}
          title=${met ? `SLO met: P${target} = ${measured.toFixed(1)} s.` : `SLO violated: P${target} = ${measured.toFixed(1)} s.`}>
          ${(within * 100).toFixed(1)}% of requests finish within ${threshold.toFixed(1)} s; the objective needs ${target}%.
        <//></div>
        <${Segmented} label="Detail" size="sm" value=${tab} onChange=${setTab} options=${[{ value: 'budget', label: 'Error budget' }, { value: 'breakdown', label: 'Latency breakdown' }]} />
        ${tab === 'budget' ? html`<${ErrorBudget} />` : html`<${Breakdown} />`}
      </div>
    </div>
  </div>`;
}

function ErrorBudget() {
  const [slo, setSlo] = useState(0.999);
  const [down, setDown] = useState(12);
  const budget = 30 * 24 * 60 * (1 - slo);
  const used = down / budget;
  const level = used < 0.5 ? 'ok' : used <= 1 ? 'warn' : 'bad';
  return html`<div class="v-panel v-stack">
    <div><p style=${SUBHEAD}>Availability SLO · 30-day window</p>
      <${Segmented} label="Availability SLO" size="sm" value=${slo} onChange=${setSlo} options=${[0.99, 0.995, 0.999, 0.9995, 0.9999].map((v) => ({ value: v, label: `${fmtNum(v * 100, 2)}%` }))} /></div>
    <div class="v-formula" style=${WRAP}>30 × 24 × 60 × ${fmtNum(1 - slo, 4)} = <strong>${fmtNum(budget, 1)} minutes</strong></div>
    <${Slider} label="Downtime so far this window" min=${0} max=${120} value=${down} onChange=${setDown} format=${(v) => `${v} min`} />
    <div style=${{ height: '12px', borderRadius: '6px', background: 'var(--surface-3)', overflow: 'hidden' }} aria-hidden="true">
      <div style=${{ height: '100%', width: `${Math.min(1, used) * 100}%`, background: tone(level), transition: 'width .3s' }}></div>
    </div>
    <p class="v-small" style=${{ margin: 0, color: 'var(--text-2)' }} aria-live="polite">
      <strong style=${{ color: tone(level) }}>${Math.round(used * 100)}% of the budget used</strong>${` · ${used < 0.5 ? 'healthy — ship as usual.' : used <= 1 ? 'burning fast — slow down risky deployments.' : 'exhausted — pause risky deployments and prioritize reliability work.'}`}
    </p>
  </div>`;
}

function Breakdown() {
  const [stage, setStage] = useState('vec');
  const [cut, setCut] = useState(0.67);
  const after = STAGES_MS.map((s) => ({ ...s, now: s.key === stage ? Math.round(s.ms * (1 - cut)) : s.ms }));
  const total = after.reduce((a, s) => a + s.now, 0);
  const saved = 1000 - total;
  return html`<div class="v-panel v-stack">
    <p style=${{ ...SUBHEAD, margin: 0 }}>RAG request · 1,000 ms total</p>
    <${Bars} labelWidth="150px" max=${700} items=${after.map((s, i) => ({ key: s.key, label: s.label, value: s.now, valueLabel: `${s.now} ms`, color: PALETTE[i], highlight: s.key === stage }))} />
    <div class="ctl-row">
      <div><p style=${SUBHEAD}>Optimize</p>
        <${Segmented} label="Stage to optimize" size="sm" value=${stage} onChange=${setStage} options=${STAGES_MS.map((s) => ({ value: s.key, label: s.label.split(' ')[0] }))} /></div>
      <${Slider} label="Make it faster by" min=${0} max=${0.8} step=${0.01} value=${cut} onChange=${setCut} format=${(v) => `${Math.round(v * 100)}%`} />
    </div>
    <p class="v-small" style=${{ margin: 0, color: 'var(--text-2)' }} aria-live="polite">Total <strong>${total} ms</strong> — saves ${saved} ms (${Math.round(saved / 10)}%). Speeding up the 700 ms LLM step moves the needle most.</p>
  </div>`;
}

/* ------------------------------------------------ 5. multi-region + fallback providers */

const STRATEGIES = {
  aa: { label: 'Active-active', split: [60, 40], rto: 0.5, rtoLabel: '≈30 s', note: 'Both regions serve traffic; Singapore absorbs Mumbai’s share if it has spare capacity.' },
  ap: { label: 'Active-passive', split: [100, 0], rto: 5, rtoLabel: '≈5 min', note: 'Singapore waits on standby; redirecting traffic takes time and must be tested.' },
  pl: { label: 'Pilot light', split: [100, 0], rto: 45, rtoLabel: '≈45 min', note: 'Only data replication runs in Singapore; app and inference capacity must be provisioned first.' },
};
const FAILURES = [
  { value: 'ok', label: 'OK' },
  { value: '429', label: '429', fallback: 'yes', why: 'Capacity or quota issue.' },
  { value: '500', label: '500', fallback: 'yes', why: 'Provider-side error.' },
  { value: '503', label: '503', fallback: 'yes', why: 'Temporary service failure.' },
  { value: 'timeout', label: 'Timeout', fallback: 'yes', why: 'The provider may be unavailable.' },
  { value: '401', label: '401', fallback: 'no', why: 'Invalid API key — a configuration issue; fix it and alert on-call.' },
  { value: '400', label: '400', fallback: 'no', why: 'Invalid request — switching providers won’t fix it.' },
  { value: 'refusal', label: 'Refusal', fallback: 'no', why: 'Content policy refusal — another provider must not be used to bypass safety.' },
  { value: 'malformed', label: 'Malformed', fallback: 'sometimes', why: 'Retry once, then use a compatible alternative — and validate its output.' },
];
const FAIL_TEXT = { 429: 'HTTP 429', 500: 'HTTP 500', 503: 'HTTP 503', timeout: 'timeout', 401: 'HTTP 401', 400: 'HTTP 400', refusal: 'refused', malformed: 'bad JSON' };

function routeRegions(strategy, mDown, sDown, capacity) {
  const st = STRATEGIES[strategy];
  if (!mDown && !sDown) return { serving: st.split[1] ? ['regA', 'regB'] : ['regA'], served: 1, split: st.split, rto: null };
  if (mDown && sDown) return { serving: [], served: 0, split: [0, 0], rto: null, total: true };
  if (sDown) return { serving: ['regA'], served: 1, split: [100, 0], rto: strategy === 'aa' ? 0.5 : 0, drLost: strategy !== 'aa' };
  const recovering = strategy === 'pl';
  return { serving: recovering ? [] : ['regB'], served: recovering ? 0 : Math.min(1, capacity), split: [0, 100], rto: st.rto, recovering };
}

function FailoverScene() {
  const [strategy, setStrategy] = useState('aa');
  const [mDown, setMDown] = useState(true);
  const [sDown, setSDown] = useState(false);
  const [capacity, setCapacity] = useState(0.8);
  const [failure, setFailure] = useState('timeout');
  const [anthDown, setAnthDown] = useState(false);
  const [idem, setIdem] = useState(true);
  const [breaker, setBreaker] = useState({ state: 'closed', fails: 0, cool: 0, log: [], n: 0 });
  const r = routeRegions(strategy, mDown, sDown, capacity);
  const f = FAILURES.find((x) => x.value === failure);
  const fallbackTo = anthDown ? 'gemini' : 'anthropic';
  const provider = failure === 'ok' ? 'openai' : f.fallback === 'no' ? null : fallbackTo;
  const st = STRATEGIES[strategy];

  const regionSub = (down, share, isA) => {
    if (down) return 'OUTAGE';
    if (r.recovering && !isA) return 'provisioning…';
    if (!share && strategy !== 'aa') return strategy === 'ap' ? 'warm standby' : 'data replica only';
    return `${share}% of traffic`;
  };
  const nodes = [
    { id: 'users', x: 80, y: 150, w: 130, h: 56, label: 'Users', sub: 'India & SE Asia', icon: 'users', tone: 'muted' },
    { id: 'glb', x: 260, y: 150, w: 170, h: 56, label: 'Global LB', sub: 'health checks', icon: 'globe', tone: 'info' },
    { id: 'regA', x: 470, y: 80, w: 170, h: 56, label: 'Mumbai', sub: regionSub(mDown, r.split[0], true), icon: 'map-pin', tone: mDown ? 'bad' : 'accent', ghost: mDown },
    { id: 'regB', x: 470, y: 220, w: 170, h: 56, label: 'Singapore', sub: regionSub(sDown, r.split[1], false), icon: 'map-pin', tone: sDown ? 'bad' : r.recovering ? 'warn' : 'accent', ghost: sDown },
    { id: 'gw', x: 660, y: 150, w: 140, h: 56, label: 'LLM gateway', sub: `circuit: ${breaker.state}`, icon: 'route', tone: breaker.state === 'closed' ? 'warn' : 'bad' },
    { id: 'openai', x: 830, y: 70, w: 120, h: 50, label: 'OpenAI', sub: failure === 'ok' ? 'primary · OK' : FAIL_TEXT[failure], tone: failure === 'ok' ? 'ok' : 'bad' },
    { id: 'anthropic', x: 830, y: 150, w: 120, h: 50, label: 'Anthropic', sub: anthDown ? 'down' : 'secondary', tone: anthDown ? 'bad' : 'ok', ghost: anthDown },
    { id: 'gemini', x: 830, y: 230, w: 120, h: 50, label: 'Gemini', sub: 'tertiary', tone: 'ok' },
  ];
  const edges = [
    { from: 'users', to: 'glb' }, { from: 'glb', to: 'regA' }, { from: 'glb', to: 'regB' }, { from: 'regA', to: 'gw' }, { from: 'regB', to: 'gw' },
    { from: 'gw', to: 'openai' }, { from: 'gw', to: 'anthropic', dashed: true }, { from: 'gw', to: 'gemini', dashed: true },
  ];
  const regionsUp = r.serving;
  const active = regionsUp.length ? ['users', 'glb', ...regionsUp, 'gw', ...(provider ? [provider] : [])] : ['users', 'glb'];
  const activeEdges = regionsUp.length
    ? ['users>glb', ...regionsUp.map((x) => `glb>${x}`), ...regionsUp.map((x) => `${x}>gw`), ...(provider ? [`gw>${provider}`] : [])]
    : ['users>glb'];

  const sendBurst = () => {
    let b = { ...breaker, log: [...breaker.log] };
    for (let k = 0; k < 4; k += 1) {
      b.n += 1;
      const failing = failure !== 'ok';
      let line;
      if (b.state === 'open' && b.cool > 0) {
        b.cool -= 1;
        line = `#${b.n} circuit open → skip OpenAI → ${fallbackTo === 'gemini' ? 'Gemini' : 'Anthropic'}`;
        if (b.cool === 0) b.state = 'half-open';
      } else if (!failing) {
        line = `#${b.n} ${b.state === 'half-open' ? 'probe ' : ''}OpenAI OK${b.state === 'half-open' ? ' → circuit closed' : ''}`;
        b = { ...b, state: 'closed', fails: 0 };
      } else if (f.fallback === 'no') {
        line = `#${b.n} OpenAI ${FAIL_TEXT[failure]} → error returned (no fallback, breaker unchanged)`;
      } else {
        const fails = b.fails + 1;
        const opens = b.state === 'half-open' || fails >= 3;
        line = `#${b.n} OpenAI ${FAIL_TEXT[failure]} → ${fallbackTo === 'gemini' ? 'Gemini' : 'Anthropic'}${opens ? ' · circuit OPENS' : ''}`;
        b = { ...b, fails, state: opens ? 'open' : b.state, cool: opens ? 3 : b.cool };
      }
      b.log.unshift(line);
    }
    b.log = b.log.slice(0, 6);
    setBreaker(b);
  };

  const regionMsg = r.total
    ? { tone: 'bad', icon: 'x-circle', title: 'Total outage.', text: 'Both regions are down — nothing can serve traffic.' }
    : !mDown && !sDown
      ? { tone: 'ok', icon: 'check-circle', title: 'Both regions healthy.', text: st.note }
      : sDown
        ? r.drLost
          ? { tone: 'warn', icon: 'alert-triangle', title: 'Users unaffected — but no recovery site.', text: 'Singapore was the standby. Restore it before Mumbai has a problem.' }
          : { tone: 'ok', icon: 'check-circle', title: 'Mumbai absorbs Singapore’s 40% in ≈30 s.', text: 'Health checks pull the failed region out of rotation.' }
      : r.recovering
        ? { tone: 'bad', icon: 'clock', title: `Recovering in ${st.rtoLabel}.`, text: 'Pilot light keeps standby costs low, but users see errors until Singapore is provisioned — this misses a 5-minute RTO.' }
        : r.served < 1
          ? { tone: 'warn', icon: 'alert-triangle', title: `Failed over in ${st.rtoLabel} — but only ${Math.round(r.served * 100)}% served.`, text: 'Singapore lacks the spare capacity for all traffic; the rest is queued or shed and latency SLOs suffer.' }
          : { tone: 'ok', icon: 'check-circle', title: `Failed over in ${st.rtoLabel}.`, text: `Singapore carries all traffic${st.rto <= 5 ? ' — within a 5-minute RTO' : ''}.` };
  const provMsg = failure === 'ok'
    ? { tone: 'ok', icon: 'check-circle', title: 'Primary healthy.', text: 'Requests go to OpenAI; fallbacks stay idle but must stay tested.' }
    : f.fallback === 'no'
      ? { tone: 'bad', icon: 'ban', title: 'No fallback.', text: f.why }
      : { tone: f.fallback === 'yes' ? 'ok' : 'warn', icon: 'shuffle', title: `${f.fallback === 'yes' ? 'Usually' : 'Sometimes'} fall back → ${fallbackTo === 'gemini' ? 'Gemini' : 'Anthropic'}.`, text: `${f.why} Retries use bounded exponential backoff (1 s, 2 s, 4 s + jitter) within the user’s latency budget.` };

  return html`<div class="v-stack">
    <${Diagram} nodes=${nodes} edges=${edges} width=${900} height=${300} minWidth=${600} active=${active} activeEdges=${activeEdges} label="Multi-region deployment with provider fallback" />
    <div class="v-grid" style=${{ '--cols': 2, alignItems: 'start' }}>
      <div class="v-panel v-stack">
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="globe" size=${14} /> Multi-region failover</p>
        <${Segmented} label="Deployment strategy" size="sm" value=${strategy} onChange=${setStrategy} options=${Object.entries(STRATEGIES).map(([value, s]) => ({ value, label: s.label }))} />
        <div class="v-row" style=${{ gap: '8px 18px' }}>
          <${Toggle} label="Mumbai outage" checked=${mDown} onChange=${setMDown} />
          <${Toggle} label="Singapore outage" checked=${sDown} onChange=${setSDown} />
        </div>
        <${Slider} label="Singapore spare capacity" min=${0.4} max=${1.5} step=${0.05} value=${capacity} onChange=${setCapacity} format=${(v) => `${Math.round(v * 100)}% of total traffic`} />
        <div aria-live="polite"><${Callout} icon=${regionMsg.icon} tone=${regionMsg.tone} title=${regionMsg.title}>${regionMsg.text}<//></div>
        <${StatRow}>
          <${Stat} label="Traffic served" value=${`${Math.round(r.served * 100)}%`} tone=${r.served >= 1 ? 'ok' : r.served > 0 ? 'warn' : 'bad'} />
          <${Stat} label="Failover time" value=${st.rtoLabel} hint="target RTO: 5 min" tone=${st.rto <= 5 ? 'ok' : 'bad'} />
          <${Stat} label="Data loss window" value="≈1 min" hint="RPO = replication lag" />
        <//>
        <p class="v-small" style=${{ margin: 0, color: 'var(--text-2)' }}>Before failing over, check the model is deployed in Singapore, the vector index and conversation state are replicated, and data-residency rules allow the move.</p>
      </div>
      <div class="v-panel v-stack">
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="shuffle" size=${14} /> Provider fallback</p>
        <div><p style=${SUBHEAD}>OpenAI returns</p>
          <${Segmented} label="OpenAI response" size="sm" value=${failure} onChange=${setFailure} options=${FAILURES.map((x) => ({ value: x.value, label: x.label }))} /></div>
        <${Toggle} label="Anthropic also unavailable" hint="fall through to the tertiary provider" checked=${anthDown} onChange=${setAnthDown} />
        <div aria-live="polite"><${Callout} icon=${provMsg.icon} tone=${provMsg.tone} title=${provMsg.title}>${provMsg.text}<//></div>
        <div>
          <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '6px' }}>
            <span style=${{ ...SUBHEAD, margin: 0 }}>Circuit breaker · ${breaker.state}</span>
            <div class="v-row" style=${{ gap: '6px' }}>
              <${Button} icon="send" size="sm" onClick=${sendBurst}>Send 4 requests<//>
              <${Button} icon="rotate-ccw" size="sm" variant="ghost" onClick=${() => setBreaker({ state: 'closed', fails: 0, cool: 0, log: [], n: 0 })}>Reset<//>
            </div>
          </div>
          <pre class="v-code" style=${{ ...CODE, margin: 0, minHeight: '64px' }} aria-live="polite">${breaker.log.length ? breaker.log.join('\n') : 'Closed: requests flow normally. Three straight failures open the circuit; after a cool-down it goes half-open and probes OpenAI again.'}</pre>
        </div>
        ${failure !== 'ok' && f.fallback !== 'no' && html`<div class="v-row" style=${{ justifyContent: 'space-between' }}>
          <${Toggle} label="Idempotency keys on tool calls" checked=${idem} onChange=${setIdem} />
          <span class="v-small" style=${{ color: idem ? 'var(--ok)' : 'var(--bad)', fontWeight: 600 }}>${idem ? 'Fallback reuses the key → payment runs once' : 'Fallback re-sends the tool call → paid twice!'}</span>
        </div>`}
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 6. cost dashboards */

const MONTHS = [['Jul', 1200], ['Aug', 1450], ['Sep', 1550], ['Oct', 1850], ['Nov', 2100], ['Dec', 2450]];
const PROVIDERS = [['OpenAI', 1200], ['Anthropic', 750], ['Google', 350], ['Other', 150]];
const BUDGET = 3000;
const REQUESTS = 250000;
const OPTIMIZATIONS = [
  { id: 'routing', label: 'Model routing', hint: 'cheaper model for simple tasks', save: 0.2 },
  { id: 'semantic', label: 'Semantic caching', hint: 'repeated identical requests', save: 0.1 },
  { id: 'prompt', label: 'Prompt caching', hint: 'high prompt-token use', save: 0.08 },
  { id: 'iterations', label: 'Fewer agent iterations', hint: 'too many LLM calls', save: 0.07 },
  { id: 'outputs', label: 'Output token limits', hint: 'excessive output tokens', save: 0.05 },
];
const WORKFLOW = [['Planner LLM', 0.02], ['Search tool', 0.01], ['Reasoning LLM', 0.05], ['Reranking model', 0.01], ['Final answer LLM', 0.03]];

function TrendChart({ factor }) {
  const W = 560;
  const H = 210;
  const L = 46;
  const n = MONTHS.length;
  const xs = MONTHS.map((_, i) => i);
  const ys = MONTHS.map((m) => m[1]);
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const fc = [6, 7, 8].map((x) => (my + slope * (x - mx)) * factor);
  const labels = [...MONTHS.map((m) => m[0]), 'Jan', 'Feb', 'Mar'];
  const X = (i) => L + (i * (W - L - 16)) / 8;
  const Y = (v) => H - 26 - (v / 3600) * (H - 44);
  const over = fc.findIndex((v) => v > BUDGET);
  return html`<div>
    <${ScrollX} label="Monthly cost trend chart"><svg viewBox=${`0 0 ${W} ${H}`} style=${{ width: '100%', minWidth: '440px', display: 'block' }} role="img" aria-label="Monthly AI spend with linear forecast and budget line">
      ${[0, 1000, 2000, 3000].map((v) => html`<g key=${v}>
        <line x1=${L} x2=${W - 10} y1=${Y(v)} y2=${Y(v)} style=${{ stroke: 'var(--border)' }} />
        <text x=${L - 6} y=${Y(v) + 4} text-anchor="end" style=${{ fill: 'var(--muted)', font: '500 11px var(--font-sans)' }}>$${v / 1000}K</text>
      </g>`)}
      <line x1=${L} x2=${W - 10} y1=${Y(BUDGET)} y2=${Y(BUDGET)} style=${{ stroke: 'var(--bad)', strokeWidth: 1.5, strokeDasharray: '6 4' }} />
      <text x=${L + 6} y=${Y(BUDGET) - 6} style=${{ fill: 'var(--bad)', font: '700 11px var(--font-sans)' }}>budget $3,000</text>
      <polyline points=${MONTHS.map((m, i) => `${X(i)},${Y(m[1])}`).join(' ')} style=${{ fill: 'none', stroke: 'var(--phase)', strokeWidth: 2.5 }} />
      <polyline points=${[[5, ys[5]], ...fc.map((v, i) => [6 + i, v])].map(([i, v]) => `${X(i)},${Y(v)}`).join(' ')}
        style=${{ fill: 'none', stroke: 'var(--phase)', strokeWidth: 2, strokeDasharray: '5 5', opacity: 0.75 }} />
      ${MONTHS.map((m, i) => html`<circle key=${m[0]} cx=${X(i)} cy=${Y(m[1])} r="3.5" style=${{ fill: 'var(--phase)' }} />`)}
      ${fc.map((v, i) => html`<circle key=${`f${i}`} cx=${X(6 + i)} cy=${Y(v)} r="3.5" style=${{ fill: v > BUDGET ? 'var(--bad)' : 'var(--surface)', stroke: v > BUDGET ? 'var(--bad)' : 'var(--phase)', strokeWidth: 1.5 }} />`)}
      ${labels.map((l, i) => html`<text key=${l} x=${X(i)} y=${H - 8} text-anchor="middle" style=${{ fill: i > 5 ? 'var(--muted)' : 'var(--text-2)', font: '500 11px var(--font-sans)' }}>${l}</text>`)}
    </svg><//>
    <p class="v-note" style=${{ margin: '2px 0 0' }}>Dashed: linear-trend forecast${factor < 1 ? ' with the selected optimizations' : ''}. ${over >= 0 ? `Crosses the budget in ${labels[6 + over]}.` : 'Stays under budget through March.'}</p>
  </div>`;
}

function CostScene() {
  const [tab, setTab] = useState('dashboard');
  const [opt, setOpt] = useState({ routing: false, semantic: false, prompt: false, iterations: false, outputs: false });
  const [inTok, setInTok] = useState(100000);
  const [outTok, setOutTok] = useState(20000);
  const [inRate, setInRate] = useState(2);
  const [outRate, setOutRate] = useState(8);
  const [finalOnly, setFinalOnly] = useState(false);
  const factor = OPTIMIZATIONS.reduce((a, o) => a * (opt[o.id] ? 1 - o.save : 1), 1);
  const spend = 2450 * factor;
  const inCost = (inTok * inRate) / 1e6;
  const outCost = (outTok * outRate) / 1e6;
  const wfTotal = WORKFLOW.reduce((a, w) => a + w[1], 0);
  const seen = finalOnly ? WORKFLOW[4][1] : wfTotal;

  return html`<div class="v-stack">
    <${Segmented} label="View" value=${tab} onChange=${setTab} options=${[{ value: 'dashboard', label: 'Dashboard', icon: 'chart-pie' }, { value: 'calc', label: 'Cost calculations', icon: 'sigma' }]} />
    ${tab === 'dashboard'
      ? html`<${StatRow}>
          <${Stat} label="Monthly spend" value=${fmtMoney(spend, 0)} hint=${factor < 1 ? `was $2,450 · −${Math.round((1 - factor) * 100)}%` : 'all providers (illustrative)'} tone="accent" />
          <${Stat} label="Total requests" value="250K" hint="monthly" />
          <${Stat} label="Cost per request" value=${fmtMoney(spend / REQUESTS, 4)} hint="spend ÷ requests" />
          <${Stat} label="Monthly budget" value="$3,000" hint=${`${((spend / BUDGET) * 100).toFixed(1)}% consumed`} tone=${spend / BUDGET > 0.8 ? 'warn' : 'ok'} />
        <//>
        <div class="v-split">
          <div class="v-stack">
            <div class="v-panel">
              <p class="v-panel__title"><${Icon} name="chart-line" size=${14} /> Monthly cost trend</p>
              <${TrendChart} factor=${factor} />
            </div>
            <div class="v-panel">
              <p class="v-panel__title"><${Icon} name="chart-pie" size=${14} /> Cost by provider</p>
              <${Bars} labelWidth="90px" items=${PROVIDERS.map(([name, v], i) => ({ key: name, label: name, value: v * factor, valueLabel: fmtMoney(v * factor, 0), color: PALETTE[i] }))} max=${1200} />
            </div>
          </div>
          <div class="v-stack">
            <div class="v-panel">
              <p class="v-panel__title"><${Icon} name="trending-down" size=${14} /> Optimizations · illustrative savings</p>
              <div style=${{ display: 'grid', gap: '8px' }}>
                ${OPTIMIZATIONS.map((o) => html`<${Toggle} key=${o.id} label=${`${o.label} · −${Math.round(o.save * 100)}%`} hint=${o.hint} checked=${opt[o.id]} onChange=${(v) => setOpt({ ...opt, [o.id]: v })} />`)}
              </div>
            </div>
            <div aria-live="polite">${factor < 1
              ? html`<${Callout} icon="trending-down" tone="ok" title=${`Saves ${fmtMoney(2450 - spend, 0)} a month.`}>Combined effect ${Math.round((1 - factor) * 100)}% (savings multiply, they don’t add). Verify quality before and after each change.<//>`
              : html`<${Callout} icon="alert-triangle" tone="warn" title="Spend grows ≈ $243 a month.">At this trend the bill crosses the $3,000 budget in March. Switch on optimizations to see the projection move.<//>`}</div>
          </div>
        </div>`
      : html`<div class="v-grid" style=${{ '--cols': 2, alignItems: 'start' }}>
          <div class="v-panel v-stack">
            <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="sigma" size=${14} /> Token cost (the guide’s hypothetical prices)</p>
            <div class="ctl-row">
              <${Slider} label="Input tokens" min=${0} max=${500000} step=${10000} value=${inTok} onChange=${setInTok} format=${fmtInt} />
              <${Slider} label="Output tokens" min=${0} max=${100000} step=${1000} value=${outTok} onChange=${setOutTok} format=${fmtInt} />
              <${Slider} label="Input price / 1M" min=${0.5} max=${15} step=${0.5} value=${inRate} onChange=${setInRate} format=${(v) => fmtMoney(v)} />
              <${Slider} label="Output price / 1M" min=${1} max=${60} step=${1} value=${outRate} onChange=${setOutRate} format=${(v) => fmtMoney(v)} />
            </div>
            <div class="v-formula" style=${WRAP}>InputCost = ${fmtInt(inTok)} × ${fmtMoney(inRate)} / 1M = <strong>${fmtMoney(inCost, 4)}</strong></div>
            <div class="v-formula" style=${WRAP}>OutputCost = ${fmtInt(outTok)} × ${fmtMoney(outRate)} / 1M = <strong>${fmtMoney(outCost, 4)}</strong></div>
            <div aria-live="polite"><${Callout} icon="dollar-sign" tone="accent" title=${`Total ${fmtMoney(inCost + outCost, 4)}.`}>
              Output tokens are ${fmtNum(outRate / inRate, 1)}× the price of input tokens here. Real bills also depend on cached, reasoning and batch pricing.
            <//></div>
          </div>
          <div class="v-panel v-stack">
            <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="workflow" size=${14} /> Cost per agent workflow</p>
            <div style=${{ display: 'flex', height: '30px', borderRadius: '8px', overflow: 'hidden' }} role="img" aria-label="Workflow cost breakdown">
              ${WORKFLOW.map(([name, v], i) => html`<div key=${name} title=${`${name}: ${fmtMoney(v)}`} style=${{ width: `${(v / wfTotal) * 100}%`, background: PALETTE[i],
                opacity: finalOnly && i !== 4 ? 0.18 : 1, transition: 'opacity .25s' }}></div>`)}
            </div>
            <${Legend} items=${WORKFLOW.map(([name, v], i) => ({ label: `${name} ${fmtMoney(v)}`, color: PALETTE[i] }))} />
            <${Toggle} label="Only monitor the final LLM call" checked=${finalOnly} onChange=${setFinalOnly} />
            <div aria-live="polite"><${Callout} icon=${finalOnly ? 'eye-off' : 'eye'} tone=${finalOnly ? 'warn' : 'ok'} title=${`You see ${fmtMoney(seen)} of ${fmtMoney(wfTotal)} per workflow.`}>
              ${finalOnly ? `${Math.round((1 - seen / wfTotal) * 100)}% of the cost is invisible.` : 'Planner, search, reasoning and reranking calls are all attributed.'}
            <//></div>
            <div class="v-formula" style=${WRAP}>Cost/request = $900 / 100,000 = <strong>$0.009</strong></div>
          </div>
        </div>`}
  </div>`;
}

export default [
  { id: 'system', title: 'How the six practices protect one AI system', icon: 'route',
    summary: 'Step through the guide’s production architecture and its example incidents: shadow evaluation, drift, a slow tail, a region outage, a provider outage and a bill spike.',
    guide: ['7. How all six topics work together'], Component: SystemScene },
  { id: 'shadow', title: 'Shadow traffic: test a model on real requests', icon: 'git-compare',
    summary: 'Mirror a sample of live requests to a candidate model, compare the paired answers, and see what happens if shadow side effects are left on.',
    guide: ['1. Shadow Traffic'], Component: ShadowScene },
  { id: 'drift', title: 'Detect drift with the Population Stability Index', icon: 'activity',
    summary: 'Move production away from its baseline, watch PSI rise past common thresholds, and see why concept drift hides from input statistics.',
    guide: ['2. Drift Monitoring'], Component: DriftScene },
  { id: 'latency-slo', title: 'Percentiles, SLOs and error budgets', icon: 'timer',
    summary: 'Explore 1,000 request latencies with the guide’s P50–P99, break the SLO with a slow tail, then spend an error budget and optimize the slowest stage.',
    guide: ['3. Latency SLOs'], Component: LatencyScene },
  { id: 'failover', title: 'Fail over regions and fall back across providers', icon: 'shuffle',
    summary: 'Take down Mumbai, pick a deployment strategy and capacity, then make OpenAI fail in different ways to see when the gateway should — and shouldn’t — fall back.',
    guide: ['4. Multi-Region Deployment', '5. Fallback Providers'], Component: FailoverScene },
  { id: 'cost', title: 'Build a cost dashboard that explains the bill', icon: 'dollar-sign',
    summary: 'Read the guide’s example dashboard, project the trend against budget with optimizations, and recompute token and workflow costs.',
    guide: ['6. Cost Dashboards'], Component: CostScene },
];
