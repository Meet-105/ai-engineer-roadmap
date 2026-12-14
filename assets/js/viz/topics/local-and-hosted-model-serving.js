import {
  html, useState, useMemo, useRef, useEffect, Icon, cx, clamp,
  FlowStepper, Slider, Segmented, Toggle, Stat, StatRow, Bars, Callout, Legend, PALETTE, scrollFocusable, tone,
} from '../kit.js';
import { fmtInt, fmtNum } from '../../lib/util.js';

/* ------------------------------------------------ shared helpers */

const Field = ({ label, hint, children }) => html`<div class="ctl">
  <div class="ctl__top"><span style=${{ color: 'var(--text-2)', fontWeight: 600 }}>${label}</span></div>
  ${children}
  ${hint && html`<div class="ctl__hint">${hint}</div>`}
</div>`;

/** Formula box that wraps on narrow screens instead of clipping. */
const Formula = ({ children }) => html`<div class="v-formula" style=${{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>${children}</div>`;
/** Categorical colour as readable text in both themes (darker on light, lighter on dark). */
const ink = (color) => `color-mix(in srgb, ${color} 50%, var(--text))`;
/** Badge with text dark/light enough for AA contrast in both themes (same look as the kit's Badge). */
const Tag = ({ tone: t = 'accent', children }) => html`<span class="vbadge" style=${{ '--tone': tone(t), color: ink(tone(t)) }}>${children}</span>`;

/** Measured pixel width of an element, so SVG charts render 1:1 (crisp text at any size). */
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

/** Money with sensible precision: $1,440 · $0.002 · $0.00072 */
const money = (v) => (Math.abs(v) >= 1 ? `$${fmtInt(v)}` : `$${Number(v.toPrecision(4))}`);
const fmtGB = (v) => `${v >= 10 ? fmtNum(v, 1) : fmtNum(v, 2)} GB`;

/* ------------------------------------------------ 1. API vs self-hosting walkthrough */

const SERVE_NODES = [
  { id: 'app', x: 110, y: 150, w: 200, label: 'Your application', sub: 'FastAPI · RAG · agents', icon: 'code', tone: 'muted' },
  { id: 'provider', x: 390, y: 70, w: 210, label: 'LLM API provider', sub: 'auth · routing · billing', icon: 'cloud', tone: 'info' },
  { id: 'pgpu', x: 680, y: 70, w: 180, label: "Provider's GPUs", sub: 'their model weights', icon: 'server', tone: 'info' },
  { id: 'ollama', x: 390, y: 235, w: 165, label: 'Ollama server', sub: 'localhost:11434', icon: 'server', tone: 'accent' },
  { id: 'runtime', x: 640, y: 235, w: 185, label: 'llama.cpp runtime', sub: 'GGML compute kernels', icon: 'cog', tone: 'accent' },
  { id: 'hw', x: 860, y: 235, w: 170, label: 'Your GPU + CPU', sub: 'VRAM + system RAM', icon: 'cpu', tone: 'warn' },
  { id: 'hub', x: 330, y: 370, w: 185, label: 'Hugging Face Hub', sub: 'find a model + card', icon: 'search', tone: 'violet' },
  { id: 'gguf', x: 640, y: 370, w: 180, h: 62, label: 'GGUF file', sub: 'model-Q4_K_M.gguf', icon: 'file-code', tone: 'violet', shape: 'cylinder' },
];
const SERVE_EDGES = [
  { from: 'app', to: 'provider', label: 'HTTPS', both: true },
  { from: 'provider', to: 'pgpu', both: true },
  { from: 'app', to: 'ollama', label: 'local HTTP', both: true },
  { from: 'ollama', to: 'runtime' },
  { from: 'runtime', to: 'hw' },
  { from: 'hub', to: 'gguf', label: 'download' },
  { from: 'gguf', to: 'runtime', label: 'load weights' },
];
const SERVE_STEPS = [
  { title: 'One app, two ways to reach a model', nodes: ['app'], edges: [],
    body: 'Your app sends a chat request such as “Explain RAG architecture”. It can go to a hosted API or to a model you run yourself — often with almost the same client code.' },
  { title: 'API: send the prompt over HTTPS', nodes: ['app', 'provider'], edges: ['app>provider'],
    body: 'The provider authenticates the request, routes it and allocates inference resources. You buy no GPUs and download no weights.' },
  { title: "API: the provider's GPUs generate", nodes: ['app', 'provider', 'pgpu'], edges: ['provider>pgpu', 'app>provider'],
    body: 'Tokens come back to your app and you pay per input and output token. Scaling and maintenance are the provider’s job — but your prompts leave your infrastructure.' },
  { title: 'Self-host: find and download weights', nodes: ['hub', 'gguf'], edges: ['hub>gguf'],
    body: 'Pick an open-weight model (check its license, context window, instruct vs base), then `ollama pull llama3.2:3b` or download a GGUF variant such as Q4_K_M.' },
  { title: 'Self-host: call a local API', nodes: ['app', 'ollama', 'runtime'], edges: ['app>ollama', 'ollama>runtime'],
    body: 'Ollama downloads, manages and exposes models at localhost:11434; llama.cpp is the runtime that executes inference. Model ≠ runtime ≠ server.' },
  { title: 'Load the model into memory', nodes: ['gguf', 'runtime', 'hw'], edges: ['gguf>runtime', 'runtime>hw'],
    body: 'The runtime reads the GGUF file and places the weights in VRAM — or splits layers between GPU and system RAM when they do not fit. Weights + KV cache + buffers must fit.' },
  { title: 'Generate on your own hardware', nodes: ['app', 'ollama', 'runtime', 'hw'], edges: ['runtime>hw', 'ollama>runtime', 'app>ollama'],
    body: 'Your CPU/GPU computes every token and the answer returns over local HTTP — no internet needed after setup. You pay for the hardware whether it is busy or idle.' },
  { title: 'Or use both: route by task', nodes: ['app', 'provider', 'ollama'], edges: ['app>provider', 'app>ollama'],
    body: 'A hybrid setup sends classification and extraction to a local model, complex reasoning to an API, and falls back to the API when local capacity is overloaded.' },
];

function ServingPathsScene() {
  return html`<${FlowStepper} nodes=${SERVE_NODES} edges=${SERVE_EDGES} steps=${SERVE_STEPS} width=${960} height=${420}
    label="API-based versus self-hosted LLM serving" />`;
}

/* ------------------------------------------------ 2. GPU memory (VRAM) calculator */

