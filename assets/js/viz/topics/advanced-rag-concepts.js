import {
  html, useEffect, useRef, useState, Icon,
  FlowStepper, Slider, Segmented, Toggle, Stat, StatRow, Callout, Badge, scrollFocusable,
} from '../kit.js';
import { fmtInt, fmtNum } from '../../lib/util.js';

/* ------------------------------------------------ shared: tiny text analyzer, BM25, toy embedding */

const STOP = new Set(('a an the and or but in on of to for with is are was were be been how what which who why when where while do does did '
  + 'can could should would i me my we our you your it its this that these those not no have has had about from by at as into than then '
  + 'there their them they will just also any each per via').split(' '));
const SUFFIXES = ['ational', 'ation', 'ating', 'ated', 'ate', 'ing', 'ion', 'ed', 'er', 'e'];

/* Light, illustrative stemmer (like an English analyzer): configuring / configuration → configur. */
function stem(word) {
  let w = word;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  for (const suf of SUFFIXES) if (w.endsWith(suf) && w.length - suf.length >= 3) return w.slice(0, -suf.length);
  return w;
}
const WORD_RE = /[A-Za-z0-9]+(?:[-_:][A-Za-z0-9]+)*/g;
const terms = (text) => (String(text).match(WORD_RE) || []).map((w) => w.toLowerCase()).filter((w) => !STOP.has(w)).map(stem);
const idfOf = (n, N) => Math.log(1 + (N - n + 0.5) / (n + 0.5));

