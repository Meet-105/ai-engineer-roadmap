import {
  html, useState, useMemo, Icon, cx, clamp,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, Bars, Callout, Badge, Legend,
  useInterval, PALETTE,
} from '../kit.js';
import { sum, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared helpers */

const f2 = (v) => v.toFixed(2);
const WRAP = { whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.5 };
const ink = (t) => `color-mix(in srgb, ${t} 60%, var(--text))`;
const panelTitle = (icon, text) => html`<p class="v-panel__title"><${Icon} name=${icon} size=${14} /> ${text}</p>`;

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

/* ------------------------------------------------ 1. evaluation lifecycle */

const LC_NODES = [
  { id: 'gold', x: 112, y: 86, w: 192, h: 68, label: 'Golden dataset', sub: 'Q + reference answer', icon: 'database', tone: 'warn', shape: 'cylinder' },
  { id: 'retr', x: 362, y: 86, w: 184, label: 'Retriever', sub: 'ChromaDB · top-K', icon: 'search', tone: 'info' },
  { id: 'gen', x: 612, y: 86, w: 184, label: 'LLM generation', sub: 'prompt + context', icon: 'sparkles', tone: 'accent' },
  { id: 'resp', x: 860, y: 86, w: 176, label: 'Response', sub: '“15 casual leaves”', icon: 'message-square', tone: 'muted' },
  { id: 'retm', x: 362, y: 228, w: 224, label: 'Retriever metrics', sub: 'context precision · recall', icon: 'gauge', tone: 'ok' },
  { id: 'judge', x: 860, y: 228, w: 214, label: 'LLM judge', sub: 'faithfulness · relevance', icon: 'scale', tone: 'violet' },
  { id: 'errors', x: 612, y: 362, w: 198, label: 'Error analysis', sub: 'find the root cause', icon: 'bug', tone: 'bad' },
  { id: 'improve', x: 112, y: 362, w: 202, label: 'Improve & compare', sub: 'then re-run the suite', icon: 'git-compare', tone: 'pink' },
];
const LC_EDGES = [
  { from: 'gold', to: 'retr' },
  { from: 'retr', to: 'gen' },
  { from: 'gen', to: 'resp' },
  { from: 'gold', to: 'retm', dashed: true, label: 'references' },
  { from: 'retr', to: 'retm' },
  { from: 'resp', to: 'judge' },
  { from: 'retm', to: 'errors' },
  { from: 'judge', to: 'errors' },
  { from: 'errors', to: 'improve', label: 'fix the right component' },
  { from: 'improve', to: 'gold', label: 'repeat on every change' },
];
const LC_STEPS = [
  { title: 'Golden dataset', nodes: ['gold'], body: 'Each test case stores a question, the expected answer, reference contexts and document IDs — e.g. “How many casual leaves are allowed?” → 12 casual leaves, from leave_policy_2026.' },
  { title: 'Run retrieval', nodes: ['gold', 'retr'], edges: ['gold>retr'], body: 'Run the real application on every question: ChromaDB returns the top-K chunks — here, “Employees receive 12 casual leaves annually.”' },
  { title: 'Generate the answer', nodes: ['retr', 'gen', 'resp'], edges: ['retr>gen', 'gen>resp'], body: 'The prompt combines the question with the retrieved context. The LLM replies “Employees can take 15 casual leaves annually.”' },
  { title: 'Score retrieval', nodes: ['gold', 'retr', 'retm'], edges: ['gold>retm', 'retr>retm'], body: 'Compare the retrieved chunks with the references: context precision (relevant chunks ranked high?) and context recall (every reference claim covered?). The 12-leave chunk is there — retrieval passes.' },
  { title: 'Judge the answer', nodes: ['resp', 'judge'], edges: ['resp>judge'], body: 'A judge LLM receives the question, context, answer and criteria and returns JSON: relevance high, faithfulness low — the context says 12, the answer says 15.' },
  { title: 'Error analysis', nodes: ['retm', 'judge', 'errors'], edges: ['retm>errors', 'judge>errors'], body: 'Retrieval passed but faithfulness failed, so the root cause is generation, not the retriever. Record it: generation_failure → improve grounding instructions.' },
  { title: 'Improve and compare', nodes: ['errors', 'improve', 'gold'], edges: ['errors>improve', 'improve>gold'], body: 'Change one thing — prompt, model, top-K or reranker — then re-run the same golden dataset and compare scores (pairwise or rubric) so the fix doesn’t break other cases.' },
];

function LifecycleScene() {
  return html`<${FlowStepper} nodes=${LC_NODES} edges=${LC_EDGES} steps=${LC_STEPS} width=${1000} height=${404} minWidth=${680} label="LLM evaluation pipeline" />`;
}

/* ------------------------------------------------ 2. golden dataset + error analysis */

const CATS = [
  { id: 'retrieval', label: 'Retrieval failure', what: 'relevant document wasn’t retrieved', fix: 'Improve embeddings, chunking, metadata filters or reranking.' },
  { id: 'ranking', label: 'Ranking failure', what: 'relevant document ranked too low', fix: 'Add or tune a reranker so the right chunk comes first.' },
  { id: 'context', label: 'Context failure', what: 'retrieved context was incomplete', fix: 'Improve chunk size, overlap and document parsing.' },
  { id: 'generation', label: 'Generation failure', what: 'LLM misunderstood the context', fix: 'Improve prompts, model selection or output constraints.' },
  { id: 'hallucination', label: 'Hallucination', what: 'LLM invented information', fix: 'Instruct it to use only retrieved information, cite sources and admit gaps.' },
  { id: 'relevance', label: 'Relevance failure', what: 'answer didn’t address the question', fix: 'Improve query understanding and answer instructions.' },
  { id: 'refusal', label: 'Refusal failure', what: 'didn’t refuse an unsupported question', fix: 'Tell the model to say when the documents don’t cover it; keep unanswerable cases in the dataset.' },
];
const CAT_BY_ID = Object.fromEntries(CATS.map((c) => [c.id, c]));
const GOLDEN = [
  { q: 'How many casual leaves are allowed?', expected: '12 casual leaves annually', ref: 'leave_policy_2026', actual: 'Employees receive 12 casual leaves annually.', retrieved: ['Employees receive 12 casual leaves annually.'] },
  { q: 'How many casual leaves can an employee take annually?', expected: '12 casual leaves annually', ref: 'leave_policy_2026', actual: 'Employees can take 15 casual leaves annually.', retrieved: ['Employees receive 12 casual leaves annually.'], cat: 'generation', why: 'The right chunk says 12; the model turned it into 15.' },
  { q: 'When is salary credited?', expected: 'On the last working day', ref: 'payroll_policy', actual: 'Salary is credited on the 1st of every month.', retrieved: ['Employees may work remotely, subject to policy.', 'Employees receive 12 casual leaves annually.'], cat: 'retrieval', why: 'No payroll chunk came back, so the model had nothing correct to work from.' },
  { q: 'How many parental leave days are available?', expected: 'As defined in the leave policy', ref: 'leave_policy_2026', actual: 'Employees get 6 days of sick leave per year.', retrieved: ['#1 Sick leave rules: 6 days per year…', '#2 Casual leave rules…', '#3 Parental leave entitlement…'], cat: 'ranking', why: 'The parental-leave chunk was retrieved, but it ranked below sick-leave rules — which the model used.' },
  { q: 'What is the casual leave entitlement?', expected: '12 casual leaves annually', ref: 'leave_policy_2026', actual: 'The policy does not say how many casual leaves are allowed.', retrieved: ['Casual leave: employees are entitled to… (chunk ends here)'], cat: 'context', why: 'The entitlement sentence was cut off at a chunk boundary, so the number never reached the model.' },
  { q: 'Can employees work remotely?', expected: 'Yes, subject to policy', ref: 'wfh_policy', actual: 'Yes — up to 3 days a week, with a $200 home-office stipend.', retrieved: ['Employees may work remotely, subject to policy.'], cat: 'hallucination', why: 'Neither the 3 days nor the stipend appears anywhere in the context.' },
  { q: 'How many casual leaves are allowed annually?', expected: '12 casual leaves annually', ref: 'leave_policy_2026', actual: 'Sick leave can be requested through the HR portal.', retrieved: ['Employees receive 12 casual leaves annually.'], cat: 'relevance', why: 'The right context was there, but the answer explains sick leave instead.' },
  { q: 'What is the pet insurance reimbursement limit?', expected: 'Not covered — say so', ref: '(unanswerable)', actual: 'Employees can claim up to $500 a year for pet insurance.', retrieved: ['Health insurance covers employees and their dependants.'], cat: 'refusal', why: 'No policy covers it, yet the model produced an answer instead of declining.' },
];
const GOLDEN_JSON = JSON.stringify({
  question: 'How many casual leaves are allowed?',
  ground_truth: 'Employees receive 12 casual leaves annually.',
  reference_contexts: ['Employees are entitled to 12 casual leaves per calendar year.'],
  reference_document_ids: ['leave_policy_2026'],
}, null, 2);
const GUIDE_FAILURES = [
  { label: 'Retrieval', value: 35 },
  { label: 'Generation', value: 30 },
  { label: 'Context', value: 20 },
  { label: 'Relevance', value: 10 },
  { label: 'Other', value: 5 },
];

function GoldenScene() {
  const [revealed, setRevealed] = useState(0);
  const [running, setRunning] = useState(false);
  const [sel, setSel] = useState(1);
  const [picked, setPicked] = useState({});
  const [showGuide, setShowGuide] = useState(false);
  const ran = revealed >= GOLDEN.length;

  useInterval(() => {
    const next = revealed + 1;
    setRevealed(next);
    if (next >= GOLDEN.length) setRunning(false);
  }, running ? 260 : null);

  const run = () => {
    setPicked({});
    setSel(1);
    if (prefersReducedMotion()) setRevealed(GOLDEN.length);
    else {
      setRevealed(0);
      setRunning(true);
    }
  };

  const failed = GOLDEN.filter((g) => g.cat).length;
  const tc = GOLDEN[sel];
  const choice = picked[sel];
  const solved = GOLDEN.map((g, i) => (g.cat && picked[i] === g.cat ? g.cat : null)).filter(Boolean);
  const counts = CATS.map((c) => ({ ...c, n: solved.filter((s) => s === c.id).length }));

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <div class="v-row">
        <${Button} icon=${ran ? 'refresh-cw' : 'play'} variant="primary" onClick=${run} disabled=${running}>${ran ? 'Re-run evaluation' : 'Run the golden dataset'}</${Button}>
        <span class="v-small" aria-live="polite" style=${{ color: 'var(--text-2)' }}>
          ${ran ? html`${GOLDEN.length} cases · <strong style=${{ color: 'var(--ok)' }}>${GOLDEN.length - failed} passed</strong> · <strong style=${{ color: 'var(--bad)' }}>${failed} failed</strong> — click a failure to diagnose it` : running ? `Evaluating case ${revealed + 1} of ${GOLDEN.length}…` : `${GOLDEN.length} versioned test cases (illustrative HR assistant)`}
        </span>
      </div>
      <span class="v-small v-muted">Diagnosed ${solved.length} of ${failed}</span>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('database', 'Golden dataset — question · expected answer · reference')}
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${GOLDEN.map((g, i) => {
            const shown = i < revealed;
            const isSel = ran && sel === i;
            const done = g.cat && picked[i] === g.cat;
            return html`<button key=${i} type="button" disabled=${!ran || !g.cat} onClick=${() => setSel(i)} aria-pressed=${isSel}
              style=${{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr) auto', gap: '10px', alignItems: 'center', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: ran && g.cat ? 'pointer' : 'default',
                padding: '7px 10px', borderRadius: '10px', border: `1px solid ${isSel ? 'var(--phase)' : 'var(--border)'}`, background: isSel ? 'color-mix(in srgb, var(--phase) 10%, var(--surface))' : 'var(--surface)' }}>
              <span class="v-mono v-muted">${i + 1}</span>
              <span style=${{ minWidth: 0 }}>
                <span style=${{ display: 'block', fontSize: '13.5px', fontWeight: 600 }}>${g.q}</span>
                <span class="v-small v-muted">Expected: ${g.expected} · ${g.ref}</span>
              </span>
              ${shown
                ? g.cat
                  ? html`<${Status} ok=${done} warn=${!done}>${done ? CAT_BY_ID[g.cat].label : 'fail'}<//>`
                  : html`<${Status} ok>pass<//>`
                : html`<span class="v-small v-muted">—</span>`}
            </button>`;
          })}
        </div>
        <p class="v-note">A good golden dataset is representative, diverse, accurate, balanced (it includes unanswerable questions like #8), versioned and maintained. Typical split: development / validation / held-out test (e.g. 600 / 200 / 200 of 1,000).</p>
      </div>
      ${ran
        ? html`<div class="v-panel" aria-live="polite">
            ${panelTitle('bug', `Diagnose case ${sel + 1}`)}
            <div class="v-stack" style=${{ gap: '8px', fontSize: '13.5px' }}>
              <div><span class="v-muted v-small">Question</span><br />${tc.q}</div>
              <div><span class="v-muted v-small">Retrieved context</span>${tc.retrieved.map((r) => html`<div key=${r} class="v-mono" style=${{ fontSize: '12.5px', padding: '4px 8px', marginTop: '4px', borderRadius: '8px', background: 'var(--bg-soft)', border: '1px solid var(--border)', overflowWrap: 'anywhere' }}>${r}</div>`)}</div>
              <div class="v-grid" style=${{ '--cols': 2, gap: '8px' }}>
                <div><span class="v-muted v-small">Expected</span><br /><span style=${{ color: 'var(--ok)' }}>${tc.expected}</span></div>
                <div><span class="v-muted v-small">Actual answer</span><br /><span style=${{ color: 'var(--bad)' }}>${tc.actual}</span></div>
              </div>
              <div>
                <span class="v-muted v-small">Which component failed?</span>
                <div class="v-row" style=${{ gap: '6px', marginTop: '6px' }} role="radiogroup" aria-label="Error category">
                  ${CATS.map((c) => html`<button key=${c.id} type="button" role="radio" aria-checked=${choice === c.id} onClick=${() => setPicked({ ...picked, [sel]: c.id })} title=${c.what}
                    class=${cx('v-chip', choice === c.id && 'is-on')} style=${{ '--tone': choice === c.id ? (c.id === tc.cat ? 'var(--ok)' : 'var(--bad)') : 'var(--phase)', cursor: 'pointer', font: 'inherit', fontSize: '12.5px', color: 'inherit' }}>${c.label}</button>`)}
                </div>
              </div>
              ${choice &&
              (choice === tc.cat
                ? html`<${Callout} icon="check-circle" tone="ok" title=${`${CAT_BY_ID[tc.cat].label}.`}>${tc.why} <strong>Fix:</strong> ${CAT_BY_ID[tc.cat].fix}<//>`
                : html`<${Callout} icon="alert-circle" tone="bad" title="Not quite.">${CAT_BY_ID[choice].label} means the ${CAT_BY_ID[choice].what}. Compare the retrieved context with the expected and actual answers again.<//>`)}
            </div>
          </div>`
        : html`<div class="v-panel">
            ${panelTitle('file-code', 'One golden test case')}
            <pre class="v-code" style=${{ maxHeight: 'none' }}>${GOLDEN_JSON}</pre>
            <p class="v-note">Think of it as a unit-test dataset: run every version of the app against the same cases and compare scores.</p>
          </div>`}
    </div>
    <div class="v-panel">
      <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="chart-no-axes-combined" size=${14} /> Error analysis report — where to invest</p>
        <${Toggle} label="Show the guide’s 100-failure example" checked=${showGuide} onChange=${setShowGuide} />
      </div>
      ${showGuide
        ? html`<${Bars} labelWidth="96px" items=${GUIDE_FAILURES.map((g, i) => ({ label: g.label, value: g.value, color: PALETTE[i], valueLabel: `${g.value}` }))} max=${40} />
          <p class="v-note">Illustrative distribution from the guide: fixing retrieval would address the largest share of failures.</p>`
        : solved.length
          ? html`<div class="v-grid" style=${{ '--cols': 2 }}>
              <${Bars} labelWidth="132px" items=${counts.filter((c) => c.n).map((c) => ({ key: c.id, label: c.label, value: c.n, color: 'bad', valueLabel: `${c.n}` }))} max=${Math.max(2, ...counts.map((c) => c.n))} />
              <ul style=${{ margin: 0, paddingLeft: '18px', fontSize: '13px', color: 'var(--text-2)' }}>
                ${counts.filter((c) => c.n).map((c) => html`<li key=${c.id}><strong style=${{ color: 'var(--text)' }}>${c.label}:</strong> ${c.fix}</li>`)}
              </ul>
            </div>`
          : html`<p class="v-small v-muted" style=${{ margin: 0 }}>${ran ? 'Diagnose the failed cases above to build the report.' : 'Run the dataset first.'} Metrics say how well the app performs; error analysis says why — so you fix the component that actually failed instead of rewriting the prompt by reflex.</p>`}
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. LLM-as-a-judge + pairwise comparison */

const PW_Q = 'How many casual leaves are allowed annually?';
const PW_CTX = 'Employees receive 12 casual leaves annually.';
const PW = {
  A: 'Employees are entitled to 12 casual leaves per calendar year.',
  B: 'Employees receive 15 casual leaves annually, subject to management approval.',
};
const PW_QUALITY = { A: 0.9, B: 0.45 };
const JUDGE_PROMPT = `You are evaluating two answers to the same question.
Use the retrieved context as the source of truth.
Criteria: factual accuracy, relevance, completeness.
Ignore answer length and answer order.
Return JSON: {"winner": "A" | "B" | "tie", "reason": "..."}`;

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RNG = mulberry32(7);
const gauss = () => Math.sqrt(-2 * Math.log(1 - RNG())) * Math.cos(2 * Math.PI * RNG());
const PAIRS = Array.from({ length: 40 }, () => {
  const gap = (RNG() * 2 - 1) * 0.8;
  return { gap, e1: gauss() * 0.1, e2: gauss() * 0.1, human: gap > 0.08 ? 'A' : gap < -0.08 ? 'B' : 'tie' };
});

function judge(first, second, bias) {
  const d = PW_QUALITY[first] - PW_QUALITY[second] + bias;
  if (Math.abs(d) < 1e-9) return 'tie';
  return d > 0 ? first : second;
}

function batch(bias) {
  return PAIRS.map((x) => {
    const ab = x.gap + bias + x.e1 > 0 ? 'A' : 'B';
    const ba = -x.gap + bias + x.e2 > 0 ? 'B' : 'A';
    return { ...x, single: ab, both: ab === ba ? ab : 'tie' };
  });
}

const outcomeTone = (verdict, human) => (verdict === human ? 'var(--ok)' : verdict === 'tie' ? 'var(--warn)' : 'var(--bad)');

function DotStrip({ label, rows, field }) {
  return html`<div>
    <div class="v-small" style=${{ marginBottom: '4px', color: 'var(--text-2)' }}>${label}</div>
    <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(20, minmax(0, 1fr))', gap: '3px', maxWidth: '420px' }}>
      ${rows.map((r, i) => html`<span key=${i} title=${`Pair ${i + 1}: judge ${r[field]}, human ${r.human}`}
        style=${{ aspectRatio: '1', borderRadius: '3px', background: outcomeTone(r[field], r.human) }}></span>`)}
    </div>
  </div>`;
}

function Verdict({ order, bias }) {
  const [first, second] = order;
  const w = judge(first, second, bias);
  const reason = w === 'tie'
    ? 'Both answers look equally good.'
    : w === 'A'
      ? 'A matches the retrieved policy; B states an unsupported entitlement.'
      : 'B looks more complete because it mentions approval.';
  return html`<div>
    <p class="v-small" style=${{ margin: '0 0 4px', fontWeight: 600, color: 'var(--text-2)' }}><${Icon} name="scale" size=${13} /> Judge call · ${first} shown first, ${second} second</p>
    <pre class="v-code" style=${{ maxHeight: 'none', borderColor: w === 'A' ? 'color-mix(in srgb, var(--ok) 45%, var(--border))' : 'color-mix(in srgb, var(--bad) 45%, var(--border))' }}>${JSON.stringify({ winner: w, reason }, null, 2)}</pre>
  </div>`;
}

function JudgeScene() {
  const [bias, setBias] = useState(0.15);
  const rows = useMemo(() => batch(bias), [bias]);
  const v1 = judge('A', 'B', bias);
  const v2 = judge('B', 'A', bias);
  const consistent = v1 === v2;
  const wrongSingle = rows.filter((r) => r.single !== r.human).length;
  const wrongBoth = rows.filter((r) => r.both !== 'tie' && r.both !== r.human).length;
  const flagged = rows.filter((r) => r.both === 'tie').length;
  const firstWins = rows.filter((r) => r.single === 'A').length;

  return html`<div class="v-stack">
    <${ChipFlow} items=${['question + retrieved context', 'candidate answers', '+ evaluation criteria', 'judge LLM', 'structured JSON verdict']} />
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        ${panelTitle('message-square', 'The test case (from the guide)')}
        <p style=${{ margin: '0 0 6px', fontSize: '14px' }}><span class="v-muted v-small">Question</span><br />${PW_Q}</p>
        <p style=${{ margin: '0 0 8px', fontSize: '14px' }}><span class="v-muted v-small">Retrieved context</span><br />${PW_CTX}</p>
        ${['A', 'B'].map((k) => html`<div key=${k} style=${{ padding: '8px 10px', marginTop: '6px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', fontSize: '14px' }}>
          <${Badge} tone=${k === 'A' ? 'info' : 'pink'}>Response ${k}<//> ${PW[k]}
        </div>`)}
        <p class="v-small v-muted" style=${{ margin: '12px 0 4px' }}>Judge prompt (abridged, illustrative)</p>
        <pre class="v-code" style=${{ maxHeight: 'none' }}>${JUDGE_PROMPT}</pre>
      </div>
      <div class="v-stack">
        <${Slider} label="Judge’s position bias (preference for whichever answer is shown first)" min=${0} max=${0.8} step=${0.05} value=${bias} onChange=${setBias} format=${f2} hint="0 = unbiased · quality gap between A and B ≈ 0.45 (illustrative)" />
        <${Verdict} order=${['A', 'B']} bias=${bias} />
        <${Verdict} order=${['B', 'A']} bias=${bias} />
        <div aria-live="polite">
          <${Callout} icon=${consistent ? 'check-circle' : 'alert-triangle'} tone=${consistent ? 'ok' : 'warn'} title=${consistent ? `Consistent: ${v1 === 'tie' ? 'tie' : `${v1} wins`} in both orders.` : 'The verdict flipped when the order was swapped.'}>
            ${consistent ? 'Record the winner. Swapping the order is how you check the judge isn’t just picking a position.' : 'That is position bias — record a tie or send the pair to human review instead of trusting either call.'}
          <//>
        </div>
      </div>
    </div>
    <div class="v-panel">
      ${panelTitle('repeat', 'Repeat across 40 golden-dataset pairs (simulated, human labels known)')}
      <div class="v-split">
        <div class="v-stack" style=${{ gap: '10px' }}>
          <${DotStrip} label="Single call (A always shown first)" rows=${rows} field="single" />
          <${DotStrip} label="Both orders — keep the verdict only if they agree" rows=${rows} field="both" />
          <${Legend} items=${[{ label: 'agrees with human label', color: 'ok' }, { label: 'confident but wrong', color: 'bad' }, { label: 'flagged as tie / review', color: 'warn' }]} />
        </div>
        <div class="stat-row" style=${{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignContent: 'start' }}>
          <${Stat} label="First-shown answer wins" value=${`${Math.round((firstWins / rows.length) * 100)}%`} hint="single call" tone=${firstWins / rows.length > 0.65 ? 'warn' : undefined} />
          <${Stat} label="Wrong verdicts · single call" value=${wrongSingle} tone="bad" />
          <${Stat} label="Wrong verdicts · both orders" value=${wrongBoth} tone="ok" />
          <${Stat} label="Flipped → flagged for review" value=${flagged} hint="orders disagreed" tone="warn" />
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="A judge is an evaluator, not ground truth.">
      Also watch for verbosity, self-preference and familiarity bias and plain reasoning errors: give the judge a clear rubric, the question and the context, ask for JSON, and measure its agreement with human-labelled examples before trusting it.
    <//>
  </div>`;
}

/* ------------------------------------------------ 4. rubric scoring */

const CRITERIA = [
  { id: 'accuracy', label: 'Accuracy', levels: ['Incorrect', 'Partially correct', 'Completely correct'] },
  { id: 'completeness', label: 'Completeness', levels: ['Major information missing', 'Some details missing', 'All important details included'] },
  { id: 'relevance', label: 'Relevance', levels: ['Irrelevant', 'Partially relevant', 'Directly answers the question'] },
  { id: 'clarity', label: 'Clarity', levels: ['Hard to follow', 'Understandable', 'Clear and concise'] },
];
const WEIGHT_PRESETS = [
  { value: 'guide', label: 'HR assistant (guide)', w: { accuracy: 50, completeness: 25, relevance: 20, clarity: 5 } },
  { value: 'equal', label: 'Equal weights', w: { accuracy: 25, completeness: 25, relevance: 25, clarity: 25 } },
  { value: 'style', label: 'Style-heavy', w: { accuracy: 10, completeness: 20, relevance: 20, clarity: 50 } },
];
const RESPONSES = [
  { id: 'r1', label: 'Response 1', text: 'Employees receive 12 casual leaves annually.', note: 'the guide’s example: correct and relevant, omits one minor detail', scores: { accuracy: 0.9, completeness: 0.8, relevance: 1, clarity: 0.8 } },
  { id: 'r2', label: 'Response 2', text: 'Great question! Every employee enjoys 15 casual leaves a year, requested easily through the HR portal.', note: 'polished and on-topic, but the number is wrong', scores: { accuracy: 0.2, completeness: 0.8, relevance: 1, clarity: 1 } },
];
const levelOf = (s) => (s >= 0.9 ? 2 : s >= 0.5 ? 1 : 0);

function RubricScene() {
  const [weights, setWeights] = useState(WEIGHT_PRESETS[0].w);
  const [scores, setScores] = useState(() => Object.fromEntries(RESPONSES.map((r) => [r.id, r.scores])));
  const [edit, setEdit] = useState('r1');
  const total = Math.max(1, sum(Object.values(weights)));
  const norm = Object.fromEntries(CRITERIA.map((c) => [c.id, weights[c.id] / total]));
  const overall = (id) => sum(CRITERIA.map((c) => norm[c.id] * scores[id][c.id]));
  const equal = (id) => sum(CRITERIA.map((c) => scores[id][c.id])) / CRITERIA.length;
  const preset = WEIGHT_PRESETS.find((p) => CRITERIA.every((c) => p.w[c.id] === weights[c.id]))?.value;
  const s = scores[edit];
  const o1 = overall('r1');
  const o2 = overall('r2');
  const winner = Math.abs(o1 - o2) < 0.005 ? null : o1 > o2 ? 'Response 1' : 'Response 2';

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Weight preset" value=${preset} onChange=${(v) => setWeights(WEIGHT_PRESETS.find((p) => p.value === v).w)} options=${WEIGHT_PRESETS.map((p) => ({ value: p.value, label: p.label }))} />
      <span class="v-small v-muted">Question: “${PW_Q}”</span>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('sliders-horizontal', 'Rubric: criteria, weights and the judge’s scores')}
        <${Segmented} size="sm" label="Response being scored" value=${edit} onChange=${setEdit} options=${RESPONSES.map((r) => ({ value: r.id, label: `Edit ${r.label}` }))} />
        <p class="v-small" style=${{ margin: '8px 0 12px', color: 'var(--text-2)' }}>“${RESPONSES.find((r) => r.id === edit).text}” <span class="v-muted">— ${RESPONSES.find((r) => r.id === edit).note}</span></p>
        <div class="v-stack" style=${{ gap: '14px' }}>
          ${CRITERIA.map((c) => html`<div key=${c.id} style=${{ paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '4px' }}>
              <strong style=${{ fontSize: '14px' }}>${c.label}</strong>
              <span class="v-small v-muted">level ${[1, 3, 5][levelOf(s[c.id])]} · ${c.levels[levelOf(s[c.id])]}</span>
            </div>
            <div class="ctl-row">
              <${Slider} label="Weight" min=${0} max=${100} step=${5} value=${weights[c.id]} onChange=${(v) => setWeights({ ...weights, [c.id]: v })} format=${(v) => `${Math.round((v / total) * 100)}%`} />
              <${Slider} label="Score (normalised)" min=${0} max=${1} step=${0.05} value=${s[c.id]} onChange=${(v) => setScores({ ...scores, [edit]: { ...s, [c.id]: v } })} format=${f2} />
            </div>
          </div>`)}
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('chart-no-axes-combined', 'Overall score under these weights')}
          <${Bars} labelWidth="96px" max=${1} items=${RESPONSES.map((r, i) => ({ key: r.id, label: r.label, value: overall(r.id), color: i ? 'pink' : 'info', highlight: winner === r.label, valueLabel: f2(overall(r.id)) }))} />
          <div style=${{ display: 'flex', height: '12px', borderRadius: '6px', overflow: 'hidden', marginTop: '12px' }} role="img" aria-label="Weight distribution">
            ${CRITERIA.map((c, i) => html`<span key=${c.id} title=${`${c.label}: ${Math.round(norm[c.id] * 100)}%`} style=${{ width: `${norm[c.id] * 100}%`, background: PALETTE[i], transition: 'width .3s' }}></span>`)}
          </div>
          <div style=${{ marginTop: '6px' }}><${Legend} items=${CRITERIA.map((c, i) => ({ label: `${c.label} ${Math.round(norm[c.id] * 100)}%`, color: PALETTE[i] }))} /></div>
        </div>
        <div class="v-formula" style=${WRAP}>S = Σ wᵢ·sᵢ = ${CRITERIA.map((c) => `${f2(norm[c.id])}×${f2(s[c.id])}`).join(' + ')} = <strong>${f2(overall(edit))}</strong></div>
        <pre class="v-code" style=${{ maxHeight: 'none' }}>${JSON.stringify({ ...Object.fromEntries(CRITERIA.map((c) => [c.id, Number(f2(s[c.id]))])), overall_score: Number(f2(overall(edit))), equal_weight_average: Number(f2(equal(edit))) }, null, 2)}</pre>
        <div aria-live="polite">
          <${Callout} icon=${winner === 'Response 2' ? 'alert-triangle' : 'lightbulb'} tone=${winner === 'Response 2' ? 'bad' : 'accent'} title=${winner ? `${winner} ranks higher.` : 'A tie.'}>
            ${winner === 'Response 2'
              ? 'With these weights the polished but wrong answer wins — the rubric rewards style over the facts an HR assistant must get right.'
              : 'Weights encode what “good” means for your application: an HR policy assistant weights accuracy, a support bot might weight empathy and policy compliance, a code agent execution correctness.'}
          <//>
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 5. four metrics on one test case */

const ML_Q = 'How many casual leaves can employees take, and can they carry forward unused leaves?';
const ML_REF = 'Employees receive 12 casual leaves annually. Unused casual leaves cannot be carried forward.';
const ML_REF_CLAIMS = [
  { text: '12 casual leaves annually', chunk: 'c1' },
  { text: 'unused casual leaves cannot be carried forward', chunk: 'c3' },
];
const ML_CHUNKS = {
  c1: { text: 'Employees receive 12 casual leaves annually.', relevant: true },
  c2: { text: 'Employees can apply for work-from-home arrangements through the HR portal.', relevant: false },
  c3: { text: 'Unused casual leaves cannot be carried forward.', relevant: true },
  c4: { text: 'Salary is credited on the last working day.', relevant: false },
  c5: { text: 'Sick leave requires a medical certificate.', relevant: false },
};
const ML_RANKINGS = [
  { value: 'weak', label: 'Weak embeddings', order: ['c2', 'c4', 'c1', 'c5', 'c3'] },
  { value: 'base', label: 'Baseline', order: ['c1', 'c2', 'c3', 'c4', 'c5'] },
  { value: 'rerank', label: 'Reranked', order: ['c1', 'c3', 'c2', 'c4', 'c5'] },
];
const ML_ANSWERS = [
  { value: 'guide', label: 'Guide’s §11 answer', text: 'Employees receive 12 casual leaves annually, and unused leaves can be carried forward.',
    claims: [{ text: '12 casual leaves annually', chunk: 'c1' }, { text: 'unused leaves can be carried forward', chunk: null }],
    questions: [['How many casual leaves do employees get, and can they carry unused ones forward?', 0.95], ['What is the casual leave carry-forward policy?', 0.86], ['How many casual leaves are given each year?', 0.84]] },
  { value: 'grounded', label: 'Grounded & complete', text: 'Employees receive 12 casual leaves annually. Unused casual leaves cannot be carried forward.',
    claims: [{ text: '12 casual leaves annually', chunk: 'c1' }, { text: 'unused leaves cannot be carried forward', chunk: 'c3' }],
    questions: [['How many casual leaves do employees get, and can unused ones be carried forward?', 0.96], ['What is the annual casual leave entitlement and carry-forward rule?', 0.93], ['Can unused casual leaves be carried over?', 0.84]] },
  { value: 'partial', label: 'Partially relevant', text: 'Employees receive several types of leave, including casual leave, sick leave and earned leave.',
    claims: [{ text: 'several leave types: casual, sick and earned', chunk: null }],
    questions: [['What types of leave do employees receive?', 0.58], ['Which leave categories are available?', 0.49], ['Is sick leave available to employees?', 0.41]] },
  { value: 'offtopic', label: 'Off-topic', text: 'Employees can apply for work-from-home arrangements through the HR portal.',
    claims: [{ text: 'work-from-home is requested through the HR portal', chunk: 'c2' }],
    questions: [['How do employees request work-from-home arrangements?', 0.18], ['Where can staff apply to work remotely?', 0.15], ['Does the HR portal handle WFH requests?', 0.12]] },
];
const RETRIEVER_DX = { HH: 'Retrieval is working well.', HL: 'Relevant chunks are retrieved, but important information is missing.', LH: 'Most necessary information is retrieved, but with considerable irrelevant content.', LL: 'Retrieval needs significant improvement.' };
const GENERATOR_DX = { HH: 'Grounded and relevant answer.', HL: 'Supported information, but it doesn’t answer the question.', LH: 'On-topic answer containing unsupported claims.', LL: 'Neither grounded nor useful.' };
const hi = (v) => (v >= 0.7 ? 'H' : 'L');

function MetricCard({ name, value, question, formula, reads, tone: t }) {
  return html`<div class="v-panel" style=${{ background: `color-mix(in srgb, ${t} 7%, var(--surface-2))`, borderColor: `color-mix(in srgb, ${t} 35%, var(--border))` }}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <strong style=${{ fontSize: '14px' }}>${name}</strong>
      <span style=${{ fontSize: '22px', fontWeight: 800, color: t, fontVariantNumeric: 'tabular-nums' }}>${f2(value)}</span>
    </div>
    <div style=${{ height: '6px', borderRadius: '4px', background: 'var(--surface-3)', margin: '6px 0 8px', overflow: 'hidden' }}>
      <div style=${{ height: '100%', width: `${clamp(value, 0, 1) * 100}%`, background: t, transition: 'width .35s' }}></div>
    </div>
    <p class="v-small" style=${{ margin: '0 0 6px', color: 'var(--text-2)' }}>${question}</p>
    <div class="v-mono" style=${{ fontSize: '12px', ...WRAP }}>${formula}</div>
    <p class="v-note">Reads: ${reads}</p>
  </div>`;
}

function FourMetricsScene() {
  const [k, setK] = useState(1);
  const [ranking, setRanking] = useState('base');
  const [ans, setAns] = useState('guide');
  const order = ML_RANKINGS.find((r) => r.value === ranking).order;
  const retrieved = order.slice(0, k);
  const inCtx = new Set(retrieved);
  const a = ML_ANSWERS.find((x) => x.value === ans);

  let hits = 0;
  const terms = [];
  retrieved.forEach((id, i) => {
    if (ML_CHUNKS[id].relevant) {
      hits += 1;
      terms.push(hits / (i + 1));
    }
  });
  const cp = hits ? sum(terms) / hits : 0;
  const refFound = ML_REF_CLAIMS.filter((c) => inCtx.has(c.chunk)).length;
  const cr = refFound / ML_REF_CLAIMS.length;
  const supported = a.claims.filter((c) => c.chunk && inCtx.has(c.chunk)).length;
  const faith = supported / a.claims.length;
  const rel = sum(a.questions.map((q) => q[1])) / a.questions.length;

  const correctButUnsupported = ans === 'grounded' && faith < 1;
  return html`<div class="v-stack">
    <div class="v-panel">
      <div class="v-grid" style=${{ '--cols': 2 }}>
        <p style=${{ margin: 0, fontSize: '14px' }}><span class="v-muted v-small">Question (guide §11)</span><br />${ML_Q}</p>
        <p style=${{ margin: 0, fontSize: '14px' }}><span class="v-muted v-small">Reference answer → 2 reference claims</span><br />${ML_REF}</p>
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('search', 'Retriever: what reaches the context?')}
        <div class="ctl-row" style=${{ marginBottom: '10px' }}>
          <${Slider} label="Top-K" min=${1} max=${5} value=${k} onChange=${setK} />
          <div>
            <div class="ctl__top"><label>Ranking</label></div>
            <${Segmented} size="sm" label="Retriever ranking" value=${ranking} onChange=${setRanking} options=${ML_RANKINGS.map((r) => ({ value: r.value, label: r.label }))} />
          </div>
        </div>
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${order.map((id, i) => {
            const c = ML_CHUNKS[id];
            const on = inCtx.has(id);
            return html`<div key=${id} style=${{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr) auto', gap: '8px', alignItems: 'center', padding: '6px 10px', borderRadius: '10px', fontSize: '13.5px',
              border: on ? '1px solid color-mix(in srgb, var(--phase) 55%, var(--border))' : '1px dashed var(--border-strong)', background: on ? 'color-mix(in srgb, var(--phase) 8%, var(--surface))' : 'transparent', color: on ? 'var(--text)' : 'var(--muted)' }}>
              <span class="v-mono v-muted">${i + 1}</span>
              <span>${c.text}</span>
              <${Status} ok=${c.relevant}>${c.relevant ? 'relevant' : 'irrelevant'}<//>
            </div>`;
          })}
        </div>
        <p class="v-note">Highlighted rows are the retrieved context (top-${k}). Reranking lifts the carry-forward rule to rank 2; weak embeddings rank noise first.</p>
      </div>
      <div class="v-panel">
        ${panelTitle('sparkles', 'Generator: which answer did the LLM give?')}
        <${Segmented} size="sm" label="Generated answer" value=${ans} onChange=${setAns} options=${ML_ANSWERS.map((x) => ({ value: x.value, label: x.label }))} />
        <p style=${{ margin: '10px 0', fontSize: '14.5px' }}>“${a.text}”</p>
        <div class="v-small v-muted">Claims in the answer → supported by the retrieved context?</div>
        <ul style=${{ listStyle: 'none', margin: '4px 0 10px', padding: 0, fontSize: '13.5px' }}>
          ${a.claims.map((c) => {
            const ok = c.chunk && inCtx.has(c.chunk);
            return html`<li key=${c.text}><${Icon} name=${ok ? 'check' : 'x'} size=${13} style=${{ color: ok ? 'var(--ok)' : 'var(--bad)' }} /> ${c.text}</li>`;
          })}
        </ul>
        <div class="v-small v-muted">Questions an LLM generates back from the answer → similarity to the original</div>
        <div class="v-stack" style=${{ gap: '4px', marginTop: '4px' }}>
          ${a.questions.map(([q, sim]) => html`<div key=${q} style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 40px', gap: '8px', fontSize: '13px', alignItems: 'center' }}>
            <span>“${q}”</span><span class="v-mono" style=${{ textAlign: 'right' }}>${f2(sim)}</span>
          </div>`)}
        </div>
        <p class="v-note">Similarities are illustrative.</p>
      </div>
    </div>
    <div style=${{ display: 'grid', gap: '12px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
      <${MetricCard} name="Faithfulness" value=${faith} tone="var(--accent)" question="Is every answer claim supported by the retrieved context?" formula=${`${supported} supported / ${a.claims.length} claims = ${f2(faith)}`} reads="answer + retrieved context" />
      <${MetricCard} name="Answer relevance" value=${rel} tone="var(--accent-2)" question="Does the answer address the question?" formula=${`mean(${a.questions.map((q) => f2(q[1])).join(', ')}) = ${f2(rel)}`} reads="question + answer" />
      <${MetricCard} name="Context precision" value=${cp} tone="var(--warn)" question="Are relevant chunks ranked above irrelevant ones?" formula=${hits ? `(${terms.map(f2).join(' + ')}) / ${hits} = ${f2(cp)}` : 'no relevant chunk retrieved = 0'} reads="question + reference + retrieved context" />
      <${MetricCard} name="Context recall" value=${cr} tone="var(--ok)" question="Did retrieval capture every reference claim?" formula=${`${refFound} / ${ML_REF_CLAIMS.length} reference claims found = ${f2(cr)}`} reads="reference answer + retrieved context" />
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }} aria-live="polite">
      <${Callout} icon="search" tone=${hi(cp) + hi(cr) === 'HH' ? 'ok' : 'warn'} title=${`Retriever · precision ${hi(cp) === 'H' ? 'high' : 'low'}, recall ${hi(cr) === 'H' ? 'high' : 'low'}:`}>${RETRIEVER_DX[hi(cp) + hi(cr)]}<//>
      <${Callout} icon="sparkles" tone=${hi(faith) + hi(rel) === 'HH' ? 'ok' : 'warn'} title=${`Generator · faithfulness ${hi(faith) === 'H' ? 'high' : 'low'}, relevance ${hi(rel) === 'H' ? 'high' : 'low'}:`}>
        ${GENERATOR_DX[hi(faith) + hi(rel)]}${correctButUnsupported ? ' The carry-forward claim is true, but it isn’t in the retrieved context — faithfulness measures support, not truth.' : ''}
      <//>
    </div>
    <p class="v-note" style=${{ marginTop: 0 }}>High / low uses an illustrative 0.70 cut-off. Increasing top-K can raise recall but also adds irrelevant chunks — balance both.</p>
  </div>`;
}

export default [
  { id: 'lifecycle', title: 'Run one test case through the evaluation loop', icon: 'refresh-cw', summary: 'Step through the guide’s pipeline: golden dataset → application → retrieval and judge scores → error analysis → improve and re-run.', guide: ['1. Understanding the LLM evaluation lifecycle', '14. How all of this fits'], Component: LifecycleScene },
  { id: 'golden-errors', title: 'Run the golden dataset, then find root causes', icon: 'bug', summary: 'Evaluate eight HR test cases, diagnose each failure into the guide’s error categories and build the error-analysis report.', guide: ['2. Golden datasets', '3. Error analysis'], Component: GoldenScene },
  { id: 'judge', title: 'LLM-as-a-judge: compare two answers both ways', icon: 'scale', summary: 'Give a pairwise judge position bias, swap the answer order, and see why a verdict only counts when both calls agree.', guide: ['4. LLM-as-a-judge', '5. Pairwise comparison'], Component: JudgeScene },
  { id: 'rubric', title: 'Rubric scoring: weight what matters', icon: 'list-checks', summary: 'Tune criterion weights and scores and watch a polished but wrong answer overtake a correct one when the rubric rewards style.', guide: ['6. Rubric scoring'], Component: RubricScene },
  { id: 'four-metrics', title: 'Four RAG metrics on one test case', icon: 'gauge', summary: 'Change top-K, reranking and the generated answer to see faithfulness, answer relevance, context precision and context recall move independently.', guide: ['7. Faithfulness', '8. Answer relevance', '9. Context precision', '10. Context recall', '11. Understanding the differences', '13. Which metrics should you use together?'], Component: FourMetricsScene },
];