const VRAM_MODELS = [
  { value: 3, label: '3B', layers: 28 },
  { value: 7, label: '7B', layers: 32 },
  { value: 8, label: '8B', layers: 32 },
  { value: 13, label: '13B', layers: 40 },
  { value: 34, label: '34B', layers: 48 },
  { value: 70, label: '70B', layers: 80 },
];
const WEIGHT_FORMATS = [
  { value: 'FP32', bits: 32, title: '32-bit floating point' },
  { value: 'FP16', bits: 16, title: '16-bit floating point' },
  { value: 'INT8', bits: 8, title: 'Ideal 8-bit weights' },
  { value: 'INT4', bits: 4, title: 'Ideal 4-bit weights' },
  { value: 'Q8_0', bits: 8.5, title: 'GGUF Q8_0 ≈ 8.5 bits per weight including block scales' },
  { value: 'Q5_K_M', bits: 5.7, title: 'GGUF Q5_K_M ≈ 5.7 bits per weight (mixed precision)' },
  { value: 'Q4_K_M', bits: 4.9, title: 'GGUF Q4_K_M ≈ 4.9 bits per weight (mixed precision)' },
];
const KV_TYPES = [
  { value: 'F16', bytes: 2 },
  { value: 'Q8_0', bytes: 34 / 32 },
  { value: 'Q4_0', bytes: 18 / 32 },
];
const CONTEXTS = [2048, 4096, 8192, 16384, 32768, 65536, 131072];
const GPUS = [8, 12, 16, 24, 48, 80];
const RAMS = [16, 32, 64];
const KV_HEADS = 8;
const HEAD_DIM = 128;
const CPU_COLOR = '#ff8a3d';

function vramBudget({ params, layers, bits, ctx, parallel, kvBytes }) {
  const weights = (params * bits) / 8;
  const kv = (2 * layers * KV_HEADS * HEAD_DIM * ctx * kvBytes * parallel) / 1e9;
  const compute = 0.3 + 0.05 * weights;
  const overhead = 0.5;
  return { weights, kv, compute, overhead, total: weights + kv + compute + overhead };
}

function placement(m, layers, vram, ram) {
  const perLayer = (m.weights + m.kv) / layers;
  const fixed = m.compute + m.overhead;
  const ramFree = ram * 0.75;
  if (m.total <= vram) return { kind: m.total <= vram * 0.8 ? 'fits' : 'tight', gpuLayers: layers, cpuMem: 0, ramFree };
  const gpuLayers = clamp(Math.floor((vram * 0.95 - fixed) / perLayer), 0, layers);
  const cpuMem = (layers - gpuLayers) * perLayer;
  if (cpuMem > ramFree) return { kind: 'none', gpuLayers, cpuMem, ramFree };
  return { kind: gpuLayers > 0 ? 'offload' : 'cpu', gpuLayers, cpuMem, ramFree };
}

