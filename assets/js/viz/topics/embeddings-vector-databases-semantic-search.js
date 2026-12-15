import {
  html, useEffect, useMemo, useRef, useState, Icon, clamp,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Callout, Badge, PlayControls,
  useStepper, scrollFocusable, PALETTE,
} from '../kit.js';
import { fmtInt, fmtNum } from '../../lib/util.js';

/* ------------------------------------------------ shared math + bits */

const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const norm = (a) => Math.sqrt(dot(a, a));
const cosine = (a, b) => dot(a, b) / (norm(a) * norm(b));
const l2 = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));
const l1 = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0);
const fmtSigned = (v, d = 2) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
const panelTitle = (icon, text) => html`<p class="v-panel__title"><${Icon} name=${icon} size=${14} /> ${text}</p>`;

/* Scroll container that is keyboard-focusable only while its content overflows (either axis). */
function ScrollBox({ as = 'div', label, class: cls, style, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0;
    else el.removeAttribute('tabindex');
  });
  return html`<${as} ref=${ref} class=${cls} style=${style} role="group" aria-label=${label}>${children}</${as}>`;
}

function DivBar({ value, max = 1 }) {
  const pct = clamp(Math.abs(value) / max, 0, 1) * 50;
  return html`<div style=${{ position: 'relative', height: '12px', borderRadius: '6px', background: 'var(--surface-3)', minWidth: '60px' }} aria-hidden="true">
    <div style=${{ position: 'absolute', left: 'calc(50% - 0.75px)', top: '-3px', bottom: '-3px', width: '1.5px', background: 'var(--border-strong)' }}></div>
    <div style=${{ position: 'absolute', top: 0, bottom: 0, borderRadius: '6px', [value >= 0 ? 'left' : 'right']: '50%', width: `${pct}%`, background: value >= 0 ? 'var(--ok)' : 'var(--bad)', transition: 'width .3s' }}></div>
  </div>`;
}

/* ------------------------------------------------ 1. mini RAG retrieval system */

const RAG_NODES = [
  { id: 'docs', x: 95, y: 62, w: 170, label: 'Documents', sub: 'PDF · Markdown', icon: 'file-text', tone: 'muted' },
  { id: 'split', x: 320, y: 62, w: 200, label: 'Text splitter', sub: '300 chars · 50 overlap', icon: 'scissors', tone: 'accent' },
  { id: 'embed', x: 545, y: 195, w: 210, label: 'Embedding model', sub: 'text-embedding-3-small', icon: 'binary', tone: 'violet' },
  { id: 'db', x: 815, y: 195, w: 230, h: 74, label: 'PostgreSQL + pgvector', sub: 'VECTOR(1536) · HNSW', icon: 'database', tone: 'info', shape: 'cylinder' },
  { id: 'user', x: 95, y: 330, w: 170, label: 'User question', sub: '“How does my app…”', icon: 'user', tone: 'muted' },
  { id: 'llm', x: 545, y: 330, w: 210, label: 'LLM', sub: 'answers from context', icon: 'bot', tone: 'ok' },
  { id: 'topk', x: 815, y: 330, w: 230, label: 'Top-K chunks', sub: 'ORDER BY <=> LIMIT 3', icon: 'list', tone: 'warn' },
];
const RAG_EDGES = [
  { from: 'docs', to: 'split' },
  { from: 'split', to: 'embed', label: 'chunks' },
  { from: 'user', to: 'embed', label: 'query text' },
  { from: 'embed', to: 'db' },
  { from: 'db', to: 'topk', label: 'similarity search' },
  { from: 'topk', to: 'llm' },
  { from: 'llm', to: 'user', label: 'grounded answer' },
];
const RAG_STEPS = [
  { title: 'A · Load documents', nodes: ['docs'], edges: [], body: 'Process A (ingestion) runs ahead of time: load PDFs and Markdown files and extract their text.' },
  { title: 'A · Split into chunks', nodes: ['docs', 'split'], edges: ['docs>split'], body: 'RecursiveCharacterTextSplitter(chunk_size=300, chunk_overlap=50) cuts the text into focused, slightly overlapping chunks. Each keeps metadata such as source, section and page.' },
  { title: 'A · Embed every chunk', nodes: ['split', 'embed'], edges: ['split>embed'], body: 'text-embedding-3-small turns each chunk into a 1,536-dimension vector: Chunk 1 → Embedding 1, Chunk 2 → Embedding 2, …' },
  { title: 'A · Store and index', nodes: ['embed', 'db'], edges: ['embed>db'], body: 'Each row holds the content, its VECTOR(1536) embedding and JSONB metadata. An HNSW index makes later searches approximate but fast.' },
  { title: 'B · A user asks', nodes: ['user'], edges: [], body: 'Process B runs for every question: “How does my app authenticate with SkyCast?”' },
  { title: 'B · Embed the question', nodes: ['user', 'embed'], edges: ['user>embed'], body: 'The same embedding model turns the question into a query vector. Vectors from different models live in different spaces and cannot be compared.' },
  { title: 'B · Similarity search', nodes: ['embed', 'db'], edges: ['embed>db'], body: 'pgvector compares the query vector with the stored ones: ORDER BY embedding <=> query LIMIT 3. A lower cosine distance means more similar.' },
  { title: 'B · Top-K chunks come back', nodes: ['db', 'topk'], edges: ['db>topk'], body: 'The three nearest chunks return with their text and metadata, so the answer can cite its sources.' },
  { title: 'B · Generate the answer', nodes: ['topk', 'llm', 'user'], edges: ['topk>llm', 'llm>user'], body: 'The chunks go into the prompt as context and the LLM answers using only that context. The database found nearby vectors — it never “understood” the question.' },
];

function MiniRagScene() {
  return html`<${FlowStepper} nodes=${RAG_NODES} edges=${RAG_EDGES} steps=${RAG_STEPS} width=${950} height=${380} minWidth=${660} label="Mini RAG retrieval system: ingestion and query" />`;
}

/* ------------------------------------------------ 2. embeddings */

const SENTENCES = [
  { id: 's1', text: 'I love programming.', vec: [0.82, 0.24, 0.91, 0.12, 0.45] },
  { id: 's2', text: 'I enjoy writing code.', vec: [0.8, 0.27, 0.89, 0.15, 0.43] },
  { id: 's3', text: 'The weather is very cold today.', vec: [-0.42, 0.91, -0.16, 0.73, -0.28] },
];
const EMB_QUERY = { text: 'Coding is my hobby.', vec: [0.78, 0.3, 0.86, 0.18, 0.4] };
const otherModel = (v) => [-v[3], v[0], -v[4], v[1], v[2]];

function VecCells({ vec, selected }) {
  return html`<div style=${{ display: 'grid', gridTemplateColumns: `repeat(${vec.length}, minmax(36px, 1fr))`, gap: '3px', borderRadius: '7px',
    outline: selected ? '2px solid var(--phase)' : 'none', outlineOffset: '2px' }}>
    ${vec.map((v, i) => html`<span key=${i} title=${`dimension ${i + 1}: ${v}`}
      style=${{ textAlign: 'center', padding: '3px 0', borderRadius: '5px', font: '600 11.5px var(--font-mono)', color: 'var(--text)',
        background: `color-mix(in srgb, ${v >= 0 ? 'var(--accent-2)' : 'var(--bad)'} ${Math.round(Math.abs(v) * 55)}%, var(--surface))`,
        border: '1px solid color-mix(in srgb, var(--border) 70%, transparent)' }}>${fmtSigned(v)}</span>`)}
  </div>`;
}

const STORAGE_DIMS = [256, 512, 1536, 3072];
const STORAGE_ROWS = [10000, 100000, 1000000, 10000000];

const fmtCompact = (v) => (v >= 1e9 ? `${fmtNum(v / 1e9, 1)} B` : v >= 1e6 ? `${fmtNum(v / 1e6, 1)} M` : fmtInt(v));

function fmtBytes(b) {
  if (b >= 1e9) return `${fmtNum(b / 1e9, 1)} GB`;
  if (b >= 1e6) return `${fmtNum(b / 1e6, 1)} MB`;
  return `${fmtNum(b / 1e3, 1)} KB`;
}

