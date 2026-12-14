import {
  html, useMemo, useState, useRef, Icon, cx, clamp,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Timeline, PlayControls, useStepper, useUid, PALETTE,
} from '../kit.js';
import { fmtInt } from '../../lib/util.js';

/* ------------------------------------------------ 1. request lifecycle */

const LIFECYCLE_NODES = [
  { id: 'prompt', x: 95, y: 115, w: 150, label: 'User prompt', sub: '“Explain how RAG works”', tone: 'muted' },
  { id: 'tok', x: 275, y: 115, w: 150, label: 'Tokenizer', sub: 'text → token IDs', icon: 'scissors', tone: 'accent' },
  { id: 'emb', x: 470, y: 115, w: 180, label: 'Embeddings', sub: '+ positional information', icon: 'binary', tone: 'violet' },
  { id: 'tf', x: 690, y: 115, w: 180, label: 'Transformer layers', sub: 'self-attention + FFN', icon: 'layers', tone: 'info' },
  { id: 'probs', x: 935, y: 115, w: 164, label: 'Next-token probs', sub: 'logits → softmax', icon: 'chart-no-axes-combined', tone: 'ok' },
  { id: 'sample', x: 935, y: 265, w: 164, label: 'Sampling', sub: 'temperature · top-p', icon: 'dices', tone: 'pink' },
  { id: 'kv', x: 690, y: 265, w: 180, h: 62, label: 'KV cache', sub: '+ the new token’s K,V', icon: 'database', tone: 'warn', shape: 'cylinder' },
  { id: 'out', x: 1170, y: 265, w: 150, label: 'Final response', sub: 'token IDs → text', icon: 'message-circle', tone: 'muted' },
];
const LIFECYCLE_EDGES = [
  { from: 'prompt', to: 'tok' },
  { from: 'tok', to: 'emb' },
  { from: 'emb', to: 'tf' },
  { from: 'tf', to: 'probs' },
  { from: 'probs', to: 'sample' },
  { from: 'sample', to: 'kv', label: 'append' },
  { from: 'kv', to: 'tf', label: 'reuse K,V', labelDx: -44 },
  { from: 'sample', to: 'out', label: 'stop token', labelDy: -20 },
];
const LIFECYCLE_STEPS = [
  { title: 'User prompt', nodes: ['prompt'], edges: [], body: 'Everything starts as plain text such as “Explain how RAG works”. The model never reads characters directly — it needs numbers.' },
  { title: 'Tokenization', nodes: ['prompt', 'tok'], edges: ['prompt>tok'], body: 'A tokenizer (for example BPE) splits the text into tokens and maps each one to an integer ID. Token counts drive API cost and what fits in the context window.' },
  { title: 'Embeddings + positional information', nodes: ['tok', 'emb'], edges: ['tok>emb'], body: 'Each token ID looks up a learned vector. Positional information is added so the model knows the order of tokens — attention on its own does not.' },
  { title: 'Transformer architecture', nodes: ['emb', 'tf'], edges: ['emb>tf'], body: 'Stacked layers apply self-attention (every token weighs the others through Query·Key scores) and feed-forward networks to build contextual representations. All of it must fit inside the context window.' },
  { title: 'Next-token probabilities', nodes: ['tf', 'probs'], edges: ['tf>probs'], body: 'The last layer produces a score (logit) for every token in the vocabulary; softmax turns the scores into probabilities.' },
  { title: 'Sampling', nodes: ['probs', 'sample'], edges: ['probs>sample'], body: 'Temperature reshapes the probabilities, top-p trims the candidate pool, and one token is picked.' },
  { title: 'Repeat per token, with the KV cache', nodes: ['sample', 'kv', 'tf'], edges: ['sample>kv', 'kv>tf'], body: 'The chosen token is appended and the loop runs again. Each layer has kept the Keys and Values of earlier tokens in the KV cache, so the next pass only computes the new token instead of the whole sequence.' },
  { title: 'Stop and respond', nodes: ['sample', 'out'], edges: ['sample>out'], body: 'When the model samples a stop token or hits the length limit, the loop ends and the generated token IDs are decoded into readable text.' },
];

