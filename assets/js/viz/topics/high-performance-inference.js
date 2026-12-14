import {
  html, useState, useMemo, useRef, useEffect, Icon, cx, clamp,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Callout, Legend, Timeline, PlayControls, tone,
  useStepper, useInView, useAnimationFrame, PALETTE,
} from '../kit.js';
import { fmtInt, fmtNum, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared helpers */

const Formula = ({ children }) => html`<div class="v-formula" style=${{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>${children}</div>`;
const ink = (color) => `color-mix(in srgb, ${color} 50%, var(--text))`;
/** Badge with text dark/light enough for AA contrast in both themes (same look as the kit's Badge). */
const Tag = ({ tone: t = 'accent', children }) => html`<span class="vbadge" style=${{ '--tone': tone(t), color: ink(tone(t)) }}>${children}</span>`;

function useWidth(ref, initial = 640) {
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    if (!('ResizeObserver' in window)) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return width;
}

function niceStep(max, count = 4) {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

/** Round axis end + tick count with the least empty space after `max`. */
function niceAxis(max) {
  let best = null;
  for (const count of [4, 5, 6]) {
    const st = niceStep(max, count);
    const total = Math.ceil(max / st) * st;
    if (!best || total < best.total) best = { total, ticks: Math.round(total / st) };
  }
  return best;
}

/** Small responsive line chart drawn 1:1 in pixels. series: [{ points: [[x, y]], color, dashed }] */
function MiniChart({ height = 190, xMax, xMin = 0, series, marker, xTicks, xFormat = (v) => v, yFormat = (v) => v, label }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const pad = { l: 50, r: 12, t: 12, b: 26 };
  const iw = Math.max(40, width - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const dataMax = Math.max(1e-9, ...series.flatMap((s) => s.points.map((p) => p[1])));
  const step = niceStep(dataMax * 1.05);
  const yMax = Math.ceil((dataMax * 1.05) / step) * step;
  const sx = (x) => pad.l + ((x - xMin) / (xMax - xMin || 1)) * iw;
  const sy = (y) => pad.t + ih - (clamp(y, 0, yMax) / yMax) * ih;
  const yTicks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ');
  const mono = { font: '500 11px var(--font-mono)', fill: 'var(--muted)' };
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${height}`} width="100%" height=${height} role="img" aria-label=${label} style=${{ display: 'block' }}>
      ${yTicks.map((y, i) => html`<g key=${`y${i}`}>
        <line x1=${pad.l} x2=${pad.l + iw} y1=${sy(y)} y2=${sy(y)} stroke="var(--border)" stroke-dasharray=${i ? '3 4' : ''} />
        <text x=${pad.l - 7} y=${sy(y) + 4} text-anchor="end" style=${mono}>${yFormat(y)}</text>
      </g>`)}
      ${xTicks.map((x, i) => html`<text key=${`x${i}`} x=${sx(x)} y=${height - 8} text-anchor=${i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'} style=${mono}>${xFormat(x)}</text>`)}
      ${series.map((s, i) => html`<path key=${`s${i}`} d=${path(s.points)} fill="none" stroke=${s.color} stroke-width="2.4" stroke-dasharray=${s.dashed ? '6 5' : ''} stroke-linejoin="round" />`)}
      ${marker != null && html`<g>
        <line x1=${sx(marker)} x2=${sx(marker)} y1=${pad.t} y2=${pad.t + ih} stroke="var(--text-2)" stroke-width="1.2" stroke-dasharray="3 3" />
        ${series.map((s, i) => {
          const pt = s.points.reduce((best, p) => (Math.abs(p[0] - marker) < Math.abs(best[0] - marker) ? p : best), s.points[0]);
          return html`<circle key=${`m${i}`} cx=${sx(pt[0])} cy=${sy(pt[1])} r="4.5" fill=${s.color} stroke="var(--surface-2)" stroke-width="2" />`;
        })}
      </g>`}
    </svg>
  </div>`;
}

/* ------------------------------------------------ 1. vLLM serving walkthrough */

const VLLM_NODES = [
  { id: 'users', x: 100, y: 75, w: 175, label: 'Users A · B · C', sub: 'concurrent requests', icon: 'users', tone: 'muted' },
  { id: 'gateway', x: 335, y: 75, w: 180, label: 'API gateway', sub: 'auth · rate limiting', icon: 'shield', tone: 'muted' },
  { id: 'api', x: 590, y: 75, w: 200, label: 'vLLM API server', sub: 'OpenAI-compatible /v1', icon: 'plug', tone: 'accent' },
  { id: 'stream', x: 845, y: 75, w: 170, label: 'Token stream', sub: 'TTFT, then ITL', icon: 'message-square', tone: 'ok' },
  { id: 'kv', x: 310, y: 210, w: 185, label: 'PagedAttention', sub: 'KV blocks + tables', icon: 'boxes', tone: 'warn' },
  { id: 'sched', x: 590, y: 210, w: 190, label: 'Scheduler', sub: 'continuous batching', icon: 'list-checks', tone: 'info' },
  { id: 'exec', x: 845, y: 210, w: 170, label: 'Model executor', sub: 'GPU forward pass', icon: 'cpu', tone: 'accent' },
  { id: 'gpu', x: 590, y: 345, w: 185, h: 62, label: 'GPU memory', sub: 'weights + KV cache', icon: 'hard-drive', tone: 'violet', shape: 'cylinder' },
  { id: 'draft', x: 845, y: 345, w: 170, label: 'Draft model', sub: 'optional, small', icon: 'zap', tone: 'pink', ghost: true },
];
const VLLM_EDGES = [
  { from: 'users', to: 'gateway' },
  { from: 'gateway', to: 'api' },
  { from: 'api', to: 'sched', label: 'enqueue' },
  { from: 'sched', to: 'kv', label: 'allocate' },
  { from: 'sched', to: 'exec', label: 'batch' },
  { from: 'kv', to: 'gpu', label: 'block tables' },
  { from: 'exec', to: 'gpu', label: 'weights + KV', both: true },
  { from: 'draft', to: 'exec', label: 'draft tokens', dashed: true },
  { from: 'exec', to: 'stream', label: 'new tokens' },
];
const VLLM_STEPS = [
  { title: 'Many users at once', nodes: ['users'], edges: [],
    body: 'User A asks “Explain RAG architecture”, B “Explain Kubernetes”, C “Write Python code” — at the same time, with different prompt and answer lengths.' },
  { title: "Gateway, then vLLM's OpenAI-compatible API", nodes: ['users', 'gateway', 'api'], edges: ['users>gateway', 'gateway>api'],
    body: 'The gateway handles authentication and rate limits. vLLM exposes /v1 endpoints, so the OpenAI SDK works by pointing base_url at your own server.' },
  { title: 'Scheduler: continuous batching', nodes: ['api', 'sched'], edges: ['api>sched'],
    body: 'Each request joins the running batch at the next decoding step instead of waiting for a whole batch to finish. Finished requests leave immediately.' },
  { title: 'PagedAttention allocates KV blocks', nodes: ['sched', 'kv', 'gpu'], edges: ['sched>kv', 'kv>gpu'],
    body: 'Each request gets small fixed-size KV blocks as it grows, tracked in its own block table — no large contiguous reservation per request.' },
  { title: 'One forward pass for the whole batch', nodes: ['sched', 'exec', 'gpu'], edges: ['sched>exec', 'exec>gpu'],
    body: 'The model executor runs one step for every request in the batch: weights are read once, and each request’s keys and values are found through its block table.' },
  { title: 'Optional: speculative decoding', nodes: ['draft', 'exec'], edges: ['draft>exec'],
    body: 'A small draft model proposes several tokens; the target model verifies them in one pass and keeps the accepted prefix — fewer expensive target steps.' },
  { title: 'Stream tokens, free memory', nodes: ['exec', 'stream', 'kv'], edges: ['exec>stream'],
    body: 'Tokens stream back to users (time to first token, then inter-token latency). When a request finishes, its KV blocks return to the free pool for waiting requests.' },
];

function VllmScene() {
  return html`<${FlowStepper} nodes=${VLLM_NODES} edges=${VLLM_EDGES} steps=${VLLM_STEPS} width=${960} height=${400}
    label="How a request flows through a vLLM inference server" />`;
}

/* ------------------------------------------------ 2. PagedAttention vs contiguous KV allocation */

const PA_CELLS = 64;
const PA_BLOCK = 50;
const PA_REQS = [
  { id: 'A', need: 100, max: 1000 },
  { id: 'B', need: 300, max: 1000 },
  { id: 'C', need: 500, max: 1000 },
  { id: 'D', need: 250, max: 1000 },
  { id: 'E', need: 150, max: 400 },
  { id: 'F', need: 400, max: 800 },
  { id: 'G', need: 200, max: 600 },
  { id: 'H', need: 350, max: 1000 },
];
const PA_ORDER = (() => {
  const a = Array.from({ length: PA_CELLS }, (_, i) => i);
  let seed = 11;
  for (let i = a.length - 1; i > 0; i -= 1) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
})();

function findGap(cells, size) {
  let run = 0;
  for (let k = 0; k < cells.length; k += 1) {
    run = cells[k] == null ? run + 1 : 0;
    if (run === size) return k - size + 1;
  }
  return -1;
}
function maxGap(cells) {
  let best = 0;
  let run = 0;
  for (const c of cells) {
    run = c == null ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
const blocksFor = (tokens) => Math.ceil(tokens / PA_BLOCK);

function simulateKv(mode) {
  const cells = Array(PA_CELLS).fill(null);
  let free = [...PA_ORDER];
  const reqs = PA_REQS.map((r, i) => ({ ...r, i, tokens: 0, state: 'waiting', blocks: [], region: null, end: null }));
  const hist = [];
  const take = (r) => {
    if (mode === 'contig') {
      const size = blocksFor(r.max);
      const at = findGap(cells, size);
      if (at < 0) return false;
      for (let k = at; k < at + size; k += 1) cells[k] = r.i;
      r.region = [at, at + size - 1];
      r.blocks = [at];
      return true;
    }
    if (!free.length) return false;
    const b = free.shift();
    cells[b] = r.i;
    r.blocks = [b];
    return true;
  };
  const admit = (events) => {
    for (const r of reqs) {
      if (r.state === 'waiting' && take(r)) {
        r.state = 'running';
        r.tokens = PA_BLOCK;
        events.push(`${r.id} admitted`);
      }
    }
  };
  const record = (t, events) => hist.push({
    t, events, cells: [...cells],
    reqs: reqs.map((r) => ({ id: r.id, i: r.i, need: r.need, max: r.max, tokens: r.tokens, state: r.state, blocks: [...r.blocks], region: r.region && [...r.region], end: r.end })),
  });
  let t = 0;
  const first = [];
  admit(first);
  record(0, first);
  while (reqs.some((r) => r.state !== 'done') && t < 80) {
    t += 1;
    const events = [];
    for (const r of reqs) {
      if (r.state !== 'finished') continue;
      for (let k = 0; k < cells.length; k += 1) if (cells[k] === r.i) cells[k] = null;
      const n = mode === 'contig' ? r.region[1] - r.region[0] + 1 : r.blocks.length;
      if (mode === 'paged') free = [...r.blocks, ...free];
      r.state = 'done';
      events.push(`${r.id} freed ${n} blocks`);
    }
    for (const r of reqs) {
      if (r.state !== 'running') continue;
      r.tokens += PA_BLOCK;
      if (mode === 'contig') {
        r.blocks = Array.from({ length: blocksFor(r.tokens) }, (_, k) => r.region[0] + k);
      } else if (blocksFor(r.tokens) > r.blocks.length) {
        if (free.length) {
          const b = free.shift();
          cells[b] = r.i;
          r.blocks.push(b);
        } else {
          r.tokens -= PA_BLOCK;
          events.push(`${r.id} waits for a free block`);
        }
      }
      if (r.tokens >= r.need) {
        r.state = 'finished';
        r.end = t;
        events.push(`${r.id} finished`);
      }
    }
    admit(events);
    record(t, events);
  }
  return hist;
}

function KvCell({ owner, snap, mode, idx, sel }) {
  if (owner == null) {
    return html`<div title=${`Block ${idx}: free`} style=${{ height: 'clamp(18px, 3vw, 34px)', borderRadius: '5px', background: 'var(--surface-3)', border: '1px solid var(--border)' }}></div>`;
  }
  const r = snap.reqs[owner];
  const color = PALETTE[owner % PALETTE.length];
  const logical = mode === 'contig' ? idx - r.region[0] : r.blocks.indexOf(idx);
  const used = mode === 'paged' || logical < blocksFor(r.tokens);
  const fading = r.state === 'finished';
  const isSel = r.i === sel;
  return html`<div title=${`Block ${idx}: ${r.id}, logical block ${logical}${used ? '' : ' (reserved, empty)'}`}
    style=${{ height: 'clamp(18px, 3vw, 34px)', borderRadius: '5px', display: 'grid', placeItems: 'center', overflow: 'hidden',
      font: '600 10.5px var(--font-mono)', color: 'var(--text)',
      background: used ? `color-mix(in srgb, ${color} ${fading ? 20 : 45}%, var(--surface))` : `repeating-linear-gradient(135deg, color-mix(in srgb, ${color} 26%, transparent) 0 4px, transparent 4px 8px)`,
      border: `1px ${used ? 'solid' : 'dashed'} ${color}`, boxShadow: isSel ? `inset 0 0 0 2px color-mix(in srgb, ${color} 45%, var(--text))` : 'none' }}>
    ${used ? `${r.id}${logical}` : ''}
  </div>`;
}

function PagedScene() {
  const [mode, setMode] = useState('contig');
  const [sel, setSel] = useState(1);
  const sims = useMemo(() => ({ contig: simulateKv('contig'), paged: simulateKv('paged') }), []);
  const hist = sims[mode];
  const maxLen = Math.max(sims.contig.length, sims.paged.length);
  const stepper = useStepper(maxLen, { interval: 1200, loop: false });
  const ref = useRef(null);
  const inView = useInView(ref);
  useEffect(() => {
    if (!inView && stepper.playing) stepper.pause();
  }, [inView]);
  const k = Math.min(stepper.step, hist.length - 1);
  const snap = hist[k];
  const r = snap.reqs[sel];
  const active = snap.reqs.filter((x) => x.state === 'running' || x.state === 'finished');
  const usedCells = active.reduce((a, x) => a + blocksFor(x.tokens), 0);
  const reservedEmpty = mode === 'contig' ? active.reduce((a, x) => a + (x.region[1] - x.region[0] + 1) - blocksFor(x.tokens), 0) : 0;
  const freeCells = snap.cells.filter((c) => c == null).length;
  const waiting = snap.reqs.filter((x) => x.state === 'waiting');
  const doneAt = (h) => h[h.length - 1].t;
  const peak = (h) => Math.max(...h.map((s) => s.reqs.filter((x) => x.state === 'running' || x.state === 'finished').length));
  const allDone = k === hist.length - 1;
  const stateTone = { waiting: 'muted', running: 'info', finished: 'ok', done: 'ok' };

  let detail;
  if (r.state === 'waiting') {
    detail = mode === 'contig'
      ? html`Waiting: needs <strong>${blocksFor(r.max)} contiguous free blocks</strong> (max_tokens ${fmtInt(r.max)}), but the largest free gap is ${maxGap(snap.cells)} — even though ${freeCells} blocks are free in total.`
      : html`Waiting for a free block.`;
  } else if (r.state === 'done') {
    detail = html`Finished at step ${r.end}; its blocks went back to the free pool${mode === 'paged' ? ' and get reused by other requests' : ''}.`;
  } else if (mode === 'contig') {
    const size = r.region[1] - r.region[0] + 1;
    const used = blocksFor(r.tokens);
    detail = html`Reserved blocks ${r.region[0]}–${r.region[1]} (${size} blocks = ${fmtInt(r.max)} tokens) but holds only <strong>${used} block${used > 1 ? 's' : ''}</strong> (${fmtInt(r.tokens)} tokens): ${size - used} reserved blocks sit empty.`;
  } else {
    detail = html`<div class="v-stack" style=${{ gap: '6px' }}>
      <div class="v-row" style=${{ gap: '4px' }}><span class="v-small v-muted" style=${{ width: '62px' }}>Logical</span>
        ${r.blocks.map((_, j) => html`<span key=${j} class="v-token" style=${{ '--tone': PALETTE[r.i % PALETTE.length], margin: 0 }}>${j}</span>`)}</div>
      <div class="v-row" style=${{ gap: '4px' }}><span class="v-small v-muted" style=${{ width: '62px' }}>Physical</span>
        ${r.blocks.map((b, j) => html`<span key=${j} class="v-token" style=${{ '--tone': 'var(--muted)', margin: 0 }}>${b}</span>`)}</div>
      <span class="v-small v-muted">The attention kernel follows this block table, so the blocks never need to be adjacent.</span>
    </div>`;
  }

  return html`<div class="v-stack" ref=${ref}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="KV cache allocation" value=${mode} onChange=${setMode} options=${[
        { value: 'contig', label: 'Contiguous reservation', icon: 'box' },
        { value: 'paged', label: 'PagedAttention', icon: 'boxes' },
      ]} />
      <${PlayControls} stepper=${stepper} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="hard-drive" size=${14} /> GPU KV cache · 64 blocks × ${PA_BLOCK} tokens (illustrative) · step ${k}${k < stepper.step ? ' (all done)' : ''}</p>
      <div role="img" aria-label=${`KV cache memory at step ${k}: ${usedCells} blocks hold data, ${freeCells} free`}
        style=${{ display: 'grid', gridTemplateColumns: 'repeat(16, minmax(0, 1fr))', gap: '3px' }}>
        ${snap.cells.map((owner, idx) => html`<${KvCell} key=${idx} owner=${owner} snap=${snap} mode=${mode} idx=${idx} sel=${sel} />`)}
      </div>
      <div class="legend" style=${{ marginTop: '8px' }}>
        <span><i style=${{ background: `color-mix(in srgb, ${PALETTE[0]} 55%, var(--surface))`, border: `1px solid ${PALETTE[0]}` }}></i>block holding tokens (label = request + logical block)</span>
        ${mode === 'contig' && html`<span><i style=${{ background: `repeating-linear-gradient(135deg, ${PALETTE[0]} 0 2px, transparent 2px 4px)` }}></i>reserved but empty</span>`}
        <span><i style=${{ background: 'var(--surface-3)', border: '1px solid var(--border)' }}></i>free</span>
      </div>
      <p class="v-note" aria-live="polite">${allDone && k === hist.length - 1 && k > 0 ? 'All requests finished. ' : ''}${snap.events.length ? `Step ${k}: ${snap.events.join(' · ')}` : `Step ${k}: requests keep generating ${PA_BLOCK} tokens per step.`}</p>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="list" size=${14} /> Requests — click one to inspect</p>
        <div class="v-row" style=${{ gap: '6px', marginBottom: '10px' }}>
          ${snap.reqs.map((x) => html`<button key=${x.id} type="button" class=${cx('v-chip', x.i === sel && 'is-on')} onClick=${() => setSel(x.i)} aria-pressed=${x.i === sel}
            style=${{ '--tone': PALETTE[x.i % PALETTE.length], cursor: 'pointer' }}>
            <strong>${x.id}</strong><span class="v-small" style=${{ color: 'var(--text-2)' }}>${x.state === 'waiting' ? 'waiting' : x.state === 'done' ? '✓ done' : `${x.tokens}/${x.need}`}</span>
          </button>`)}
        </div>
        <div style=${{ fontSize: '14px', color: 'var(--text-2)' }} aria-live="polite">
          <${Tag} tone=${stateTone[r.state]}>${r.id} · ${r.state}<//> <span class="v-small v-muted">needs ${r.need} tokens · max_tokens ${fmtInt(r.max)}</span>
          <div style=${{ marginTop: '8px' }}>${detail}</div>
        </div>
      </div>
      <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
        <${Stat} label="Running now" value=${active.length} hint=${`${waiting.length} waiting`} tone="info" />
        <${Stat} label="Blocks holding KV data" value=${`${Math.round((usedCells / PA_CELLS) * 100)}%`} hint=${`${usedCells} of ${PA_CELLS}`} tone="ok" />
        ${mode === 'contig'
          ? html`<${Stat} label="Reserved but empty" value=${`${Math.round((reservedEmpty / PA_CELLS) * 100)}%`} hint="internal fragmentation" tone="bad" />
            <${Stat} label="Largest free gap" value=${`${maxGap(snap.cells)} blocks`} hint=${`${freeCells} free in total`} tone="warn" />`
          : html`<${Stat} label="Free blocks" value=${freeCells} hint="any free block can be used" tone="warn" />
            <${Stat} label="Reserved but empty" value="0%" hint="only the blocks in use" />`}
      </div>
    </div>
    <${Callout} icon="boxes" tone="ok" title=${`All 8 requests finish after ${doneAt(sims.contig)} steps with contiguous reservation vs ${doneAt(sims.paged)} with PagedAttention`}>
      — up to ${peak(sims.contig)} vs ${peak(sims.paged)} requests run at the same time. PagedAttention changes how KV memory is allocated; it does not compress weights or reduce the tokens generated.
    <//>
  </div>`;
}

/* ------------------------------------------------ 3. static vs continuous batching */

const CB_WORKLOADS = {
  guide: [
    { id: 'A', len: 10, at: 0 }, { id: 'B', len: 50, at: 0 }, { id: 'C', len: 100, at: 0 },
    { id: 'D', len: 40, at: 8 }, { id: 'E', len: 30, at: 20 }, { id: 'F', len: 60, at: 30 },
    { id: 'G', len: 20, at: 45 }, { id: 'H', len: 35, at: 60 },
  ],
  mixed: [
    { id: 'A', len: 20, at: 0 }, { id: 'B', len: 1000, at: 0 }, { id: 'C', len: 60, at: 0 }, { id: 'D', len: 300, at: 0 },
    { id: 'E', len: 20, at: 40 }, { id: 'F', len: 150, at: 90 }, { id: 'G', len: 800, at: 150 }, { id: 'H', len: 40, at: 200 },
    { id: 'I', len: 90, at: 260 }, { id: 'J', len: 500, at: 320 }, { id: 'K', len: 30, at: 400 }, { id: 'L', len: 220, at: 480 },
  ],
};

function runStatic(reqs, S) {
  const rs = reqs.map((r, i) => ({ ...r, i, start: null, end: null }));
  const segs = Array.from({ length: S }, () => []);
  let t = 0;
  while (rs.some((r) => r.start == null)) {
    const avail = rs.filter((r) => r.start == null && r.at <= t);
    if (!avail.length) {
      t = Math.min(...rs.filter((r) => r.start == null).map((r) => r.at));
      continue;
    }
    const batch = avail.slice(0, S);
    const end = t + Math.max(...batch.map((r) => r.len));
    batch.forEach((r, k) => {
      r.start = t;
      r.end = t + r.len;
      segs[k].push({ start: r.start, end: r.end, r });
      if (r.end < end) segs[k].push({ start: r.end, end, idle: true });
    });
    for (let k = batch.length; k < S; k += 1) segs[k].push({ start: t, end, idle: true });
    t = end;
  }
  return { rs, segs, makespan: t };
}

function runContinuous(reqs, S) {
  const rs = reqs.map((r, i) => ({ ...r, i, start: null, end: null }));
  const segs = Array.from({ length: S }, () => []);
  const slots = Array(S).fill(null);
  const freeSince = Array(S).fill(0);
  let t = 0;
  for (let guard = 0; guard < 10000; guard += 1) {
    for (let k = 0; k < S; k += 1) {
      if (slots[k] && slots[k].end <= t) {
        freeSince[k] = slots[k].end;
        slots[k] = null;
      }
    }
    for (let k = 0; k < S; k += 1) {
      if (slots[k]) continue;
      const r = rs.find((x) => x.start == null && x.at <= t);
      if (!r) break;
      if (t > freeSince[k]) segs[k].push({ start: freeSince[k], end: t, idle: true });
      r.start = t;
      r.end = t + r.len;
      slots[k] = r;
      segs[k].push({ start: r.start, end: r.end, r });
    }
    const ends = slots.filter(Boolean).map((s) => s.end);
    const next = Math.min(...ends, ...rs.filter((x) => x.start == null && x.at > t).map((x) => x.at));
    if (!Number.isFinite(next)) break;
    t = next;
  }
  const makespan = Math.max(...rs.map((r) => r.end));
  for (let k = 0; k < S; k += 1) {
    const last = segs[k].length ? segs[k][segs[k].length - 1].end : 0;
    if (last < makespan) segs[k].push({ start: last, end: makespan, idle: true });
  }
  return { rs, segs, makespan };
}

function batchStats(run, S) {
  const work = run.rs.reduce((a, r) => a + r.len, 0);
  return {
    makespan: run.makespan,
    util: work / (S * run.makespan),
    wait: run.rs.reduce((a, r) => a + (r.start - r.at), 0) / run.rs.length,
    latency: run.rs.reduce((a, r) => a + (r.end - r.at), 0) / run.rs.length,
    tput: work / run.makespan,
  };
}

function BatchPanel({ title, icon, run, S, total, ticks, now, tone: t }) {
  const st = batchStats(run, S);
  const rows = run.segs.map((segs, k) => ({
    key: k,
    label: `Slot ${k + 1}`,
    segments: segs.filter((s) => s.start < now).map((s) => ({
      start: s.start,
      end: Math.min(s.end, now),
      ghost: !!s.idle,
      tone: s.idle ? 'muted' : PALETTE[s.r.i % PALETTE.length],
      label: s.idle ? 'idle' : s.r.id,
      title: s.idle ? `Slot ${k + 1} idle ${s.start}–${s.end}` : `${s.r.id}: ${s.r.len} tokens, arrived ${s.r.at}, ran ${s.start}–${s.end}`,
    })),
  }));
  return html`<div class="v-panel">
    <p class="v-panel__title" style=${{ color: ink(toneVar(t)) }}><${Icon} name=${icon} size=${14} /> ${title}</p>
    <${Timeline} rows=${rows} total=${total} ticks=${ticks} labelWidth="58px" markers=${now < total ? [{ at: now, label: `step ${Math.round(now)}`, tone: 'warn' }] : []} />
    <div style=${{ marginTop: '10px' }}>
      <${StatRow}>
        <${Stat} label="All requests done at" value=${`step ${fmtInt(st.makespan)}`} tone=${t} />
        <${Stat} label="Slot utilization" value=${`${Math.round(st.util * 100)}%`} hint="busy slot-steps ÷ all slot-steps" />
        <${Stat} label="Avg wait before start" value=${`${fmtNum(st.wait, 1)} steps`} />
        <${Stat} label="Throughput" value=${`${fmtNum(st.tput, 2)} tok/step`} />
      <//>
    </div>
  </div>`;
}
const toneVar = (t) => ({ bad: 'var(--bad)', ok: 'var(--ok)', warn: 'var(--warn)', info: 'var(--accent-2)' }[t] || t);

function BatchingScene() {
  const [workload, setWorkload] = useState('guide');
  const [slots, setSlots] = useState(3);
  const reqs = CB_WORKLOADS[workload];
  const stat = useMemo(() => runStatic(reqs, slots), [reqs, slots]);
  const cont = useMemo(() => runContinuous(reqs, slots), [reqs, slots]);
  const axis = niceAxis(Math.max(stat.makespan, cont.makespan));
  const total = axis.total;
  const [now, setNow] = useState(Infinity);
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref);
  useAnimationFrame((dt) => {
    if (!playing) return;
    const next = (Number.isFinite(now) ? now : 0) + (dt / 7000) * total;
    if (next >= total) {
      setPlaying(false);
      setNow(Infinity);
    } else setNow(next);
  }, playing && inView);
  const play = () => {
    if (prefersReducedMotion()) {
      setNow(Infinity);
      return;
    }
    setNow(0);
    setPlaying(true);
  };
  const reset = (fn) => (v) => {
    fn(v);
    setPlaying(false);
    setNow(Infinity);
  };
  const s1 = batchStats(stat, slots);
  const s2 = batchStats(cont, slots);
  const shown = Math.min(now, total);

  return html`<div class="v-stack" ref=${ref}>
    <div class="ctl-row" style=${{ alignItems: 'end' }}>
      <div class="ctl">
        <div class="ctl__top"><span style=${{ color: 'var(--text-2)', fontWeight: 600 }}>Workload</span></div>
        <${Segmented} label="Workload" size="sm" value=${workload} onChange=${reset(setWorkload)} options=${[
          { value: 'guide', label: 'Guide example' },
          { value: 'mixed', label: 'Mixed 20–1,000 tokens' },
        ]} />
      </div>
      <${Slider} label="Batch slots (requests per step)" min=${2} max=${6} value=${slots} onChange=${reset(setSlots)} />
      <div class="v-row">
        <${Button} icon=${playing ? 'pause' : 'play'} variant="primary" onClick=${() => (playing ? setPlaying(false) : play())}>${playing ? 'Pause' : 'Animate'}<//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => { setPlaying(false); setNow(Infinity); }}>Show all<//>
      </div>
    </div>
    <div class="v-row" style=${{ gap: '6px' }}>
      <span class="v-small v-muted">Arrivals (step · tokens):</span>
      ${reqs.map((r, i) => html`<span key=${r.id} class="v-token" style=${{ '--tone': PALETTE[i % PALETTE.length], fontSize: '12px' }}>${r.id}<small>@${r.at} · ${r.len}</small></span>`)}
    </div>
    <${BatchPanel} title="Static batching — the batch runs until its longest request ends" icon="box" run=${stat} S=${slots} total=${total} ticks=${axis.ticks} now=${shown} tone="bad" />
    <${BatchPanel} title="Continuous batching — free slots are refilled at the next step" icon="repeat" run=${cont} S=${slots} total=${total} ticks=${axis.ticks} now=${shown} tone="ok" />
    <${Callout} icon="trending-up" tone="ok" title=${`Continuous batching finishes ${fmtNum(s1.makespan / s2.makespan, 2)}× sooner here`}>
      (step ${fmtInt(s2.makespan)} vs ${fmtInt(s1.makespan)}) and cuts the average wait from ${fmtNum(s1.wait, 1)} to ${fmtNum(s2.wait, 1)} steps. Hatched “idle” bars are slots that finished early but had to wait for the rest of a static batch. Steps = decoding iterations, one token per running request.
    <//>
  </div>`;
}

/* ------------------------------------------------ 4. speculative decoding */

const SPEC_DRAFT = ['The', 'cat', 'is', 'sitting', 'on'];
const SPEC_VERDICT = ['ok', 'ok', 'ok', 'bad', 'skip'];
const SPEC_PHASES = [
  'Draft model proposes 5 tokens',
  'Target model verifies all 5 in one pass',
  'Keep the accepted prefix, fix the first miss',
  'Repeat from the verified text',
];
const SPEC_WORDS = ('Machine learning is a subset of artificial intelligence that learns patterns from data instead of following hand written rules . '
  + 'Models improve as they see more examples , and engineers measure them on held out data before they serve real users in production every day .').split(' ');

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

function specRun(alpha, k, n, seed) {
  const rnd = mulberry32(seed);
  const tokens = [];
  const rounds = [];
  while (tokens.length < n) {
    let acc = 0;
    while (acc < k && rnd() < alpha) acc += 1;
    const bonus = acc === k;
    const r = rounds.length;
    rounds.push({ acc, bonus });
    for (let j = 0; j < acc; j += 1) tokens.push({ kind: 'acc', r });
    tokens.push({ kind: bonus ? 'bonus' : 'fix', r });
  }
  return { tokens: tokens.slice(0, n), rounds };
}

const SPEC_KIND = {
  acc: { label: 'accepted draft token', color: 'var(--ok)' },
  fix: { label: 'target correction', color: 'var(--warn)' },
  bonus: { label: 'bonus token (all accepted)', color: '#a78bfa' },
};

function SpecRoundDemo() {
  const stepper = useStepper(SPEC_PHASES.length, { interval: 2200, loop: false });
  const ref = useRef(null);
  const inView = useInView(ref);
  useEffect(() => {
    if (!inView && stepper.playing) stepper.pause();
  }, [inView]);
  const p = stepper.step;
  const chip = (word, i) => {
    const v = SPEC_VERDICT[i];
    const verified = p >= 1;
    const color = !verified ? 'var(--accent)' : v === 'ok' ? 'var(--ok)' : v === 'bad' ? 'var(--bad)' : 'var(--muted)';
    const mark = !verified ? '' : v === 'ok' ? ' ✓' : v === 'bad' ? ' ✗' : ' –';
    return html`<span key=${word} class="v-token" style=${{ '--tone': color, textDecoration: p >= 2 && v !== 'ok' ? 'line-through' : 'none' }}>${word}${mark}</span>`;
  };
  return html`<div class="v-panel" ref=${ref}>
    <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '8px' }}>
      <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="zap" size=${14} /> One round, step by step — the guide's example</p>
      <${PlayControls} stepper=${stepper} labels=${SPEC_PHASES} />
    </div>
    <div style=${{ display: 'grid', gridTemplateColumns: 'minmax(84px, auto) minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
      <span class="v-small v-muted">Draft · small</span>
      <div>${SPEC_DRAFT.map(chip)} <span class="v-small v-muted">(5 fast draft passes)</span></div>
      <span class="v-small v-muted">Target · large</span>
      <div class="v-small" style=${{ color: 'var(--text-2)' }}>
        ${p === 0 ? 'waiting…' : html`1 verification pass over all 5 positions → <strong>3 accepted</strong>, “sitting” rejected, “on” never reached`}
      </div>
      <span class="v-small v-muted">Output</span>
      <div>
        ${p < 2
          ? html`<span class="v-small v-muted">nothing committed yet</span>`
          : html`${['The', 'cat', 'is'].map((w) => html`<span key=${w} class="v-token" style=${{ '--tone': 'var(--ok)' }}>${w}</span>`)}<span class="v-token" style=${{ '--tone': 'var(--warn)' }}>lying</span>
            ${p >= 3 && html`<span class="v-token" style=${{ '--tone': 'var(--accent)', borderStyle: 'dashed' }}>on</span><span class="v-token" style=${{ '--tone': 'var(--accent)', borderStyle: 'dashed' }}>the</span><span class="v-token" style=${{ '--tone': 'var(--accent)', borderStyle: 'dashed' }}>mat…</span>`}`}
      </div>
    </div>
    <p class="v-note" aria-live="polite"><strong>${SPEC_PHASES[p]}.</strong> ${[
      'The draft model is cheap, so proposing several tokens costs little time.',
      'The target model scores every proposed position in a single parallel forward pass, using its own probabilities.',
      '“The cat is” is kept; at the first rejection the target supplies its own token (“lying”, illustrative). Later draft tokens are discarded.',
      '4 tokens from 1 expensive target pass instead of 4. The draft now proposes the next tokens from “The cat is lying”.',
    ][p]}</p>
  </div>`;
}

function SpecSimulator() {
  const [alpha, setAlpha] = useState(0.7);
  const [k, setK] = useState(4);
  const [c, setC] = useState(0.05);
  const [seed, setSeed] = useState(7);
  const N = 40;
  const run = useMemo(() => specRun(alpha, k, N, seed), [alpha, k, seed]);
  const E = alpha >= 1 ? k + 1 : (1 - alpha ** (k + 1)) / (1 - alpha);
  const speedup = E / (k * c + 1);
  const passes = run.rounds.length;
  const specTime = passes * (1 + k * c);
  const observed = N / specTime;
  const axis = niceAxis(Math.max(N, specTime));
  const specSegs = [];
  run.rounds.forEach((rd, i) => {
    const t0 = i * (1 + k * c);
    specSegs.push({ start: t0, end: t0 + k * c, tone: 'pink', ghost: true, label: 'draft', title: `Round ${i + 1}: ${k} draft tokens` });
    specSegs.push({ start: t0 + k * c, end: t0 + k * c + 1, tone: 'ok', label: `+${rd.acc + 1}`, title: `Round ${i + 1}: verify → ${rd.acc} accepted + 1 ${rd.bonus ? 'bonus' : 'correction'}` });
  });
  const slow = speedup < 1;

  return html`<div class="v-panel">
    <p class="v-panel__title"><${Icon} name="sliders-horizontal" size=${14} /> Simulate 40 tokens</p>
    <div class="ctl-row">
      <${Slider} label="Acceptance rate (α)" min=${0.1} max=${0.95} step=${0.05} value=${alpha} onChange=${setAlpha} format=${(v) => `${Math.round(v * 100)}%`} hint="how often the target agrees with a draft token" />
      <${Slider} label="Draft tokens per round (k)" min=${1} max=${8} value=${k} onChange=${setK} />
      <${Slider} label="Draft cost vs one target pass (c)" min=${0.01} max=${0.5} step=${0.01} value=${c} onChange=${setC} format=${(v) => `${Math.round(v * 100)}%`} hint="a 1B draft next to a 70B target is cheap" />
    </div>
    <div class="v-row" style=${{ margin: '10px 0' }}>
      <${Button} icon="dices" variant="primary" onClick=${() => setSeed((s) => s + 1)}>Run again<//>
      <${Legend} items=${Object.values(SPEC_KIND).map((x) => ({ label: x.label, color: x.color }))} />
    </div>
    <div style=${{ lineHeight: 2.1 }} aria-label="Generated tokens coloured by how they were produced">
      ${run.tokens.map((tk, i) => {
        const newRound = i > 0 && run.tokens[i - 1].r !== tk.r;
        return html`<span key=${i} class="v-token" title=${`Round ${tk.r + 1}: ${SPEC_KIND[tk.kind].label}`}
          style=${{ '--tone': SPEC_KIND[tk.kind].color, marginLeft: newRound ? '10px' : '2px' }}>${SPEC_WORDS[i % SPEC_WORDS.length]}</span>`;
      })}
    </div>
    <div style=${{ marginTop: '10px' }}>
      <${Timeline} total=${axis.total} ticks=${axis.ticks} labelWidth="120px" rows=${[
        { label: `Normal · ${N} passes`, segments: [{ start: 0, end: N, tone: 'info', label: '', title: `${N} target passes, 1 token each` }] },
        { label: 'Speculative', segments: specSegs },
      ]} />
      <p class="v-note">x-axis: time in units of one target-model pass.</p>
    </div>
    <div style=${{ marginTop: '6px' }}>
      <${StatRow}>
        <${Stat} label="Target passes" value=${`${passes} vs ${N}`} hint="speculative vs normal" tone="ok" />
        <${Stat} label="Tokens per target pass" value=${fmtNum(N / passes, 2)} hint=${`expected ${fmtNum(E, 2)}`} tone="accent" />
        <${Stat} label="Speed-up (this run)" value=${`${fmtNum(observed, 2)}×`} hint=${`expected ${fmtNum(speedup, 2)}×`} tone=${observed >= 1 ? 'ok' : 'bad'} />
      <//>
    </div>
    <div style=${{ marginTop: '10px' }} class="v-stack">
      <${Formula}>expected tokens per target pass = (1 − α^(k+1)) ÷ (1 − α) = ${fmtNum(E, 2)}</${Formula}>
      <${Formula}>expected speed-up = tokens per pass ÷ (k·c + 1) = ${fmtNum(E, 2)} ÷ ${fmtNum(k * c + 1, 2)} = ${fmtNum(speedup, 2)}×</${Formula}>
    </div>
    <div style=${{ marginTop: '10px' }}>
      <${Callout} icon=${slow ? 'alert-triangle' : 'check-circle'} tone=${slow ? 'bad' : 'ok'} title=${slow ? 'Slower than normal decoding.' : 'Faster, with the same output distribution.'}>
        ${slow
          ? 'Low acceptance or a slow draft means the extra draft and verification work outweighs the saved target passes.'
          : 'The target model still decides every token, so a correct implementation keeps the target model’s output distribution — it only needs fewer expensive passes.'}
      <//>
    </div>
  </div>`;
}

function SpeculativeScene() {
  return html`<div class="v-stack">
    <${SpecRoundDemo} />
    <${SpecSimulator} />
  </div>`;
}

/* ------------------------------------------------ 5. TTFT, ITL and throughput */

const T_MEM = 28;
const T_TOK = 0.5;
const T_OVH = 2;
const D_MEM = 1.4;
const D_TOK = 0.025;
const D_OVH = 0.1;
const SPEC_K = 4;
const SPEC_A = 0.7;
const SPEC_E = (1 - SPEC_A ** (SPEC_K + 1)) / (1 - SPEC_A);
const SPEC_BURSTS = [3, 2, 4, 1, 3, 4, 2, 3];
const stepMs = (tokens) => Math.max(T_MEM, T_TOK * tokens) + T_OVH;
const itlNormal = (b) => stepMs(b);
const roundMs = (b) => SPEC_K * (Math.max(D_MEM, D_TOK * b) + D_OVH) + stepMs(b * (SPEC_K + 1));
const itlSpec = (b) => roundMs(b) / SPEC_E;
const BATCHES = Array.from({ length: 128 }, (_, i) => i + 1);

function TokenStream({ prompt, ttft, itl, spec, round }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const H = 74;
  const span = 1200;
  const padX = 10;
  const sx = (ms) => padX + (ms / span) * (width - 2 * padX);
  const prefillEnd = 20 + T_TOK * prompt;
  const ticks = [];
  if (spec) {
    let t = ttft;
    ticks.push({ t, dx: 0 });
    for (let r = 0; t < span; r += 1) {
      t += round;
      for (let j = 0; j < SPEC_BURSTS[r % SPEC_BURSTS.length]; j += 1) ticks.push({ t, dx: j * 4 });
    }
  } else {
    for (let t = ttft; t < span; t += itl) ticks.push({ t, dx: 0 });
  }
  const shown = ticks.filter((k) => k.t <= span);
  const mono = { font: '500 11px var(--font-mono)', fill: 'var(--muted)' };
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${H}`} width="100%" height=${H} role="img" style=${{ display: 'block' }}
      aria-label=${`Token arrival times: first token after ${Math.round(ttft)} ms, then about every ${Math.round(itl)} ms`}>
      <rect x=${sx(20)} y="14" width=${Math.max(2, sx(prefillEnd) - sx(20))} height="22" rx="5" fill="color-mix(in srgb, var(--accent) 30%, transparent)" stroke="var(--accent)" />
      ${sx(prefillEnd) - sx(20) > 70 && html`<text x=${(sx(20) + sx(Math.min(prefillEnd, span))) / 2} y="29" text-anchor="middle" style=${{ font: '600 11px var(--font-sans)', fill: 'var(--text)' }}>prompt</text>`}
      ${shown.map((k, i) => html`<line key=${i} x1=${sx(k.t) + k.dx} x2=${sx(k.t) + k.dx} y1="12" y2="38" stroke="var(--ok)" stroke-width="2" />`)}
      <line x1=${padX} x2=${width - padX} y1="46" y2="46" stroke="var(--border-strong)" />
      ${[0, 300, 600, 900, 1200].map((ms, i) => html`<text key=${ms} x=${sx(ms)} y="64" text-anchor=${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} style=${mono}>${ms} ms</text>`)}
    </svg>
  </div>`;
}

function LatencyScene() {
  const [batch, setBatch] = useState(1);
  const [prompt, setPrompt] = useState(400);
  const [spec, setSpec] = useState(false);
  const itl = spec ? itlSpec(batch) : itlNormal(batch);
  const ttft = 20 + Math.max(T_MEM, T_TOK * prompt) + itlNormal(batch);
  const perUser = 1000 / itl;
  const aggregate = batch * perUser;
  const memBound = T_TOK * batch * (spec ? SPEC_K + 1 : 1) <= T_MEM;
  const itlSeries = [
    { points: BATCHES.map((b) => [b, itlNormal(b)]), color: PALETTE[5] },
    { points: BATCHES.map((b) => [b, itlSpec(b)]), color: PALETTE[4], dashed: true },
  ];
  const tputSeries = [
    { points: BATCHES.map((b) => [b, (b * 1000) / itlNormal(b)]), color: PALETTE[5] },
    { points: BATCHES.map((b) => [b, (b * 1000) / itlSpec(b)]), color: PALETTE[4], dashed: true },
  ];
  const xTicks = [1, 32, 64, 96, 128];

  return html`<div class="v-stack">
    <div class="ctl-row">
      <${Slider} label="Concurrent requests in the batch" min=${1} max=${128} value=${batch} onChange=${setBatch} />
      <${Slider} label="Prompt length" min=${100} max=${2000} step=${50} value=${prompt} onChange=${setPrompt} format=${(v) => `${fmtInt(v)} tokens`} />
      <${Toggle} label="Speculative decoding" hint="k = 4 draft tokens, 70% acceptance" checked=${spec} onChange=${setSpec} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="timer" size=${14} /> What one user sees — the first 1.2 seconds</p>
      <${TokenStream} prompt=${prompt} ttft=${ttft} itl=${itl} spec=${spec} round=${roundMs(batch)} />
      <${Legend} items=${[{ label: 'prompt processing (prefill)', color: 'var(--accent)' }, { label: spec ? 'tokens (arrive in bursts after each verification)' : 'tokens', color: 'var(--ok)' }]} />
    </div>
    <${StatRow}>
      <${Stat} label="Time to first token" value=${`${fmtInt(ttft)} ms`} hint="network + prompt + first step" tone="accent" />
      <${Stat} label="Inter-token latency" value=${`${fmtNum(itl, 1)} ms`} hint=${spec ? 'average per token' : 'one decoding step'} tone="info" />
      <${Stat} label="Tokens/s for this user" value=${fmtInt(perUser)} tone="ok" />
      <${Stat} label="Tokens/s for the whole GPU" value=${fmtInt(aggregate)} hint=${`${batch} request${batch > 1 ? 's' : ''} × ${fmtInt(perUser)}`} tone="warn" />
    <//>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="clock" size=${14} /> Per-user inter-token latency (ms)</p>
        <${MiniChart} series=${itlSeries} xMin=${1} xMax=${128} xTicks=${xTicks} marker=${batch} yFormat=${(v) => fmtInt(v)} label="Inter-token latency versus batch size" />
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="trending-up" size=${14} /> Aggregate throughput (tokens/s)</p>
        <${MiniChart} series=${tputSeries} xMin=${1} xMax=${128} xTicks=${xTicks} marker=${batch} yFormat=${(v) => (v >= 1000 ? `${fmtNum(v / 1000, 1)}K` : fmtInt(v))} label="Aggregate throughput versus batch size" />
      </div>
    </div>
    <${Legend} items=${[{ label: 'normal decoding', color: PALETTE[5] }, { label: 'speculative decoding (dashed)', color: PALETTE[4] }, { label: 'x-axis: concurrent requests in the batch', color: 'var(--muted)' }]} />
    <${Callout} icon=${memBound ? 'gauge' : 'cpu'} tone=${memBound ? 'info' : 'warn'} title=${memBound ? 'Memory-bandwidth-bound:' : 'Compute-bound:'}>
      ${memBound
        ? 'each step is dominated by reading the weights, so adding requests to the batch (or verifying draft tokens) is almost free — throughput rises while latency barely moves.'
        : 'the batch already keeps the GPU’s compute busy. More requests raise total throughput only slowly and every user’s inter-token latency grows; extra verification work from speculative decoding now costs real time.'}
    <//>
    <p class="v-note">Toy roofline model with illustrative numbers: a decoding step must read all weights (≈${T_MEM} ms here) and computing adds ${T_TOK} ms per token in the step; the draft model is ≈20× cheaper. At batch 1 it reproduces the guide's example: TTFT 250 ms, then a token every ≈30 ms.</p>
  </div>`;
}

export default [
  { id: 'vllm-flow', title: 'Follow a request through a vLLM server', icon: 'route',
    summary: 'Step through the serving path from the guide: gateway → OpenAI-compatible API → scheduler → PagedAttention → GPU → streamed tokens.',
    guide: ['2. vLLM', '6. How all four technologies work together', '1. First understand the LLM inference problem'], Component: VllmScene },
  { id: 'paged-attention', title: 'PagedAttention: KV blocks instead of big reservations', icon: 'boxes',
    summary: 'Run the same eight requests with contiguous max-length reservations and with paged KV blocks, then compare wasted memory, waiting and finishing time.',
    guide: ['3. PagedAttention', 'The traditional KV cache problem', 'How PagedAttention solves this'], Component: PagedScene },
  { id: 'continuous-batching', title: 'Static vs continuous batching', icon: 'repeat',
    summary: 'Watch batch slots over time: static batches wait for their longest request, continuous batching refills a slot as soon as it frees up.',
    guide: ['4. Continuous Batching', 'Static vs continuous batching', 'Important: Continuous batching vs PagedAttention'], Component: BatchingScene },
  { id: 'speculative-decoding', title: 'Speculative decoding: draft, verify, accept', icon: 'zap',
    summary: 'Step through the guide’s “The cat is sitting on…” round, then tune acceptance rate, draft length and draft cost to see when it pays off.',
    guide: ['5. Speculative Decoding', 'Step-by-step example', 'When is speculative decoding useful?'], Component: SpeculativeScene },
  { id: 'latency-throughput', title: 'TTFT, inter-token latency and throughput', icon: 'gauge',
    summary: 'Grow the batch and toggle speculative decoding to see why total throughput and each user’s latency move differently.',
    guide: ['7. Important concepts you should understand', '7.1 Throughput vs latency', '7.3 Inter-token latency (ITL)'], Component: LatencyScene },
];