function makeIndex(texts) {
  const toks = texts.map(terms);
  const df = new Map();
  toks.forEach((t) => new Set(t).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  return { toks, df, N: texts.length, lens: toks.map((t) => t.length) };
}

/* Elasticsearch / Lucene BM25: Σ IDF(t) · f(k1+1) / (f + k1(1 − b + b·|d|/avgdl)) */
function bm25(ix, qTerms, i, { k1 = 1.2, b = 0.75, lens = ix.lens } = {}) {
  const avgdl = lens.reduce((s, l) => s + l, 0) / ix.N;
  const parts = [...new Set(qTerms)].map((t) => {
    const f = ix.toks[i].filter((w) => w === t).length;
    const n = ix.df.get(t) || 0;
    const idf = idfOf(n, ix.N);
    const tf = f ? (f * (k1 + 1)) / (f + k1 * (1 - b + (b * lens[i]) / avgdl)) : 0;
    return { t, f, n, idf, tf, s: idf * tf };
  });
  return { total: parts.reduce((s, p) => s + p.s, 0), parts, avgdl, len: lens[i] };
}

function bm25Rank(ix, qTerms, opts) {
  return ix.toks.map((_, i) => ({ i, score: bm25(ix, qTerms, i, opts).total })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}

/* Toy "embedding": TF-IDF weights over word stems, compared with cosine similarity. */
function tfidf(ix, toks) {
  const counts = new Map();
  toks.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
  const v = new Map();
  counts.forEach((c, t) => v.set(t, (1 + Math.log(c)) * idfOf(ix.df.get(t) || 0, ix.N)));
  return v;
}
function cosineMaps(a, b) {
  let d = 0;
  a.forEach((x, t) => { if (b.has(t)) d += x * b.get(t); });
  const na = Math.sqrt([...a.values()].reduce((s, x) => s + x * x, 0));
  const nb = Math.sqrt([...b.values()].reduce((s, x) => s + x * x, 0));
  return na && nb ? d / (na * nb) : 0;
}
function vectorRank(ix, text) {
  const q = tfidf(ix, terms(text));
  return ix.toks.map((t, i) => ({ i, score: cosineMaps(q, tfidf(ix, t)) })).sort((a, b) => b.score - a.score);
}

const MARK = { background: 'color-mix(in srgb, var(--warn) 30%, transparent)', color: 'var(--text)', borderRadius: '3px', padding: '0 2px' };

function Hl({ text, q }) {
  const parts = String(text).split(/([A-Za-z0-9]+(?:[-_:][A-Za-z0-9]+)*)/g);
  return parts.map((p, i) => {
    const w = p.toLowerCase();
    return i % 2 === 1 && !STOP.has(w) && q.has(stem(w)) ? html`<mark key=${i} style=${MARK}>${p}</mark>` : p;
  });
}

const CHECK_STYLE = {
  ok: { icon: 'check-circle', color: 'var(--ok)' },
  bad: { icon: 'x-circle', color: 'var(--bad)' },
  warn: { icon: 'alert-triangle', color: 'var(--warn)' },
  na: { icon: 'circle', color: 'var(--muted)' },
};

function CheckRow({ state = 'na', title, children, first }) {
  const s = CHECK_STYLE[state];
  return html`<div style=${{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr)', gap: '8px', alignItems: 'start', padding: '7px 0', borderTop: first ? 'none' : '1px solid var(--border)' }}>
    <span style=${{ color: s.color, display: 'inline-flex', marginTop: '1px' }}><${Icon} name=${s.icon} size=${17} /></span>
    <div style=${{ minWidth: 0 }}>
      <div style=${{ fontWeight: 600, fontSize: '14px', color: 'var(--text)' }}>${title}</div>
      ${children && html`<div class="v-small v-muted" style=${{ overflowWrap: 'anywhere' }}>${children}</div>`}
    </div>
  </div>`;
}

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
const inputStyle = { width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', font: '14px/1.45 var(--font-sans)' };

function ResultRow({ rank, id, title, score, scoreLabel, max = 1, relevant, active, onClick, note }) {
  const pct = Math.max(0, Math.min(1, score / (max || 1))) * 100;
  const Tag = onClick ? 'button' : 'div';
  return html`<${Tag} type=${onClick ? 'button' : undefined} onClick=${onClick} aria-pressed=${onClick ? !!active : undefined}
    style=${{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr) auto', gap: '2px 8px', alignItems: 'center', width: '100%', textAlign: 'left', padding: '7px 9px', borderRadius: '10px',
      cursor: onClick ? 'pointer' : 'default', color: 'var(--text)', font: 'inherit',
      border: `1px solid ${active ? 'var(--phase)' : relevant ? 'color-mix(in srgb, var(--ok) 55%, var(--border))' : 'var(--border)'}`,
      background: active ? 'color-mix(in srgb, var(--phase) 10%, var(--surface))' : 'var(--surface)' }}>
    <span class="v-mono v-muted" style=${{ fontSize: '12px' }}>${rank != null ? `#${rank}` : ''}</span>
    <span style=${{ fontSize: '13px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
      <strong>${id}</strong> ${title}
    </span>
    <span class="v-mono" style=${{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
      ${relevant && html`<span style=${{ color: 'var(--ok)', display: 'inline-flex' }} title="relevant"><${Icon} name="check-circle" size=${14} /></span>`}${scoreLabel}
    </span>
    <span></span>
    <span style=${{ gridColumn: '2 / -1', height: '5px', borderRadius: '4px', background: 'var(--surface-3)', overflow: 'hidden' }}>
      <span style=${{ display: 'block', height: '100%', width: `${pct}%`, background: 'var(--phase)', transition: 'width .3s' }}></span>
    </span>
    ${note && html`<span></span><span class="v-small v-muted" style=${{ gridColumn: '2 / -1' }}>${note}</span>`}
  </${Tag}>`;
}

/* ------------------------------------------------ 1. the complete advanced RAG workflow */

const FLOW_NODES = [
  { id: 'parse', x: 105, y: 62, w: 180, label: 'Document parsing', sub: 'text, tables, flows', icon: 'file-search', tone: 'muted' },
  { id: 'chunk', x: 310, y: 62, w: 180, label: 'Chunking', sub: 'parents + children', icon: 'scissors', tone: 'accent' },
  { id: 'ctx', x: 515, y: 62, w: 180, label: 'Contextualize', sub: 'LLM adds context', icon: 'sparkles', tone: 'violet' },
  { id: 'index', x: 925, y: 62, w: 180, h: 66, label: 'Indexes', sub: 'vectors + BM25 + meta', icon: 'database', tone: 'info', shape: 'cylinder' },
  { id: 'user', x: 105, y: 205, w: 180, label: 'User question', sub: '“Device not found…”', icon: 'user', tone: 'muted' },
  { id: 'rewrite', x: 310, y: 205, w: 180, label: 'Query rewriting', sub: 'self-contained query', icon: 'refresh-cw', tone: 'accent' },
  { id: 'hyde', x: 515, y: 205, w: 180, label: 'HyDE (optional)', sub: 'hypothetical answer', icon: 'lightbulb', tone: 'pink', ghost: true },
  { id: 'filter', x: 720, y: 205, w: 180, label: 'Metadata filter', sub: 'scope + permissions', icon: 'filter', tone: 'warn' },
  { id: 'hybrid', x: 925, y: 205, w: 180, label: 'Hybrid search', sub: 'BM25 + vector', icon: 'search', tone: 'info' },
  { id: 'llm', x: 105, y: 348, w: 180, label: 'LLM answer', sub: 'cites its sources', icon: 'bot', tone: 'ok' },
  { id: 'parent', x: 515, y: 348, w: 180, label: 'Parent retrieval', sub: 'child → parent', icon: 'layers', tone: 'violet' },
  { id: 'fuse', x: 925, y: 348, w: 180, label: 'Fusion + rerank', sub: 'RRF, dedupe', icon: 'merge', tone: 'accent' },
];
const FLOW_EDGES = [
  { from: 'parse', to: 'chunk' },
  { from: 'chunk', to: 'ctx' },
  { from: 'ctx', to: 'index', label: 'embed + index' },
  { from: 'index', to: 'hybrid' },
  { from: 'user', to: 'rewrite' },
  { from: 'rewrite', to: 'hyde' },
  { from: 'hyde', to: 'filter' },
  { from: 'filter', to: 'hybrid' },
  { from: 'hybrid', to: 'fuse' },
  { from: 'fuse', to: 'parent', label: 'best children' },
  { from: 'parent', to: 'llm', label: 'parent sections' },
  { from: 'llm', to: 'user', label: 'answer' },
];
const FLOW_STEPS = [
  { title: 'Ingestion · Document parsing', nodes: ['parse'], edges: [], body: 'Before any question arrives, PDFs and Word or HTML pages are parsed into clean text, tables, headings and workflows. Bad extraction cannot be fixed later.' },
  { title: 'Ingestion · Chunking', nodes: ['parse', 'chunk'], edges: ['parse>chunk'], body: 'Each document is split into larger parent chunks (whole sections) and small child chunks; every child keeps its parent ID in metadata.' },
  { title: 'Ingestion · Contextual retrieval prep', nodes: ['chunk', 'ctx'], edges: ['chunk>ctx'], body: 'An LLM writes a short description for each chunk (“This chunk is from the Lumo Buds Pro user guide…”) so isolated chunks keep their meaning.' },
  { title: 'Ingestion · Embedding and indexing', nodes: ['ctx', 'index'], edges: ['ctx>index'], body: 'The contextualized chunks are embedded for vector search and indexed for BM25, with parent IDs and metadata stored alongside.' },
  { title: 'Query · Query rewriting', nodes: ['user', 'rewrite'], edges: ['user>rewrite'], body: '“How do I fix ‘Device not found’ when pairing Lumo Buds Pro?” is rewritten into a specific, self-contained search query using the conversation.' },
  { title: 'Query · HyDE (optional)', nodes: ['rewrite', 'hyde'], edges: ['rewrite>hyde'], body: 'Optionally an LLM drafts a hypothetical technical answer; its embedding helps find semantically similar real documents. The draft itself is never evidence.' },
  { title: 'Query · Metadata filtering', nodes: ['hyde', 'filter'], edges: ['hyde>filter'], body: 'Search is restricted to Lumo Buds documentation and to the documents this user is authorized to see — derived from server-side identity.' },
  { title: 'Query · Hybrid search', nodes: ['filter', 'hybrid', 'index'], edges: ['filter>hybrid', 'index>hybrid'], body: 'BM25 and vector search run together: exact terms such as “Device not found” and semantically related troubleshooting docs.' },
  { title: 'Query · Fusion and reranking', nodes: ['hybrid', 'fuse'], edges: ['hybrid>fuse'], body: 'The two ranked lists are merged with Reciprocal Rank Fusion, duplicates removed, and an optional reranker reorders the best candidates.' },
  { title: 'Query · Parent retrieval', nodes: ['fuse', 'parent'], edges: ['fuse>parent'], body: 'The winning child chunks are swapped for their parent sections, so the LLM sees the whole pairing section rather than one sentence.' },
  { title: 'Query · LLM generation', nodes: ['parent', 'llm', 'user'], edges: ['parent>llm', 'llm>user'], body: 'The LLM answers from the retrieved context with source references. Not every system needs every step — pick the ones your evaluation shows are worth it.' },
];

function PipelineScene() {
  return html`<${FlowStepper} nodes=${FLOW_NODES} edges=${FLOW_EDGES} steps=${FLOW_STEPS} width=${1030} height=${400} minWidth=${700} label="Advanced RAG workflow: ingestion and query" />`;
}

/* ------------------------------------------------ 2. BM25 */

const CORPUS = [
  { id: 'D1', title: 'Buds Pro pairing & setup', text: 'Lumo Buds Pro pairing and Bluetooth setup' },
  { id: 'D2', title: 'Phone X battery', text: 'Lumo Phone X battery troubleshooting' },
  { id: 'D3', title: 'Speaker Bluetooth setup', text: 'Speaker Bluetooth setup guide' },
  { id: 'D4', title: 'Device not found', text: '“Device not found” appears when the earbuds are still linked to another phone.' },
  { id: 'D5', title: 'Buds pairing procedure', text: 'Lumo Buds Bluetooth pairing procedure and connection troubleshooting.' },
  { id: 'D6', title: 'Clear Device not found', text: 'How to clear a “Device not found” error on Lumo earbuds.' },
  { id: 'D7', title: 'Error code E-1042', text: 'Error code E-1042: the speaker couldn’t reach the Wi-Fi network. Restart the router and try again.' },
  { id: 'D8', title: 'anc_level setting', text: 'The anc_level setting stores the noise-cancellation strength from 0 to 10.' },
];
const CORPUS_IX = makeIndex(CORPUS.map((d) => d.text));
const BM25_PRESETS = [
  { value: 'Lumo Buds Bluetooth setup', label: 'Guide’s example' },
  { value: 'What is error code E-1042?', label: 'Exact ID' },
  { value: 'What does anc_level represent?', label: 'Field name' },
  { value: 'How can I fix pairing failures with Lumo Buds?', label: 'Natural question' },
];

function SaturationChart({ k1, b, len, avgdl, marks }) {
  const W = 320;
  const H = 120;
  const maxF = 10;
  const top = k1 + 1;
  const yMax = Math.max(top * 1.25, 1.5);
  const tfOf = (f) => (f ? (f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / avgdl)) : 0);
  const x = (f) => 26 + (f / maxF) * (W - 36);
  const y = (v) => H - 18 - (v / yMax) * (H - 26);
  const pts = Array.from({ length: 41 }, (_, i) => (i / 40) * maxF).map((f) => `${x(f)},${y(tfOf(f))}`).join(' ');
  return html`<div>
    <svg viewBox=${`0 0 ${W} ${H}`} style=${{ width: '100%', maxWidth: '460px', display: 'block' }} role="img" aria-label=${`Term-frequency saturation curve for k1 ${k1} and b ${b}`}>
      <line x1="26" x2=${W - 10} y1=${H - 18} y2=${H - 18} style=${{ stroke: 'var(--border-strong)' }} />
      <line x1="26" x2="26" y1="6" y2=${H - 18} style=${{ stroke: 'var(--border-strong)' }} />
      <line x1="26" x2=${W - 10} y1=${y(top)} y2=${y(top)} stroke-dasharray="4 4" style=${{ stroke: 'var(--muted)' }} />
      <text x=${W - 12} y=${y(top) - 4} text-anchor="end" style=${{ font: '500 9.5px var(--font-mono)', fill: 'var(--muted)' }}>ceiling k1 + 1 = ${fmtNum(top, 2)}</text>
      <polyline points=${pts} fill="none" stroke-width="2.2" style=${{ stroke: 'var(--phase)' }} />
      ${marks.map((m) => html`<circle key=${m.t} cx=${x(Math.min(m.f, maxF))} cy=${y(tfOf(m.f))} r="4" style=${{ fill: 'var(--warn)', stroke: 'var(--surface)' }}><title>${m.t}: f = ${m.f}</title></circle>`)}
      ${[0, 2, 4, 6, 8, 10].map((f) => html`<text key=${f} x=${x(f)} y=${H - 5} text-anchor="middle" style=${{ font: '500 9.5px var(--font-mono)', fill: 'var(--muted)' }}>${f}</text>`)}
    </svg>
    <p class="v-note" style=${{ marginTop: '2px' }}>x: how often a term appears (f) · y: its TF part · ● this document’s matched terms</p>
  </div>`;
}

function Bm25Scene() {
  const [query, setQuery] = useState(BM25_PRESETS[0].value);
  const [k1, setK1] = useState(1.2);
  const [b, setB] = useState(0.75);
  const [sel, setSel] = useState(0);
  const [stretch, setStretch] = useState(1);
  const q = terms(query);
  const qSet = new Set(q);
  const lens = CORPUS_IX.lens.map((l, i) => (i === sel ? l * stretch : l));
  const scored = CORPUS.map((d, i) => ({ d, i, r: bm25(CORPUS_IX, q, i, { k1, b, lens }) })).sort((a, z) => z.r.total - a.r.total);
  const max = Math.max(1e-9, ...scored.map((s) => s.r.total));
  const cur = bm25(CORPUS_IX, q, sel, { k1, b, lens });
  const preset = BM25_PRESETS.find((p) => p.value === query);
  return html`<div class="v-stack">
    <div class="v-stack" style=${{ gap: '8px' }}>
      <label class="v-panel__title" for="bm25-q" style=${{ margin: 0 }}><${Icon} name="search" size=${14} /> Query — edit it or pick an example</label>
      <input id="bm25-q" type="text" value=${query} onInput=${(e) => setQuery(e.currentTarget.value)} style=${inputStyle} />
      <${Segmented} label="Example queries" size="sm" value=${preset ? preset.value : null} onChange=${setQuery} options=${BM25_PRESETS} />
      <div class="v-row" style=${{ gap: '6px' }}>
        <span class="v-small v-muted">Analyzed terms:</span>
        ${q.length ? [...qSet].map((t) => html`<span key=${t} class="v-token" style=${{ '--tone': 'var(--phase)' }}>${t}</span>`) : html`<span class="v-small v-muted">none — stop words such as “what” and “how” are dropped</span>`}
      </div>
    </div>
    <div class="ctl-row">
      <${Slider} label="k1 · term-frequency saturation" min=${0} max=${3} step=${0.1} value=${k1} onChange=${setK1} format=${(v) => v.toFixed(1)} hint="Elasticsearch default 1.2" />
      <${Slider} label="b · length normalization" min=${0} max=${1} step=${0.05} value=${b} onChange=${setB} format=${(v) => v.toFixed(2)} hint="Elasticsearch default 0.75" />
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('list', `Ranking over ${CORPUS.length} documents`)}
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${scored.map((s, k) => html`<button key=${s.d.id} type="button" onClick=${() => { setSel(s.i); setStretch(1); }} aria-pressed=${sel === s.i}
            style=${{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr) 52px', gap: '3px 8px', alignItems: 'start', width: '100%', textAlign: 'left', padding: '7px 9px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text)',
              ...(s.r.total > 0 ? {} : { color: 'var(--muted)' }), border: `1px solid ${sel === s.i ? 'var(--phase)' : 'var(--border)'}`, background: sel === s.i ? 'color-mix(in srgb, var(--phase) 10%, var(--surface))' : 'var(--surface)' }}>
            <span class="v-mono v-muted" style=${{ fontSize: '12px', paddingTop: '1px' }}>${s.r.total > 0 ? `#${k + 1}` : '—'}</span>
            <span style=${{ fontSize: '13px', minWidth: 0 }}><strong>${s.d.id}</strong> <${Hl} text=${s.d.text} q=${qSet} /></span>
            <span class="v-mono" style=${{ fontSize: '12.5px', textAlign: 'right' }}>${s.r.total.toFixed(2)}</span>
            <span></span>
            <span style=${{ gridColumn: '2 / -1', height: '5px', borderRadius: '4px', background: 'var(--surface-3)', overflow: 'hidden' }}>
              <span style=${{ display: 'block', height: '100%', width: `${(s.r.total / max) * 100}%`, background: 'var(--phase)', transition: 'width .3s' }}></span>
            </span>
          </button>`)}
        </div>
        <p class="v-note">D1–D3 are the guide’s example; D4–D6 are its hybrid-search documents; D7–D8 are illustrative. Highlighted words match a query term after stemming.</p>
      </div>
      <div class="v-stack">
        <div class="v-panel" style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
          ${panelTitle('sigma', `Score breakdown · ${CORPUS[sel].id}`)}
          <table class="v-mono" style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '300px' }}>
            <thead><tr style=${{ color: 'var(--muted)', textAlign: 'right' }}>
              <th style=${{ textAlign: 'left', padding: '3px 4px', fontWeight: 600 }}>term</th>
              <th style=${{ padding: '3px 4px', fontWeight: 600 }} title="documents containing the term">n</th>
              <th style=${{ padding: '3px 4px', fontWeight: 600 }}>IDF</th>
              <th style=${{ padding: '3px 4px', fontWeight: 600 }} title="frequency in this document">f</th>
              <th style=${{ padding: '3px 4px', fontWeight: 600 }}>TF part</th>
              <th style=${{ padding: '3px 4px', fontWeight: 600 }}>score</th>
            </tr></thead>
            <tbody>
              ${cur.parts.map((p) => html`<tr key=${p.t} style=${{ borderTop: '1px solid var(--border)', textAlign: 'right', color: p.f ? 'var(--text)' : 'var(--muted)' }}>
                <td style=${{ textAlign: 'left', padding: '4px' }}>${p.t}</td><td style=${{ padding: '4px' }}>${p.n}</td><td style=${{ padding: '4px' }}>${p.idf.toFixed(2)}</td>
                <td style=${{ padding: '4px' }}>${p.f}</td><td style=${{ padding: '4px' }}>${p.tf.toFixed(2)}</td><td style=${{ padding: '4px', fontWeight: 700 }}>${p.s.toFixed(2)}</td>
              </tr>`)}
              <tr style=${{ borderTop: '1.5px solid var(--border-strong)', textAlign: 'right', fontWeight: 700 }}><td colspan="5" style=${{ padding: '4px', textAlign: 'left' }}>BM25(q, ${CORPUS[sel].id})</td><td style=${{ padding: '4px' }}>${cur.total.toFixed(2)}</td></tr>
            </tbody>
          </table>
          <p class="v-note">N = ${CORPUS.length} docs · |d| = ${fmtInt(cur.len)} terms · avgdl = ${fmtNum(cur.avgdl, 1)} · IDF = ln(1 + (N − n + 0.5) / (n + 0.5))</p>
        </div>
        <div class="v-panel">
          ${panelTitle('chart-line', 'Saturation: repeats stop paying off')}
          <${SaturationChart} k1=${k1} b=${b} len=${cur.len} avgdl=${cur.avgdl} marks=${cur.parts.filter((p) => p.f)} />
          <${Slider} label=${`Pad ${CORPUS[sel].id} with filler words`} min=${1} max=${20} value=${stretch} onChange=${setStretch} format=${(v) => `${v}× longer`}
            hint=${b === 0 ? 'b = 0: length is ignored' : 'same matches, longer document → lower score'} />
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Rare, exact terms win.">
      IDF rewards distinctive words such as <code>TS-999</code> or <code>vprv1_risk_score</code>; k1 caps the reward for repeating a word; b stops long documents winning just by being long. No embeddings are involved.
    <//>
  </div>`;
}

/* ------------------------------------------------ 3. hybrid search + reciprocal rank fusion */

const HYBRID_QUERIES = [
  { value: 'auth', label: 'Pairing failures', text: 'How can I fix pairing failures with Lumo Buds?', relevant: ['D1', 'D4', 'D5', 'D6'],
    vec: { D4: 0.82, D6: 0.8, D1: 0.66, D7: 0.49, D5: 0.47, D2: 0.41, D3: 0.3, D8: 0.2 } },
  { value: 'code', label: 'Error code E-1042', text: 'What is error code E-1042?', relevant: ['D7'],
    vec: { D4: 0.57, D3: 0.53, D7: 0.51, D6: 0.49, D8: 0.36, D2: 0.3, D1: 0.27, D5: 0.25 } },
  { value: 'config', label: 'Buds Bluetooth setup', text: 'Lumo Buds Bluetooth setup', relevant: ['D1', 'D5'],
    vec: { D1: 0.89, D5: 0.84, D3: 0.61, D2: 0.55, D6: 0.43, D4: 0.4, D7: 0.22, D8: 0.18 } },
];
const TOPN = 4;
const GUIDE_RRF = [
  { id: 'A', bm: 4, vec: 1 },
  { id: 'B', bm: 1, vec: 5 },
  { id: 'C', bm: 2, vec: 2 },
];

function listMetrics(ids, relevant) {
  const hits = ids.filter((id) => relevant.includes(id)).length;
  const first = ids.findIndex((id) => relevant.includes(id));
  return { recall: hits / relevant.length, hits, mrr: first < 0 ? 0 : 1 / (first + 1) };
}

function HybridScene() {
  const [qid, setQid] = useState('auth');
  const [k, setK] = useState(60);
  const [method, setMethod] = useState('rrf');
  const [sel, setSel] = useState(null);
  const Q = HYBRID_QUERIES.find((x) => x.value === qid);
  const byId = Object.fromEntries(CORPUS.map((d) => [d.id, d]));
  const bmList = bm25Rank(CORPUS_IX, terms(Q.text)).slice(0, TOPN).map((r) => ({ id: CORPUS[r.i].id, score: r.score }));
  const vecList = Object.entries(Q.vec).sort((a, z) => z[1] - a[1]).slice(0, TOPN).map(([id, score]) => ({ id, score }));
  const ids = [...new Set([...bmList, ...vecList].map((r) => r.id))];
  const fused = ids.map((id) => {
    const rb = bmList.findIndex((r) => r.id === id);
    const rv = vecList.findIndex((r) => r.id === id);
    const sb = rb >= 0 ? bmList[rb].score : 0;
    const sv = rv >= 0 ? vecList[rv].score : 0;
    const rrf = (rb >= 0 ? 1 / (k + rb + 1) : 0) + (rv >= 0 ? 1 / (k + rv + 1) : 0);
    return { id, rb: rb >= 0 ? rb + 1 : null, rv: rv >= 0 ? rv + 1 : null, sb, sv, rrf, raw: sb + sv, score: method === 'rrf' ? rrf : sb + sv };
  }).sort((a, z) => z.score - a.score || (a.rb ?? 99) - (z.rb ?? 99));
  const fusedTop = fused.slice(0, TOPN);
  const m = { bm: listMetrics(bmList.map((r) => r.id), Q.relevant), vec: listMetrics(vecList.map((r) => r.id), Q.relevant), hy: listMetrics(fusedTop.map((r) => r.id), Q.relevant) };
  const s = fused.find((f) => f.id === sel) || fusedTop[0];
  const guide = GUIDE_RRF.map((g) => ({ ...g, v: 1 / (k + g.bm) + 1 / (k + g.vec) })).sort((a, z) => z.v - a.v);
  const col = (title, icon, list, metric, fmt, max, extra) => html`<div class="v-panel">
    ${panelTitle(icon, title)}
    <div class="v-stack" style=${{ gap: '6px' }}>
      ${list.length ? list.map((r, i) => html`<${ResultRow} key=${r.id} rank=${i + 1} id=${r.id} title=${byId[r.id].title} score=${r.score} max=${max} scoreLabel=${fmt(r.score)}
        relevant=${Q.relevant.includes(r.id)} active=${extra && s && s.id === r.id} onClick=${extra ? () => setSel(r.id) : undefined} />`) : html`<p class="v-small v-muted">No matches.</p>`}
      ${list.length < TOPN && list.length > 0 && html`<p class="v-note" style=${{ margin: 0 }}>Only ${list.length} document${list.length === 1 ? '' : 's'} contain${list.length === 1 ? 's' : ''} a query term.</p>`}
    </div>
    <div class="v-row" style=${{ marginTop: '10px', gap: '6px 12px' }}>
      <${Badge} tone=${metric.recall === 1 ? 'ok' : 'warn'}>Recall@${TOPN} ${metric.hits}/${Q.relevant.length}<//>
      <${Badge} tone=${metric.mrr === 1 ? 'ok' : 'warn'}>MRR ${metric.mrr.toFixed(2)}<//>
    </div>
  </div>`;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '10px 18px' }}>
      <${Segmented} label="Query" value=${qid} onChange=${(v) => { setQid(v); setSel(null); }} options=${HYBRID_QUERIES.map((x) => ({ value: x.value, label: x.label }))} />
      <${Segmented} label="Fusion method" size="sm" value=${method} onChange=${setMethod} options=${[{ value: 'rrf', label: 'Reciprocal Rank Fusion' }, { value: 'raw', label: 'Add raw scores' }]} />
    </div>
    <div class="v-panel" style=${{ fontSize: '14.5px', padding: '10px 14px' }}>“${Q.text}” <span class="v-small v-muted">· ✓ = judged relevant · D4, D5, D6 are the guide’s documents A, B and C</span></div>
    <div class="v-grid" style=${{ '--cols': 3 }}>
      ${col('BM25 · keyword', 'search', bmList, m.bm, (v) => v.toFixed(2), bmList[0]?.score)}
      ${col('Vector · semantic', 'compass', vecList, m.vec, (v) => v.toFixed(2), 1)}
      ${col(method === 'rrf' ? 'Hybrid · RRF' : 'Hybrid · raw sum', 'merge', fusedTop, m.hy, (v) => (method === 'rrf' ? v.toFixed(4) : v.toFixed(2)), fusedTop[0]?.score, true)}
    </div>
    <div class="v-split">
      <div class="v-panel" aria-live="polite">
        ${panelTitle('sigma', `Why ${s.id} scores ${method === 'rrf' ? s.rrf.toFixed(4) : s.raw.toFixed(2)}`)}
        ${method === 'rrf'
          ? html`<${ScrollBox} class="v-formula" label="Formula">RRF(${s.id}) = ${s.rb ? `1/(${k}+${s.rb})` : '0 (not in BM25 list)'} + ${s.rv ? `1/(${k}+${s.rv})` : '0 (not in vector list)'} = ${s.rrf.toFixed(4)}<//>
            <p class="v-note">Only ranks are used, so BM25’s unbounded scores and cosine’s 0–1 scores never have to be compared. Click a hybrid result to inspect it.</p>`
          : html`<${ScrollBox} class="v-formula" label="Formula">${s.sb.toFixed(2)} (BM25) + ${s.sv.toFixed(2)} (cosine) = ${s.raw.toFixed(2)}<//>
            <p class="v-note">BM25 scores here reach ${(bmList[0]?.score ?? 0).toFixed(2)} while cosine never exceeds 1, so the sum mostly follows BM25’s order and a strong vector-only match can add less than 1 point. That mismatch is why rank-based fusion exists.</p>`}
        <${Slider} label="RRF constant k" min=${1} max=${100} value=${k} onChange=${setK} hint="commonly 60 · small k rewards a single top rank, large k rewards consistency" />
      </div>
      <div class="v-panel" style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
        ${panelTitle('table', `Guide’s worked example at k = ${k}`)}
        <table class="v-mono" style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: '280px' }}>
          <thead><tr style=${{ color: 'var(--muted)', textAlign: 'right' }}>
            <th style=${{ textAlign: 'left', padding: '3px 4px', fontWeight: 600 }}>doc</th><th style=${{ padding: '3px 4px', fontWeight: 600 }}>BM25 rank</th>
            <th style=${{ padding: '3px 4px', fontWeight: 600 }}>vector rank</th><th style=${{ padding: '3px 4px', fontWeight: 600 }}>RRF</th>
          </tr></thead>
          <tbody>${guide.map((g, i) => html`<tr key=${g.id} style=${{ borderTop: '1px solid var(--border)', textAlign: 'right', fontWeight: i === 0 ? 700 : 400, background: i === 0 ? 'color-mix(in srgb, var(--ok) 12%, transparent)' : undefined }}>
            <td style=${{ textAlign: 'left', padding: '4px' }}>${g.id}${i === 0 ? ' ★' : ''}</td><td style=${{ padding: '4px' }}>${g.bm}</td><td style=${{ padding: '4px' }}>${g.vec}</td><td style=${{ padding: '4px' }}>${g.v.toFixed(4)}</td>
          </tr>`)}</tbody>
        </table>
        <p class="v-note">${guide[0].id === 'C' ? 'C ranks 2nd in both lists and wins: RRF rewards documents that do well across retrievers.' : `${guide[0].id} wins: with a small k, a single #1 rank outweighs consistent #2 ranks.`}</p>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. query rewriting + HyDE */

const KB = [
  { id: 'K1', title: 'Buds Pro · Pairing', text: 'Lumo Buds Pro pairing: put the earbuds in pairing mode, then select them in your phone’s Bluetooth settings.' },
  { id: 'K2', title: 'Buds Pro · Firmware updates', text: 'Lumo Buds Pro firmware updates: new versions are installed from the Lumo app.' },
  { id: 'K3', title: 'Buds Pro · Noise cancellation', text: 'Lumo Buds Pro noise cancellation: the anc_level setting in the Lumo app controls its strength.' },
  { id: 'K4', title: 'Speaker · Pairing', text: 'Lumo Speaker pairing: the speaker pairs over Wi-Fi.' },
  { id: 'K5', title: 'Phone X · Connections', text: 'Lumo Phone X connections: Wi-Fi networks, mobile data and Bluetooth devices are listed under Settings.' },
  { id: 'K6', title: 'Troubleshooting Device not found', text: '“Device not found” means the earbuds are still connected to another phone.' },
  { id: 'K7', title: 'How Bluetooth pairing works', text: 'Two devices exchange a secure key the first time they connect, then reconnect by themselves when they are close to each other.' },
  { id: 'K8', title: 'Release notes 2.0', text: 'Release notes 2.0: Bluetooth pairing support added to the settings page.' },
  { id: 'K9', title: 'Buds Pro · Overview', text: 'Lumo Buds Pro overview: a one-page summary of pairing, firmware updates and noise cancellation, with links to each detailed section and the release history.' },
];
const KB_IX = makeIndex(KB.map((d) => d.text));
const HYDE_DOC = 'Bluetooth pairing lets a phone and an accessory such as earbuds exchange a secure key the first time they connect. The earbuds must be in pairing mode and close to the phone. After pairing, the two devices reconnect automatically.';
const HYDE_WRONG = 'Bluetooth pairing is a Lumo Speaker feature: the speaker pairs with the Lumo app over Wi-Fi before each use.';

const QU = [
  { value: 'rewrite', label: 'Conversational rewrite', original: 'What about its pairing?', after: 'How does pairing work for Lumo Buds Pro?', relevant: ['K1'],
    history: ['User: Explain Lumo Buds Pro.', 'Assistant: (explains the earbuds)'], cost: '1 LLM call before retrieval (some systems use rules)',
    note: 'On its own, “its” could mean any product. Using the conversation, the rewrite names Lumo Buds Pro.' },
  { value: 'expand', label: 'Query expansion', original: 'Bluetooth pairing', after: 'Bluetooth pairing, pairing mode, Device not found, forget device, reset earbuds, reconnect', relevant: ['K1', 'K5', 'K6', 'K7'], metric: 'recall',
    cost: '1 LLM call or a synonym list', note: 'Expansion adds related keywords and synonyms, so documents that never say “pairing” can match — and sometimes noise does too.' },
  { value: 'decompose', label: 'Decomposition', original: 'Explain how Lumo Buds Pro pairing, firmware updates and noise cancellation work.',
    subs: ['How does Lumo Buds Pro pairing work?', 'How are firmware updates installed?', 'How is noise cancellation set on Lumo Buds Pro?'], relevant: ['K1', 'K2', 'K3'],
    cost: '1 LLM call + one search per sub-question', note: 'One search for three topics returns a mixed bag; three focused searches each find their own section.' },
  { value: 'hyde', label: 'HyDE', original: 'How does Bluetooth pairing work?', after: HYDE_DOC, relevant: ['K7', 'K1'],
    cost: '1 LLM call + 1 extra embedding', note: 'The short question matches anything that mentions pairing; the hypothetical answer uses the vocabulary of a real explanation.' },
];

function RetrievedList({ text, relevant, top = 3 }) {
  const ranked = vectorRank(KB_IX, text).slice(0, top);
  const max = ranked[0]?.score || 1;
  return html`<div class="v-stack" style=${{ gap: '6px' }}>
    ${ranked.map((r, i) => html`<${ResultRow} key=${KB[r.i].id} rank=${i + 1} id=${KB[r.i].id} title=${KB[r.i].title} score=${r.score} max=${max} scoreLabel=${r.score.toFixed(2)} relevant=${relevant.includes(KB[r.i].id)} />`)}
  </div>`;
}

const hitCount = (text, relevant, top = 3) => vectorRank(KB_IX, text).slice(0, top).filter((r) => relevant.includes(KB[r.i].id)).length;
const topHit = (text) => KB[vectorRank(KB_IX, text)[0].i].id;

function QueryScene() {
  const [tech, setTech] = useState('rewrite');
  const [edits, setEdits] = useState({});
  const [wrong, setWrong] = useState(false);
  const T = QU.find((x) => x.value === tech);
  const after = tech === 'hyde' && wrong ? HYDE_WRONG : edits[tech] ?? T.after;
  const denom = Math.min(3, T.relevant.length);
  const before = { top: topHit(T.original), hits: hitCount(T.original, T.relevant) };
  const afterStat = T.subs
    ? { hits: T.subs.filter((sq) => T.relevant.includes(topHit(sq))).length, of: T.subs.length }
    : { top: topHit(after), hits: hitCount(after, T.relevant), of: denom };
  const statOf = (x, of) => (x.top && T.metric !== 'recall'
    ? { value: `${x.top} ${T.relevant.includes(x.top) ? '✓' : '✗'}`, tone: T.relevant.includes(x.top) ? 'ok' : 'bad', hint: `${x.hits} of ${of} relevant in the top 3` }
    : { value: `${x.hits} / ${of}`, tone: x.hits === of ? 'ok' : 'warn', hint: T.subs && x === afterStat ? 'sub-questions whose top hit is relevant' : `relevant in the top 3 · top hit ${x.top}` });
  const sb = statOf(before, denom);
  const sa = statOf(afterStat, afterStat.of);
  return html`<div class="v-stack">
    <${Segmented} label="Technique" value=${tech} onChange=${setTech} options=${QU.map((x) => ({ value: x.value, label: x.label }))} />
    <p class="v-small v-muted" style=${{ margin: 0 }}>Toy retriever: TF-IDF vectors over word stems stand in for an embedding model, searching ${KB.length} illustrative chunks (K1–K${KB.length}). ✓ = relevant.</p>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        ${panelTitle('message-circle', 'Before · original query')}
        ${T.history && html`<div class="v-small v-muted" style=${{ marginBottom: '6px' }}>${T.history.map((h) => html`<div key=${h}>${h}</div>`)}</div>`}
        <div class="v-mono" style=${{ padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', marginBottom: '10px', fontSize: '13px' }}>${T.original}</div>
        <${RetrievedList} text=${T.original} relevant=${T.relevant} />
      </div>
      <div class="v-panel">
        ${panelTitle(tech === 'hyde' ? 'lightbulb' : 'refresh-cw', tech === 'hyde' ? 'After · search with the hypothetical answer' : tech === 'decompose' ? 'After · one search per sub-question' : 'After · transformed query')}
        ${T.subs
          ? html`<div class="v-stack" style=${{ gap: '8px' }}>
              ${T.subs.map((sq, i) => {
                const top = vectorRank(KB_IX, sq)[0];
                return html`<div key=${sq}>
                  <div class="v-mono" style=${{ fontSize: '12.5px', marginBottom: '4px' }}>${i + 1}. ${sq}</div>
                  <${ResultRow} rank=${1} id=${KB[top.i].id} title=${KB[top.i].title} score=${top.score} max=${1} scoreLabel=${top.score.toFixed(2)} relevant=${T.relevant.includes(KB[top.i].id)} />
                </div>`;
              })}
            </div>`
          : html`<div>
              <label class="sr-only" for=${`qu-${tech}`}>Transformed query</label>
              <textarea id=${`qu-${tech}`} rows=${tech === 'hyde' ? 4 : 2} value=${after} disabled=${tech === 'hyde' && wrong}
                onInput=${(e) => setEdits((m) => ({ ...m, [tech]: e.currentTarget.value }))}
                style=${{ ...inputStyle, resize: 'vertical', font: '13px/1.5 var(--font-mono)', marginBottom: '6px', color: tech === 'hyde' && wrong ? 'var(--bad)' : 'var(--text)' }}></textarea>
              <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '8px', gap: '6px 12px' }}>
                ${tech === 'hyde'
                  ? html`<${Toggle} label="The LLM’s guess is wrong" hint="a hallucinated hypothesis" checked=${wrong} onChange=${setWrong} />`
                  : html`<span class="v-small v-muted">Edit the query to see retrieval change.</span>`}
                ${edits[tech] != null && !(tech === 'hyde' && wrong) && html`<button type="button" class="vbtn vbtn--sm vbtn--ghost" onClick=${() => setEdits((m) => ({ ...m, [tech]: undefined }))}>Reset text</button>`}
              </div>
              <${RetrievedList} text=${after} relevant=${T.relevant} />
            </div>`}
      </div>
    </div>
    <div aria-live="polite">
      <${StatRow}>
        <${Stat} label=${T.metric === 'recall' ? 'Before · relevant in top 3' : 'Before · top hit'} value=${sb.value} hint=${sb.hint} tone=${sb.tone} />
        <${Stat} label=${T.subs ? 'After · sub-questions answered' : T.metric === 'recall' ? 'After · relevant in top 3' : 'After · top hit'} value=${sa.value} hint=${sa.hint} tone=${sa.tone} />
        <${Stat} label="Extra cost" value=${tech === 'decompose' ? '1 + 3 calls' : tech === 'hyde' ? '+2 calls' : '+1 call'} hint=${T.cost} />
      <//>
    </div>
    <${Callout} icon=${tech === 'hyde' && wrong ? 'alert-triangle' : 'lightbulb'} tone=${tech === 'hyde' && wrong ? 'warn' : 'accent'} title=${tech === 'hyde' && wrong ? 'A wrong hypothesis steers retrieval off course.' : `${T.label}:`}>
      ${tech === 'hyde' && wrong ? 'The made-up Speaker answer now pulls in the Speaker chunk. Only real retrieved documents count as evidence — never the hypothetical text.' : T.note}
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. contextual retrieval + parent-child chunks */

const PARENTS = [
  { id: 'P1', doc: 'Lumo Buds Pro User Guide', title: 'Parent 1 – Pairing' },
  { id: 'P2', doc: 'Lumo Buds Pro User Guide', title: 'Parent 2 – Battery and charging' },
  { id: 'P3', doc: 'Lumo Speaker User Guide', title: 'Parent 3 – Battery and charging' },
];
const CHILDREN = [
  { id: '1.1', parent: 'P1', text: 'Pairing mode: hold both earbud buttons for 3 seconds until the light blinks white.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes how to start pairing mode.' },
  { id: '1.2', parent: 'P1', text: 'Pairing errors: “Device not found” is shown when the earbuds cannot be detected.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes pairing errors.' },
  { id: '1.3', parent: 'P1', text: 'If the earbuds are still connected to another phone, forget them in that phone’s Bluetooth settings first.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It explains why pairing fails and how to fix it.' },
  { id: '1.4', parent: 'P1', text: 'Automatic reconnection: after the first pairing, the earbuds reconnect to the last device by themselves.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes automatic reconnection.' },
  { id: '2.1', parent: 'P2', text: 'A full charge takes about 90 minutes.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide, in the Battery and charging section. It describes how long the earbuds take to charge.' },
  { id: '2.2', parent: 'P2', text: 'The case light blinks red when the battery is below 10%.',
    ctx: 'This chunk is from the Lumo Buds Pro user guide. It describes the charging case light.' },
  { id: '3.1', parent: 'P3', text: 'A full charge takes about 3 hours.',
    ctx: 'This chunk is from the Lumo Speaker user guide. It describes how long the speaker takes to charge.' },
  { id: '3.2', parent: 'P3', text: 'The speaker plays music while plugged in.',
    ctx: 'This chunk is from the Lumo Speaker user guide. It describes using the speaker while plugged in.' },
];
const CH_TEXT = (c, withCtx) => (withCtx ? `${c.ctx} ${c.text}` : c.text);
const IX_PLAIN = makeIndex(CHILDREN.map((c) => CH_TEXT(c, false)));
const IX_CTX = makeIndex(CHILDREN.map((c) => CH_TEXT(c, true)));
const approxTokens = (t) => Math.round(t.length / 4);

const CR_QUERIES = [
  { value: 'find', label: 'Buds Pro charging time', text: 'How long do Lumo Buds Pro take to charge?', want: '2.1',
    facts: [
      { label: 'Retrieves the Buds Pro chunk, not the Speaker’s', test: (top, ctx) => top === '2.1' && !ctx.tie, fail: 'Both chunks read “A full charge takes about …” — nothing says which product.' },
      { label: 'States the time: 90 minutes', test: (top, ctx) => ctx.text.includes('90 minutes') && !ctx.tie, fail: '90 minutes and 3 hours both arrive; the LLM has to guess which is the earbuds’.' },
    ] },
  { value: 'validate', label: 'Device not found', text: 'What does ‘Device not found’ mean when pairing Lumo Buds Pro?', want: '1.2',
    facts: [
      { label: 'Explains the “Device not found” error', test: (top, ctx) => ctx.text.includes('Device not found') },
      { label: 'Why: still connected to another phone', test: (top, ctx) => ctx.text.includes('another phone'), fail: 'That detail lives in sibling chunk 1.3, which was not retrieved.' },
      { label: 'Fix: forget the earbuds on that phone', test: (top, ctx) => ctx.text.includes('forget'), fail: 'Also only in chunk 1.3 — context descriptions cannot add facts the chunk lacks.' },
    ] },
];

function ChunkScene() {
  const [qid, setQid] = useState('find');
  const [contextual, setContextual] = useState(false);
  const [parent, setParent] = useState(false);
  const Q = CR_QUERIES.find((x) => x.value === qid);
  const ix = contextual ? IX_CTX : IX_PLAIN;
  const qT = terms(Q.text);
  const qSet = new Set(qT);
  const ranked = bm25Rank(ix, qT);
  const scoreOf = Object.fromEntries(ranked.map((r) => [CHILDREN[r.i].id, r.score]));
  const best = CHILDREN[ranked[0].i];
  const tie = ranked.length > 1 && Math.abs(ranked[0].score - ranked[1].score) < 1e-9;
  const tied = tie ? ranked.filter((r) => Math.abs(r.score - ranked[0].score) < 1e-9).map((r) => CHILDREN[r.i].id) : [best.id];
  const sent = parent
    ? PARENTS.filter((p) => tied.some((id) => CHILDREN.find((c) => c.id === id).parent === p.id)).map((p) => ({ title: `${p.title} (${p.doc})`, text: CHILDREN.filter((c) => c.parent === p.id).map((c) => CH_TEXT(c, false)).join(' ') }))
    : tied.map((id) => CHILDREN.find((c) => c.id === id)).map((c) => ({ title: `Child ${c.id}`, text: CH_TEXT(c, contextual) }));
  const sentText = sent.map((x) => x.text).join(' ');
  const ctx = { text: sentText, tie };
  const maxScore = ranked[0].score || 1;
  const indexedChars = CHILDREN.reduce((s, c) => s + CH_TEXT(c, contextual).length, 0);
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '10px 18px' }}>
      <${Segmented} label="Question" value=${qid} onChange=${setQid} options=${CR_QUERIES.map((x) => ({ value: x.value, label: x.label }))} />
      <div class="v-row" style=${{ gap: '10px 20px' }}>
        <${Toggle} label="Contextual retrieval" hint="LLM context prepended at ingestion" checked=${contextual} onChange=${setContextual} />
        <${Toggle} label="Return parent chunks" hint="search children, send parents" checked=${parent} onChange=${setParent} />
      </div>
    </div>
    <div class="v-panel" style=${{ fontSize: '14.5px', padding: '10px 14px' }}>“${Q.text}” <span class="v-small v-muted">· search: BM25 over child chunks${contextual ? ' (contextual BM25)' : ''}</span></div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('list-tree', 'Index: parents and their child chunks')}
        <div class="v-stack" style=${{ gap: '10px' }}>
          ${PARENTS.map((p) => {
            const isParentSent = parent && tied.some((id) => CHILDREN.find((c) => c.id === id).parent === p.id);
            return html`<div key=${p.id} style=${{ borderRadius: '12px', padding: '8px', border: `1.5px ${isParentSent ? 'solid #a78bfa' : 'dashed var(--border-strong)'}`,
              background: isParentSent ? 'color-mix(in srgb, #a78bfa 10%, transparent)' : 'transparent' }}>
              <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '6px' }}>
                <span style=${{ fontWeight: 700, fontSize: '13px' }}>${p.title}</span><span class="v-small v-muted">${p.doc}</span>
              </div>
              <div class="v-stack" style=${{ gap: '5px' }}>
                ${CHILDREN.filter((c) => c.parent === p.id).map((c) => {
                  const sc = scoreOf[c.id] || 0;
                  const isTop = tied.includes(c.id);
                  return html`<div key=${c.id} style=${{ display: 'grid', gridTemplateColumns: '34px minmax(0, 1fr) 46px', gap: '8px', alignItems: 'start', padding: '6px 8px', borderRadius: '8px',
                    border: `1px solid ${isTop ? 'var(--phase)' : 'var(--border)'}`, background: isTop ? 'color-mix(in srgb, var(--phase) 12%, var(--surface))' : 'var(--surface)' }}>
                    <span class="v-mono" style=${{ fontSize: '12px', fontWeight: 700 }}>${c.id}</span>
                    <span style=${{ fontSize: '12.5px', minWidth: 0 }}>
                      ${contextual && html`<span style=${{ display: 'block', color: 'color-mix(in srgb, var(--accent) 60%, var(--text))', fontStyle: 'italic', marginBottom: '2px' }}><${Hl} text=${c.ctx} q=${qSet} /></span>`}
                      <${Hl} text=${c.text} q=${qSet} />
                    </span>
                    <span class="v-mono" style=${{ fontSize: '11.5px', textAlign: 'right', color: sc ? 'var(--text)' : 'var(--muted)' }}>${sc ? sc.toFixed(2) : '0'}
                      <span style=${{ display: 'block', height: '4px', marginTop: '4px', borderRadius: '3px', background: 'var(--surface-3)', overflow: 'hidden' }}>
                        <span style=${{ display: 'block', height: '100%', width: `${(sc / maxScore) * 100}%`, background: 'var(--phase)' }}></span></span>
                    </span>
                  </div>`;
                })}
              </div>
            </div>`;
          })}
        </div>
        <p class="v-note">${contextual ? 'Italic text = context an LLM generated for each chunk during ingestion; it is embedded and BM25-indexed with the chunk.' : 'Each child is indexed on its own text only. Parent IDs live in the chunk metadata.'}</p>
      </div>
      <div class="v-stack">
        <div class="v-panel" aria-live="polite">
          ${panelTitle('bot', 'What the LLM receives')}
          ${tie && html`<div style=${{ marginBottom: '8px' }}><${Badge} tone="bad">tie: ${tied.join(' = ')} score the same<//></div>`}
          <div class="v-stack" style=${{ gap: '6px' }}>
            ${sent.map((x) => html`<div key=${x.title} style=${{ padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)' }}>
              <div class="v-small" style=${{ fontWeight: 700, marginBottom: '3px' }}>${x.title}</div>
              <div style=${{ fontSize: '13px', color: 'var(--text-2)' }}>${x.text}</div>
            </div>`)}
          </div>
          <div style=${{ marginTop: '8px' }}>
            ${Q.facts.map((f, i) => {
              const ok = f.test(best.id, ctx);
              return html`<${CheckRow} key=${f.label} first=${i === 0} state=${ok ? 'ok' : 'bad'} title=${f.label}>${ok ? null : f.fail}<//>`;
            })}
          </div>
        </div>
        <${StatRow}>
          <${Stat} label="Tokens sent to the LLM" value=${`≈${fmtInt(approxTokens(sentText))}`} hint=${parent ? 'whole parent section' : 'child chunk only'} tone="accent" />
          <${Stat} label="Ingestion LLM calls" value=${contextual ? CHILDREN.length : 0} hint=${`text indexed ≈ ${fmtInt(approxTokens(CHILDREN.map((c) => CH_TEXT(c, contextual)).join(' ')))} tokens`} tone=${contextual ? 'warn' : undefined} />
        <//>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Different problems, combinable fixes.">
      Contextual retrieval keeps an isolated chunk’s meaning (which product?) at the cost of ingestion-time LLM calls. Parent-child keeps the surrounding content (why it happens, how to fix it) at the cost of a larger payload. Try both toggles on each question.
    <//>
  </div>`;
}

/* ------------------------------------------------ 6. metadata filters + document parsing */

const MF_ROWS = [
  { id: 'c1', title: 'Buds Pro troubleshooting guide', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.91 },
  { id: 'c2', title: 'Company B · Buds Pro repair notes', tenant: 'company_B', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.89 },
  { id: 'c3', title: 'Buds Pro troubleshooting guide (v1)', tenant: 'company_A', product: 'Lumo Buds Pro', version: '1.0', access: 'public', score: 0.88 },
  { id: 'c4', title: 'Buds Pro repair-centre admin guide', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'admin', score: 0.86 },
  { id: 'c5', title: 'Phone X troubleshooting', tenant: 'company_A', product: 'Lumo Phone X', version: '2.0', access: 'public', score: 0.84 },
  { id: 'c6', title: 'Speaker troubleshooting', tenant: 'company_A', product: 'Lumo Speaker', version: '2.0', access: 'public', score: 0.8 },
  { id: 'c7', title: 'Buds Pro error codes', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.78 },
  { id: 'c8', title: 'Company B · Buds Pro price list', tenant: 'company_B', product: 'Lumo Buds Pro', version: '2.0', access: 'admin', score: 0.75 },
  { id: 'c9', title: 'Buds Pro firmware troubleshooting', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.72 },
];
const USERS = {
  analyst: { label: 'Company A · analyst', tenant: 'company_A', access: ['public'] },
  admin: { label: 'Company A · admin', tenant: 'company_A', access: ['public', 'admin'] },
  b: { label: 'Company B · analyst', tenant: 'company_B', access: ['public'] },
};
const MF_K = 3;

function FiltersPanel() {
  const [user, setUser] = useState('analyst');
  const [integ, setInteg] = useState(true);
  const [ver, setVer] = useState(false);
  const [mode, setMode] = useState('pre');
  const [trustClient, setTrustClient] = useState(false);
  const U = USERS[user];
  const tenant = trustClient ? (U.tenant === 'company_A' ? 'company_B' : 'company_A') : U.tenant;
  const why = (r) => {
    if (r.tenant !== tenant) return 'other tenant';
    if (!U.access.includes(r.access)) return 'needs admin';
    if (integ && r.product !== 'Lumo Buds Pro') return 'product';
    if (ver && r.version !== '2.0') return 'version';
    return null;
  };
  const ranked = [...MF_ROWS].sort((a, z) => z.score - a.score);
  const candidates = mode === 'pre' ? ranked.filter((r) => !why(r)) : ranked.slice(0, MF_K);
  const results = (mode === 'pre' ? candidates : candidates.filter((r) => !why(r))).slice(0, MF_K);
  const leaked = results.filter((r) => r.tenant !== U.tenant || !U.access.includes(r.access)).length;
  const status = (r) => {
    if (results.includes(r)) return { s: 'ok', t: 'returned' };
    const w = why(r);
    if (mode === 'post' && !candidates.includes(r)) return { s: 'na', t: w ? `not reached · ${w}` : 'not reached (beyond top-K)' };
    if (w) return { s: 'bad', t: `filtered · ${w}` };
    return { s: 'na', t: 'beyond top-K' };
  };
  const filterLine = [`tenant_id = '${tenant}'`, `access_level IN (${U.access.map((a) => `'${a}'`).join(', ')})`, ...(integ ? ["product = 'Lumo Buds Pro'"] : []), ...(ver ? ["version = '2.0'"] : [])];
  return html`<div class="v-stack">
    <div class="v-row" style=${{ gap: '10px 18px' }}>
      <${Segmented} label="Signed-in user" size="sm" value=${user} onChange=${setUser} options=${Object.entries(USERS).map(([value, u]) => ({ value, label: u.label }))} />
      <${Segmented} label="Filtering mode" size="sm" value=${mode} onChange=${setMode} options=${[{ value: 'pre', label: 'Pre-filter' }, { value: 'post', label: 'Post-filter' }]} />
    </div>
    <div class="v-row" style=${{ gap: '10px 20px' }}>
      <${Toggle} label="product = Lumo Buds Pro" checked=${integ} onChange=${setInteg} />
      <${Toggle} label="version = 2.0" checked=${ver} onChange=${setVer} />
      <${Toggle} label="Trust the tenant_id sent by the client" hint="a tampered request asks for the other tenant" checked=${trustClient} onChange=${setTrustClient} />
    </div>
    <${ScrollBox} class="v-formula" label="Formula" style=${{ whiteSpace: 'normal' }}>WHERE ${filterLine.join(' AND ')}${mode === 'post' ? ` — applied after fetching the top ${MF_K}` : ''}<//>
    <div class="v-panel" style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
      ${panelTitle('table', '“Show me Lumo Buds Pro troubleshooting documentation.” · chunks by similarity (illustrative)')}
      <table style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '560px' }}>
        <thead><tr style=${{ color: 'var(--muted)', fontSize: '12px', textAlign: 'left' }}>
          ${['sim', 'chunk', 'tenant_id', 'product', 'version', 'access', 'outcome'].map((h) => html`<th key=${h} style=${{ padding: '4px 6px', fontWeight: 600 }}>${h}</th>`)}
        </tr></thead>
        <tbody>
          ${ranked.map((r) => {
            const st = status(r);
            const leak = st.s === 'ok' && (r.tenant !== U.tenant || !U.access.includes(r.access));
            return html`<tr key=${r.id} style=${{ borderTop: '1px solid var(--border)', color: st.s === 'na' ? 'var(--muted)' : 'var(--text)', background: leak ? 'color-mix(in srgb, var(--bad) 14%, transparent)' : st.s === 'ok' ? 'color-mix(in srgb, var(--ok) 10%, transparent)' : undefined }}>
              <td class="v-mono" style=${{ padding: '5px 6px' }}>${r.score.toFixed(2)}</td>
              <td style=${{ padding: '5px 6px' }}>${r.title}</td>
              <td class="v-mono" style=${{ padding: '5px 6px', fontSize: '12px' }}>${r.tenant}</td>
              <td style=${{ padding: '5px 6px' }}>${r.product}</td>
              <td class="v-mono" style=${{ padding: '5px 6px' }}>${r.version}</td>
              <td style=${{ padding: '5px 6px' }}>${r.access}</td>
              <td style=${{ padding: '5px 6px', whiteSpace: 'nowrap' }}><span style=${{ color: leak ? 'var(--bad)' : CHECK_STYLE[st.s].color, display: 'inline-flex', verticalAlign: '-3px', marginRight: '4px' }}><${Icon} name=${leak ? 'shield-alert' : CHECK_STYLE[st.s].icon} size=${15} /></span>${leak ? 'LEAKED' : st.t}</td>
            </tr>`;
          })}
        </tbody>
      </table>
    </div>
    <div aria-live="polite">
      <${StatRow}>
        <${Stat} label="Results returned" value=${`${results.length} / ${MF_K}`} hint=${mode === 'post' && results.length < MF_K ? 'post-filtering threw candidates away' : 'top-K requested'} tone=${results.length === MF_K ? 'ok' : 'warn'} />
        <${Stat} label="Rows searched" value=${mode === 'pre' ? `${ranked.filter((r) => !why(r)).length} of ${MF_ROWS.length}` : `${MF_ROWS.length} of ${MF_ROWS.length}`} hint=${mode === 'pre' ? 'filter narrows the search space' : 'search everything, filter later'} />
        <${Stat} label="Unauthorized results" value=${leaked} tone=${leaked ? 'bad' : 'ok'} hint=${leaked ? 'cross-tenant data exposed' : 'derived from server-side identity'} />
      <//>
    </div>
    ${trustClient && html`<${Callout} icon="shield-alert" tone="bad" title="Never let the request choose its own tenant.">Derive tenant and access filters from the authenticated identity on the server, and enforce them before any content is returned.<//>`}
  </div>`;
}

const PARSERS = [
  { value: 'text', label: 'Plain text (PyPDF)', kind: 'Rule-based', cost: '$' },
  { value: 'ocr', label: 'OCR (Tesseract)', kind: 'OCR', cost: '$$' },
  { value: 'layout', label: 'Layout-aware', kind: 'Layout-aware', cost: '$$' },
  { value: 'llm', label: 'Vision LLM', kind: 'LLM-based', cost: '$$$' },
];
const FLAT = 'Lumo Buds Pro Specifications Connectivity The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically. Controls Action How to do it Pairing mode Hold both buttons for 3 seconds Reset Hold the case button for 10 seconds Power off Hold both buttons for 8 seconds Workflow Open the case Bluetooth pairing Lumo app setup Model Battery life LB-1 6 hours LB-PRO-2 8 hours';
const LAYOUT = `# Lumo Buds Pro Specifications
## Connectivity
The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.
## Controls
| Action | How to do it |
| Pairing mode | Hold both buttons for 3 seconds |
| Reset | Hold the case button for 10 seconds |
| Power off | Hold both buttons for 8 seconds |
## Workflow
[figure: 3 boxes with arrows]
| Model | Battery life |
| LB-1 | 6 hours |
| LB-PRO-2 | 8 hours |`;
const PARSE_QS = [
  { key: 'auth', q: 'Which Bluetooth version do the earbuds use?' },
  { key: 'role', q: 'How long do I hold both buttons to start pairing?' },
  { key: 'sev', q: 'What is the battery life of LB-PRO-2?' },
  { key: 'flow', q: 'What comes after Bluetooth pairing?' },
];

function parseResult(parser, scanned) {
  if (parser === 'text') {
    return scanned
      ? { out: '', ok: {}, note: 'No text layer: a scanned page is just an image, so a text extractor returns nothing.' }
      : { out: FLAT, ok: { auth: true }, note: 'Every word survives, but headings, table cells and arrows collapse into one stream — the relationships are gone.' };
  }
  if (parser === 'ocr') {
    return scanned
      ? { out: FLAT.replace('Lumo', 'Lurno').replace('LB-1', 'LB-l'), ok: { auth: true }, note: 'OCR recovers the visible text from the image (with the odd misread character) but not the structure.' }
      : { out: FLAT, ok: { auth: true }, note: 'On a digital PDF, OCR adds cost without adding structure.' };
  }
  if (parser === 'layout') {
    return { out: LAYOUT, ok: { auth: true, role: true, sev: true }, note: `Headings, reading order and table rows are preserved${scanned ? ' (with built-in OCR for the image)' : ''}. The diagram is kept only as a figure.` };
  }
  return {
    out: LAYOUT.replace('[figure: 3 boxes with arrows]', 'Open the case → Bluetooth pairing → Lumo app setup'),
    ok: { auth: true, role: true, sev: true, flow: true },
    note: 'A vision model also turns the diagram into text. It is the most expensive option, and its output must be checked: it can misread or invent details.',
  };
}

function PdfMock({ scanned }) {
  const cell = { border: '1px solid var(--border-strong)', padding: '3px 8px' };
  const box = { padding: '4px 8px', borderRadius: '6px', border: '1.5px solid var(--accent-2)', fontSize: '11.5px', fontWeight: 600, whiteSpace: 'nowrap' };
  return html`<div aria-label=${scanned ? 'Scanned PDF page (image only)' : 'Digital PDF page'} role="img"
    style=${{ position: 'relative', padding: '14px 16px', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'var(--surface)', fontSize: '12.5px', lineHeight: 1.45,
      boxShadow: 'var(--shadow-sm)', filter: scanned ? 'grayscale(1) contrast(.9) blur(.35px)' : 'none', transform: scanned ? 'rotate(-0.6deg)' : 'none', transition: 'filter .3s, transform .3s' }}>
    <span class="vbadge" style=${{ '--tone': scanned ? 'var(--warn)' : 'var(--accent-2)', position: 'absolute', top: '8px', right: '8px' }}>${scanned ? 'scanned image' : 'PDF · text layer'}</span>
    <div style=${{ fontWeight: 800, fontSize: '15px', marginBottom: '6px' }}>Lumo Buds Pro Specifications</div>
    <div style=${{ fontWeight: 700 }}>Connectivity</div>
    <div style=${{ marginBottom: '6px', color: 'var(--text-2)' }}>The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.</div>
    <div style=${{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
      <table style=${{ borderCollapse: 'collapse', fontSize: '11.5px' }}>
        <tbody>
          <tr>${['Action', 'How to do it'].map((h) => html`<th key=${h} style=${{ ...cell, background: 'var(--surface-3)' }}>${h}</th>`)}</tr>
          ${[['Pairing mode', 'Hold both buttons for 3 seconds'], ['Reset', 'Hold the case button for 10 seconds'], ['Power off', 'Hold both buttons for 8 seconds']].map(([a, b]) => html`<tr key=${a}><td style=${cell}>${a}</td><td style=${cell}>${b}</td></tr>`)}
        </tbody>
      </table>
      <table style=${{ borderCollapse: 'collapse', fontSize: '11.5px' }}>
        <tbody>
          <tr>${['Model', 'Battery life'].map((h) => html`<th key=${h} style=${{ ...cell, background: 'var(--surface-3)' }}>${h}</th>`)}</tr>
          ${[['LB-1', '6 hours'], ['LB-PRO-2', '8 hours']].map(([a, b]) => html`<tr key=${a}><td style=${cell}>${a}</td><td style=${cell}>${b}</td></tr>`)}
        </tbody>
      </table>
    </div>
    <div style=${{ fontWeight: 700, margin: '8px 0 4px' }}>Workflow</div>
    <div class="v-row" style=${{ gap: '4px' }}>
      <span style=${box}>Open the case</span><span aria-hidden="true">→</span><span style=${box}>Bluetooth pairing</span><span aria-hidden="true">→</span><span style=${box}>Lumo app setup</span>
    </div>
  </div>`;
}

function ParsingPanel() {
  const [parser, setParser] = useState('text');
  const [scanned, setScanned] = useState(false);
  const r = parseResult(parser, scanned);
  const P = PARSERS.find((p) => p.value === parser);
  const answered = PARSE_QS.filter((x) => r.ok[x.key]).length;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '10px 18px' }}>
      <${Segmented} label="Parser" size="sm" value=${parser} onChange=${setParser} options=${PARSERS.map((p) => ({ value: p.value, label: p.label }))} />
      <${Toggle} label="Scanned page" hint="image only, no selectable text" checked=${scanned} onChange=${setScanned} />
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        ${panelTitle('file-pdf', 'Source PDF (illustrative)')}
        <${PdfMock} scanned=${scanned} />
      </div>
      <div class="v-panel">
        ${panelTitle('file-code', `Extracted · ${P.kind}`)}
        <${ScrollBox} as="pre" class="v-code" style=${{ maxHeight: '250px' }} label="Extracted text">${r.out || '(empty)'}<//>
        <p class="v-note" aria-live="polite">${r.note}</p>
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('list-checks', 'Can retrieval answer these from the extracted text?')}
        ${PARSE_QS.map((x, i) => html`<${CheckRow} key=${x.key} first=${i === 0} state=${r.ok[x.key] ? 'ok' : 'bad'} title=${x.q} />`)}
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Questions answerable" value=${`${answered} / ${PARSE_QS.length}`} tone=${answered === PARSE_QS.length ? 'ok' : answered ? 'warn' : 'bad'} />
          <${Stat} label="Relative cost per page" value=${P.cost} hint="illustrative" />
        <//>
        <${Callout} icon="alert-triangle" tone="warn" title="Garbage in, garbage out.">
          If the table row “LB-PRO-2 | 8 hours” is flattened into “Model Battery life LB-1 6 hours LB-PRO-2 8 hours”, no embedding model can restore which battery life belongs to which model.
        <//>
      </div>
    </div>
  </div>`;
}

function ScopeParseScene() {
  const [tab, setTab] = useState('filters');
  return html`<div class="v-stack">
    <${Segmented} label="Topic" value=${tab} onChange=${setTab} options=${[
      { value: 'filters', label: 'Metadata filters', icon: 'filter' },
      { value: 'parsing', label: 'Document parsing', icon: 'file-search' },
    ]} />
    ${tab === 'filters' ? html`<${FiltersPanel} />` : html`<${ParsingPanel} />`}
  </div>`;
}

export default [
  { id: 'pipeline', title: 'Follow a question through an advanced RAG pipeline', icon: 'workflow', summary: 'Step through the guide’s complete workflow: parsing, chunking and contextualizing at ingestion, then rewriting, filtering, hybrid search, fusion and parent retrieval at query time.', guide: ['10. How all these concepts work together', '1. Understanding where each concept fits'], Component: PipelineScene },
  { id: 'bm25', title: 'Score documents with BM25', icon: 'search', summary: 'Type a query and tune k1 and b to see how term frequency, rarity (IDF) and document length produce each BM25 score.', guide: ['2. BM25', 'BM25 formula'], Component: Bm25Scene },
  { id: 'hybrid', title: 'Fuse keyword and vector results', icon: 'merge', summary: 'Compare BM25, vector and hybrid rankings on three queries, then see why Reciprocal Rank Fusion beats adding raw scores.', guide: ['3. Hybrid Search', 'How do we combine the results?'], Component: HybridScene },
  { id: 'query', title: 'Rewrite the query before you search', icon: 'refresh-cw', summary: 'Try conversational rewriting, expansion, decomposition and HyDE, and compare what retrieval returns before and after.', guide: ['4. Query Rewriting', '5. HyDE'], Component: QueryScene },
  { id: 'chunks', title: 'Fix isolated chunks: context and parents', icon: 'layers', summary: 'Toggle contextual retrieval and parent-child chunks to see which retrieved chunk wins and what the LLM actually receives.', guide: ['6. Contextual Retrieval', '7. Parent-Child Chunks', 'Parent-Child vs Contextual Retrieval'], Component: ChunkScene },
  { id: 'scope-parse', title: 'Scope the search and parse the source', icon: 'filter', summary: 'Apply tenant, access and topic filters before or after search, then parse a technical PDF with four kinds of parser.', guide: ['8. Metadata Filters', '9. Document Parsing'], Component: ScopeParseScene },
];