function LifecycleLoop() {
  const id = useUid('lc');
  // circular arrow in the middle of the loop: a 300° arc ending at the top-left, travelling clockwise
  return html`<g class="dg-region" aria-hidden="true">
    <defs>
      <marker id=${id} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" class="dg-region__tip" />
      </marker>
    </defs>
    <rect x="584" y="65" width="452" height="250" rx="22" />
    <text x="596" y="55" class="dg-region__label">Generation loop · runs once for every new token</text>
    <g transform="translate(817,179)">
      <path class="dg-region__cycle" d="M 10 -17.3 A 20 20 0 1 1 -10 -17.3" marker-end=${`url(#${id})`} />
      <text y="42" text-anchor="middle" class="dg-region__note">repeat per token</text>
    </g>
  </g>`;
}

function LifecycleScene() {
  return html`<${FlowStepper} nodes=${LIFECYCLE_NODES} edges=${LIFECYCLE_EDGES} steps=${LIFECYCLE_STEPS} width=${1260} height=${330} minWidth=${760}
    underlay=${html`<${LifecycleLoop} />`} label="LLM request lifecycle: the prompt is tokenized and embedded once, then a generation loop repeats for every new token" />`;
}

/* ------------------------------------------------ 2. tokenizer + context budget */

const SUFFIXES = ['ization', 'ation', 'ments', 'ment', 'ness', 'ing', 'ers', 'ed', 'er', 'ly', 'able', 'ize', 's'];
const COMMON = new Set(['the', 'and', 'for', 'are', 'with', 'this', 'that', 'you', 'not', 'have', 'from', 'learning', 'model', 'models', 'token', 'tokens', 'about', 'would', 'there', 'their', 'what', 'which', 'when', 'your']);

function splitWord(word) {
  const lead = word.startsWith(' ') ? ' ' : '';
  const core = word.slice(lead.length);
  if (core.length <= 6 || COMMON.has(core.toLowerCase())) return [word];
  for (const suf of SUFFIXES) {
    if (core.toLowerCase().endsWith(suf) && core.length - suf.length >= 3) {
      const stem = core.slice(0, core.length - suf.length);
      const stems = stem.length > 7 ? [stem.slice(0, Math.ceil(stem.length / 2)), stem.slice(Math.ceil(stem.length / 2))] : [stem];
      return [lead + stems[0], ...stems.slice(1), core.slice(core.length - suf.length)];
    }
  }
  const parts = [];
  for (let i = 0; i < core.length; i += 5) parts.push(core.slice(i, i + 5));
  parts[0] = lead + parts[0];
  return parts;
}

function illustrativeTokens(text) {
  const pieces = text.match(/ ?[A-Za-z]+| ?\d{1,3}| ?[^\sA-Za-z\d]+|\s+/g) || [];
  return pieces.flatMap((p) => (/[A-Za-z]/.test(p) ? splitWord(p) : [p]));
}

const tokenId = (tok) => {
  let h = 2166136261;
  for (let i = 0; i < tok.length; i += 1) h = Math.imul(h ^ tok.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
};

const BUDGET = [
  { key: 'system', label: 'System instructions', value: 2000, tone: '#8b7bff' },
  { key: 'history', label: 'Previous conversation', value: 5000, tone: '#22c3d6' },
  { key: 'docs', label: 'Retrieved documents', value: 30000, tone: '#f5a524' },
  { key: 'question', label: 'Current user question', value: 500, tone: '#3ccf7a' },
  { key: 'output', label: 'Expected output allowance', value: 4000, tone: '#f0568c' },
];

function TokenizerScene() {
  const [text, setText] = useState('I am learning AI engineering. Tokenizers split playing into play + ing.');
  const [showIds, setShowIds] = useState(true);
  const [docs, setDocs] = useState(30000);
  const [limit, setLimit] = useState(32000);
  const tokens = useMemo(() => illustrativeTokens(text), [text]);
  const words = (text.match(/\S+/g) || []).length;
  const parts = BUDGET.map((b) => (b.key === 'docs' ? { ...b, value: docs } : b));
  const total = parts.reduce((a, b) => a + b.value, 0);
  const scale = Math.max(total, limit);
  const fits = total <= limit;

  return html`<div class="v-stack">
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="scissors" size=${14} /> Text → tokens → IDs</p>
        <label class="sr-only" for="tok-input">Text to tokenize</label>
        <textarea id="tok-input" rows="2" value=${text} onInput=${(e) => setText(e.currentTarget.value)}
          style=${{ width: '100%', resize: 'vertical', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', font: '14px/1.5 var(--font-mono)' }}></textarea>
        <div style=${{ margin: '10px 0 6px', lineHeight: 2.1 }}>
          ${tokens.map((t, i) => html`<span key=${i} class="v-token" style=${{ '--tone': PALETTE[i % PALETTE.length] }}>${t.replace(/ /g, '·')}${showIds && html`<small>${tokenId(t)}</small>`}</span>`)}
        </div>
        <div class="v-row" style=${{ justifyContent: 'space-between' }}>
          <${Toggle} label="Show token IDs" checked=${showIds} onChange=${setShowIds} />
          <span class="v-note">“·” marks a leading space. Illustrative split — real tokenizers (e.g. tiktoken cl100k_base) learn their own merges.</span>
        </div>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Characters" value=${fmtInt(text.length)} />
          <${Stat} label="Words" value=${fmtInt(words)} />
          <${Stat} label="Tokens" value=${fmtInt(tokens.length)} tone="accent" />
          <${Stat} label="Chars / token" value=${tokens.length ? (text.length / tokens.length).toFixed(1) : '—'} />
        <//>
        <${Callout} icon="lightbulb" title="BPE in one line:">
          start from characters, repeatedly merge frequent neighbours. Reusable pieces such as <code>play</code>, <code>ing</code>, <code>ed</code>, <code>er</code> let the tokenizer handle words it has never seen.
        <//>
      </div>
    </div>

    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> Context window budget — the guide's chatbot example</p>
      <div class="ctl-row" style=${{ marginBottom: '12px' }}>
        <${Slider} label="Retrieved documents" min=${0} max=${60000} step=${500} value=${docs} onChange=${setDocs} format=${(v) => `${fmtInt(v)} tokens`} />
        <div>
          <div class="ctl__top"><label>Model context limit</label></div>
          <${Segmented} label="Context limit" value=${limit} onChange=${setLimit} options=${[8000, 32000, 128000].map((v) => ({ value: v, label: `${v / 1000}K` }))} />
        </div>
      </div>
      <div style=${{ position: 'relative', height: '34px', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface-3)', display: 'flex' }}>
        ${parts.map((p) => html`<div key=${p.key} title=${`${p.label}: ${fmtInt(p.value)}`} style=${{ width: `${(p.value / scale) * 100}%`, background: p.tone, transition: 'width .3s' }}></div>`)}
        <div style=${{ position: 'absolute', top: 0, bottom: 0, left: `${(limit / scale) * 100}%`, width: '3px', background: fits ? 'var(--ok)' : 'var(--bad)' }} title="Context limit"></div>
      </div>
      <div class="legend" style=${{ marginTop: '8px' }}>
        ${parts.map((p) => html`<span key=${p.key}><i style=${{ background: p.tone }}></i>${p.label} · ${fmtInt(p.value)}</span>`)}
      </div>
      <div style=${{ marginTop: '10px' }}>
        <${Callout} icon=${fits ? 'check-circle' : 'alert-triangle'} tone=${fits ? 'ok' : 'bad'} title=${`${fmtInt(total)} of ${fmtInt(limit)} tokens.`}>
          ${fits ? 'The request fits in the context window.' : 'This request cannot fit as specified — reduce the input (fewer or smaller retrieved chunks) or choose a model with a larger context capacity.'}
        <//>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. self-attention */

const SENTENCE = ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'tired', '.'];
const AFFINITY = {
  it: { animal: 3.2, tired: 1.7, street: 0.9, it: 0.8, because: 0.5 },
  tired: { animal: 2.4, it: 2.3, was: 1.2 },
  was: { it: 2.2, tired: 1.6, animal: 0.9 },
  cross: { animal: 2.0, street: 2.1, "didn't": 1.3 },
  street: { cross: 2.0, the: 1.3 },
  "didn't": { animal: 1.6, cross: 1.8 },
  animal: { The: 1.8, animal: 1.2 },
  because: { "didn't": 1.4, tired: 1.0, cross: 0.8 },
};
const HEADS = [
  { value: 'coref', label: 'Subject–object head', note: 'links “it” to “animal”' },
  { value: 'local', label: 'Nearby-token head', note: 'focuses on neighbours' },
  { value: 'far', label: 'Long-distance head', note: 'reaches across the sentence' },
];

function attentionRow(head, i, causal) {
  const q = SENTENCE[i];
  const scores = SENTENCE.map((k, j) => {
    if (causal && j > i) return -Infinity;
    if (head === 'local') return -Math.abs(i - j) * 1.3 + (i === j ? 0.6 : 0);
    if (head === 'far') return Math.abs(i - j) * 0.45 - (j === SENTENCE.length - 1 ? 1 : 0);
    const a = AFFINITY[q] || {};
    return (a[k] ?? 0) + (i === j ? 0.7 : 0) - (k === '.' ? 1 : 0);
  });
  const max = Math.max(...scores);
  const exps = scores.map((s) => (s === -Infinity ? 0 : Math.exp(s - max)));
  const z = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / z);
}

function AttentionScene() {
  const [sel, setSel] = useState(7);
  const [head, setHead] = useState('coref');
  const [causal, setCausal] = useState(true);
  const matrix = useMemo(() => SENTENCE.map((_, i) => attentionRow(head, i, causal)), [head, causal]);
  const row = matrix[sel];
  const top = row.map((w, j) => ({ w, j })).sort((a, b) => b.w - a.w)[0];
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Attention head" value=${head} onChange=${setHead} options=${HEADS.map((h) => ({ value: h.value, label: h.label }))} />
      <${Toggle} label="Causal mask" hint="decoder LLMs only look at earlier tokens" checked=${causal} onChange=${setCausal} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="mouse-pointer-click" size=${14} /> Pick the token being processed (the Query)</p>
      <div class="v-row" style=${{ gap: '6px' }}>
        ${SENTENCE.map((t, i) => html`<button key=${i} type="button" class=${cx('v-chip', i === sel && 'is-on')} onClick=${() => setSel(i)}
          style=${{ '--tone': 'var(--phase)', cursor: 'pointer', boxShadow: `inset 0 -${Math.round(row[i] * 22)}px 0 color-mix(in srgb, var(--accent-2) 45%, transparent)` }}>${t}</button>`)}
      </div>
      <p class="v-note">Underline height = how much “${SENTENCE[sel]}” attends to each token. Strongest: <strong>${SENTENCE[top.j]}</strong> (${(top.w * 100).toFixed(0)}%).</p>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="table" size=${14} /> Attention weights (rows = Query, columns = Key)</p>
        <div style=${{ overflowX: 'auto' }}>
          <div style=${{ display: 'grid', gridTemplateColumns: `72px repeat(${SENTENCE.length}, minmax(30px, 1fr))`, gap: '2px', minWidth: '520px', fontSize: '11px' }}>
            <div></div>
            ${SENTENCE.map((t, j) => html`<div key=${`h${j}`} style=${{ textAlign: 'center', color: 'var(--muted)', overflow: 'hidden', whiteSpace: 'nowrap' }}>${t}</div>`)}
            ${matrix.map((r, i) => html`
              <div key=${`r${i}`} style=${{ textAlign: 'right', paddingRight: '6px', fontWeight: i === sel ? 700 : 500, color: i === sel ? 'var(--text)' : 'var(--muted)', cursor: 'pointer' }} onClick=${() => setSel(i)}>${SENTENCE[i]}</div>
              ${r.map((w, j) => html`<div key=${`c${i}-${j}`} onClick=${() => setSel(i)} title=${`${SENTENCE[i]} → ${SENTENCE[j]}: ${(w * 100).toFixed(1)}%`}
                style=${{ height: '24px', borderRadius: '4px', cursor: 'pointer', background: `color-mix(in srgb, var(--accent) ${Math.round(w * 100)}%, var(--surface-3))`, outline: i === sel ? '1px solid var(--phase)' : 'none' }}></div>`)}
            `)}
          </div>
        </div>
      </div>
      <div class="v-stack">
        <div class="v-formula">Attention(Q, K, V) = softmax(QKᵀ / √dₖ) · V</div>
        <${Bars} labelWidth="70px" items=${row.map((w, j) => ({ label: SENTENCE[j], value: w, highlight: j === top.j, dim: causal && j > sel }))} max=${1} format=${(v) => `${(v * 100).toFixed(0)}%`} />
        <p class="v-note">${HEADS.find((h) => h.value === head).note}. Real heads learn their own patterns — these weights are illustrative.</p>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. temperature & top-p */

const SKY = [
  { token: 'Blue', p: 0.7 },
  { token: 'Clear', p: 0.15 },
  { token: 'Beautiful', p: 0.1 },
  { token: 'Cloudy', p: 0.05 },
];

function distribution(T, topP) {
  const logits = SKY.map((s) => Math.log(s.p));
  const scaled = logits.map((z) => z / T);
  const m = Math.max(...scaled);
  const exps = scaled.map((z) => Math.exp(z - m));
  const sumE = exps.reduce((a, b) => a + b, 0);
  const probs = SKY.map((s, i) => ({ ...s, logit: logits[i], pt: exps[i] / sumE }));
  const sorted = [...probs].sort((a, b) => b.pt - a.pt);
  let cum = 0;
  const kept = new Set();
  for (const s of sorted) {
    if (cum >= topP - 1e-9) break;
    cum += s.pt;
    kept.add(s.token);
  }
  const keptMass = probs.filter((p) => kept.has(p.token)).reduce((a, b) => a + b.pt, 0);
  return probs.map((p) => ({ ...p, kept: kept.has(p.token), final: kept.has(p.token) ? p.pt / keptMass : 0 }));
}

function SamplingScene() {
  const [T, setT] = useState(1);
  const [topP, setTopP] = useState(0.9);
  const [tally, setTally] = useState({});
  const [last, setLast] = useState(null);
  const dist = useMemo(() => distribution(T, topP), [T, topP]);
  const draw = (n) => {
    const next = { ...tally };
    let pick = null;
    for (let k = 0; k < n; k += 1) {
      let r = Math.random();
      pick = dist.find((d) => d.kept && (r -= d.final) <= 0) || dist.find((d) => d.kept);
      next[pick.token] = (next[pick.token] || 0) + 1;
    }
    setTally(next);
    setLast(pick.token);
  };
  const totalDraws = Object.values(tally).reduce((a, b) => a + b, 0);
  const presets = [
    { value: 0.2, label: 'T 0.2 · code / JSON' },
    { value: 0.7, label: 'T 0.7 · balanced' },
    { value: 1, label: 'T 1.0 · original' },
    { value: 1.5, label: 'T 1.5 · creative' },
  ];
  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '15px' }}>
      Prompt: <span class="v-mono">The sky is</span> <span class="v-chip is-on" style=${{ '--tone': 'var(--phase)' }}>${last || '…'}</span>
      <span class="v-muted v-small"> — the guide's example distribution: Blue 70%, Clear 15%, Beautiful 10%, Cloudy 5%.</span>
    </div>
    <div class="ctl-row">
      <${Slider} label="Temperature (T)" min=${0.05} max=${2} step=${0.05} value=${T} onChange=${(v) => { setT(v); setTally({}); }} format=${(v) => v.toFixed(2)} hint="reshapes the distribution" />
      <${Slider} label="Top-p (nucleus)" min=${0.1} max=${1} step=${0.01} value=${topP} onChange=${(v) => { setTopP(v); setTally({}); }} format=${(v) => v.toFixed(2)} hint="filters the candidate pool" />
    </div>
    <${Segmented} label="Temperature presets" size="sm" value=${T} onChange=${(v) => { setT(v); setTally({}); }} options=${presets} />
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        <p class="v-panel__title">1 · After temperature: softmax(z / T)</p>
        <${Bars} labelWidth="84px" items=${dist.map((d) => ({ label: d.token, value: d.pt, dim: !d.kept, valueLabel: `${(d.pt * 100).toFixed(1)}%` }))} max=${1} />
        <div class="v-formula" style=${{ marginTop: '10px' }}>P(tokenᵢ) = exp(zᵢ/T) / Σⱼ exp(zⱼ/T)</div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title">2 · After top-p = ${topP.toFixed(2)}: renormalised pool</p>
        <${Bars} labelWidth="84px" items=${dist.map((d) => ({ label: d.kept ? d.token : `${d.token} ✕`, value: d.final, dim: !d.kept, color: 'ok', valueLabel: d.kept ? `${(d.final * 100).toFixed(1)}%` : 'excluded' }))} max=${1} />
        <p class="v-note">Keeps the smallest set of top tokens whose cumulative probability reaches ${Math.round(topP * 100)}%.</p>
      </div>
    </div>
    <div class="v-row">
      <${Button} icon="dices" variant="primary" onClick=${() => draw(1)}>Sample next token</${Button}>
      <${Button} icon="repeat" onClick=${() => draw(50)}>Sample 50×</${Button}>
      <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => { setTally({}); setLast(null); }}>Reset</${Button}>
      ${totalDraws > 0 && html`<span class="v-small v-muted">${totalDraws} draws: ${SKY.map((s) => `${s.token} ${tally[s.token] || 0}`).join(' · ')}</span>`}
    </div>
  </div>`;
}

/* ------------------------------------------------ 5. KV cache */

const KV_TOKENS = ['I', 'love', 'learning', 'AI', 'every', 'single', 'day', 'with', 'my', 'team'];

function KvCell({ kind, label }) {
  const bg = kind === 'new' ? 'var(--warn)' : kind === 'recalc' ? 'var(--bad)' : 'var(--accent-2)';
  return html`<span title=${`${label}: ${kind === 'cached' ? 'reused from cache' : kind === 'recalc' ? 'recalculated' : 'calculated'}`}
    style=${{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '46px', height: '24px', padding: '0 6px', borderRadius: '6px', fontSize: '11.5px', fontWeight: 600,
      background: `color-mix(in srgb, ${bg} ${kind === 'cached' ? 22 : 70}%, transparent)`, border: `1px solid ${bg}`, color: kind === 'cached' ? 'var(--text-2)' : '#fff' }}>${label}</span>`;
}

function KvScene() {
  const [len, setLen] = useState(4);
  const tokens = KV_TOKENS.slice(0, len);
  const stepper = useStepper(len, { interval: 1400 });
  const t = stepper.step + 1;
  const without = (t * (t + 1)) / 2;
  const withCache = t;
  const grid = (cached) => html`<div class="v-stack" style=${{ gap: '6px' }}>
    ${tokens.slice(0, t).map((_, s) => html`<div key=${s} class="v-row" style=${{ gap: '4px', opacity: s === t - 1 ? 1 : 0.55 }}>
      <span class="v-small v-muted" style=${{ width: '52px' }}>Step ${s + 1}</span>
      ${tokens.slice(0, s + 1).map((tok, i) => html`<${KvCell} key=${i} label=${tok} kind=${i === s ? 'new' : cached ? 'cached' : 'recalc'} />`)}
    </div>`)}
  </div>`;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${PlayControls} stepper=${stepper} />
      <div style=${{ minWidth: '240px' }}>
        <${Slider} label="Tokens to generate" min=${4} max=${10} value=${len} onChange=${(v) => { setLen(v); stepper.reset(); }} hint="the guide's example uses “I love learning AI”" />
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        <p class="v-panel__title" style=${{ color: 'color-mix(in srgb, var(--bad) 75%, var(--text))' }}><${Icon} name="repeat" size=${14} /> Without KV cache — recompute everything</p>
        ${grid(false)}
      </div>
      <div class="v-panel">
        <p class="v-panel__title" style=${{ color: 'color-mix(in srgb, var(--accent-2) 75%, var(--text))' }}><${Icon} name="database" size=${14} /> With KV cache — compute only the new token</p>
        ${grid(true)}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="K/V computations without cache" value=${fmtInt(without)} hint="1 + 2 + … + t (grows quadratically)" tone="bad" />
      <${Stat} label="K/V computations with cache" value=${fmtInt(withCache)} hint="one new token per step" tone="info" />
      <${Stat} label="Work saved" value=${`${Math.round((1 - withCache / without) * 100)}%`} tone="ok" />
      <${Stat} label="Tokens held in cache" value=${fmtInt(t)} hint="memory grows with sequence × layers × requests" tone="warn" />
    <//>
    <${Callout} icon="alert-triangle" tone="warn" title="Trade-off:">
      the cache saves compute but consumes GPU memory — long conversations and many concurrent requests mean more Keys and Values to store.
    <//>
  </div>`;
}

/* ------------------------------------------------ 6. reasoning models */

const EFFORTS = [
  { value: 'none', label: 'Traditional LLM', reasoning: 0, steps: [] },
  { value: 'low', label: 'Reasoning · low', reasoning: 250, steps: ['Understand the problem'] },
  { value: 'medium', label: 'Reasoning · medium', reasoning: 900, steps: ['Understand the problem', 'Break it into subproblems: 3 × 4 = 12 smaller boxes', 'Evaluate: 12 × 2 = 24 balls'] },
  { value: 'high', label: 'Reasoning · high', reasoning: 2600, steps: ['Understand the problem', 'Break it into subproblems: 3 × 4 = 12 smaller boxes', 'Explore another path: 4 × 2 = 8 balls per box, × 3 boxes', 'Evaluate both results: 12 × 2 = 24 and 8 × 3 = 24', 'Produce the final answer'] },
];

function ReasoningScene() {
  const [effort, setEffort] = useState('medium');
  const e = EFFORTS.find((x) => x.value === effort);
  const speed = 60;
  const prefill = 0.4;
  const answerTokens = 40;
  const reasonS = e.reasoning / speed;
  const answerS = answerTokens / speed;
  const total = prefill + reasonS + answerS;
  const maxTotal = prefill + EFFORTS[3].reasoning / speed + answerS;
  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14.5px' }}>
      <strong>Question from the guide:</strong> “You have 3 boxes. Each box contains 4 smaller boxes. Each smaller box contains 2 balls. How many balls are there?”
    </div>
    <${Segmented} label="Reasoning effort" value=${effort} onChange=${setEffort} options=${EFFORTS.map((x) => ({ value: x.value, label: x.label }))} />
    <${Timeline} total=${Math.ceil(maxTotal)} unit="s" labelWidth="110px" rows=${[
      { label: 'Read prompt', segments: [{ start: 0, end: prefill, label: 'prefill', tone: 'muted' }] },
      { label: 'Think (hidden)', segments: e.reasoning ? [{ start: prefill, end: prefill + reasonS, label: `${fmtInt(e.reasoning)} reasoning tokens`, tone: 'violet', ghost: true }] : [] },
      { label: 'Answer', segments: [{ start: prefill + reasonS, end: total, label: 'answer', tone: 'ok' }] },
    ]} markers=${[{ at: total, label: `${total.toFixed(1)}s`, tone: 'warn' }]} />
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="brain" size=${14} /> What the extra computation is spent on</p>
        ${e.steps.length
          ? html`<ol style=${{ margin: 0, paddingLeft: '20px' }}>${e.steps.map((s) => html`<li key=${s}>${s}</li>`)}</ol>`
          : html`<p class="v-muted" style=${{ margin: 0 }}>Answers directly: 3 × 4 × 2 = 24. Fast — and fine for simple questions.</p>`}
        <p style=${{ margin: '10px 0 0' }}>Answer: <strong>24 balls</strong></p>
      </div>
      <${StatRow}>
        <${Stat} label="Time to answer" value=${`${total.toFixed(1)}s`} tone="warn" />
        <${Stat} label="Tokens generated" value=${fmtInt(e.reasoning + answerTokens)} hint="reasoning + answer" tone="accent" />
      <//>
    </div>
    <${Callout} icon="lightbulb">
      More reasoning effort can help on complex, multi-step problems but adds latency and token usage — and reasoning models can still be wrong, so evaluate them. Timings are illustrative.
    <//>
  </div>`;
}

export default [
  { id: 'lifecycle', title: 'Follow one request through an LLM', icon: 'route', summary: 'Step through the request lifecycle from the guide: prompt → tokens → vectors → attention → probabilities → sampled tokens → text.', guide: ['1. How all these concepts fit together', '9. How these concepts connect'], Component: LifecycleScene },
  { id: 'tokens', title: 'Tokens, token counts and the context window', icon: 'scissors', summary: 'Type anything to see an illustrative token split, then check whether the guide’s chatbot request fits a context window.', guide: ['2. Tokenization and token counting', '5. Context windows'], Component: TokenizerScene },
  { id: 'attention', title: 'Self-attention: what does “it” look at?', icon: 'eye', summary: 'Pick a token and an attention head to see how Query·Key scores become weights over the other tokens.', guide: ['4. Self-attention and positional information', '3. Transformer architecture'], Component: AttentionScene },
  { id: 'sampling', title: 'Temperature and top-p pick the next token', icon: 'dices', summary: 'Reshape the guide’s “The sky is …” distribution with temperature, trim it with top-p, then sample.', guide: ['7. Temperature and Top-p'], Component: SamplingScene },
  { id: 'kv-cache', title: 'KV cache: reuse instead of recompute', icon: 'database', summary: 'Generate “I love learning AI…” token by token and compare the work with and without a KV cache.', guide: ['6. KV Cache'], Component: KvScene },
  { id: 'reasoning', title: 'Reasoning models trade time for thinking', icon: 'brain', summary: 'Compare a direct answer with low, medium and high reasoning effort on the guide’s box-counting question.', guide: ['8. Reasoning models'], Component: ReasoningScene },
];