function EmbeddingsScene() {
  const [mismatch, setMismatch] = useState(false);
  const [sel, setSel] = useState('s1');
  const [dims, setDims] = useState(1536);
  const [rows, setRows] = useState(1000000);
  const q = mismatch ? otherModel(EMB_QUERY.vec) : EMB_QUERY.vec;
  const scored = SENTENCES.map((s) => ({ ...s, cos: cosine(q, s.vec) }));
  const best = [...scored].sort((a, b) => b.cos - a.cos)[0];
  const d = scored.find((s) => s.id === sel);
  const prods = q.map((v, i) => v * d.vec[i]);
  const perVector = 4 * dims + 8;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <span class="v-small v-muted">Document vectors are the guide’s illustrative 5-D values (the query’s is made up the same way). Real models output 1,536 or 3,072 numbers.</span>
      <${Toggle} label="Embed the query with a different model" hint="documents stay in text-embedding-3-small" checked=${mismatch} onChange=${setMismatch} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('binary', 'Text → embedding vector')}
        <div class="v-stack" style=${{ gap: '10px' }}>
          <div>
            <div class="v-row" style=${{ gap: '8px', marginBottom: '4px' }}><${Badge} tone=${mismatch ? 'bad' : 'warn'}>query${mismatch ? ' · other model' : ''}<//><span class="v-small">“${EMB_QUERY.text}”</span></div>
            <${VecCells} vec=${q} />
          </div>
          ${SENTENCES.map((s) => html`<div key=${s.id}>
            <div class="v-row" style=${{ gap: '8px', marginBottom: '4px' }}><${Badge} tone="info">document<//><span class="v-small">“${s.text}”</span></div>
            <${VecCells} vec=${s.vec} selected=${sel === s.id} />
          </div>`)}
        </div>
      </div>
      <div class="v-panel" aria-live="polite">
        ${panelTitle('compass', 'Cosine similarity with the query')}
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${scored.map((s) => html`<button key=${s.id} type="button" onClick=${() => setSel(s.id)} aria-pressed=${sel === s.id}
            style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 54px', gap: '4px 10px', alignItems: 'center', textAlign: 'left', width: '100%', padding: '7px 10px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text)',
              border: `1px solid ${sel === s.id ? 'var(--phase)' : 'var(--border)'}`, background: sel === s.id ? 'color-mix(in srgb, var(--phase) 10%, var(--surface))' : 'var(--surface)' }}>
            <span class="v-small" style=${{ fontWeight: s.id === best.id ? 700 : 500 }}>${s.text}</span>
            <span class="v-mono" style=${{ textAlign: 'right' }}>${fmtSigned(s.cos, 3)}</span>
            <span style=${{ gridColumn: '1 / -1' }}><${DivBar} value=${s.cos} /></span>
          </button>`)}
        </div>
        <p class="v-note">${mismatch
          ? `Nonsense: “${best.text}” now looks closest. Vectors from another model use different coordinates — re-embed everything (and rebuild the index) when you switch models.`
          : 'Similar meaning → similar direction → high cosine. Pick a row to see the arithmetic.'}</p>
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('sigma', `How the score is computed · query vs “${d.text}”`)}
        <div style=${{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: '4px 10px', alignItems: 'center', fontSize: '12.5px' }}>
          ${prods.map((p, i) => html`
            <span key=${`l${i}`} class="v-mono v-muted">${fmtSigned(q[i])} × ${fmtSigned(d.vec[i])}</span>
            <${DivBar} key=${`b${i}`} value=${p} max=${1} />
            <span key=${`v${i}`} class="v-mono" style=${{ textAlign: 'right' }}>${fmtSigned(p, 3)}</span>`)}
        </div>
        <${ScrollBox} class="v-formula" label="Formula" style=${{ marginTop: '10px' }}>cos = ${fmtSigned(dot(q, d.vec), 3)} / (${norm(q).toFixed(3)} × ${norm(d.vec).toFixed(3)}) = ${fmtSigned(d.cos, 3)}<//>
      </div>
      <div class="v-panel">
        ${panelTitle('hard-drive', 'Why dimensions matter')}
        <div class="v-stack" style=${{ gap: '8px', marginBottom: '10px' }}>
          <div><div class="ctl__top"><label>Dimensions</label></div>
            <${Segmented} label="Dimensions" size="sm" value=${dims} onChange=${setDims} options=${STORAGE_DIMS.map((v) => ({ value: v, label: v === 1536 ? '1,536 · 3-small' : v === 3072 ? '3,072 · 3-large' : String(v) }))} /></div>
          <div><div class="ctl__top"><label>Stored chunks</label></div>
            <${Segmented} label="Stored chunks" size="sm" value=${rows} onChange=${setRows} options=${STORAGE_ROWS.map((v) => ({ value: v, label: v >= 1e6 ? `${v / 1e6}M` : `${v / 1e3}K` }))} /></div>
        </div>
        <${StatRow}>
          <${Stat} label="One vector" value=${fmtBytes(perVector)} hint="4 bytes × dims + 8 (pgvector)" />
          <${Stat} label="All vectors" value=${fmtBytes(perVector * rows)} hint="before any index" tone="accent" />
          <${Stat} label="Math per exact search" value=${fmtCompact(dims * rows)} hint="dims × rows multiply-adds" tone="warn" />
        <//>
        <p class="v-note">Reduced dimensions (supported by text-embedding-3 models) save storage and compute but may cost retrieval quality — evaluate before switching.</p>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. cosine vs dot vs euclidean */

const MET_DOCS = [
  { id: 'D1', name: 'Python programming tutorial', angle: 54.5, len: 0.8, color: PALETTE[3] },
  { id: 'D2', name: 'Introduction to Java', angle: 79.5, len: 1.8, color: PALETTE[2] },
  { id: 'D3', name: 'Weather forecast', angle: 113, len: 1.0, color: PALETTE[4] },
];
const toVec = (deg, len) => [Math.cos((deg * Math.PI) / 180) * len, Math.sin((deg * Math.PI) / 180) * len];
const rankOf = (vals, desc) => {
  const order = vals.map((v, i) => ({ v, i })).sort((a, b) => (desc ? b.v - a.v : a.v - b.v));
  const r = [];
  order.forEach((o, k) => { r[o.i] = k + 1; });
  return r;
};

function Arrow({ v, color, label, S, O, width = 2.4, dash }) {
  const x = O + v[0] * S;
  const y = O - v[1] * S;
  const len = Math.hypot(x - O, y - O) || 1;
  const ux = (x - O) / len;
  const uy = (y - O) / len;
  const head = `${x},${y} ${x - ux * 10 - uy * 5},${y - uy * 10 + ux * 5} ${x - ux * 10 + uy * 5},${y - uy * 10 - ux * 5}`;
  return html`<g>
    <line x1=${O} y1=${O} x2=${x - ux * 6} y2=${y - uy * 6} stroke-width=${width} stroke-linecap="round" stroke-dasharray=${dash} style=${{ stroke: color }} />
    <polygon points=${head} style=${{ fill: color }} />
    <text x=${x + ux * 14} y=${y + uy * 14 + 4} text-anchor="middle" style=${{ font: '700 12px var(--font-sans)', fill: 'var(--text)' }}>${label}</text>
  </g>`;
}