function VramScene() {
  const [params, setParams] = useState(8);
  const [fmt, setFmt] = useState('Q4_K_M');
  const [ctxIdx, setCtxIdx] = useState(2);
  const [parallel, setParallel] = useState(1);
  const [kvType, setKvType] = useState('F16');
  const [vram, setVram] = useState(8);
  const [ram, setRam] = useState(32);

  const model = VRAM_MODELS.find((x) => x.value === params);
  const format = WEIGHT_FORMATS.find((x) => x.value === fmt);
  const kv = KV_TYPES.find((x) => x.value === kvType);
  const ctx = CONTEXTS[ctxIdx];
  const m = vramBudget({ params, layers: model.layers, bits: format.bits, ctx, parallel, kvBytes: kv.bytes });
  const plan = placement(m, model.layers, vram, ram);
  const scale = Math.max(m.total, vram) * 1.04;
  const linePct = (vram / scale) * 100;
  const parts = [
    { key: 'w', label: 'Model weights', value: m.weights, color: PALETTE[0] },
    { key: 'kv', label: 'KV cache', value: m.kv, color: PALETTE[2] },
    { key: 'c', label: 'Compute buffers', value: m.compute, color: PALETTE[1] },
    { key: 'o', label: 'Runtime overhead', value: m.overhead, color: 'var(--muted)' },
  ];
  const L = model.layers;
  const g = plan.gpuLayers;
  const fitTone = plan.kind === 'fits' ? 'ok' : plan.kind === 'tight' ? 'warn' : 'bad';
  const verdict = {
    fits: { tone: 'ok', icon: 'check-circle', title: 'Fits on the GPU.', body: `≈${fmtGB(m.total)} of ${vram} GB — all ${L} layers run on the GPU with room to spare.` },
    tight: { tone: 'warn', icon: 'alert-triangle', title: 'Fits, but tight.', body: `≈${fmtGB(m.total)} of ${vram} GB — little headroom left for a longer context or more parallel requests.` },
    offload: { tone: 'warn', icon: 'split', title: 'Runs with partial GPU offloading.', body: `Layers 1–${g} sit in VRAM, layers ${g + 1}–${L} (≈${fmtGB(plan.cpuMem)}) in system RAM on the CPU. It runs, but moving data between CPU and GPU adds latency.` },
    cpu: { tone: 'warn', icon: 'cpu', title: 'CPU only.', body: `No layer fits next to the buffers in ${vram} GB of VRAM, so the model runs from system RAM — expect slow generation.` },
    none: { tone: 'bad', icon: 'x-circle', title: 'Too large for this machine.', body: `About ${fmtGB(plan.cpuMem)} would have to live in system RAM, but only ≈${fmtGB(plan.ramFree)} of ${ram} GB is realistically free. Try a smaller model, lower precision, a shorter context or a quantized KV cache.` },
  }[plan.kind];

  return html`<div class="v-stack">
    <div class="ctl-row" style=${{ alignItems: 'start' }}>
      <${Field} label="Model size (parameters)">
        <${Segmented} label="Model size" size="sm" value=${params} onChange=${setParams} options=${VRAM_MODELS.map((x) => ({ value: x.value, label: x.label }))} />
      <//>
      <${Field} label="Weight precision" hint="INT8/INT4 are ideal sizes; Q8_0 / Q5_K_M / Q4_K_M include real GGUF overhead">
        <${Segmented} label="Weight precision" size="sm" value=${fmt} onChange=${setFmt} options=${WEIGHT_FORMATS.map((x) => ({ value: x.value, label: x.value, title: x.title }))} />
      <//>
    </div>
    <div class="ctl-row">
      <${Slider} label="Context length" min=${0} max=${CONTEXTS.length - 1} value=${ctxIdx} onChange=${setCtxIdx}
        format=${(i) => `${fmtInt(CONTEXTS[i])} tokens`} hint="longer conversations → bigger KV cache" />
      <${Slider} label="Parallel requests" min=${1} max=${8} value=${parallel} onChange=${setParallel}
        format=${(v) => `${v} × context`} hint="each concurrent request keeps its own KV cache" />
    </div>
    <div class="ctl-row" style=${{ alignItems: 'start' }}>
      <${Field} label="KV cache type">
        <${Segmented} label="KV cache type" size="sm" value=${kvType} onChange=${setKvType} options=${KV_TYPES.map((x) => ({ value: x.value, label: x.value }))} />
      <//>
      <${Field} label="GPU memory (VRAM)">
        <${Segmented} label="GPU memory" size="sm" value=${vram} onChange=${setVram} options=${GPUS.map((v) => ({ value: v, label: `${v} GB` }))} />
      <//>
      <${Field} label="System RAM (for offloading)">
        <${Segmented} label="System RAM" size="sm" value=${ram} onChange=${setRam} options=${RAMS.map((v) => ({ value: v, label: `${v} GB` }))} />
      <//>
    </div>

    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> Estimated memory vs ${vram} GB of VRAM</p>
      <div style=${{ position: 'relative', height: '18px', marginBottom: '2px' }}>
        <span class="v-small" style=${{ position: 'absolute', left: `${linePct}%`, transform: linePct > 55 ? 'translateX(calc(-100% - 6px))' : 'translateX(6px)', whiteSpace: 'nowrap', fontWeight: 700, color: `var(--${fitTone})` }}>
          ${vram} GB VRAM
        </span>
      </div>
      <div style=${{ position: 'relative', height: '34px', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface-3)', display: 'flex' }}>
        ${parts.map((p) => html`<div key=${p.key} title=${`${p.label}: ${fmtGB(p.value)}`} style=${{ width: `${(p.value / scale) * 100}%`, background: p.color, transition: 'width .3s' }}></div>`)}
        <div title="VRAM capacity" style=${{ position: 'absolute', top: 0, bottom: 0, left: `${linePct}%`, width: '3px', background: `var(--${fitTone})` }}></div>
      </div>
      <div class="legend" style=${{ marginTop: '8px' }}>
        ${parts.map((p) => html`<span key=${p.key}><i style=${{ background: p.color }}></i>${p.label} · ${fmtGB(p.value)}</span>`)}
      </div>
    </div>

    <div class="v-split">
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Weight memory" value=${fmtGB(m.weights)} hint=${`${params}B × ${format.bits} bits ÷ 8`} tone="accent" />
          <${Stat} label="KV cache" value=${fmtGB(m.kv)} hint=${`${fmtInt(ctx)} tokens × ${parallel} request${parallel > 1 ? 's' : ''}`} tone="warn" />
          <${Stat} label="Total estimate" value=${fmtGB(m.total)} hint=${`${Math.round((m.total / vram) * 100)}% of ${vram} GB VRAM`} tone=${fitTone} />
        <//>
        <${Formula}>M_total = weights + KV cache + compute buffers + overhead<//>
        <${Formula}>weights = ${params}B × ${format.bits} bits ÷ 8 = ${fmtGB(m.weights)}<//>
        <${Formula}>KV = 2 × ${L} layers × ${KV_HEADS} KV heads × ${HEAD_DIM} dims × ${fmtInt(ctx)} tokens × ${fmtNum(kv.bytes, 2)} B × ${parallel} = ${fmtGB(m.kv)}<//>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="layers" size=${14} /> Where the ${L} transformer layers run</p>
        <div role="img" aria-label=${`${g} of ${L} layers on the GPU`} style=${{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
          ${Array.from({ length: L }, (_, i) => {
            const onGpu = i < g;
            const color = onGpu ? 'var(--phase)' : plan.kind === 'none' ? 'var(--bad)' : CPU_COLOR;
            return html`<span key=${i} title=${`Layer ${i + 1}: ${onGpu ? 'GPU (VRAM)' : 'CPU (system RAM)'}`}
              style=${{ width: '13px', height: '13px', borderRadius: '3px', background: `color-mix(in srgb, ${color} ${onGpu ? 75 : 55}%, transparent)`, border: `1px solid ${color}` }}></span>`;
          })}
        </div>
        <div style=${{ marginTop: '8px' }}>
          <${Legend} items=${[{ label: `GPU · ${g} layers`, color: 'var(--phase)' }, { label: `System RAM · ${L - g} layers`, color: plan.kind === 'none' ? 'var(--bad)' : CPU_COLOR }]} />
        </div>
      </div>
    </div>
    <${Callout} icon=${verdict.icon} tone=${verdict.tone} title=${verdict.title}>${verdict.body}<//>
    <p class="v-note">Illustrative estimate (GB = 10⁹ bytes): Llama-style shapes with grouped-query attention (8 KV heads × 128 dims); compute buffers ≈ 0.3 GB + 5% of weights; runtime overhead ≈ 0.5 GB; offloading keeps ~25% of system RAM for the OS. Real runtimes differ — measure peak VRAM.</p>
  </div>`;
}

/* ------------------------------------------------ 3. quantization lab */

const Q_BLOCK = [0.728391, -0.412, 0.153, -1.0, 0.281, 0.064, -0.238, 0.519, -0.705, 0.337, -0.091, 1.0, -0.552, 0.196, 0.874, -0.323];
const Q_OUTLIER = { index: 9, value: 3.2 };
const Q_BITS = [8, 6, 5, 4, 3, 2];
const Q_IDEAL_7B = [
  { bits: 32, label: 'FP32' },
  { bits: 16, label: 'FP16' },
  { bits: 8, label: 'INT8' },
  { bits: 4, label: 'INT4' },
];

function quantizeBlock(xs, bits, scheme) {
  if (scheme === 'sym') {
    const qmax = 2 ** (bits - 1) - 1;
    const absmax = Math.max(...xs.map(Math.abs)) || 1;
    const s = absmax / qmax;
    const levels = Array.from({ length: 2 * qmax + 1 }, (_, i) => (i - qmax) * s);
    return { s, lo: -absmax, hi: absmax, qmax, levels, out: xs.map((x) => { const q = clamp(Math.round(x / s), -qmax, qmax); return { x, q, xh: q * s }; }) };
  }
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const n = 2 ** bits - 1;
  const s = (hi - lo) / n || 1;
  const levels = Array.from({ length: n + 1 }, (_, i) => lo + i * s);
  return { s, lo, hi, qmax: n, levels, out: xs.map((x) => { const q = clamp(Math.round((x - lo) / s), 0, n); return { x, q, xh: lo + q * s }; }) };
}

