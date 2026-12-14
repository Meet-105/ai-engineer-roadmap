import {
  html, useState, useMemo, Icon, cx, clamp,
  FlowStepper, Diagram, Slider, Segmented, Toggle, Button, Stat, StatRow, Callout, Badge, Legend,
  PlayControls, useStepper, useInterval, PALETTE,
} from '../kit.js';
import { sum, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared helpers */

const f2 = (v) => v.toFixed(2);
const f3 = (v) => v.toFixed(3);

function Status({ ok, warn, children }) {
  const t = ok ? 'ok' : warn ? 'warn' : 'bad';
  return html`<${Badge} tone=${t}><${Icon} name=${ok ? 'check' : warn ? 'alert-triangle' : 'x'} size=${12} />${children}<//>`;
}

function ChipFlow({ items }) {
  return html`<div class="v-row" style=${{ gap: '6px' }}>
    ${items.map((it, i) => html`<span key=${i} style=${{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <span class="v-chip" style=${{ fontSize: '12.5px', padding: '3px 9px' }}>${it}</span>
      ${i < items.length - 1 && html`<${Icon} name="arrow-right" size=${13} class="v-muted" />`}
    </span>`)}
  </div>`;
}

function MiniBar({ value, color, label }) {
  return html`<span style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 34px', gap: '6px', alignItems: 'center', minWidth: 0 }} title=${label}>
    <span style=${{ height: '7px', borderRadius: '4px', background: 'var(--surface-3)', overflow: 'hidden' }}>
      <span style=${{ display: 'block', height: '100%', width: `${clamp(value, 0, 1) * 100}%`, background: color, borderRadius: '4px', transition: 'width .4s' }}></span>
    </span>
    <span class="v-mono" style=${{ fontSize: '11.5px', textAlign: 'right' }}>${value == null ? '—' : f2(value)}</span>
  </span>`;
}

const WRAP = { whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.5 };
const ink = (t, pct = 60) => `color-mix(in srgb, ${t} ${pct}%, var(--text))`;

const panelTitle = (icon, text) => html`<p class="v-panel__title"><${Icon} name=${icon} size=${14} /> ${text}</p>`;

/* ------------------------------------------------ 1. production pipeline */

const PIPE_NODES = [
  { id: 'query', x: 78, y: 150, w: 136, label: 'User query', sub: '“leave policies?”', tone: 'muted' },
  { id: 'qp', x: 262, y: 150, w: 178, label: 'Query processing', sub: 'rewrite · expand', icon: 'sliders-horizontal', tone: 'accent' },
  { id: 'vec', x: 500, y: 50, w: 184, h: 44, label: 'Vector search', icon: 'binary', tone: 'info' },
  { id: 'bm25', x: 500, y: 118, w: 184, h: 44, label: 'BM25 search', icon: 'search', tone: 'info' },
  { id: 'graph', x: 500, y: 186, w: 184, h: 44, label: 'GraphRAG', icon: 'network', tone: 'violet' },
  { id: 'agent', x: 500, y: 254, w: 184, h: 44, label: 'Agentic retrieval', icon: 'bot', tone: 'warn' },
  { id: 'rerank', x: 745, y: 150, w: 180, label: 'Reranking', sub: 'cross-encoder', icon: 'arrow-down-up', tone: 'pink' },
  { id: 'retm', x: 905, y: 50, w: 180, h: 66, label: 'Retrieval metrics', sub: 'CP · CR · Recall@K\nMRR · nDCG', tone: 'ok', shape: 'pill' },
  { id: 'context', x: 745, y: 340, w: 206, label: 'Context construction', sub: 'budget · sources', icon: 'layers', tone: 'blue' },
  { id: 'llm', x: 508, y: 340, w: 172, label: 'LLM generation', sub: 'grounded answer', icon: 'sparkles', tone: 'accent' },
  { id: 'answer', x: 297, y: 340, w: 190, label: 'Answer + citations', sub: '… 18 days [1]', icon: 'quote', tone: 'muted' },
  { id: 'genm', x: 90, y: 340, w: 158, h: 66, label: 'Generation metrics', sub: 'faithfulness\nanswer relevancy', tone: 'ok', shape: 'pill' },
];
const PIPE_EDGES = [
  { from: 'query', to: 'qp' },
  { from: 'qp', to: 'vec' },
  { from: 'qp', to: 'bm25' },
  { from: 'qp', to: 'graph' },
  { from: 'qp', to: 'agent' },
  { from: 'vec', to: 'rerank' },
  { from: 'bm25', to: 'rerank' },
  { from: 'graph', to: 'rerank' },
  { from: 'agent', to: 'rerank' },
  { from: 'rerank', to: 'retm', dashed: true },
  { from: 'rerank', to: 'context', label: 'best 5–10 chunks' },
  { from: 'context', to: 'llm' },
  { from: 'llm', to: 'answer' },
  { from: 'answer', to: 'genm', dashed: true },
];
const RETRIEVERS = ['vec', 'bm25', 'graph', 'agent'];
const PIPE_STEPS = [
  { title: 'A question arrives', nodes: ['query'], body: 'A user asks “What are the company’s leave policies?”. The aim: answer it from internal documents and show where each fact came from.' },
  { title: 'Query processing', nodes: ['query', 'qp'], edges: ['query>qp'], body: 'Rewrite or expand the query (e.g. add “annual leave entitlement, carry-forward, approval”) and detect the intent before searching.' },
  { title: 'Retrieval layer', nodes: ['qp', ...RETRIEVERS], edges: RETRIEVERS.map((r) => `qp>${r}`), body: 'Vector search finds semantically similar chunks, BM25 matches exact keywords, GraphRAG follows entity relationships, and an agent can decide to search again. Together they return 20–100 candidates.' },
  { title: 'Reranking', nodes: [...RETRIEVERS, 'rerank'], edges: RETRIEVERS.map((r) => `${r}>rerank`), body: 'A cross-encoder scores every (query, chunk) pair and reorders the candidates so the chunks that actually answer the question come first.' },
  { title: 'Context construction', nodes: ['rerank', 'context'], edges: ['rerank>context'], body: 'Keep the best 5–10 chunks that fit the token budget, remove duplicates, and attach source metadata (document, page, chunk ID) so citations are possible.' },
  { title: 'Grounded generation', nodes: ['context', 'llm'], edges: ['context>llm'], body: 'The LLM is told to answer only from the numbered sources and to cite their IDs, e.g. “Employees receive 18 days of annual leave [1].”' },
  { title: 'Answer + citations', nodes: ['llm', 'answer'], edges: ['llm>answer'], body: 'The app maps [1] back to HR_Policy_2026.pdf (page 12) so the user can verify the claim instead of trusting the model blindly.' },
  { title: 'Evaluate and monitor', nodes: ['rerank', 'retm', 'answer', 'genm'], edges: ['rerank>retm', 'answer>genm'], body: 'Retrieval metrics (context precision & recall, Recall@K, MRR, nDCG) grade the ranked chunks; faithfulness and answer relevancy grade the answer. Low recall → fix retrieval; good recall but low faithfulness → fix generation.' },
];

function PipelineScene() {
  return html`<${FlowStepper} nodes=${PIPE_NODES} edges=${PIPE_EDGES} steps=${PIPE_STEPS} width=${1000} height=${392} minWidth=${680} label="Advanced production RAG architecture" />`;
}

/* ------------------------------------------------ 2. reranking */

const RR_QUERY = 'What is the procedure for resetting an employee’s corporate laptop password?';
const RR_DOCS = [
  { id: 'A', title: 'Laptop security guidelines', sim: 0.91, ce: 0.31 },
  { id: 'B', title: 'Employee onboarding', sim: 0.88, ce: 0.04 },
  { id: 'C', title: 'Password reset procedure', sim: 0.84, ce: 0.97, answer: true },
  { id: 'D', title: 'Corporate device management', sim: 0.82, ce: 0.38 },
  { id: 'E', title: 'Account security policy', sim: 0.79, ce: 0.62 },
];
const BI_ORDER = [...RR_DOCS].sort((a, b) => b.sim - a.sim);
const CE_ORDER = [...RR_DOCS].sort((a, b) => b.ce - a.ce);
const ROW_H = 62;

function EncoderCard({ on, icon, title, flow, children }) {
  return html`<div class="v-panel" style=${{ borderColor: on ? 'var(--phase)' : undefined, background: on ? 'color-mix(in srgb, var(--phase) 7%, var(--surface-2))' : undefined, transition: 'border-color .3s, background .3s' }}>
    ${panelTitle(icon, title)}
    <div class="v-stack" style=${{ gap: '8px' }}>
      ${flow.map((row, i) => html`<${ChipFlow} key=${i} items=${row} />`)}
      <div class="v-small" style=${{ color: 'var(--text-2)' }}>${children}</div>
    </div>
  </div>`;
}

function RerankScene() {
  const [phase, setPhase] = useState('bi');
  const [scored, setScored] = useState(0);
  const [topN, setTopN] = useState(2);
  const reduced = prefersReducedMotion();

  useInterval(() => {
    const next = scored + 1;
    setScored(next);
    if (next >= RR_DOCS.length) setPhase('cross');
  }, phase === 'scoring' ? 650 : null);

  const run = () => {
    if (reduced) {
      setScored(RR_DOCS.length);
      setPhase('cross');
    } else {
      setScored(0);
      setPhase('scoring');
    }
  };
  const reset = () => {
    setPhase('bi');
    setScored(0);
  };

  const order = phase === 'cross' ? CE_ORDER : BI_ORDER;
  const rankOf = Object.fromEntries(order.map((d, i) => [d.id, i]));
  const scoredSet = new Set(BI_ORDER.slice(0, phase === 'cross' ? RR_DOCS.length : scored).map((d) => d.id));
  const current = phase === 'scoring' ? BI_ORDER[scored] : null;
  const cRank = rankOf.C + 1;
  const inCtx = cRank <= topN;

  let caption;
  if (phase === 'bi') caption = `Vector order: the password reset procedure (C) sits at rank 3 because cosine similarity rewards “laptop” and “security” wording. With the top ${topN} sent to the LLM it is ${inCtx ? 'included' : 'left out'}.`;
  else if (phase === 'scoring') caption = `Cross-encoder reading pair ${Math.min(scored + 1, RR_DOCS.length)} of ${RR_DOCS.length}: (query, ${current ? `${current.id} · ${current.title}` : '…'}) — one model inference per pair.`;
  else caption = `Reranked: C jumps from rank 3 to rank 1. The retrieved set did not change — only the order — yet the LLM now sees the procedure ${topN === 1 ? 'as its only chunk' : 'first'}.`;

  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14.5px' }}>
      <span class="v-muted v-small">Query (from the guide)</span><br />“${RR_QUERY}”
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list" size=${14} /> ${phase === 'cross' ? 'Stage 2 · reranked by cross-encoder' : 'Stage 1 · vector search results'}</p>
          <${Legend} items=${[{ label: 'cosine (bi-encoder)', color: 'info' }, { label: 'cross-encoder score', color: 'pink' }]} />
        </div>
        <div style=${{ position: 'relative', height: `${RR_DOCS.length * ROW_H}px` }}>
          ${RR_DOCS.map((d) => {
            const r = rankOf[d.id];
            const ctx = r < topN;
            const scoring = current?.id === d.id;
            return html`<div key=${d.id} style=${{
              position: 'absolute', left: 0, right: 0, top: 0, height: `${ROW_H - 8}px`,
              transform: `translateY(${r * ROW_H}px)`, transition: reduced ? 'none' : 'transform .7s var(--ease), border-color .3s, background .3s',
              display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: '10px', alignItems: 'center', padding: '6px 10px', borderRadius: '12px',
              border: `1px solid ${scoring ? 'var(--bad)' : ctx ? 'color-mix(in srgb, var(--phase) 60%, var(--border))' : 'var(--border)'}`,
              background: ctx ? 'color-mix(in srgb, var(--phase) 9%, var(--surface))' : 'var(--surface)',
            }}>
              <span style=${{ display: 'grid', placeItems: 'center', width: '26px', height: '26px', borderRadius: '50%', fontWeight: 700, fontSize: '12.5px',
                background: ctx ? 'color-mix(in srgb, var(--phase) 30%, var(--surface))' : 'var(--surface-3)', border: ctx ? '1px solid var(--phase)' : '1px solid transparent', color: ctx ? 'var(--text)' : 'var(--text-2)' }}>${r + 1}</span>
              <span style=${{ minWidth: 0, display: 'grid', gap: '4px' }}>
                <span style=${{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '13.5px', fontWeight: 600 }}>
                  ${d.id} · ${d.title}${d.answer && html` <${Icon} name="star" size=${13} style=${{ color: 'var(--warn)' }} title="Most relevant document (per the guide)" />`}
                </span>
                <span style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '12px' }}>
                  <${MiniBar} value=${d.sim} color="var(--accent-2)" label="Cosine similarity (bi-encoder)" />
                  <${MiniBar} value=${scoredSet.has(d.id) ? d.ce : null} color="#f472b6" label="Cross-encoder relevance score" />
                </span>
              </span>
            </div>`;
          })}
        </div>
        <p class="v-note"><${Icon} name="star" size=${12} style=${{ color: 'var(--warn)' }} /> C directly answers the question. Cosine scores are the guide’s; cross-encoder scores are illustrative.</p>
      </div>
      <div class="v-stack">
        <div class="v-row">
          <${Button} icon="arrow-down-up" variant="primary" onClick=${run} disabled=${phase !== 'bi'}>Rerank with cross-encoder</${Button}>
          <${Button} icon="rotate-ccw" variant="ghost" onClick=${reset} disabled=${phase === 'bi'}>Vector order</${Button}>
        </div>
        <${Slider} label="Chunks passed to the LLM (top-N)" min=${1} max=${5} value=${topN} onChange=${setTopN} hint="in practice: 20–100 candidates in, best 5–10 out" />
        <div class="stat-row" style=${{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <${Stat} label="Rank of C" value=${cRank} tone=${cRank === 1 ? 'ok' : 'warn'} />
          <${Stat} label="Reciprocal rank" value=${f2(1 / cRank)} hint="1 / rank of first relevant" />
          <${Stat} label="Pairs scored" value=${`${phase === 'cross' ? RR_DOCS.length : scored}/${RR_DOCS.length}`} hint="one inference each" tone="pink" />
          <${Stat} label="C in LLM context?" value=${inCtx ? 'Yes' : 'No'} tone=${inCtx ? 'ok' : 'bad'} />
        </div>
        <p class="v-small" aria-live="polite" style=${{ margin: 0, color: 'var(--text-2)', minHeight: '3em' }}>${caption}</p>
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <${EncoderCard} on=${phase === 'bi'} icon="zap" title="Bi-encoder · fast initial retrieval" flow=${[['Query', 'encoder', 'vector Q'], ['Document', 'encoder', 'vector D (pre-computed)']]}>
        Compare with <span class="v-mono">cos(Q, D) = Q·D / (|Q||D|)</span>. Document vectors are computed once at ingestion, so millions can be searched quickly — but “similar wording” is not the same as “answers the question”.
      <//>
      <${EncoderCard} on=${phase !== 'bi'} icon="scan-eye" title="Cross-encoder · accurate reranking" flow=${[['Query + Document', 'one model reads both', 'relevance score']]}>
        The model sees the query and the chunk together, so it can judge whether the chunk actually answers the question. The cost: every query–document pair needs its own inference, so only the top candidates are reranked.
      <//>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. citations */

const SOURCES = {
  1: { text: 'Employees receive 18 days of annual leave.', doc: 'HR_Policy_2026.pdf', page: 12, chunk: 'chunk_45', docId: 'HR001' },
  2: { text: 'Annual leave requests must be approved by managers.', doc: 'Employee_Handbook.pdf', page: 8, chunk: 'chunk_12', docId: 'HB004' },
};
const CLAIMS = {
  days: { text: 'Employees receive 18 days of annual leave', support: 1 },
  approval: { text: 'All leave requests must be approved by their managers', support: 2 },
  carry: { text: 'Unused days can be carried forward', support: null },
};
const CIT_CASES = [
  { value: 'correct', label: 'Correct', claims: [['days', 1], ['approval', 2]], note: 'Each claim cites the source that supports it, and every ID resolves to a stored chunk with document and page.' },
  { value: 'swapped', label: 'Swapped IDs', claims: [['days', 2], ['approval', 1]], note: 'Still faithful — both claims are in the retrieved text — but each ID points at the wrong source. Faithfulness alone would not catch this.' },
  { value: 'fabricated', label: 'Invented [3]', claims: [['days', 1], ['approval', 3]], note: 'The model cites a Source [3] that was never in the prompt. The resolver has nothing to map it to — never display invented documents, URLs or pages.' },
  { value: 'uncited', label: 'Uncited claim', claims: [['days', 1], ['approval', 2], ['carry', null]], note: 'An extra claim has no citation and is not in any retrieved source, so it fails completeness and faithfulness.' },
];
const CIT_PROMPT = `Use only the provided sources to answer.

Source [1]:
${SOURCES[1].text}

Source [2]:
${SOURCES[2].text}

Provide citations using the source IDs.`;

function CitationsScene() {
  const [caseId, setCaseId] = useState('correct');
  const [sel, setSel] = useState(0);
  const c = CIT_CASES.find((x) => x.value === caseId);
  const claims = c.claims.map(([key, cite]) => ({ key, cite, ...CLAIMS[key] }));
  const pick = claims[Math.min(sel, claims.length - 1)];
  const supported = claims.filter((x) => x.support != null).length;
  const cited = claims.filter((x) => x.cite != null);
  const resolvable = cited.filter((x) => SOURCES[x.cite]);
  const correct = cited.filter((x) => x.cite === x.support);
  const checks = [
    { label: 'Faithfulness', desc: 'claims found in the retrieved sources', n: supported, d: claims.length },
    { label: 'Citation accuracy', desc: 'cited source supports its claim', n: correct.length, d: cited.length },
    { label: 'No fabricated IDs', desc: 'every [n] resolves to a real chunk', n: resolvable.length, d: cited.length },
    { label: 'Completeness', desc: 'every factual claim is cited', n: cited.length, d: claims.length },
  ];
  const src = pick.cite != null ? SOURCES[pick.cite] : null;

  return html`<div class="v-stack">
    <${ChipFlow} items=${['1 · store chunk metadata', '2 · retrieve text + metadata', '3 · prompt with source IDs', '4 · answer cites [n]', '5 · resolve [n] → document']} />
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Answer variant" value=${caseId} onChange=${(v) => { setCaseId(v); setSel(0); }} options=${CIT_CASES.map((x) => ({ value: x.value, label: x.label }))} />
    </div>
    <div class="v-split">
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('file-text', 'Prompt sent to the LLM (step 3)')}
          <pre class="v-code" style=${{ maxHeight: 'none' }}>${CIT_PROMPT}</pre>
        </div>
        <div class="v-panel">
          ${panelTitle('message-square', 'Generated answer (step 4) — click a claim')}
          <p style=${{ margin: 0, lineHeight: 2, fontSize: '15px' }}>
            ${claims.map((cl, i) => {
              const bad = cl.cite == null || !SOURCES[cl.cite] || cl.cite !== cl.support;
              return html`<button key=${`${caseId}-${i}`} type="button" onClick=${() => setSel(i)} aria-pressed=${pick === cl}
                style=${{ font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', padding: '2px 6px', margin: '0 2px', borderRadius: '8px',
                  border: `1px solid ${pick === cl ? 'var(--phase)' : 'transparent'}`, borderBottom: `2px solid ${bad ? 'var(--bad)' : 'color-mix(in srgb, var(--ok) 70%, transparent)'}`,
                  background: pick === cl ? 'color-mix(in srgb, var(--phase) 12%, transparent)' : 'transparent' }}>
                ${cl.text}${cl.cite != null ? html` <span class="v-mono" style=${{ fontWeight: 700, color: ink(SOURCES[cl.cite] ? 'var(--accent-2)' : 'var(--bad)') }}>[${cl.cite}]</span>` : html` <span class="v-small v-muted">(no citation)</span>`}.
              </button>`;
            })}
          </p>
          <p class="v-note">${c.note}</p>
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel" aria-live="polite">
          ${panelTitle('link', 'Resolve the citation (step 5)')}
          <p style=${{ margin: '0 0 8px', fontSize: '14px' }}>“${pick.text}” → ${pick.cite != null ? html`<span class="v-mono">[${pick.cite}]</span>` : html`<em>no citation</em>`}</p>
          ${src
            ? html`<pre class="v-code" style=${{ maxHeight: 'none', marginBottom: '8px' }}>{
  "document_id": "${src.docId}",
  "document_name": "${src.doc}",
  "page_number": ${src.page},
  "chunk_id": "${src.chunk}"
}</pre>
              <p class="v-small" style=${{ margin: '0 0 6px', color: 'var(--text-2)' }}>Source text: “${src.text}”</p>
              ${pick.cite === pick.support
                ? html`<${Status} ok>supports the claim<//>`
                : html`<${Status}>does not support this claim — it belongs to [${pick.support}]<//>`}`
            : pick.cite != null
              ? html`<${Callout} icon="alert-triangle" tone="bad" title="Unresolvable ID.">No Source [${pick.cite}] was in the prompt, so there is no document, page or chunk to show. Treat it as a fabricated citation.<//>`
              : html`<${Callout} icon="alert-circle" tone="warn" title="Nothing to resolve.">${pick.support ? 'The claim is supported, but the reader cannot verify it.' : 'The claim is not in any retrieved source — likely from the model’s own memory.'}<//>`}
        </div>
        <div class="v-panel">
          ${panelTitle('list-checks', 'Answer checks')}
          <div class="v-stack" style=${{ gap: '8px' }}>
            ${checks.map((ck) => html`<div key=${ck.label} style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '8px', alignItems: 'center' }}>
              <span style=${{ fontSize: '13.5px' }}><strong>${ck.label}</strong><br /><span class="v-muted v-small">${ck.desc}</span></span>
              <${Status} ok=${ck.n === ck.d}>${ck.n}/${ck.d}<//>
            </div>`)}
          </div>
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Citation correctness ≠ faithfulness.">
      Faithfulness asks “is every claim backed by the retrieved context?”; citation correctness asks “does the source each claim points to actually say it?”. Keep document ID, chunk ID and page through the whole pipeline so step 5 is a lookup, not a guess.
    <//>
  </div>`;
}

/* ------------------------------------------------ 4. GraphRAG */

const G_QUESTION = 'How is Alex indirectly connected to AWS Security Hub?';
const G_DOCS = [
  { id: 'd1', name: 'Document 1', text: 'Alex works at Northwind Labs.', sim: 0.72, edge: 'alex>northwind', triple: ['Alex', 'WORKS_AT', 'Northwind Labs'], nodes: ['alex', 'northwind'] },
  { id: 'd2', name: 'Document 2', text: 'Northwind Labs develops ServiceNow applications.', sim: 0.41, edge: 'northwind>snow', triple: ['Northwind Labs', 'DEVELOPS', 'ServiceNow applications'], nodes: ['northwind', 'snow'] },
  { id: 'd3', name: 'Document 3', text: 'ServiceNow applications integrate with AWS Security Hub.', sim: 0.68, edge: 'snow>aws', triple: ['ServiceNow applications', 'INTEGRATES_WITH', 'AWS Security Hub'], nodes: ['snow', 'aws'] },
];
const G_BY_SIM = [...G_DOCS].sort((a, b) => b.sim - a.sim);
const G_NODES = [
  { id: 'alex', x: 112, y: 62, w: 150, label: 'Alex', sub: 'Person', icon: 'user', tone: PALETTE[0] },
  { id: 'northwind', x: 362, y: 204, w: 172, label: 'Northwind Labs', sub: 'Organization', icon: 'building-2', tone: PALETTE[0] },
  { id: 'snow', x: 628, y: 62, w: 238, label: 'ServiceNow applications', sub: 'Product', icon: 'boxes', tone: PALETTE[1] },
  { id: 'aws', x: 872, y: 204, w: 204, label: 'AWS Security Hub', sub: 'Security service', icon: 'shield', tone: PALETTE[2] },
];
const G_COMMUNITIES = [
  { label: 'Community A · employees & organizations', color: PALETTE[0] },
  { label: 'B · products & technologies', color: PALETTE[1] },
  { label: 'C · security integrations', color: PALETTE[2] },
];
const G_HOPS = [
  { nodes: ['alex', 'aws'], edges: [], text: 'Match the entities named in the question: Alex and AWS Security Hub.' },
  { nodes: ['alex', 'northwind', 'aws'], edges: ['alex>northwind'], text: 'Hop 1 — Alex WORKS_AT Northwind Labs.' },
  { nodes: ['alex', 'northwind', 'snow', 'aws'], edges: ['alex>northwind', 'northwind>snow'], text: 'Hop 2 — Northwind Labs DEVELOPS ServiceNow applications.' },
  { nodes: ['alex', 'northwind', 'snow', 'aws'], edges: ['alex>northwind', 'northwind>snow', 'snow>aws'], text: 'Hop 3 — ServiceNow applications INTEGRATES_WITH AWS Security Hub. Path complete.' },
];
const G_SEARCH = [
  { q: 'Who works on AWS Security Hub?', type: 'Local Search', purpose: 'Investigate specific entities and their relationships.', uses: 'entities + relationships' },
  { q: 'What are the major technologies used across our organization?', type: 'Global Search', purpose: 'Understand themes and patterns across the entire dataset.', uses: 'community summaries' },
  { q: 'How does a particular employee’s work connect to broader technology initiatives?', type: 'DRIFT Search', purpose: 'Combine local exploration with community-level information.', uses: 'entities + community reports' },
  { q: 'What does the AWS Inspector integration do?', type: 'Basic Search', purpose: 'Traditional vector-based retrieval may be sufficient.', uses: 'text chunks' },
];

function GraphRagScene() {
  const [mode, setMode] = useState('vector');
  const [k, setK] = useState(2);
  const [q, setQ] = useState(0);
  const hops = useStepper(G_HOPS.length, { interval: 1700, loop: false });
  const retrieved = G_BY_SIM.slice(0, k);
  const retIds = new Set(retrieved.map((d) => d.id));
  const hop = G_HOPS[hops.step];
  const linked = mode === 'vector' ? retrieved.length : hops.step;
  const edges = G_DOCS.map((d) => ({
    from: d.edge.split('>')[0], to: d.edge.split('>')[1], label: d.triple[1],
    dashed: mode === 'vector' ? !retIds.has(d.id) : !hop.edges.includes(d.edge),
  }));
  const active = mode === 'vector' ? [...new Set(retrieved.flatMap((d) => d.nodes))] : hop.nodes;
  const activeEdges = mode === 'vector' ? retrieved.map((d) => d.edge) : hop.edges;

  let answer;
  if (mode === 'graph') answer = hops.step === 3 ? 'Alex works at Northwind Labs, which develops ServiceNow applications that integrate with AWS Security Hub.' : hop.text;
  else if (k === 3) answer = 'All three chunks reached the LLM, so it can connect them — provided it chains the facts in the right order.';
  else if (k === 2) answer = 'The LLM sees “Alex works at Northwind Labs” and “ServiceNow applications integrate with AWS Security Hub”, but the bridge — Northwind Labs develops ServiceNow applications — ranked last. The chain is broken, so the answer is incomplete or guessed.';
  else answer = 'Only “Alex works at Northwind Labs” was retrieved. Nothing links Northwind Labs to AWS Security Hub.';
  const s = G_SEARCH[q];

  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14.5px' }}><span class="v-muted v-small">Multi-hop question (from the guide)</span><br />“${G_QUESTION}”</div>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Retrieval approach" value=${mode} onChange=${(v) => { setMode(v); hops.reset(); }}
        options=${[{ value: 'vector', label: 'Traditional RAG · top-k chunks', icon: 'binary' }, { value: 'graph', label: 'GraphRAG · traverse the graph', icon: 'network' }]} />
      ${mode === 'vector'
        ? html`<div style=${{ minWidth: '220px', flex: '1 1 220px', maxWidth: '340px' }}><${Slider} label="Chunks retrieved (top-k)" min=${1} max=${3} value=${k} onChange=${setK} /></div>`
        : html`<${PlayControls} stepper=${hops} labels=${['Match entities', 'Hop 1', 'Hop 2', 'Hop 3']} />`}
    </div>
    <${Diagram} nodes=${G_NODES} edges=${edges} width=${1000} height=${268} minWidth=${640} active=${active} activeEdges=${activeEdges} label="Knowledge graph built from the three documents" />
    <${Legend} items=${G_COMMUNITIES} />
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle(mode === 'vector' ? 'binary' : 'git-branch', mode === 'vector' ? 'Chunks ranked by similarity to the question' : 'Indexing: entity & relationship extraction')}
        <div class="v-stack" style=${{ gap: '8px' }}>
          ${(mode === 'vector' ? G_BY_SIM : G_DOCS).map((d, i) => {
            const on = mode === 'vector' ? retIds.has(d.id) : hop.edges.includes(d.edge);
            return html`<div key=${d.id} style=${{ padding: '8px 10px', borderRadius: '10px', border: `1px ${on ? 'solid' : 'dashed'} ${on ? 'color-mix(in srgb, var(--phase) 55%, var(--border))' : 'var(--border-strong)'}`, background: on ? 'color-mix(in srgb, var(--phase) 8%, var(--surface))' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)' }}>
              <div class="v-row" style=${{ justifyContent: 'space-between', gap: '6px' }}>
                <span class="v-small"><strong>${mode === 'vector' ? `#${i + 1} · ` : ''}${d.name}</strong>${d.id === 'd2' && html` <span class="v-muted">(the bridge)</span>`}</span>
                ${mode === 'vector'
                  ? html`<${Status} ok=${on}>${on ? 'retrieved' : 'not retrieved'}<//>`
                  : html`<${Status} ok=${on} warn=${!on}>${on ? 'traversed' : 'in graph'}<//>`}
              </div>
              <div style=${{ fontSize: '13.5px', margin: '4px 0' }}>“${d.text}”</div>
              ${mode === 'vector'
                ? html`<${MiniBar} value=${d.sim} color="var(--accent-2)" label="Similarity to the question (illustrative)" />`
                : html`<div class="v-mono" style=${{ fontSize: '12px', color: 'var(--text-2)', overflowWrap: 'anywhere' }}>${d.triple[0]} —${d.triple[1]}→ ${d.triple[2]}</div>`}
            </div>`;
          })}
        </div>
        <p class="v-note">${mode === 'vector' ? 'Similarity scores are illustrative: the bridge chunk shares no words with the question, so it ranks last.' : 'An LLM extracts entities (Alex → Person, Northwind Labs → Organization) and relationships at indexing time; the Leiden algorithm then groups them into communities with summaries.'}</p>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Relationships reaching the LLM" value=${`${linked}/3`} tone=${linked === 3 ? 'ok' : 'warn'} />
          <${Stat} label="Context recall for this question" value=${f2(linked / 3)} hint="facts needed: 3 hops" tone=${linked === 3 ? 'ok' : 'bad'} />
        <//>
        <div aria-live="polite">
          <${Callout} icon=${linked === 3 ? 'check-circle' : 'alert-triangle'} tone=${linked === 3 ? 'ok' : 'warn'} title=${mode === 'graph' ? 'GraphRAG:' : `Top-${k}:`}>${answer}<//>
        </div>
        <${ChipFlow} items=${mode === 'vector' ? ['documents', 'chunks', 'embeddings', 'top-k by similarity'] : ['TextUnits', 'entities + relationships', 'graph', 'communities + summaries']} />
      </div>
    </div>
    <div class="v-panel">
      ${panelTitle('compass', 'Which GraphRAG search fits the question?')}
      <div class="v-split" style=${{ alignItems: 'stretch' }}>
        <div class="v-stack" style=${{ gap: '6px' }} role="radiogroup" aria-label="Example questions">
          ${G_SEARCH.map((x, i) => html`<button key=${x.type} type="button" role="radio" aria-checked=${i === q} onClick=${() => setQ(i)} class=${cx('v-chip', i === q && 'is-on')}
            style=${{ '--tone': 'var(--phase)', cursor: 'pointer', textAlign: 'left', justifyContent: 'flex-start', font: 'inherit', fontSize: '13.5px', color: 'inherit' }}>“${x.q}”</button>`)}
        </div>
        <div class="v-panel" style=${{ background: 'var(--surface)' }} aria-live="polite">
          <${Badge} tone="info">${s.type}<//>
          <p style=${{ margin: '8px 0 4px' }}>${s.purpose}</p>
          <p class="v-small v-muted" style=${{ margin: 0 }}>Draws on: ${s.uses}. GraphRAG adds indexing cost, graph storage and query-time overhead — use it for relationship-heavy, multi-hop or whole-collection questions, alongside vector and keyword retrieval.</p>
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 5. agentic RAG */

const AG_QUESTION = 'Compare AWS Inspector and Tenable vulnerability findings and identify which vulnerabilities exist in both systems.';
const AG_TOOLS = [
  { id: 'vector', label: 'Vector DB', icon: 'database' },
  { id: 'web', label: 'Web search', icon: 'globe' },
  { id: 'graph', label: 'Knowledge graph', icon: 'network' },
  { id: 'python', label: 'Python / APIs', icon: 'code' },
];
const AG_PLAN = ['Retrieve AWS Inspector details', 'Retrieve Tenable details', 'Extract CVE identifiers', 'Compare the results', 'Generate a summary'];
const INSPECTOR = ['CVE-A', 'CVE-B', 'CVE-C'];
const TENABLE = ['CVE-B', 'CVE-C', 'CVE-D'];
const BOTH = INSPECTOR.filter((c) => TENABLE.includes(c));
const AGENTIC_SCRIPT = [
  { kind: 'plan', title: 'Plan the task', body: 'A comparison of two systems → five sub-tasks (see the plan).', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “AWS Inspector vulnerability findings”', body: 'Inspector findings list CVE-A, CVE-B, CVE-C.', ev: 'inspector', done: 1 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Tenable information is missing → search again.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 2, title: 'Search “Tenable vulnerability findings”', body: 'Only a Tenable product overview — no vulnerability identifiers.' },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'No CVE identifiers for Tenable → rewrite the query.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 3, title: 'Search “Tenable scan results CVE IDs”', body: 'Tenable findings list CVE-B, CVE-C, CVE-D.', ev: 'tenable', done: 2 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Both sources list CVE identifiers → continue.', llm: 1, done: 3, ok: true },
  { kind: 'tool', tool: 'python', title: 'Compare identifiers (Python tool)', body: 'set(inspector) & set(tenable) → {CVE-B, CVE-C}', ev: 'both', done: 4 },
  { kind: 'answer', title: 'Answer with evidence and citations', body: 'CVE-B and CVE-C appear in both AWS Inspector [1] and Tenable [2] findings.', llm: 1, done: 5, complete: true },
];
const TRADITIONAL_SCRIPT = [
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “AWS Inspector”', body: 'Inspector findings list CVE-A, CVE-B, CVE-C.', ev: 'inspector' },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “Tenable”', body: 'Only a Tenable product overview — no vulnerability identifiers.' },
  { kind: 'answer', title: 'Generate once from whatever was retrieved', body: 'Lists the Inspector CVEs but cannot say which also appear in Tenable — nothing checked whether the evidence was sufficient.', llm: 1, complete: false },
];
const STEP_ICON = { plan: 'list-checks', search: 'search', check: 'scan-eye', tool: 'code', answer: 'message-circle', stop: 'ban' };

function agenticRun(limit) {
  const out = [];
  for (const s of AGENTIC_SCRIPT) {
    if (s.iter && s.iter > limit) {
      out.push({ kind: 'stop', title: 'Guardrail: iteration limit reached', body: `Stopped after ${limit} retrieval ${limit === 1 ? 'round' : 'rounds'} — return a partial answer that says the Tenable evidence is missing, or ask the user.`, complete: false });
      break;
    }
    out.push(s);
  }
  return out;
}

function CveChips({ ids, tone: t }) {
  return html`<span class="v-row" style=${{ gap: '4px', display: 'inline-flex' }}>${ids.map((c) => html`<span key=${c} class="v-token" style=${{ '--tone': t, fontSize: '12px' }}>${c}</span>`)}</span>`;
}

function AgenticScene() {
  const [mode, setMode] = useState('agentic');
  const [limit, setLimit] = useState(4);
  const steps = useMemo(() => (mode === 'agentic' ? agenticRun(limit) : TRADITIONAL_SCRIPT), [mode, limit]);
  const stepper = useStepper(steps.length, { interval: 1500, loop: false });
  const idx = Math.min(stepper.step, steps.length - 1);
  const seen = steps.slice(0, idx + 1);
  const cur = steps[idx];
  const ev = new Set(seen.map((s) => s.ev).filter(Boolean));
  const done = Math.max(0, ...seen.map((s) => s.done || 0));
  const llmCalls = sum(seen.map((s) => s.llm || 0));
  const toolCalls = seen.filter((s) => s.tool).length;
  const rounds = Math.max(0, ...seen.map((s) => s.iter || 0));
  const finished = idx === steps.length - 1;
  const change = (fn) => (v) => { fn(v); stepper.reset(); };

  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14.5px' }}><span class="v-muted v-small">Request (from the guide)</span><br />“${AG_QUESTION}”</div>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Pipeline" value=${mode} onChange=${change(setMode)} options=${[{ value: 'traditional', label: 'Traditional RAG', icon: 'arrow-right' }, { value: 'agentic', label: 'Agentic RAG', icon: 'repeat' }]} />
      ${mode === 'agentic' && html`<div style=${{ minWidth: '220px', flex: '1 1 220px', maxWidth: '340px' }}>
        <${Slider} label="Max retrieval rounds (guardrail)" min=${1} max=${5} value=${limit} onChange=${change(setLimit)} hint="this task needs 3" />
      </div>`}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list-tree" size=${14} /> ${mode === 'agentic' ? 'Agent trajectory' : 'Fixed pipeline'}</p>
          <${PlayControls} stepper=${stepper} labels=${steps.map((s) => s.title)} />
        </div>
        <ol style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' }}>
          ${steps.map((s, i) => {
            const vis = i <= idx;
            const t = s.kind === 'stop' ? 'var(--bad)' : s.kind === 'check' ? (s.ok ? 'var(--ok)' : 'var(--warn)') : s.kind === 'answer' ? (s.complete ? 'var(--ok)' : 'var(--warn)') : 'var(--phase)';
            return html`<li key=${`${mode}-${limit}-${i}`} style=${{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: '10px', alignItems: 'start', padding: '7px 10px', borderRadius: '10px',
              border: `1px ${vis ? 'solid' : 'dashed'} ${i === idx ? t : 'var(--border)'}`, background: i === idx ? `color-mix(in srgb, ${t} 10%, var(--surface))` : vis ? 'var(--surface)' : 'transparent', transition: 'background .3s' }}>
              <span style=${{ display: 'grid', placeItems: 'center', width: '28px', height: '28px', borderRadius: '8px', color: t, background: `color-mix(in srgb, ${t} 15%, transparent)`, opacity: vis ? 1 : 0.4 }}><${Icon} name=${STEP_ICON[s.kind]} size=${15} /></span>
              <span style=${{ minWidth: 0 }}>
                <span style=${{ fontWeight: 600, fontSize: '13.5px', color: vis ? 'var(--text)' : 'var(--muted)' }}>${s.title}</span>
                ${vis ? html`<span class="v-small" style=${{ display: 'block', color: 'var(--text-2)' }}>${s.body}</span>` : html`<span class="v-small v-muted" style=${{ display: 'block' }}>…</span>`}
              </span>
            </li>`;
          })}
        </ol>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('wrench', 'Tools the agent can choose')}
          <div class="v-row" style=${{ gap: '6px' }}>
            ${AG_TOOLS.map((t) => {
              const off = mode === 'traditional' && t.id !== 'vector';
              return html`<span key=${t.id} class=${cx('v-chip', cur.tool === t.id && 'is-on')} title=${off ? 'Not used by the fixed pipeline' : undefined}
                style=${{ '--tone': 'var(--phase)', fontSize: '12.5px', ...(off ? { color: 'var(--muted)', borderStyle: 'dashed', background: 'transparent' } : {}) }}>
              <${Icon} name=${t.icon} size=${13} />${t.label}</span>`;
            })}
          </div>
        </div>
        <div class="v-panel">
          ${panelTitle('list-checks', mode === 'agentic' ? 'Plan' : 'Plan (none — fixed steps)')}
          <ol style=${{ margin: 0, paddingLeft: '20px', fontSize: '13.5px' }}>
            ${AG_PLAN.map((p, i) => html`<li key=${p} style=${{ color: mode === 'agentic' && i < done ? 'var(--text)' : 'var(--muted)' }}>${p}${mode === 'agentic' && i < done && html` <${Icon} name="check" size=${13} style=${{ color: 'var(--ok)' }} />`}</li>`)}
          </ol>
        </div>
        <div class="v-panel">
          ${panelTitle('archive', 'Evidence gathered')}
          <div class="v-stack" style=${{ gap: '6px', fontSize: '13px' }}>
            <div>AWS Inspector: ${ev.has('inspector') ? html`<${CveChips} ids=${INSPECTOR} tone=${PALETTE[1]} />` : html`<span class="v-muted">—</span>`}</div>
            <div>Tenable: ${ev.has('tenable') ? html`<${CveChips} ids=${TENABLE} tone=${PALETTE[2]} />` : html`<span class="v-muted">${seen.some((s) => s.title.includes('Tenable')) ? 'overview only, no CVE IDs' : '—'}</span>`}</div>
            <div>In both: ${ev.has('both') ? html`<${CveChips} ids=${BOTH} tone=${PALETTE[3]} />` : html`<span class="v-muted">—</span>`}</div>
          </div>
          <p class="v-note">CVE IDs are illustrative placeholders.</p>
        </div>
        <${StatRow}>
          <${Stat} label="LLM calls" value=${llmCalls} />
          <${Stat} label="Tool calls" value=${toolCalls} />
          <${Stat} label="Retrieval rounds" value=${mode === 'agentic' ? `${rounds}/${limit}` : rounds} tone=${mode === 'agentic' && rounds >= limit && !cur.complete ? 'warn' : undefined} />
        <//>
      </div>
    </div>
    <div aria-live="polite">
      ${finished
        ? html`<${Callout} icon=${cur.complete ? 'check-circle' : 'alert-triangle'} tone=${cur.complete ? 'ok' : 'warn'} title=${cur.complete ? 'Complete, cited answer.' : 'Incomplete answer.'}>
            ${cur.complete
              ? 'The agent planned, noticed missing evidence twice, searched again, used Python to compare, and only then answered — more calls and latency, but a verifiable result.'
              : mode === 'traditional'
                ? 'The fixed pipeline never checked whether the Tenable results contained identifiers, so it could not complete the comparison.'
                : 'Limits on iterations, tool calls and time keep agents predictable and affordable — when a limit is hit, say what is missing instead of guessing.'}
          <//>`
        : html`<p class="v-small v-muted" style=${{ margin: 0 }}>Press play or step through to run the ${mode === 'agentic' ? 'agent' : 'pipeline'}. Production agents also need tool permissions, timeouts, tracing and human approval for sensitive actions.</p>`}
    </div>
  </div>`;
}

/* ------------------------------------------------ 6. retrieval metrics lab */

const GRADE_LABELS = ['not relevant', 'partially relevant', 'relevant', 'highly relevant'];
const LAB_PRESETS = [
  { value: 'cp', label: 'Context precision', query: 'What is the password reset procedure?', missing: 0,
    items: [['Password reset instructions', 2], ['Laptop security guidelines', 0], ['Identity portal instructions', 2], ['Employee onboarding', 0], ['Account recovery procedure', 2]] },
  { value: 'recall', label: 'Recall@K', query: 'How does AWS Inspector identify vulnerable container images?', missing: 2,
    items: 'ABCDEFGHIJ'.split('').map((l, i) => [`Document ${l}`, [0, 2, 4].includes(i) ? 2 : 0]) },
  { value: 'mrr', label: 'MRR', query: 'What is the process for creating a new AWS Inspector integration?', missing: 0,
    items: [['General AWS documentation', 0], ['AWS Security Hub configuration', 0], ['AWS Inspector integration guide', 2], ['AWS credentials documentation', 2], ['Integration troubleshooting', 2]] },
  { value: 'ndcg', label: 'nDCG', query: 'Explain AWS Inspector container vulnerability scanning.', missing: 0,
    items: [['A · explains container vulnerability scanning', 3], ['B · explains AWS Inspector generally', 2], ['C · mentions container images briefly', 1], ['D · unrelated AWS services', 0], ['E · AWS vulnerability management', 2]] },
];
const loadItems = (p) => p.items.map(([title, grade], i) => ({ id: `${p.value}-${i}`, title, grade }));
const disc = (i) => Math.log2(i + 2);

function rankMetrics(grades, k, missing) {
  const top = grades.slice(0, k);
  const rel = top.map((g) => (g > 0 ? 1 : 0));
  const hits = sum(rel);
  const totalRel = grades.filter((g) => g > 0).length + missing;
  let run = 0;
  const pAt = rel.map((r, i) => {
    run += r;
    return run / (i + 1);
  });
  const cpTerms = pAt.filter((_, i) => rel[i]);
  const first = rel.indexOf(1);
  const dcg = sum(top.map((g, i) => (2 ** g - 1) / disc(i)));
  const ideal = [...grades].sort((a, b) => b - a).slice(0, k);
  const idcg = sum(ideal.map((g, i) => (2 ** g - 1) / disc(i)));
  return {
    top, hits, totalRel, cpTerms, ideal, dcg, idcg,
    precision: hits / k,
    recall: totalRel ? hits / totalRel : 0,
    cp: hits ? sum(cpTerms) / hits : 0,
    firstRank: first + 1,
    rr: first >= 0 ? 1 / (first + 1) : 0,
    ndcg: idcg ? dcg / idcg : 0,
  };
}

function NumStepper({ label, value, min, max, onChange, format = (v) => v }) {
  return html`<div style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto auto', gap: '6px', alignItems: 'center' }}>
    <span class="v-small">${label}</span>
    <button type="button" class="vbtn vbtn--icon" style=${{ width: '30px', height: '30px' }} aria-label=${`Decrease: ${label}`} disabled=${value <= min} onClick=${() => onChange(value - 1)}><${Icon} name="chevron-left" size=${14} /></button>
    <output class="v-mono" style=${{ minWidth: '3.2em', textAlign: 'center' }}>${format(value)}</output>
    <button type="button" class="vbtn vbtn--icon" style=${{ width: '30px', height: '30px' }} aria-label=${`Increase: ${label}`} disabled=${value >= max} onClick=${() => onChange(value + 1)}><${Icon} name="chevron-right" size=${14} /></button>
  </div>`;
}

const CR_FACTS = ['Employees receive 18 annual leave days', 'Employees can carry forward up to 5 unused days', 'Manager approval is mandatory'];
const CR_CHUNKS = [
  { id: 'c1', text: 'Employees receive 18 annual leave days.', facts: [0] },
  { id: 'c2', text: 'Employees can carry forward up to 5 unused days.', facts: [1] },
  { id: 'c3', text: 'Manager approval is mandatory for annual leave.', facts: [2] },
  { id: 'c4', text: 'Leave policy page covering all three rules.', facts: [0, 1, 2] },
];

function MetricsLabScene() {
  const [preset, setPreset] = useState('cp');
  const p = LAB_PRESETS.find((x) => x.value === preset);
  const [items, setItems] = useState(() => loadItems(p));
  const [k, setK] = useState(p.items.length);
  const [missing, setMissing] = useState(p.missing);
  const [q2, setQ2] = useState(2);
  const [q3, setQ3] = useState(4);
  const [crOn, setCrOn] = useState({ c1: true, c2: true, c3: false, c4: false });

  const load = (v) => {
    const np = LAB_PRESETS.find((x) => x.value === v);
    setPreset(v);
    setItems(loadItems(np));
    setK(np.items.length);
    setMissing(np.missing);
  };
  const setGrade = (i, g) => setItems(items.map((it, j) => (j === i ? { ...it, grade: g } : it)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  };
  const kk = Math.min(k, items.length);
  const grades = items.map((it) => it.grade);
  const m = useMemo(() => rankMetrics(grades, kk, missing), [grades.join(','), kk, missing]);
  const curve = useMemo(() => items.map((_, i) => rankMetrics(grades, i + 1, missing)), [grades.join(','), missing]);
  const rrs = [m.rr, 1 / q2, 1 / q3];
  const mrr = sum(rrs) / 3;
  const covered = new Set(CR_CHUNKS.filter((c) => crOn[c.id]).flatMap((c) => c.facts));
  const cr = covered.size / CR_FACTS.length;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Guide example" size="sm" value=${preset} onChange=${load} options=${LAB_PRESETS.map((x) => ({ value: x.value, label: x.label }))} />
      <span class="v-small v-muted">Query: “${p.query}”</span>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('list', 'Ranked results — set each relevance grade')}
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${items.map((it, i) => html`<div key=${it.id}>
            ${i === kk && html`<div class="v-small" style=${{ display: 'flex', alignItems: 'center', gap: '8px', color: ink('var(--phase)', 50), fontWeight: 700, margin: '2px 0 6px' }}>
              <span style=${{ flex: 1, borderTop: '2px dashed var(--phase)' }}></span>cut-off K = ${kk}<span style=${{ flex: 1, borderTop: '2px dashed var(--phase)' }}></span></div>`}
            <div style=${{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px', padding: '6px 8px', borderRadius: '10px',
              border: i < kk ? '1px solid var(--border)' : '1px dashed var(--border-strong)', color: i < kk ? 'var(--text)' : 'var(--muted)',
              background: i >= kk ? 'transparent' : it.grade > 0 ? `color-mix(in srgb, var(--ok) ${6 + it.grade * 5}%, var(--surface))` : 'var(--surface)' }}>
              <span class="v-mono" style=${{ width: '22px', textAlign: 'right', color: 'var(--muted)' }}>${i + 1}</span>
              <span style=${{ flex: '1 1 150px', minWidth: 0, fontSize: '13.5px' }}>${it.title}</span>
              <span style=${{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <${Segmented} size="sm" label=${`Relevance grade for ${it.title}`} value=${it.grade} onChange=${(g) => setGrade(i, g)}
                  options=${[0, 1, 2, 3].map((g) => ({ value: g, label: String(g), title: `${g} = ${GRADE_LABELS[g]}` }))} />
                <button type="button" class="vbtn vbtn--icon vbtn--ghost" style=${{ width: '28px', height: '28px' }} aria-label=${`Move ${it.title} up`} disabled=${i === 0} onClick=${() => move(i, -1)}><${Icon} name="arrow-up" size=${14} /></button>
                <button type="button" class="vbtn vbtn--icon vbtn--ghost" style=${{ width: '28px', height: '28px' }} aria-label=${`Move ${it.title} down`} disabled=${i === items.length - 1} onClick=${() => move(i, 1)}><${Icon} name="arrow-down" size=${14} /></button>
              </span>
            </div>
          </div>`)}
        </div>
        <p class="v-note">Grades: 0 not · 1 partially · 2 relevant · 3 highly relevant. Binary metrics count any grade ≥ 1 as relevant; nDCG uses the grade.</p>
        <div class="v-row" style=${{ marginTop: '10px' }}>
          <${Button} size="sm" icon="arrow-down-up" variant="primary" onClick=${() => setItems([...items].sort((a, b) => b.grade - a.grade))}>Ideal order (perfect reranker)</${Button}>
          <${Button} size="sm" icon="repeat" onClick=${() => setItems([...items].reverse())}>Reverse</${Button}>
          <${Button} size="sm" icon="rotate-ccw" variant="ghost" onClick=${() => load(preset)}>Reset example</${Button}>
        </div>
      </div>
      <div class="v-stack">
        <${Slider} label="K (results considered)" min=${1} max=${items.length} value=${kk} onChange=${setK} />
        <${NumStepper} label="Relevant docs that were never retrieved" value=${missing} min=${0} max=${9} onChange=${setMissing} />
        <${StatRow}>
          <${Stat} label=${`Precision@${kk}`} value=${f2(m.precision)} />
          <${Stat} label=${`Recall@${kk}`} value=${f2(m.recall)} tone="info" />
          <${Stat} label=${`Context precision@${kk}`} value=${f3(m.cp)} tone="accent" />
          <${Stat} label="Reciprocal rank" value=${f3(m.rr)} tone="warn" />
          <${Stat} label=${`nDCG@${kk}`} value=${f3(m.ndcg)} tone="ok" />
        <//>
        <div class="v-stack" style=${{ gap: '6px' }}>
          <div class="v-formula" style=${WRAP}>P@${kk} = ${m.hits} / ${kk} = ${f2(m.precision)}</div>
          <div class="v-formula" style=${WRAP}>Recall@${kk} = ${m.hits} / ${m.totalRel} = ${f2(m.recall)}</div>
          <div class="v-formula" style=${WRAP}>CP@${kk} = Σ P@k·rel(k) / ${m.hits} = ${m.hits ? `(${m.cpTerms.map(f2).join(' + ')}) / ${m.hits}` : '0'} = ${f3(m.cp)}</div>
          <div class="v-formula" style=${WRAP}>RR = 1 / ${m.firstRank || '∞'} = ${f3(m.rr)}</div>
          <div class="v-formula" style=${WRAP}>DCG@${kk} = Σ (2^relᵢ − 1) / log₂(i+1) = ${m.top.map((g, i) => f2((2 ** g - 1) / disc(i))).join(' + ')} = ${f2(m.dcg)}</div>
          <div class="v-formula" style=${WRAP}>IDCG@${kk} (ideal order ${m.ideal.join(', ')}) = ${m.ideal.map((g, i) => f2((2 ** g - 1) / disc(i))).join(' + ')} = ${f2(m.idcg)}</div>
          <div class="v-formula" style=${WRAP}>nDCG@${kk} = DCG / IDCG = ${f2(m.dcg)} / ${f2(m.idcg)} = ${f3(m.ndcg)}</div>
        </div>
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 3 }}>
      <div class="v-panel">
        ${panelTitle('chart-line', 'Recall@k vs Precision@k')}
        <div style=${{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '118px', padding: '0 2px' }} role="group" aria-label="Recall and precision at each k — choose K">
          ${curve.map((c, i) => html`<button key=${i} type="button" onClick=${() => setK(i + 1)} aria-label=${`Set K to ${i + 1}: recall ${f2(c.recall)}, precision ${f2(c.precision)}`}
            style=${{ flex: 1, minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '2px', padding: '0 1px', border: 0, cursor: 'pointer', borderRadius: '6px', background: i + 1 === kk ? 'color-mix(in srgb, var(--phase) 16%, transparent)' : 'transparent' }}>
            <span style=${{ width: '42%', height: `${Math.max(2, c.recall * 100)}%`, background: 'var(--accent-2)', borderRadius: '3px 3px 0 0', transition: 'height .3s' }}></span>
            <span style=${{ width: '42%', height: `${Math.max(2, c.precision * 100)}%`, background: 'var(--warn)', borderRadius: '3px 3px 0 0', transition: 'height .3s' }}></span>
          </button>`)}
        </div>
        <div style=${{ display: 'flex', gap: '4px', padding: '0 2px', marginTop: '4px' }}>${curve.map((_, i) => html`<span key=${i} class="v-mono" style=${{ flex: 1, textAlign: 'center', fontSize: '11px', color: 'var(--muted)' }}>${i + 1}</span>`)}</div>
        <div style=${{ marginTop: '8px' }}><${Legend} items=${[{ label: 'Recall@k', color: 'info' }, { label: 'Precision@k', color: 'warn' }]} /></div>
        <p class="v-note">A bigger K can raise recall while adding irrelevant chunks — and LLM cost.</p>
      </div>
      <div class="v-panel">
        ${panelTitle('sigma', 'MRR across three queries')}
        <div class="v-stack" style=${{ gap: '6px' }}>
          <div style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '6px' }}><span class="v-small">Query 1 = this list (first relevant at ${m.firstRank || '—'})</span><span class="v-mono">${f3(rrs[0])}</span></div>
          <${NumStepper} label="Query 2 · first relevant rank" value=${q2} min=${1} max=${10} onChange=${setQ2} />
          <${NumStepper} label="Query 3 · first relevant rank" value=${q3} min=${1} max=${10} onChange=${setQ3} />
        </div>
        <div class="v-formula" style=${{ ...WRAP, marginTop: '8px' }}>MRR = (${rrs.map(f2).join(' + ')}) / 3 = ${f3(mrr)}</div>
        <p class="v-note">Guide: ranks 1, 2, 4 → MRR 0.583. MRR only looks at the first useful hit.</p>
      </div>
      <div class="v-panel">
        ${panelTitle('list-checks', 'Context recall counts facts')}
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${CR_CHUNKS.map((c) => html`<${Toggle} key=${c.id} label=${c.text} checked=${crOn[c.id]} onChange=${(v) => setCrOn({ ...crOn, [c.id]: v })} />`)}
        </div>
        <ul style=${{ margin: '8px 0 0', paddingLeft: 0, listStyle: 'none', fontSize: '13px' }}>
          ${CR_FACTS.map((f, i) => html`<li key=${f} style=${{ color: covered.has(i) ? 'var(--text)' : 'var(--muted)' }}><${Icon} name=${covered.has(i) ? 'check' : 'x'} size=${13} style=${{ color: covered.has(i) ? 'var(--ok)' : 'var(--bad)' }} /> ${f}</li>`)}
        </ul>
        <div class="v-formula" style=${{ ...WRAP, marginTop: '8px' }}>Context recall = ${covered.size} / 3 = ${f3(cr)}</div>
        <p class="v-note">Fact-level, unlike document-level Recall@K: one chunk holding all three rules scores 1.0 alone.</p>
      </div>
    </div>
  </div>`;
}

export default [
  { id: 'pipeline', title: 'Follow a query through a production RAG pipeline', icon: 'route', summary: 'Step through query processing, hybrid retrieval, reranking, context construction, cited generation and evaluation.', guide: ['13. How everything connects', '1. First, understand where'], Component: PipelineScene },
  { id: 'reranking', title: 'Reranking: from similar to relevant', icon: 'arrow-down-up', summary: 'Run a cross-encoder over the guide’s password-reset results and watch the answering chunk climb into the LLM’s context.', guide: ['2. Reranking', '6. Context Precision'], Component: RerankScene },
  { id: 'citations', title: 'Citations: trace every claim to its source', icon: 'quote', summary: 'Click the claims in four answer variants to resolve their source IDs and see which citation checks pass.', guide: ['3. Citations in RAG'], Component: CitationsScene },
  { id: 'graphrag', title: 'GraphRAG: connect facts across documents', icon: 'network', summary: 'Answer the guide’s multi-hop question with top-k chunks, then by traversing the knowledge graph.', guide: ['4. GraphRAG', '7. Context Recall'], Component: GraphRagScene },
  { id: 'agentic', title: 'Agentic RAG: plan, retrieve, check, repeat', icon: 'bot', summary: 'Run the guide’s AWS Inspector vs Tenable comparison through a fixed pipeline and through an agent with an iteration limit.', guide: ['5. Agentic RAG'], Component: AgenticScene },
  { id: 'metrics-lab', title: 'Retrieval metrics lab', icon: 'gauge', summary: 'Grade and reorder retrieved chunks and watch Precision@K, Recall@K, context precision, MRR, nDCG and context recall recompute.', guide: ['6. Context Precision', '7. Context Recall', '8. Recall@K', '9. MRR', '10. nDCG', '11. Understanding all evaluation metrics'], Component: MetricsLabScene },
];