function MetricsScene() {
  const [qAngle, setQAngle] = useState(30);
  const [qLen, setQLen] = useState(1);
  const [normed, setNormed] = useState(false);
  const [sel, setSel] = useState('D1');
  const Q = toVec(qAngle, normed ? 1 : qLen);
  const docs = MET_DOCS.map((d) => {
    const v = toVec(d.angle, normed ? 1 : d.len);
    return { ...d, v, cos: cosine(Q, v), dot: dot(Q, v), dist: l2(Q, v) };
  });
  const ranks = { cos: rankOf(docs.map((d) => d.cos), true), dot: rankOf(docs.map((d) => d.dot), true), dist: rankOf(docs.map((d) => d.dist), false) };
  const agree = docs.every((_, i) => ranks.cos[i] === ranks.dot[i] && ranks.cos[i] === ranks.dist[i]);
  const s = docs.find((d) => d.id === sel);
  const S = 70;
  const O = 150;
  const a0 = (qAngle * Math.PI) / 180;
  const a1 = (s.angle * Math.PI) / 180;
  const R = 30;
  const delta = ((s.angle - qAngle + 540) % 360) - 180;
  const arc = `M${O + Math.cos(a0) * R},${O - Math.sin(a0) * R} A${R},${R} 0 0 ${delta > 0 ? 0 : 1} ${O + Math.cos(a1) * R},${O - Math.sin(a1) * R}`;
  const cell = (k, i, val) => html`<td class="v-mono" style=${{ padding: '6px', textAlign: 'right', whiteSpace: 'nowrap' }}>${val}
    <span style=${{ display: 'inline-block', minWidth: '26px', marginLeft: '6px', padding: '0 5px', borderRadius: '6px', fontSize: '11.5px', fontWeight: 700, textAlign: 'center',
      color: ranks[k][i] !== ranks.cos[i] ? 'color-mix(in srgb, var(--warn) 60%, var(--text))' : 'var(--text-2)', background: ranks[k][i] !== ranks.cos[i] ? 'color-mix(in srgb, var(--warn) 16%, transparent)' : 'var(--surface-3)' }}>#${ranks[k][i]}</span></td>`;
  return html`<div class="v-stack">
    <div class="ctl-row">
      <${Slider} label="Query direction" min=${0} max=${359} value=${qAngle} onChange=${setQAngle} format=${(v) => `${v}°`} hint="“How to learn Python?”" />
      ${normed
        ? html`<div class="v-small v-muted">Normalized: every vector has length 1, so only direction matters.</div>`
        : html`<${Slider} label="Query length (magnitude)" min=${0.4} max=${1.8} step=${0.05} value=${qLen} onChange=${setQLen} format=${(v) => v.toFixed(2)} />`}
      <${Toggle} label="Normalize all vectors" hint="like OpenAI embeddings" checked=${normed} onChange=${setNormed} />
    </div>
    <div class="v-split">
      <div class="v-panel" style=${{ display: 'grid', placeItems: 'center' }}>
        <svg viewBox="0 0 300 300" style=${{ width: '100%', maxWidth: '380px', display: 'block' }} role="img"
          aria-label=${`Query at ${qAngle} degrees; ${s.id} at ${s.angle} degrees; angle between them ${Math.abs(delta).toFixed(1)} degrees`}>
          <line x1="10" y1=${O} x2="290" y2=${O} style=${{ stroke: 'var(--border)' }} />
          <line x1=${O} y1="10" x2=${O} y2="290" style=${{ stroke: 'var(--border)' }} />
          <circle cx=${O} cy=${O} r=${S} fill="none" stroke-dasharray="4 4" style=${{ stroke: 'var(--border-strong)' }} />
          <text x=${O + S * 0.72} y=${O + S * 0.72 + 12} style=${{ font: '500 10.5px var(--font-sans)', fill: 'var(--muted)' }}>length 1</text>
          <path d=${arc} fill="none" stroke-width="2" style=${{ stroke: 'var(--phase)' }} />
          ${docs.map((d) => html`<${Arrow} key=${d.id} v=${d.v} color=${d.color} label=${d.id} S=${S} O=${O} width=${d.id === sel ? 3.2 : 2.2} />`)}
          <${Arrow} v=${Q} color="var(--text)" label="Q" S=${S} O=${O} width=${3} />
        </svg>
        <p class="v-note" style=${{ textAlign: 'center' }}>Angle between Q and ${s.id}: <strong>${Math.abs(delta).toFixed(1)}°</strong> → cos = ${fmtSigned(s.cos, 3)}</p>
      </div>
      <div class="v-stack">
        <div class="v-panel" style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
          ${panelTitle('table', 'Same candidates, three metrics')}
          <table style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '340px' }}>
            <thead>
              <tr style=${{ color: 'var(--muted)', fontSize: '12px', whiteSpace: 'nowrap' }}>
                <th style=${{ textAlign: 'left', padding: '4px 6px', fontWeight: 600 }}>Document</th>
                <th style=${{ textAlign: 'right', padding: '4px 6px', fontWeight: 600 }}>cosine ↑</th>
                <th style=${{ textAlign: 'right', padding: '4px 6px', fontWeight: 600 }}>dot ↑</th>
                <th style=${{ textAlign: 'right', padding: '4px 6px', fontWeight: 600 }}>L2 ↓</th>
              </tr>
            </thead>
            <tbody>
              ${docs.map((d, i) => html`<tr key=${d.id} onClick=${() => setSel(d.id)} style=${{ cursor: 'pointer', borderTop: '1px solid var(--border)', background: sel === d.id ? 'color-mix(in srgb, var(--phase) 10%, transparent)' : undefined }}>
                <td style=${{ padding: '6px' }}><button type="button" onClick=${() => setSel(d.id)} aria-pressed=${sel === d.id}
                  style=${{ border: 0, background: 'none', padding: 0, color: 'var(--text)', font: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                  <i aria-hidden="true" style=${{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '3px', background: d.color, marginRight: '6px' }}></i><strong>${d.id}</strong> ${d.name}</button></td>
                ${cell('cos', i, fmtSigned(d.cos, 2))}${cell('dot', i, fmtSigned(d.dot, 2))}${cell('dist', i, d.dist.toFixed(2))}
              </tr>`)}
            </tbody>
          </table>
          <p class="v-note">↑ higher = closer · ↓ lower = closer · #n = rank under that metric (amber = differs from cosine)</p>
        </div>
        <div aria-live="polite">
          <${Callout} icon=${agree ? 'check-circle' : 'alert-triangle'} tone=${agree ? 'ok' : 'warn'} title=${agree ? 'All three rankings agree.' : 'The rankings disagree.'}>
            ${agree
              ? (normed ? 'With unit-length vectors cosine, dot product and Euclidean distance always produce the same ranking.' : 'Here magnitude happens not to change the order — try another direction or length.')
              : 'Dot product rewards long vectors and Euclidean distance rewards nearby tips; cosine only looks at direction. Normalize to make them equivalent.'}
          <//>
        </div>
        <${ScrollBox} class="v-formula" label="Formula">cos(Q, ${s.id}) = Q·${s.id} / (‖Q‖ ‖${s.id}‖)<br />= ${fmtSigned(s.dot, 3)} / (${norm(Q).toFixed(2)} × ${norm(s.v).toFixed(2)}) = ${fmtSigned(s.cos, 3)}<//>
        <p class="v-note">Guide’s NumPy check: A = [1, 2, 3], B = [2, 3, 4] → 20 / (3.742 × 5.385) = ${cosine([1, 2, 3], [2, 3, 4]).toFixed(4)}. In pgvector: <code>${'<=>'}</code> = 1 − cosine, <code>${'<#>'}</code> = −dot, <code>${'<->'}</code> = L2.</p>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. chunking */

const CHUNK_SENTENCES = [
  { t: 'SkyCast authenticates every request with an API key.', topic: 'Authentication' },
  { t: 'The application sends the key in an X-API-Key header and receives JSON data.', topic: 'Authentication' },
  { t: 'An account can create multiple keys and revoke any of them later.', topic: 'Authentication' },
  { t: 'Keys are checked before the first forecast call.', topic: 'Authentication' },
  { t: 'API requests are sent to the regional endpoint.', topic: 'API configuration' },
  { t: 'Any request must use HTTPS; plain HTTP is not allowed.', topic: 'API configuration' },
  { t: 'All forecasts are retrieved using the GET /v1/forecast endpoint.', topic: 'Response fields' },
  { t: 'Every forecast has temperature and rainfall.', topic: 'Response fields' },
  { t: 'If a request fails with SC-403-INVALID-KEY, check that your API key is still active.', topic: 'Error handling' },
];
const CHUNK_PARAS = [[0, 1], [2, 3], [4, 5], [6, 7], [8]];
const CHUNK_DOC = CHUNK_PARAS.map((p) => p.map((i) => CHUNK_SENTENCES[i].t).join(' ')).join('\n\n');
const SENT_POS = (() => {
  let from = 0;
  return CHUNK_SENTENCES.map((s) => {
    const a = CHUNK_DOC.indexOf(s.t, from);
    from = a + s.t.length;
    return [a, a + s.t.length];
  });
})();

function trimRange(text, a, b) {
  while (a < b && /\s/.test(text[a])) a += 1;
  while (b > a && /\s/.test(text[b - 1])) b -= 1;
  return [a, b];
}

function fixedChunks(text, size, overlap) {
  const step = Math.max(1, size - overlap);
  const out = [];
  for (let i = 0; i < text.length; i += step) {
    out.push([i, Math.min(text.length, i + size)]);
    if (i + size >= text.length) break;
  }
  return out;
}

function mergeSplits(splits, size, overlap) {
  const out = [];
  let cur = [];
  let len = 0;
  splits.forEach((sp) => {
    const l = sp[1] - sp[0];
    if (len + l > size && cur.length) {
      out.push([cur[0][0], cur[cur.length - 1][1]]);
      while (cur.length && (len > overlap || len + l > size)) {
        len -= cur[0][1] - cur[0][0];
        cur.shift();
      }
    }
    cur.push(sp);
    len += l;
  });
  if (cur.length) out.push([cur[0][0], cur[cur.length - 1][1]]);
  return out;
}

/* Mirrors LangChain's RecursiveCharacterTextSplitter (keep_separator at the start of each piece). */
function recursiveChunks(text, size, overlap) {
  const seps = ['\n\n', '\n', ' ', ''];
  const split = (a, b, level) => {
    let li = level;
    while (seps[li] !== '' && !text.slice(a, b).includes(seps[li])) li += 1;
    const sep = seps[li];
    const pieces = [];
    if (sep === '') {
      for (let i = a; i < b; i += 1) pieces.push([i, i + 1]);
    } else {
      let cur = a;
      let idx = text.indexOf(sep, cur + 1);
      while (idx !== -1 && idx < b) {
        pieces.push([cur, idx]);
        cur = idx;
        idx = text.indexOf(sep, cur + sep.length);
      }
      pieces.push([cur, b]);
    }
    const chunks = [];
    let good = [];
    pieces.forEach((pc) => {
      if (pc[1] - pc[0] < size) good.push(pc);
      else {
        if (good.length) chunks.push(...mergeSplits(good, size, overlap));
        good = [];
        if (sep === '') chunks.push(pc);
        else chunks.push(...split(pc[0], pc[1], li + 1));
      }
    });
    if (good.length) chunks.push(...mergeSplits(good, size, overlap));
    return chunks;
  };
  return split(0, text.length, 0).map(([a, b]) => trimRange(text, a, b)).filter(([a, b]) => b > a);
}

function semanticChunks() {
  const out = [];
  CHUNK_SENTENCES.forEach((s, i) => {
    const last = out[out.length - 1];
    if (last && last.topic === s.topic) last.range[1] = SENT_POS[i][1];
    else out.push({ topic: s.topic, range: [SENT_POS[i][0], SENT_POS[i][1]] });
  });
  return out.map((c) => c.range);
}

const STRATEGIES = [
  { value: 'fixed', label: 'Fixed-size' },
  { value: 'overlap', label: 'Fixed + overlap' },
  { value: 'recursive', label: 'Recursive' },
  { value: 'semantic', label: 'Semantic' },
];
const STRATEGY_NOTES = {
  fixed: 'Cuts every N characters: predictable, but it slices through words and sentences.',
  overlap: 'Each chunk repeats the end of the previous one, so text near a boundary survives — at the cost of duplicate storage.',
  recursive: 'Tries paragraph breaks first, then lines, then spaces, so natural boundaries are kept whenever they fit. Overlap is built from whole pieces, so it only appears once a paragraph has to be split further (try a smaller chunk_size).',
  semantic: 'Groups sentences by topic (illustrative — real semantic chunkers compare sentence embeddings). Sizes vary with the content.',
};
const hatch = (c1, c2) => `repeating-linear-gradient(135deg, color-mix(in srgb, ${c1} 34%, transparent) 0 5px, color-mix(in srgb, ${c2} 34%, transparent) 5px 10px)`;

function ChunkingScene() {
  const [strategy, setStrategy] = useState('recursive');
  const [size, setSize] = useState(200);
  const [overlap, setOverlap] = useState(40);
  const [sel, setSel] = useState(null);
  const ov = strategy === 'fixed' || strategy === 'semantic' ? 0 : overlap;
  const chunks = useMemo(() => {
    if (strategy === 'semantic') return semanticChunks();
    if (strategy === 'recursive') return recursiveChunks(CHUNK_DOC, size, ov);
    return fixedChunks(CHUNK_DOC, size, ov);
  }, [strategy, size, ov]);
  const text = CHUNK_DOC;
  const cuts = new Set([0, text.length]);
  chunks.forEach(([a, b]) => { cuts.add(a); cuts.add(b); });
  const pts = [...cuts].sort((x, y) => x - y);
  const segs = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    segs.push({ a, b, cov: chunks.map((c, ci) => (c[0] <= a && c[1] >= b ? ci : -1)).filter((ci) => ci >= 0) });
  }
  const color = (ci) => PALETTE[ci % PALETTE.length];
  const midWord = chunks.slice(0, -1).filter(([, b]) => /\w/.test(text[b - 1] || '') && /\w/.test(text[b] || '')).length;
  const broken = SENT_POS.filter(([a, b]) => !chunks.some(([x, y]) => x <= a && y >= b)).length;
  const stored = chunks.reduce((s, [a, b]) => s + (b - a), 0);
  const original = text.replace(/\s+/g, ' ').length;
  const overhead = stored / original - 1;
  const active = sel != null && sel < chunks.length ? sel : null;

  return html`<div class="v-stack">
    <${Segmented} label="Chunking strategy" value=${strategy} onChange=${(v) => { setStrategy(v); setSel(null); }} options=${STRATEGIES} />
    ${strategy !== 'semantic' && html`<div class="ctl-row">
      <${Slider} label="chunk_size (characters)" min=${60} max=${400} step=${10} value=${size} onChange=${(v) => { setSize(v); setSel(null); }} format=${(v) => `${v} chars`} />
      ${strategy !== 'fixed' && html`<${Slider} label="chunk_overlap" min=${0} max=${100} step=${5} value=${overlap} onChange=${(v) => { setOverlap(v); setSel(null); }} format=${(v) => `${v} chars`} />`}
    </div>`}
    <p class="v-small v-muted" style=${{ margin: 0 }} aria-live="polite">${STRATEGY_NOTES[strategy]}</p>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('file-text', 'SkyCast developer guide')}
        <div style=${{ whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: 1.75, overflowWrap: 'anywhere' }}>
          ${segs.map((g) => {
            const piece = text.slice(g.a, g.b);
            if (!g.cov.length) return html`<span key=${g.a} class="v-muted">${piece}</span>`;
            const on = active == null || g.cov.includes(active);
            const style = g.cov.length > 1
              ? { background: hatch(color(g.cov[0]), color(g.cov[1])), borderBottom: '2px dashed var(--text-2)' }
              : { background: `color-mix(in srgb, ${color(g.cov[0])} 20%, transparent)`, borderBottom: `2px solid ${color(g.cov[0])}` };
            const quiet = { background: 'transparent', borderBottom: '2px solid var(--border)', color: 'var(--muted)' };
            return html`<span key=${g.a} style=${{ ...(on ? style : quiet), borderRadius: '3px' }}>${piece}</span>`;
          })}
        </div>
        <div class="legend" style=${{ marginTop: '10px' }}>
          <span><i style=${{ background: hatch('var(--text-2)', 'var(--muted)') }}></i>overlap (stored twice)</span>
          ${midWord > 0 && html`<span style=${{ color: 'var(--bad)' }}><${Icon} name="scissors" size=${13} /> ${midWord} cut${midWord === 1 ? '' : 's'} inside a word</span>`}
        </div>
      </div>
      <div class="v-stack">
        <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          <${Stat} label="Chunks" value=${chunks.length} tone="accent" />
          <${Stat} label="Avg size" value=${`${fmtInt(stored / chunks.length)} ch`} />
          <${Stat} label="Storage overhead" value=${`${overhead > 0.005 ? '+' : ''}${fmtNum(Math.max(0, overhead) * 100, 0)}%`} hint="duplicated overlap" tone=${overhead > 0.1 ? 'warn' : undefined} />
          <${Stat} label="Sentences split" value=${`${broken} / ${SENT_POS.length}`} hint="not whole in any chunk" tone=${broken ? 'bad' : 'ok'} />
        </div>
        <div class="v-panel" style=${{ maxHeight: '320px', overflowY: 'auto' }} tabindex="0" aria-label="Chunk list">
          ${panelTitle('list', 'One embedding per chunk')}
          <div class="v-stack" style=${{ gap: '6px' }}>
            ${chunks.map(([a, b], ci) => html`<button key=${`${a}-${b}`} type="button" onClick=${() => setSel(active === ci ? null : ci)} aria-pressed=${active === ci}
              style=${{ textAlign: 'left', width: '100%', padding: '7px 10px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text)', background: 'var(--surface)',
                border: `1px solid ${active === ci ? color(ci) : 'var(--border)'}`, borderLeft: `4px solid ${color(ci)}` }}>
              <span class="v-small" style=${{ fontWeight: 700 }}>Chunk ${ci + 1}</span><span class="v-small v-muted"> · ${b - a} chars</span>
              <span class="v-small" style=${{ display: 'block', color: 'var(--text-2)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>${text.slice(a, b)}</span>
            </button>`)}
          </div>
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="No universal chunk size.">
      Start around 300–500 tokens for general RAG, keep metadata (document, section, page) with every chunk, and choose by measuring retrieval precision, recall and answer quality.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. pgvector */

const PG_ROWS = [
  { id: 1, content: 'Authenticating with your API key', dept: 'security', source: 'skycast_docs', page: 12, emb: [0.12, 0.45, 0.89] },
  { id: 2, content: 'API keys are sent in the X-API-Key header', dept: 'security', source: 'skycast_docs', page: 14, emb: [0.21, 0.4, 0.88] },
  { id: 3, content: 'Sharing one API key across several apps', dept: 'platform', source: 'platform_wiki', page: 3, emb: [0.3, 0.52, 0.8] },
  { id: 4, content: 'Checking that your API key works', dept: 'security', source: 'skycast_docs', page: 15, emb: [0.05, 0.62, 0.78] },
  { id: 5, content: 'Kubernetes deployment guide', dept: 'platform', source: 'platform_wiki', page: 8, emb: [0.86, 0.42, 0.29] },
  { id: 6, content: 'Rate limits and HTTP 429', dept: 'security', source: 'skycast_docs', page: 31, emb: [0.64, 0.1, 0.76] },
  { id: 7, content: 'Quarterly travel policy', dept: 'hr', source: 'hr_handbook', page: 2, emb: [0.1, -0.85, 0.52] },
  { id: 8, content: 'Verifying webhook signatures', dept: 'security', source: 'skycast_docs', page: 20, emb: [0.4, 0.55, 0.73] },
];
const PG_QUERY = [0.15, 0.43, 0.85];
const PG_OPS = [
  { value: '<=>', label: '<=> cosine', name: 'cosine distance', opclass: 'vector_cosine_ops', fn: (a, b) => 1 - cosine(a, b), digits: 4 },
  { value: '<->', label: '<-> L2', name: 'Euclidean (L2) distance', opclass: 'vector_l2_ops', fn: l2, digits: 4 },
  { value: '<#>', label: '<#> inner product', name: 'negative inner product', opclass: 'vector_ip_ops', fn: (a, b) => -dot(a, b), digits: 4 },
  { value: '<+>', label: '<+> L1', name: 'Manhattan (L1) distance', opclass: 'vector_l1_ops', fn: l1, digits: 3 },
];

function PgvectorScene() {
  const [op, setOp] = useState('<=>');
  const [filter, setFilter] = useState(false);
  const [limit, setLimit] = useState(3);
  const [index, setIndex] = useState(false);
  const O = PG_OPS.find((o) => o.value === op);
  const scanned = PG_ROWS.filter((r) => !filter || r.dept === 'security');
  const results = scanned.map((r) => ({ ...r, dist: O.fn(r.emb, PG_QUERY) })).sort((a, b) => a.dist - b.dist).slice(0, limit);
  const top = results[0];
  const indexUsed = index && op === '<=>';
  const vecLit = `'[${PG_QUERY.join(', ')}, …]'`;
  const kw = (t) => html`<span style=${{ color: 'color-mix(in srgb, var(--accent) 60%, var(--text))', fontWeight: 700 }}>${t}</span>`;
  const hi = (t) => html`<span style=${{ color: 'color-mix(in srgb, var(--warn) 60%, var(--text))', fontWeight: 700 }}>${t}</span>`;
  const sqlLines = [
    ...(index ? [[kw('CREATE INDEX'), ' documents_embedding_idx'], [kw('ON'), ' documents ', kw('USING'), ' hnsw (embedding vector_cosine_ops);'], ['']] : []),
    [kw('SELECT'), ' id, content,'],
    ['       embedding ', hi(op), ` ${vecLit} `, kw('AS'), ' distance'],
    [kw('FROM'), ' documents'],
    ...(filter ? [[kw('WHERE'), ' ', hi("metadata->>'department' = 'security'")]] : []),
    [kw('ORDER BY'), ' embedding ', hi(op), ` ${vecLit}`],
    [kw('LIMIT'), ` ${limit};`],
  ];
  return html`<div class="v-stack">
    <div class="v-row" style=${{ gap: '10px 18px' }}>
      <${Segmented} label="Distance operator" size="sm" value=${op} onChange=${setOp} options=${PG_OPS.map((o) => ({ value: o.value, label: o.label }))} />
      <${Segmented} label="LIMIT" size="sm" value=${limit} onChange=${setLimit} options=${[3, 5].map((v) => ({ value: v, label: `LIMIT ${v}` }))} />
    </div>
    <div class="v-row" style=${{ gap: '10px 22px' }}>
      <${Toggle} label="Only the security department" hint="SQL WHERE on JSONB metadata" checked=${filter} onChange=${setFilter} />
      <${Toggle} label="Create an HNSW index" hint="USING hnsw (embedding vector_cosine_ops)" checked=${index} onChange=${setIndex} />
    </div>
    <div class="v-split">
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('terminal', 'SQL')}
          <pre class="v-code" style=${{ maxHeight: 'none' }}>${sqlLines.map((parts, i) => html`<span key=${i}>${parts}${i < sqlLines.length - 1 ? '\n' : ''}</span>`)}</pre>
          <p class="v-note">“How does my app authenticate with SkyCast?” embedded as [0.15, 0.43, 0.85]. Vectors here are 3-D toys; a real VECTOR(1536) column needs all 1,536 numbers.</p>
        </div>
        <div class="v-panel" aria-live="polite">
          ${panelTitle('scan-eye', 'How Postgres runs it')}
          <div class="v-stack" style=${{ gap: '6px', fontSize: '13.5px' }}>
            <span><${Icon} name=${indexUsed ? 'zap' : 'list'} size=${14} /> ${indexUsed
              ? 'Index scan: HNSW walks the graph — approximate nearest neighbours.'
              : index ? `Exact scan: the index serves ${PG_OPS[0].value} (vector_cosine_ops), not ${op} — that needs ${O.opclass}.` : 'Exact scan: no index, so every row’s distance is computed (pgvector’s default).'}</span>
            <span><${Icon} name="filter" size=${14} /> ${filter ? `WHERE keeps ${scanned.length} of ${PG_ROWS.length} rows before ranking.` : `All ${PG_ROWS.length} rows are candidates.`}</span>
            <span><${Icon} name="arrow-up" size=${14} /> ORDER BY sorts ascending — the smallest ${O.name} is the most similar${op === '<#>' ? ' (inner product is negated so this works)' : ''}.</span>
          </div>
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel" style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
          ${panelTitle('table', `Result · ${results.length} rows`)}
          <table style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '330px' }}>
            <thead><tr style=${{ color: 'var(--muted)', fontSize: '12px', textAlign: 'left' }}>
              <th style=${{ padding: '4px 6px', fontWeight: 600 }}>id</th><th style=${{ padding: '4px 6px', fontWeight: 600 }}>content</th><th style=${{ padding: '4px 6px', fontWeight: 600 }}>dept</th><th style=${{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>distance</th>
            </tr></thead>
            <tbody>
              ${results.map((r) => html`<tr key=${r.id} style=${{ borderTop: '1px solid var(--border)' }}>
                <td class="v-mono" style=${{ padding: '5px 6px' }}>${r.id}</td>
                <td style=${{ padding: '5px 6px' }}>${r.content}</td>
                <td style=${{ padding: '5px 6px' }}><${Badge} tone=${r.dept === 'security' ? 'info' : r.dept === 'hr' ? 'pink' : 'violet'}>${r.dept}<//></td>
                <td class="v-mono" style=${{ padding: '5px 6px', textAlign: 'right' }}>${fmtSigned(r.dist, O.digits)}</td>
              </tr>`)}
            </tbody>
          </table>
        </div>
        <div class="v-panel">
          ${panelTitle('database', `What row ${top.id} stores`)}
          <div style=${{ display: 'grid', gridTemplateColumns: '74px minmax(0, 1fr)', gap: '6px 10px', fontSize: '13px' }}>
            <span class="v-muted">ID</span><span class="v-mono">${top.id}</span>
            <span class="v-muted">Vector</span><span class="v-mono">[${top.emb.join(', ')}, …] <span class="v-muted">← searched</span></span>
            <span class="v-muted">Metadata</span><span class="v-mono" style=${{ overflowWrap: 'anywhere' }}>{"department": "${top.dept}", "source": "${top.source}", "page": ${top.page}} <span class="v-muted">← filtered</span></span>
            <span class="v-muted">Text</span><span>${top.content} <span class="v-muted v-small">← sent to the LLM</span></span>
          </div>
        </div>
      </div>
    </div>
    <${Callout} icon="shield-check" tone="info" title="Filters are part of the query, not the prompt.">
      Tenant, department and permission filters belong in SQL so retrieval respects authorization — never leave access decisions to the LLM.
    <//>
  </div>`;
}

/* ------------------------------------------------ 6. exact vs HNSW vs IVFFlat */

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
const ANN_N = 240;
const ANN_K = 5;
const ANN_PTS = (() => {
  const rng = mulberry32(11);
  const centers = Array.from({ length: 7 }, () => ({ x: 0.12 + rng() * 0.76, y: 0.12 + rng() * 0.76 }));
  return Array.from({ length: ANN_N }, () => {
    if (rng() < 0.22) return { x: 0.04 + rng() * 0.92, y: 0.04 + rng() * 0.92 };
    const c = centers[Math.floor(rng() * centers.length)];
    return { x: clamp(c.x + gauss(rng) * 0.075, 0.03, 0.97), y: clamp(c.y + gauss(rng) * 0.075, 0.03, 0.97) };
  });
})();
const ANN_LEVEL = (() => {
  const rng = mulberry32(5);
  return ANN_PTS.map(() => Math.min(2, Math.floor(-Math.log(1 - rng()) / Math.log(4))));
})();
const pd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function searchLayer(entry, ef, layer, nbrs, dq) {
  const visited = new Set([entry]);
  const cand = [entry];
  const W = [entry];
  const expanded = [];
  while (cand.length) {
    cand.sort((a, b) => dq(a) - dq(b));
    const c = cand.shift();
    if (dq(c) > dq(W[W.length - 1])) break;
    expanded.push(c);
    (nbrs[layer].get(c) || []).forEach((nb) => {
      if (visited.has(nb)) return;
      visited.add(nb);
      if (W.length < ef || dq(nb) < dq(W[W.length - 1])) {
        cand.push(nb);
        W.push(nb);
        W.sort((a, b) => dq(a) - dq(b));
        if (W.length > ef) W.pop();
      }
    });
  }
  return { W, visited, expanded };
}

function buildHnsw(m) {
  const nbrs = [new Map(), new Map(), new Map()];
  let entry = -1;
  let top = -1;
  ANN_PTS.forEach((p, i) => {
    const L = ANN_LEVEL[i];
    for (let l = 0; l <= L; l += 1) nbrs[l].set(i, []);
    if (entry < 0) {
      entry = i;
      top = L;
      return;
    }
    const cache = new Map();
    const dq = (n) => {
      if (!cache.has(n)) cache.set(n, pd(ANN_PTS[n], p));
      return cache.get(n);
    };
    let ep = entry;
    for (let l = top; l > L; l -= 1) ep = searchLayer(ep, 1, l, nbrs, dq).W[0];
    for (let l = Math.min(top, L); l >= 0; l -= 1) {
      const { W } = searchLayer(ep, 64, l, nbrs, dq);
      const maxConn = l === 0 ? 2 * m : m;
      const chosen = W.filter((n) => n !== i).slice(0, m);
      nbrs[l].set(i, chosen.slice());
      chosen.forEach((c) => {
        const list = nbrs[l].get(c);
        list.push(i);
        if (list.length > maxConn) {
          list.sort((a, b) => pd(ANN_PTS[a], ANN_PTS[c]) - pd(ANN_PTS[b], ANN_PTS[c]));
          list.length = maxConn;
        }
      });
      ep = W[0];
    }
    if (L > top) {
      top = L;
      entry = i;
    }
  });
  return { nbrs, entry, top };
}

function hnswSearch(index, q, ef) {
  let count = 0;
  const cache = new Map();
  const dq = (n) => {
    if (!cache.has(n)) {
      cache.set(n, pd(ANN_PTS[n], q));
      count += 1;
    }
    return cache.get(n);
  };
  const layers = [];
  let ep = index.entry;
  dq(ep);
  for (let l = index.top; l >= 1; l -= 1) {
    const path = [ep];
    const visited = new Set([ep]);
    for (;;) {
      let best = ep;
      index.nbrs[l].get(ep).forEach((nb) => {
        visited.add(nb);
        if (dq(nb) < dq(best)) best = nb;
      });
      if (best === ep) break;
      ep = best;
      path.push(ep);
    }
    layers[l] = { path, visited };
  }
  const r = searchLayer(ep, Math.max(ef, ANN_K), 0, index.nbrs, dq);
  layers[0] = { path: [ep], visited: r.visited, expanded: r.expanded };
  return { found: r.W.slice(0, ANN_K), count, layers };
}

function kmeans(k) {
  const rng = mulberry32(17 + k);
  const cents = [{ ...ANN_PTS[Math.floor(rng() * ANN_N)] }];
  while (cents.length < k) {
    const d2 = ANN_PTS.map((p) => Math.min(...cents.map((c) => pd(p, c) ** 2)));
    let r = rng() * d2.reduce((a, b) => a + b, 0);
    let idx = 0;
    while (r > d2[idx] && idx < ANN_N - 1) {
      r -= d2[idx];
      idx += 1;
    }
    cents.push({ ...ANN_PTS[idx] });
  }
  let assign = [];
  for (let it = 0; it < 12; it += 1) {
    assign = ANN_PTS.map((p) => cents.reduce((bi, c, ci) => (pd(p, c) < pd(p, cents[bi]) ? ci : bi), 0));
    cents.forEach((c, ci) => {
      const mem = ANN_PTS.filter((_, i) => assign[i] === ci);
      if (mem.length) {
        c.x = mem.reduce((s, p) => s + p.x, 0) / mem.length;
        c.y = mem.reduce((s, p) => s + p.y, 0) / mem.length;
      }
    });
  }
  return { cents, assign };
}

function ivfSearch(ivf, q, probes) {
  const order = ivf.cents.map((c, ci) => ({ ci, d: pd(c, q) })).sort((a, b) => a.d - b.d);
  const probed = new Set(order.slice(0, probes).map((o) => o.ci));
  const cand = ANN_PTS.map((_, i) => i).filter((i) => probed.has(ivf.assign[i]));
  const found = cand.sort((a, b) => pd(ANN_PTS[a], q) - pd(ANN_PTS[b], q)).slice(0, ANN_K);
  return { found, count: ivf.cents.length + cand.length, probed, scanned: new Set(cand) };
}

const exactSearch = (q) => ANN_PTS.map((_, i) => i).sort((a, b) => pd(ANN_PTS[a], q) - pd(ANN_PTS[b], q)).slice(0, ANN_K);

function edgesOf(nbrs, layer) {
  const out = [];
  nbrs[layer].forEach((list, a) => list.forEach((b) => { if (a < b || !nbrs[layer].get(b)?.includes(a)) out.push([a, b]); }));
  return out;
}

const P = (i) => ANN_PTS[i];

function AnnPlot({ label, q, onPick, children }) {
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onPick({ x: clamp((e.clientX - r.left) / r.width, 0.02, 0.98), y: clamp((e.clientY - r.top) / r.height, 0.02, 0.98) });
  };
  return html`<svg viewBox="0 0 100 100" onClick=${pick} role="img" aria-label=${label}
    style=${{ width: '100%', display: 'block', aspectRatio: '1 / 1', cursor: 'crosshair', borderRadius: '10px', background: 'var(--bg-soft)', border: '1px solid var(--border)' }}>
    ${children}
    <path d=${`M${q.x * 100},${q.y * 100 - 3} l3,3 l-3,3 l-3,-3 Z`} style=${{ fill: 'var(--warn)', stroke: 'var(--surface)', strokeWidth: 0.6 }} />
  </svg>`;
}

function ResultRings({ found, exact }) {
  return html`<g>
    ${exact.map((i) => html`<circle key=${`e${i}`} cx=${P(i).x * 100} cy=${P(i).y * 100} r="3.3" fill="none" stroke-width="0.7" stroke-dasharray="1.3 1" style=${{ stroke: 'var(--text)' }} />`)}
    ${found.map((i) => html`<circle key=${`f${i}`} cx=${P(i).x * 100} cy=${P(i).y * 100} r="1.9" stroke-width="0.6" style=${{ fill: exact.includes(i) ? 'var(--ok)' : 'var(--bad)', stroke: 'var(--text)' }} />`)}
  </g>`;
}

function ResultList({ found, exact }) {
  const wrong = found.filter((i) => !exact.includes(i));
  const chip = (i, ok, label) => html`<span key=${`${label}${i}`} class="v-chip" style=${{ fontSize: '12.5px', padding: '2px 8px', borderColor: ok ? 'var(--ok)' : 'var(--bad)', color: 'var(--text)' }}>
    <span style=${{ color: ok ? 'var(--ok)' : 'var(--bad)', display: 'inline-flex' }}><${Icon} name=${ok ? 'check' : 'x'} size=${13} /></span>#${i}</span>`;
  return html`<div class="v-stack" style=${{ gap: '6px' }}>
    <div class="v-row" style=${{ gap: '6px' }}><span class="v-small v-muted" style=${{ minWidth: '92px' }}>True top-5</span>${exact.map((i) => chip(i, found.includes(i), 't'))}</div>
    ${wrong.length > 0 && html`<div class="v-row" style=${{ gap: '6px' }}><span class="v-small v-muted" style=${{ minWidth: '92px' }}>Returned instead</span>${wrong.map((i) => chip(i, false, 'w'))}</div>`}
  </div>`;
}

const CLUSTER_COLORS = ['#8b7bff', '#22c3d6', '#4c9dff', '#a78bfa', '#94a3b8', '#e879f9', '#2dd4bf', '#c084fc'];

const HNSW_STAGES = [
  { title: 'Top layer', body: 'Start at the entry point and hop along long-range links towards the query until no neighbour is closer.' },
  { title: 'Middle layer', body: 'Drop down from the best node so far and repeat: more nodes, shorter links, a more relevant region.' },
  { title: 'Bottom layer', body: 'Every vector lives here. Explore nearby candidates, keeping the best ef_search of them in a dynamic list.' },
  { title: 'Result', body: 'Return the closest candidates found. Dashed rings mark the true top-5 from exact search; green dots are correct finds, red dots are wrong picks.' },
];

function HnswView({ index, res, exact, q, onPick }) {
  const stepper = useStepper(HNSW_STAGES.length, { interval: 2600 });
  const stage = stepper.step;
  const panels = [2, 1, 0].map((layer, pi) => {
    const nodes = ANN_PTS.map((_, i) => i).filter((i) => ANN_LEVEL[i] >= layer);
    const shown = stage >= pi;
    const L = res.layers[layer];
    const edges = layer > 0 ? edgesOf(index.nbrs, layer) : [];
    const exploreEdges = layer === 0 && shown && stage < 3 ? L.expanded.flatMap((a) => index.nbrs[0].get(a).map((b) => [a, b])) : [];
    return html`<div key=${layer} class="v-panel" style=${{ padding: '10px' }}>
      <p class="v-panel__title" style=${{ marginBottom: '6px' }}>Layer ${layer} · ${nodes.length} nodes</p>
      <${AnnPlot} label=${`HNSW layer ${layer}`} q=${q} onPick=${onPick}>
        ${edges.map(([a, b]) => html`<line key=${`${a}-${b}`} x1=${P(a).x * 100} y1=${P(a).y * 100} x2=${P(b).x * 100} y2=${P(b).y * 100} stroke-width="0.35" style=${{ stroke: 'var(--border-strong)' }} />`)}
        ${exploreEdges.map(([a, b], k) => html`<line key=${`x${k}`} x1=${P(a).x * 100} y1=${P(a).y * 100} x2=${P(b).x * 100} y2=${P(b).y * 100} stroke-width="0.4" style=${{ stroke: 'color-mix(in srgb, var(--warn) 55%, transparent)' }} />`)}
        ${nodes.map((i) => {
          const visited = shown && L?.visited.has(i);
          return html`<circle key=${i} cx=${P(i).x * 100} cy=${P(i).y * 100} r=${layer === 0 ? 1.05 : 1.5}
            style=${{ fill: visited ? 'var(--warn)' : layer === 0 ? 'var(--muted)' : 'var(--phase)', opacity: visited || layer > 0 ? 1 : 0.7 }} />`;
        })}
        ${shown && L && L.path.length > 1 && html`<polyline points=${L.path.map((i) => `${P(i).x * 100},${P(i).y * 100}`).join(' ')} fill="none" stroke-width="1.3" stroke-linejoin="round" style=${{ stroke: 'var(--text)' }} />`}
        ${shown && L && html`<circle cx=${P(L.path[0]).x * 100} cy=${P(L.path[0]).y * 100} r="2.4" fill="none" stroke-width="0.9" style=${{ stroke: 'var(--text)' }} />`}
        ${layer === 0 && stage >= 3 && html`<${ResultRings} found=${res.found} exact=${exact} />`}
      <//>
      <p class="v-note" style=${{ marginTop: '6px' }}>${shown
        ? layer > 0 ? `${L.path.length - 1} hop${L.path.length === 2 ? '' : 's'} · ${L.visited.size} checked` : `${L.expanded.length} expanded · ${L.visited.size} checked`
        : 'waiting…'}</p>
    </div>`;
  });
  return html`<div class="v-stack">
    <div class="v-grid" style=${{ '--cols': 3 }}>${panels}</div>
    <div class="stepper__panel">
      <div class="stepper__caption" aria-live="polite">
        <span class="stepper__num">Search stage ${stage + 1} of ${HNSW_STAGES.length}</span>
        <h3>${HNSW_STAGES[stage].title}</h3>
        <div class="stepper__body">${HNSW_STAGES[stage].body}</div>
      </div>
      <${PlayControls} stepper=${stepper} labels=${HNSW_STAGES.map((s) => s.title)} />
    </div>
    ${stage >= 3 && html`<${ResultList} found=${res.found} exact=${exact} />`}
  </div>`;
}

function FlatView({ mode, ivf, res, exact, q, onPick }) {
  const color = (ci) => CLUSTER_COLORS[ci % CLUSTER_COLORS.length];
  return html`<div class="v-panel" style=${{ padding: '10px', maxWidth: '520px', width: '100%', justifySelf: 'center' }}>
    <${AnnPlot} label=${mode === 'exact' ? 'Exact search compares the query with every point' : 'IVFFlat clusters with probed lists highlighted'} q=${q} onPick=${onPick}>
      ${mode === 'exact' && ANN_PTS.map((p, i) => html`<line key=${`l${i}`} x1=${q.x * 100} y1=${q.y * 100} x2=${p.x * 100} y2=${p.y * 100} stroke-width="0.18" style=${{ stroke: 'color-mix(in srgb, var(--warn) 45%, transparent)' }} />`)}
      ${ANN_PTS.map((p, i) => {
        const ci = mode === 'ivf' ? ivf.assign[i] : null;
        const probed = mode === 'ivf' ? res.probed.has(ci) : true;
        return html`<circle key=${i} cx=${p.x * 100} cy=${p.y * 100} r="1.15" style=${{ fill: mode === 'ivf' ? color(ci) : 'var(--muted)', opacity: probed ? 1 : 0.22 }} />`;
      })}
      ${mode === 'ivf' && ivf.cents.map((c, ci) => html`<g key=${`c${ci}`} transform=${`translate(${c.x * 100},${c.y * 100})`}>
        <rect x="-2" y="-2" width="4" height="4" rx="0.6" stroke-width="0.8" style=${{ fill: color(ci), stroke: res.probed.has(ci) ? 'var(--text)' : 'var(--surface)', opacity: res.probed.has(ci) ? 1 : 0.5 }} />
      </g>`)}
      <${ResultRings} found=${res.found} exact=${exact} />
    <//>
  </div>`;
}

const ANN_MODES = [
  { value: 'exact', label: 'Exact search' },
  { value: 'hnsw', label: 'HNSW' },
  { value: 'ivf', label: 'IVFFlat' },
];
const ANN_NOTES = {
  exact: 'Checks every vector: perfect recall, but the cost grows with the dataset. pgvector does this by default when there is no index.',
  hnsw: 'Graph-based: generally a strong speed–recall trade-off, but more memory and slower index builds. m = max links per node, ef_search = candidate list size (pgvector defaults: m 16, ef_construction 64, ef_search 40).',
  ivf: 'Cluster-based: less memory and faster builds. lists = number of clusters; probes = how many of the closest clusters are searched (pgvector default probes = 1).',
};

function AnnScene() {
  const [mode, setMode] = useState('hnsw');
  const [q, setQ] = useState({ x: 0.65, y: 0.53 });
  const [m, setM] = useState(4);
  const [ef, setEf] = useState(5);
  const [lists, setLists] = useState(8);
  const [probes, setProbes] = useState(1);
  const [seed, setSeed] = useState(1);
  const index = useMemo(() => buildHnsw(m), [m]);
  const ivf = useMemo(() => kmeans(lists), [lists]);
  const exact = useMemo(() => exactSearch(q), [q]);
  const res = useMemo(() => {
    if (mode === 'hnsw') return hnswSearch(index, q, ef);
    if (mode === 'ivf') return ivfSearch(ivf, q, Math.min(probes, lists));
    return { found: exact, count: ANN_N };
  }, [mode, index, ivf, q, ef, probes, lists, exact]);
  const hits = res.found.filter((i) => exact.includes(i)).length;
  const randomQuery = () => {
    const rng = mulberry32(seed * 7919);
    setSeed((s) => s + 1);
    setQ({ x: 0.06 + rng() * 0.88, y: 0.06 + rng() * 0.88 });
  };
  const viewKey = `${mode}-${m}-${ef}-${q.x}-${q.y}`;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Search method" value=${mode} onChange=${setMode} options=${ANN_MODES} />
      <${Button} icon="shuffle" onClick=${randomQuery}>New random query<//>
    </div>
    ${mode === 'hnsw' && html`<div class="ctl-row">
      <div><div class="ctl__top"><label>m (links per node)</label></div>
        <${Segmented} label="m" size="sm" value=${m} onChange=${setM} options=${[2, 4, 8, 16].map((v) => ({ value: v, label: String(v) }))} /></div>
      <${Slider} label="hnsw.ef_search" min=${5} max=${40} value=${ef} onChange=${setEf} hint="candidate list size at query time" />
    </div>`}
    ${mode === 'ivf' && html`<div class="ctl-row">
      <div><div class="ctl__top"><label>lists (clusters)</label></div>
        <${Segmented} label="lists" size="sm" value=${lists} onChange=${(v) => { setLists(v); setProbes((p) => Math.min(p, v)); }} options=${[4, 8, 16].map((v) => ({ value: v, label: String(v) }))} /></div>
      <${Slider} label="ivfflat.probes" min=${1} max=${lists} value=${Math.min(probes, lists)} onChange=${setProbes} hint="clusters searched per query" />
    </div>`}
    <p class="v-small v-muted" style=${{ margin: 0 }}>${ANN_NOTES[mode]} Click any plot to move the query (◆).</p>
    ${mode === 'hnsw'
      ? html`<${HnswView} key=${viewKey} index=${index} res=${res} exact=${exact} q=${q} onPick=${setQ} />`
      : html`<div class="v-split" style=${{ alignItems: 'center' }}>
          <${FlatView} mode=${mode} ivf=${ivf} res=${res} exact=${exact} q=${q} onPick=${setQ} />
          <div class="v-stack">
            <div class="legend">
              <span><i style=${{ background: 'var(--warn)' }}></i>query</span>
              <span><i style=${{ background: 'var(--ok)' }}></i>found and correct</span>
              <span><i style=${{ background: 'var(--bad)' }}></i>found, not a true top-5</span>
              <span><i style=${{ background: 'transparent', border: '1px dashed var(--text)' }}></i>true top-5</span>
            </div>
            <p class="v-note">${mode === 'ivf'
              ? 'Faded clusters were never searched (■ = cluster centroid). When the query sits near a cluster border, its true neighbours can hide in a list that wasn’t probed.'
              : `Every point is compared with the query — ${ANN_N} distance computations, so the top-5 is guaranteed. Fine for small tables; too slow for millions of vectors.`}</p>
            <${ResultList} found=${res.found} exact=${exact} />
          </div>
        </div>`}
    <div aria-live="polite">
      <${StatRow}>
        <${Stat} label="Distance computations" value=${fmtInt(res.count)} hint=${`exact search: ${ANN_N}`} tone="accent" />
        <${Stat} label="Recall@5" value=${`${hits}/5 = ${(hits / 5).toFixed(2)}`} hint="true top-5 that were found" tone=${hits === 5 ? 'ok' : 'warn'} />
        <${Stat} label="Work vs exact" value=${`${fmtInt((res.count / ANN_N) * 100)}%`} hint="2-D toy; the gap widens with millions of vectors" />
      <//>
    </div>
  </div>`;
}

export default [
  { id: 'mini-rag', title: 'Build the mini RAG retrieval system', icon: 'workflow', summary: 'Step through ingestion (chunk → embed → store) and retrieval (embed the question → nearest chunks → LLM) as the guide builds it with pgvector.', guide: ['10. Putting everything together', '1. First, understand the bigger picture'], Component: MiniRagScene },
  { id: 'embeddings', title: 'Sentences become vectors', icon: 'binary', summary: 'Compare the guide’s example embeddings, see the arithmetic behind a similarity score, break it with a mismatched model and size the storage.', guide: ['2. Embeddings', '2.4 Important embedding concepts', '3.1 What is cosine similarity?'], Component: EmbeddingsScene },
  { id: 'metrics', title: 'Cosine, dot product or Euclidean distance?', icon: 'compass', summary: 'Rotate and stretch a query vector to see when the three metrics rank documents differently — and why normalizing makes them agree.', guide: ['3. Cosine Similarity', '3.4 Cosine similarity vs Euclidean distance vs Dot Product'], Component: MetricsScene },
  { id: 'chunking', title: 'Split a document into chunks', icon: 'scissors', summary: 'Try fixed-size, overlapping, recursive and semantic chunking on the SkyCast developer guide and watch boundaries, overlap and broken sentences change.', guide: ['4. Chunking', '4.3 Different chunking strategies', '4.4 How do you choose chunk size?'], Component: ChunkingScene },
  { id: 'pgvector', title: 'Run a similarity search in PostgreSQL', icon: 'database', summary: 'Build a pgvector query — operator, metadata filter, LIMIT and index — and see the rows it returns and how Postgres executes it.', guide: ['6. PostgreSQL pgvector', '5.2 How does a vector database store information?', '6.6 Combining SQL filters with vector search'], Component: PgvectorScene },
  { id: 'ann', title: 'Exact search vs HNSW vs IVFFlat', icon: 'network', summary: 'Search the same points by brute force, by walking an HNSW graph layer by layer, or by probing IVFFlat clusters — and compare work against recall@5.', guide: ['7. Approximate Nearest-Neighbor', '8. HNSW', '9. HNSW vs IVFFlat'], Component: AnnScene },
];