function NumberLine({ weights, blocks, sel, blockOf }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const H = 128;
  const R = Math.max(1, ...weights.map((w) => Math.abs(w.x))) * 1.06;
  const padX = 18;
  const sx = (v) => padX + ((v + R) / (2 * R)) * (width - 2 * padX);
  const selBlock = blocks[blockOf(sel)];
  const yTop = 30;
  const yAxis = 64;
  const yBot = 98;
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${H}`} width="100%" height=${H} role="img" style=${{ display: 'block' }}
      aria-label="Original weights snapped to the nearest quantization level">
      <line x1=${padX} x2=${width - padX} y1=${yAxis} y2=${yAxis} stroke="var(--border-strong)" stroke-width="1.5" />
      ${selBlock.levels.map((v, i) => html`<line key=${`l${i}`} x1=${sx(v)} x2=${sx(v)} y1=${yAxis - 7} y2=${yAxis + 7}
        stroke="var(--phase)" stroke-opacity=${selBlock.levels.length > 64 ? 0.35 : 0.8} stroke-width="1" />`)}
      ${weights.map((w, i) => {
        const on = i === sel;
        const color = PALETTE[blockOf(i) % PALETTE.length];
        return html`<g key=${`w${i}`} opacity=${on ? 1 : 0.6}>
          <line x1=${sx(w.x)} y1=${yTop} x2=${sx(w.xh)} y2=${yBot} stroke=${color} stroke-width=${on ? 2 : 1.2} />
          <circle cx=${sx(w.x)} cy=${yTop} r=${on ? 6 : 4} fill=${color} stroke="var(--surface)" stroke-width="1.5" />
          <rect x=${sx(w.xh) - (on ? 5 : 3.5)} y=${yBot - (on ? 5 : 3.5)} width=${on ? 10 : 7} height=${on ? 10 : 7} fill=${color} stroke="var(--surface)" stroke-width="1.5" />
        </g>`;
      })}
      <text x=${sx(-R / 1.06)} y=${H - 6} text-anchor="start" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${fmtNum(-R / 1.06, 2)}</text>
      <text x=${sx(0)} y=${H - 6} text-anchor="middle" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>0</text>
      <text x=${sx(R / 1.06)} y=${H - 6} text-anchor="end" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${fmtNum(R / 1.06, 2)}</text>
    </svg>
  </div>`;
}

function QuantizationScene() {
  const [bits, setBits] = useState(8);
  const [scheme, setScheme] = useState('sym');
  const [outlier, setOutlier] = useState(false);
  const [blockSize, setBlockSize] = useState(16);
  const [sel, setSel] = useState(0);

  const xs = useMemo(() => Q_BLOCK.map((v, i) => (outlier && i === Q_OUTLIER.index ? Q_OUTLIER.value : v)), [outlier]);
  const blockOf = (i) => Math.floor(i / blockSize);
  const blocks = useMemo(() => {
    const out = [];
    for (let b = 0; b < xs.length / blockSize; b += 1) out.push(quantizeBlock(xs.slice(b * blockSize, (b + 1) * blockSize), bits, scheme));
    return out;
  }, [xs, bits, scheme, blockSize]);
  const weights = blocks.flatMap((b) => b.out);
  const w = weights[sel];
  const blk = blocks[blockOf(sel)];
  const errs = weights.map((x) => Math.abs(x.x - x.xh));
  const meanErr = errs.reduce((a, b) => a + b, 0) / errs.length;
  const scaleBits = scheme === 'sym' ? 16 : 32;
  const storedBits = xs.length * bits + blocks.length * scaleBits;
  const fp16Bits = xs.length * 16;
  const codes = 2 ** bits;
  const bitsLabel = bits === 8 ? 'INT8' : `${bits}-bit`;
  const ideal = [...Q_IDEAL_7B];
  if (!ideal.some((r) => r.bits === bits)) ideal.push({ bits, label: bitsLabel });
  ideal.sort((a, b) => b.bits - a.bits);
  const f6 = (v) => v.toFixed(6);

  return html`<div class="v-stack">
    <div class="ctl-row" style=${{ alignItems: 'start' }}>
      <${Field} label="Bits per weight">
        <${Segmented} label="Bits per weight" size="sm" value=${bits} onChange=${setBits} options=${Q_BITS.map((b) => ({ value: b, label: b === 8 ? 'INT8' : b === 4 ? '4-bit' : `${b}-bit` }))} />
      <//>
      <${Field} label="Scheme">
        <${Segmented} label="Quantization scheme" size="sm" value=${scheme} onChange=${setScheme} options=${[
          { value: 'sym', label: 'Scale only', title: 'Symmetric: q = round(x / s)' },
          { value: 'affine', label: 'Scale + min', title: 'Asymmetric: q = round((x − min) / s)' },
        ]} />
      <//>
      <${Field} label="Block size (weights per scale)">
        <${Segmented} label="Block size" size="sm" value=${blockSize} onChange=${setBlockSize} options=${[16, 8, 4].map((v) => ({ value: v, label: `${v}` }))} />
      <//>
    </div>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Toggle} label="Add an outlier weight (3.2)" hint="one large value stretches its block's scale" checked=${outlier} onChange=${setOutlier} />
      <span class="v-small v-muted">Click a weight to inspect it.</span>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="binary" size=${14} /> 16 weights → ${codes} integer codes (${blocks.length} block${blocks.length > 1 ? 's' : ''})</p>
      <div class="v-row" style=${{ gap: '6px', marginBottom: '10px' }}>
        ${weights.map((x, i) => html`<button key=${i} type="button" class=${cx('v-chip', i === sel && 'is-on')} onClick=${() => setSel(i)}
          aria-pressed=${i === sel} aria-label=${`Weight ${i + 1}: ${x.x.toFixed(3)}`} title=${String(x.x)}
          style=${{ '--tone': PALETTE[blockOf(i) % PALETTE.length], cursor: 'pointer', fontFamily: 'var(--font-mono)', fontSize: '12.5px', padding: '3px 8px', borderLeft: `3px solid ${PALETTE[blockOf(i) % PALETTE.length]}` }}>
          ${x.x.toFixed(3)}
        </button>`)}
      </div>
      <${NumberLine} weights=${weights} blocks=${blocks} sel=${sel} blockOf=${blockOf} />
      <div class="legend" style=${{ marginTop: '4px' }}>
        <span><i style=${{ background: 'var(--muted)', borderRadius: '50%' }}></i>original value</span>
        <span><i style=${{ background: 'var(--muted)' }}></i>after quantize → dequantize</span>
        <span><i style=${{ background: 'var(--phase)', width: '2px' }}></i>representable levels of the selected weight's block</span>
      </div>
    </div>
    <div class="v-split">
      <div class="v-stack" aria-live="polite">
        ${scheme === 'sym'
          ? html`<${Formula}>s = max|x| ÷ ${blk.qmax} = ${blk.hi.toFixed(3)} ÷ ${blk.qmax} = ${f6(blk.s)}<//>
            <${Formula}>q = round(x ÷ s) = round(${w.x} ÷ ${f6(blk.s)}) = ${w.q}<//>
            <${Formula}>x̂ = q × s = ${w.q} × ${f6(blk.s)} = ${f6(w.xh)}<//>`
          : html`<${Formula}>s = (max − min) ÷ ${blk.qmax} = ${fmtNum(blk.hi - blk.lo, 3)} ÷ ${blk.qmax} = ${f6(blk.s)}<//>
            <${Formula}>q = round((x − min) ÷ s) = round((${w.x} − (${fmtNum(blk.lo, 3)})) ÷ ${f6(blk.s)}) = ${w.q}<//>
            <${Formula}>x̂ = min + q × s = ${f6(w.xh)}<//>`}
        <${Callout} icon=${Math.abs(w.x - w.xh) < 0.02 ? 'check-circle' : 'alert-triangle'} tone=${Math.abs(w.x - w.xh) < 0.02 ? 'ok' : 'warn'}
          title=${`Error ${f6(Math.abs(w.x - w.xh))}.`}>
          ${w.x} is stored as the integer ${w.q} plus its block's scale${scheme === 'sym' ? '' : ' and min'}, and comes back as ≈${w.xh.toFixed(2)}.
          ${outlier && blockOf(sel) === blockOf(Q_OUTLIER.index) && bits <= 4 ? ' The outlier made this block’s steps coarse — try a smaller block.' : ''}
        <//>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Integer codes" value=${fmtInt(codes)} hint=${`2^${bits}`} tone="accent" />
          <${Stat} label="Mean error" value=${meanErr.toFixed(4)} hint="average |x − x̂|" tone=${meanErr < 0.02 ? 'ok' : 'warn'} />
          <${Stat} label="Storage vs FP16" value=${`${Math.round((storedBits / fp16Bits) * 100)}%`} hint=${`${bits} bits × 16 + ${blocks.length} × ${scaleBits}-bit scale${scheme === 'sym' ? '' : '+min'}`} tone="info" />
        <//>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="hard-drive" size=${14} /> Raw weights of a 7B model</p>
          <${Bars} labelWidth="64px" max=${28} items=${ideal.map((r) => ({ key: r.label, label: r.label, value: (7 * r.bits) / 8, highlight: r.bits === bits, dim: r.bits !== bits && r.bits !== 16, valueLabel: `${fmtNum((7 * r.bits) / 8, 2)} GB` }))} />
        </div>
      </div>
    </div>
    <p class="v-note">Illustrative demo weights. Real formats quantize blocks of 32 or more weights; per-block scales are why a Q4 file is a bit larger than the ideal 4 bits per weight.</p>
  </div>`;
}

/* ------------------------------------------------ 4. GGUF anatomy */

const LLAMA_8B_PARAMS = 8.03;
const GGUF_VARIANTS = [
  { value: 'F16', bpw: 16, parts: [['F', 'floating point — not quantized'], ['16', '16 bits per weight']] },
  { value: 'Q8_0', bpw: 8.5, parts: [['Q', 'quantized'], ['8', '8-bit weights'], ['_0', 'simple blocks: one scale per 32 weights']] },
  { value: 'Q6_K', bpw: 6.56, parts: [['Q', 'quantized'], ['6', '≈6-bit weights'], ['K', 'K-quant: block-based family']] },
  { value: 'Q5_K_M', bpw: 5.7, parts: [['Q', 'quantized'], ['5', 'mostly 5-bit weights'], ['K', 'K-quant: block-based family'], ['M', 'medium: some tensors get more bits']] },
  { value: 'Q4_K_M', bpw: 4.89, parts: [['Q', 'quantized'], ['4', 'mostly 4-bit weights'], ['K', 'K-quant: block-based family'], ['M', 'medium: some tensors get more bits']] },
];
const GGUF_TENSORS = [
  { name: 'token_embd.weight', shape: '4096 × 128256' },
  { name: 'blk.0.attn_q.weight', shape: '4096 × 4096' },
  { name: 'blk.0.attn_v.weight', shape: '4096 × 1024', more: true },
  { name: 'blk.5.attn_v.weight', shape: '4096 × 1024' },
  { name: 'blk.0.ffn_down.weight', shape: '14336 × 4096', more: true },
  { name: 'blk.0.attn_norm.weight', shape: '4096', norm: true },
  { name: 'output.weight', shape: '4096 × 128256', more: true },
];
function tensorType(variant, t) {
  if (t.norm) return 'F32';
  if (variant === 'F16' || variant === 'Q8_0' || variant === 'Q6_K') return variant;
  if (t.more) return 'Q6_K';
  return variant === 'Q5_K_M' ? 'Q5_K' : 'Q4_K';
}
const GGUF_SECTIONS = [
  { id: 'header', label: 'Header', size: 'bytes', icon: 'hash',
    desc: 'Identifies the file: the magic bytes “GGUF”, the format version and how many tensors and metadata entries follow.',
    sample: () => 'magic             = "GGUF"\nversion           = 3\ntensor_count      = 292\nmetadata_kv_count = …' },
  { id: 'meta', label: 'Architecture & config metadata', size: 'KB', icon: 'list',
    desc: 'Key–value pairs that tell the runtime how to build the network: architecture, layer count, context length, head counts — and which quantization the file uses.',
    sample: (v) => `general.architecture             = "llama"\ngeneral.name                     = "Llama 3.1 8B Instruct"\nllama.block_count                = 32\nllama.context_length             = 131072\nllama.embedding_length           = 4096\nllama.attention.head_count       = 32\nllama.attention.head_count_kv    = 8\ngeneral.file_type                = ${v}` },
  { id: 'tok', label: 'Tokenizer & special tokens', size: 'MB', icon: 'scissors',
    desc: 'The vocabulary and merge rules, plus special token IDs — so the file alone is enough to turn text into token IDs and back.',
    sample: () => 'tokenizer.ggml.model         = "gpt2"   # BPE\ntokenizer.ggml.tokens        = [ 128,256 strings ]\ntokenizer.ggml.merges        = [ … ]\ntokenizer.ggml.bos_token_id  = 128000  # <|begin_of_text|>' },
  { id: 'chat', label: 'Chat template', size: 'KB', icon: 'message-square',
    desc: 'How chat messages are wrapped with role markers before tokenization. Ollama and llama.cpp use it to format conversations correctly.',
    sample: () => 'tokenizer.chat_template =\n  "{% for message in messages %}\n   <|start_header_id|>{{ message.role }}<|end_header_id|>\n   {{ message.content }}<|eot_id|>\n   {% endfor %} …"' },
  { id: 'index', label: 'Tensor index: names, shapes, types', size: 'KB', icon: 'table',
    desc: 'One entry per tensor with its name, dimensions, numeric type and offset into the data section. This is where the quantization of each tensor is recorded.' },
  { id: 'data', label: 'Tensor data — the weights', size: 'GB', icon: 'hard-drive',
    desc: 'The actual weight values, stored in the type listed in the index. This is the only part that shrinks when you pick a smaller quantization.' },
];

function GgufScene() {
  const [variant, setVariant] = useState('Q4_K_M');
  const [section, setSection] = useState('index');
  const v = GGUF_VARIANTS.find((x) => x.value === variant);
  const sizeOf = (x) => (LLAMA_8B_PARAMS * x.bpw) / 8;
  const s = GGUF_SECTIONS.find((x) => x.id === section);
  const showTable = section === 'index' || section === 'data';
  const dataH = 36 + Math.round((sizeOf(v) / sizeOf(GGUF_VARIANTS[0])) * 110);

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="GGUF variant" value=${variant} onChange=${setVariant} options=${GGUF_VARIANTS.map((x) => ({ value: x.value, label: x.value }))} />
      <span class="v-mono" style=${{ color: 'var(--text-2)', overflowWrap: 'anywhere' }}>Llama-3.1-8B-Instruct-${variant}.gguf <span style=${{ whiteSpace: 'nowrap' }}>· ≈${fmtNum(sizeOf(v), 1)} GB</span></span>
    </div>
    <div class="v-split">
      <div class="v-stack">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="file-code" size=${14} /> Inside the file — click a section</p>
        <div style=${{ display: 'grid', gap: '4px', border: '1px dashed var(--border-strong)', borderRadius: '12px', padding: '6px' }}>
          ${GGUF_SECTIONS.map((x, i) => {
            const on = x.id === section;
            const color = x.id === 'data' ? 'var(--phase)' : PALETTE[(i + 4) % PALETTE.length];
            return html`<button key=${x.id} type="button" onClick=${() => setSection(x.id)} aria-pressed=${on}
              style=${{ display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'left', width: '100%', minHeight: x.id === 'data' ? `${dataH}px` : '40px',
                padding: '8px 12px', borderRadius: '9px', cursor: 'pointer', color: 'var(--text)', font: 'inherit', fontSize: '13.5px', fontWeight: 600,
                border: `1px solid ${on ? color : 'var(--border)'}`, background: `color-mix(in srgb, ${color} ${on ? 22 : 9}%, var(--surface))`, transition: 'min-height .3s' }}>
              <${Icon} name=${x.icon} size=${16} />
              <span style=${{ flex: 1 }}>${x.label}</span>
              <span class="v-mono" style=${{ color: 'var(--text-2)', fontSize: '12px' }}>${x.id === 'data' ? `≈${fmtNum(sizeOf(v), 1)} GB` : x.size}</span>
            </button>`;
          })}
        </div>
        <p class="v-note">Not to scale: everything above the weights is tiny next to them.</p>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="square-stack" size=${14} /> Same model, five files (Llama 3.1 8B)</p>
        <${Bars} labelWidth="74px" items=${GGUF_VARIANTS.map((x) => ({ key: x.value, label: x.value, value: sizeOf(x), highlight: x.value === variant, dim: x.value !== variant, valueLabel: `${fmtNum(sizeOf(x), 1)} GB` }))} />
        <p class="v-note">≈ parameters × bits per weight ÷ 8. Q4_K_M lands near 4.9 GB, not the ideal 4 GB.</p>
      </div>
      </div>
      <div class="v-stack" aria-live="polite">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name=${s.icon} size=${14} /> ${s.label}</p>
          <p style=${{ margin: '0 0 10px', color: 'var(--text-2)', fontSize: '14px' }}>${s.desc}</p>
          ${showTable
            ? html`<div style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
                <table style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', fontFamily: 'var(--font-mono)' }}>
                  <thead><tr style=${{ color: 'var(--muted)', textAlign: 'left' }}>
                    <th style=${{ padding: '4px 6px', fontWeight: 600 }}>tensor · shape</th><th style=${{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>type</th>
                  </tr></thead>
                  <tbody>
                    ${GGUF_TENSORS.map((t) => {
                      const type = tensorType(variant, t);
                      const boosted = variant.endsWith('_M') && type === 'Q6_K';
                      return html`<tr key=${t.name} style=${{ borderTop: '1px solid var(--border)' }}>
                        <td style=${{ padding: '5px 6px', overflowWrap: 'anywhere' }}>${t.name}<div style=${{ color: 'var(--muted)', fontSize: '11.5px' }}>${t.shape}</div></td>
                        <td style=${{ padding: '5px 6px', whiteSpace: 'nowrap', textAlign: 'right' }}><${Tag} tone=${type === 'F32' ? 'muted' : boosted ? 'warn' : 'info'}>${type}<//></td>
                      </tr>`;
                    })}
                  </tbody>
                </table>
              </div>
              <p class="v-note">7 of 292 tensors shown (illustrative).${variant.endsWith('_M') ? ' Orange rows keep more bits — that is the “mixed” in _M, so the file averages ≈' + v.bpw + ' bits per weight, not exactly ' + variant[1] + '.' : ''}</p>`
            : html`<pre class="v-code">${s.sample(variant)}</pre>`}
        </div>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="search" size=${14} /> Decode the name “${variant}”</p>
          <div class="v-row" style=${{ gap: '8px', alignItems: 'stretch' }}>
            ${v.parts.map(([tok, meaning]) => html`<div key=${tok} style=${{ flex: '1 1 90px', padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)' }}>
              <div class="v-mono" style=${{ fontSize: '17px', fontWeight: 800, color: ink('var(--phase)') }}>${tok}</div>
              <div class="v-small v-muted">${meaning}</div>
            </div>`)}
          </div>
        </div>
      </div>
    </div>
    <${Callout} icon="info" tone="info" title="GGUF is a container, not a quantization method.">
      Switch variants: the header, metadata, tokenizer and chat template stay the same — only tensor types and data change.
      GGUF stores the model · GGML provides the tensor library · llama.cpp executes it.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. GPU vs API cost */

const IN_PRICE = 0.5;
function niceStep(max, count = 4) {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}
const OUT_PRICE = 2;
const VOLUME_MAX = 2000000;

function CostChart({ perReq, gpuMonth, capacity, ops, volume, breakEven }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const H = 250;
  const pad = { l: 62, r: 16, t: 18, b: 34 };
  const iw = Math.max(40, width - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const selfCost = (r) => Math.max(1, Math.ceil(r / capacity)) * gpuMonth + ops;
  const yStep = niceStep(Math.max(perReq * VOLUME_MAX, selfCost(VOLUME_MAX)) * 1.04);
  const yMax = Math.ceil((Math.max(perReq * VOLUME_MAX, selfCost(VOLUME_MAX)) * 1.04) / yStep) * yStep;
  const sx = (x) => pad.l + (x / VOLUME_MAX) * iw;
  const sy = (y) => pad.t + ih - (Math.min(y, yMax) / yMax) * ih;
  const steps = [];
  for (let n = 1; (n - 1) * capacity < VOLUME_MAX; n += 1) {
    const a = (n - 1) * capacity;
    const b = Math.min(n * capacity, VOLUME_MAX);
    steps.push(`${n === 1 ? 'M' : 'L'}${sx(a)},${sy(n * gpuMonth + ops)} L${sx(b)},${sy(n * gpuMonth + ops)}`);
  }
  const xTicks = width < 520 ? [0, 1e6, 2e6] : [0, 5e5, 1e6, 1.5e6, 2e6];
  const yTicks = Array.from({ length: Math.round(yMax / yStep) + 1 }, (_, i) => i * yStep);
  const xLabel = (x) => (x === 0 ? '0' : x >= 1e6 ? `${x / 1e6}M` : `${x / 1e3}K`);
  const yLabel = (y) => (y >= 1000 ? `$${fmtNum(y / 1000, 1)}K` : `$${Math.round(y)}`);
  const apiColor = PALETTE[1];
  const gpuColor = PALETTE[2];
  const labelStyle = { font: '600 11px var(--font-sans)', paintOrder: 'stroke', stroke: 'var(--surface-2)', strokeWidth: '4px', strokeLinejoin: 'round' };
  const beX = breakEven != null && breakEven <= VOLUME_MAX ? sx(breakEven) : null;
  const volX = sx(volume);
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${H}`} width="100%" height=${H} role="img" style=${{ display: 'block' }}
      aria-label="Monthly cost of the API versus a self-hosted GPU as request volume grows">
      ${yTicks.map((y, i) => html`<g key=${`y${i}`}>
        <line x1=${pad.l} x2=${pad.l + iw} y1=${sy(y)} y2=${sy(y)} stroke="var(--border)" stroke-dasharray=${i ? '3 4' : ''} />
        <text x=${pad.l - 8} y=${sy(y) + 4} text-anchor="end" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${yLabel(y)}</text>
      </g>`)}
      ${xTicks.map((x) => html`<text key=${`x${x}`} x=${sx(x)} y=${H - 12} text-anchor=${x === 0 ? 'start' : x === VOLUME_MAX ? 'end' : 'middle'}
        style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${xLabel(x)}</text>`)}
      <path d=${`M${sx(0)},${sy(0)} L${sx(VOLUME_MAX)},${sy(perReq * VOLUME_MAX)}`} fill="none" stroke=${apiColor} stroke-width="2.5" />
      <path d=${steps.join(' ')} fill="none" stroke=${gpuColor} stroke-width="2.5" />
      ${beX != null && html`<g>
        <line x1=${beX} x2=${beX} y1=${pad.t} y2=${pad.t + ih} stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="5 4" />
        <circle cx=${beX} cy=${sy(perReq * breakEven)} r="5" fill="var(--ok)" stroke="var(--surface)" stroke-width="2" />
        <text x=${beX + (beX > pad.l + iw * 0.7 ? -6 : 6)} y=${pad.t + 10} text-anchor=${beX > pad.l + iw * 0.7 ? 'end' : 'start'} style=${{ ...labelStyle, fill: 'var(--ok)' }}>break-even ${fmtInt(breakEven)}</text>
      </g>`}
      <line x1=${volX} x2=${volX} y1=${pad.t + 14} y2=${pad.t + ih} stroke="var(--text-2)" stroke-width="1.5" />
      <circle cx=${volX} cy=${sy(perReq * volume)} r="4.5" fill=${apiColor} stroke="var(--surface)" stroke-width="2" />
      <circle cx=${volX} cy=${sy(selfCost(volume))} r="4.5" fill=${gpuColor} stroke="var(--surface)" stroke-width="2" />
      <text x=${volX + (volX > pad.l + iw * 0.7 ? -6 : 6)} y=${pad.t + 26} text-anchor=${volX > pad.l + iw * 0.7 ? 'end' : 'start'} style=${{ ...labelStyle, fill: 'var(--text-2)' }}>you: ${fmtInt(volume)}</text>
    </svg>
  </div>`;
}

function CostScene() {
  const [volume, setVolume] = useState(100000);
  const [inTok, setInTok] = useState(1000);
  const [outTok, setOutTok] = useState(750);
  const [gpuHour, setGpuHour] = useState(1);
  const [capacity, setCapacity] = useState(1500000);
  const [ops, setOps] = useState(0);

  const perReq = (inTok * IN_PRICE + outTok * OUT_PRICE) / 1e6;
  const gpuMonth = gpuHour * 24 * 30;
  const gpus = Math.max(1, Math.ceil(volume / capacity));
  const apiBill = volume * perReq;
  const selfBill = gpus * gpuMonth + ops;
  let breakEven = null;
  for (let n = 1; n <= 400; n += 1) {
    const r = (n * gpuMonth + ops) / perReq;
    if (r <= n * capacity) {
      breakEven = Math.max(r, (n - 1) * capacity);
      break;
    }
    if (capacity * perReq <= gpuMonth) break;
  }
  const apiWins = apiBill < selfBill;
  const presets = [
    { value: 100000, label: '100K · scenario A' },
    { value: 360000, label: '360K' },
    { value: 1000000, label: '1M · scenario B' },
  ];

  return html`<div class="v-stack">
    <div class="v-panel">
      <div class="ctl-row">
        <${Slider} label="Requests per month" min=${10000} max=${VOLUME_MAX} step=${10000} value=${volume} onChange=${setVolume} format=${fmtInt} />
        <${Field} label="Jump to the guide's volumes">
          <${Segmented} label="Volume presets" size="sm" value=${volume} onChange=${setVolume} options=${presets} />
        <//>
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        <p class="v-panel__title" style=${{ color: ink(PALETTE[1]) }}><${Icon} name="cloud" size=${14} /> API · pay per token</p>
        <div class="v-stack">
          <${Slider} label="Input tokens / request" min=${100} max=${4000} step=${50} value=${inTok} onChange=${setInTok} format=${fmtInt} hint="at the guide's hypothetical $0.50 per 1M" />
          <${Slider} label="Output tokens / request" min=${50} max=${2000} step=${50} value=${outTok} onChange=${setOutTok} format=${fmtInt} hint="at the guide's hypothetical $2.00 per 1M" />
          <${Formula}>${fmtInt(inTok)} × $0.50/1M + ${fmtInt(outTok)} × $2.00/1M = ${money(perReq)} / request<//>
        </div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title" style=${{ color: ink(PALETTE[2]) }}><${Icon} name="server" size=${14} /> Self-hosted GPU · pay for time</p>
        <div class="v-stack">
          <${Slider} label="GPU server price" min=${0.5} max=${4} step=${0.1} value=${gpuHour} onChange=${setGpuHour} format=${(v) => `$${v.toFixed(2)}/h`} hint=${`× 24 h × 30 days = ${money(gpuMonth)} / month`} />
          <${Slider} label="Requests one GPU can serve / month" min=${250000} max=${3000000} step=${50000} value=${capacity} onChange=${setCapacity} format=${fmtInt} hint="illustrative — more traffic needs another GPU" />
          <${Slider} label="Extra ops & engineering / month" min=${0} max=${3000} step=${100} value=${ops} onChange=${setOps} format=${(v) => money(v)} hint="the guide's simple break-even leaves this out" />
        </div>
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="chart-line" size=${14} /> Monthly cost as volume grows</p>
      <${CostChart} perReq=${perReq} gpuMonth=${gpuMonth} capacity=${capacity} ops=${ops} volume=${volume} breakEven=${breakEven} />
      <${Legend} items=${[{ label: 'API: grows with every request', color: PALETTE[1] }, { label: 'GPU: fixed per server, steps up when one GPU is not enough', color: PALETTE[2] }, { label: 'break-even', color: 'var(--ok)' }]} />
    </div>
    <${StatRow}>
      <${Stat} label="API bill / month" value=${money(apiBill)} hint=${`${fmtInt(volume)} × ${money(perReq)}`} tone=${apiWins ? 'ok' : undefined} />
      <${Stat} label="GPU bill / month" value=${money(selfBill)} hint=${`${gpus} GPU${gpus > 1 ? 's' : ''} × ${money(gpuMonth)}${ops ? ` + ${money(ops)} ops` : ''}`} tone=${apiWins ? undefined : 'ok'} />
      <${Stat} label="GPU cost per request" value=${money(selfBill / volume)} hint="falls as utilization rises" tone="warn" />
      <${Stat} label="Break-even volume" value=${breakEven == null ? 'never' : fmtInt(breakEven)} hint=${breakEven == null ? 'one GPU’s capacity is cheaper via the API' : `${money(gpuMonth + ops)} ÷ ${money(perReq)}`} tone="info" />
      <${Stat} label="GPU utilization" value=${`${Math.round((volume / (gpus * capacity)) * 100)}%`} hint=${`of ${fmtInt(gpus * capacity)} requests capacity`} />
    <//>
    <${Callout} icon=${apiWins ? 'cloud' : 'server'} tone=${apiWins ? 'info' : 'ok'} title=${`At ${fmtInt(volume)} requests/month the ${apiWins ? 'API' : 'self-hosted GPU'} is cheaper:`}>
      ${money(Math.min(apiBill, selfBill))} vs ${money(Math.max(apiBill, selfBill))}. Simplified like the guide: it assumes equal model quality and request sizes and a GPU that keeps up with the traffic.
    <//>
  </div>`;
}

export default [
  { id: 'serving-paths', title: 'Two ways to serve the same request', icon: 'route',
    summary: 'Step through an API call and a self-hosted call side by side: provider GPUs vs Hugging Face → GGUF → Ollama → llama.cpp → your hardware.',
    guide: ['1. API vs Self-Hosting', '2. Local Models', '10. Important concepts to remember'], Component: ServingPathsScene },
  { id: 'vram', title: 'Will this model fit in your GPU memory?', icon: 'gauge',
    summary: 'Pick a model size, precision, context length and GPU to see weights, KV cache and overhead stack up — and how many layers must spill to system RAM.',
    guide: ['4. GPU Memory (VRAM)', '9. How to choose a model based on available hardware', '6. INT8 and 4-bit Quantization'], Component: VramScene },
  { id: 'quantize', title: 'Quantize a block of weights', icon: 'binary',
    summary: 'Squeeze 16 weights into INT8, 4-bit or fewer codes, watch each value snap to the nearest level, and see why outliers and block sizes matter.',
    guide: ['5. Quantization', '6. INT8 and 4-bit Quantization', 'What is Q4_K_M?'], Component: QuantizationScene },
  { id: 'gguf', title: 'Open a GGUF file', icon: 'file-code',
    summary: 'Click through the sections of a GGUF file and switch between F16, Q8_0, Q6_K, Q5_K_M and Q4_K_M to see what changes — and what does not.',
    guide: ['3. GGUF', 'What does a GGUF file contain?', 'What is Q4_K_M?'], Component: GgufScene },
  { id: 'cost', title: 'GPU vs API: find the break-even point', icon: 'dollar-sign',
    summary: 'Move the monthly volume and prices to see when a fixed $720/month GPU beats paying $0.002 per API request — and when it does not.',
    guide: ['7. GPU vs API Cost', 'D. API vs GPU: Break-even calculation', 'E. When is self-hosting actually cheaper?'], Component: CostScene },
];
