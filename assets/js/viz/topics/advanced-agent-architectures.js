import {
  html, useEffect, useMemo, useState, Icon, cx, tone,
  FlowStepper, Diagram, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Badge, Timeline, PlayControls, useStepper, useInterval,
} from '../kit.js';
import { fmtInt } from '../../lib/util.js';

/* ------------------------------------------------ shared bits */

const panelBox = { border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--surface)', padding: '8px 10px' };
const codeStyle = { maxHeight: 'none', fontSize: '12px', padding: '8px 10px' };
const kv = (obj) => JSON.stringify(obj, null, 2);

/** True on small screens — used to thin out timeline ticks. */
function useNarrow(query = '(max-width: 640px)') {
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null;
  const [narrow, setNarrow] = useState(mq ? mq.matches : false);
  useEffect(() => {
    if (!mq) return undefined;
    const onChange = (e) => setNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

/* ------------------------------------------------ 1. production architecture */

const ARCH_NODES = [
  { id: 'source', x: 95, y: 170, w: 172, label: 'Security platform', sub: 'CVE findings', lg: 'START', icon: 'radar', tone: 'muted' },
  { id: 'orch', x: 300, y: 170, w: 168, label: 'Orchestrator', sub: 'decompose & assign', lg: 'node', icon: 'workflow', tone: 'accent' },
  { id: 'research', x: 515, y: 70, w: 170, label: 'Research agent', sub: 'CVE details', lg: 'node', icon: 'search', tone: 'info' },
  { id: 'risk', x: 515, y: 170, w: 170, label: 'Risk agent', sub: 'severity & impact', lg: 'node', icon: 'gauge', tone: 'info' },
  { id: 'asset', x: 515, y: 270, w: 170, label: 'Asset agent', sub: 'affected servers', lg: 'node', icon: 'server', tone: 'info' },
  { id: 'agg', x: 720, y: 170, w: 150, label: 'Aggregation', sub: 'fan-in results', lg: 'node (fan-in)', icon: 'merge', tone: 'violet' },
  { id: 'remed', x: 900, y: 170, w: 150, label: 'Remediation', sub: 'fix plan', lg: 'node', icon: 'wrench', tone: 'orange' },
  { id: 'ckpt', x: 300, y: 285, w: 180, h: 62, shape: 'cylinder', label: 'Checkpointer', sub: 'state snapshots', lg: 'compile(checkpointer)', icon: 'database', tone: 'info' },
  { id: 'safety', x: 900, y: 390, w: 150, label: 'Safety check', sub: 'policy rules', lg: 'conditional edge', icon: 'shield-check', tone: 'warn' },
  { id: 'approval', x: 712, y: 390, w: 156, label: 'Human approval', sub: 'admin decides', lg: 'interrupt()', icon: 'user-check', tone: 'pink' },
  { id: 'execute', x: 505, y: 390, w: 140, label: 'Execute fix', sub: 'idempotent', lg: 'node', icon: 'play', tone: 'ok' },
  { id: 'verify', x: 315, y: 390, w: 140, label: 'Verify fix', sub: 're-scan', lg: 'node', icon: 'check-circle', tone: 'ok' },
  { id: 'report', x: 120, y: 390, w: 150, label: 'Final report', sub: 'to the team', lg: 'END', icon: 'file-text', tone: 'muted' },
];
const ARCH_EDGES = [
  { from: 'source', to: 'orch' },
  { from: 'orch', to: 'research' },
  { from: 'orch', to: 'risk' },
  { from: 'orch', to: 'asset' },
  { from: 'research', to: 'risk', label: 'handoff' },
  { from: 'research', to: 'agg' },
  { from: 'risk', to: 'agg' },
  { from: 'asset', to: 'agg' },
  { from: 'agg', to: 'remed' },
  { from: 'orch', to: 'ckpt', both: true, dashed: true, label: 'save / restore' },
  { from: 'remed', to: 'safety' },
  { from: 'safety', to: 'approval' },
  { from: 'approval', to: 'remed', curve: -30, label: 'rejected → revise' },
  { from: 'approval', to: 'execute' },
  { from: 'execute', to: 'verify' },
  { from: 'verify', to: 'report' },
];
const ARCH_STEPS = [
  { title: 'A finding arrives', nodes: ['source', 'orch'], edges: ['source>orch'], body: 'The security platform sends CVE findings. The orchestrator agent owns the request and keeps overall coordination.' },
  { title: 'Orchestrator-worker: fan out', nodes: ['orch', 'research', 'risk', 'asset'], edges: ['orch>research', 'orch>risk', 'orch>asset'], body: 'The orchestrator decomposes the request and distributes independent subtasks to specialised workers that can run in parallel.' },
  { title: 'Multi-agent handoff', nodes: ['research', 'risk'], edges: ['research>risk'], body: 'The research agent transfers its findings — and responsibility for the next stage — to the risk assessment agent.' },
  { title: 'Fan in: aggregate results', nodes: ['research', 'risk', 'asset', 'agg'], edges: ['research>agg', 'risk>agg', 'asset>agg'], body: 'Worker outputs are merged into one view. State reducers decide how concurrent updates to shared fields combine.' },
  { title: 'State and checkpoints', nodes: ['orch', 'ckpt'], edges: ['orch>ckpt'], body: 'Shared state (CVE details, risk score, remediation status) is saved as a checkpoint after each completed stage, keyed by thread_id — so a crash resumes instead of restarting.' },
  { title: 'Remediation, then safety validation', nodes: ['agg', 'remed', 'safety'], edges: ['agg>remed', 'remed>safety'], body: 'The remediation agent proposes a fix; a safety check validates it against policy before anything touches production.' },
  { title: 'Human-in-the-loop', nodes: ['safety', 'approval'], edges: ['safety>approval'], body: 'The workflow pauses (LangGraph interrupt()) until an administrator approves or rejects the production change.' },
  { title: 'Rejected: stop or revise', nodes: ['approval', 'remed'], edges: ['approval>remed'], body: 'A rejection is a stop condition — or a request for a revised recommendation. Maximum iterations and timeouts bound this loop.' },
  { title: 'Approved: execute and verify', nodes: ['approval', 'execute', 'verify'], edges: ['approval>execute', 'execute>verify'], body: 'The fix runs with retries and an idempotency key so a retry cannot apply it twice, then a re-scan verifies it worked.' },
  { title: 'Final report', nodes: ['verify', 'report'], edges: ['verify>report'], body: 'The verified outcome is reported. LangGraph manages the whole flow: nodes, edges, conditional edges, state, checkpointer and interrupt.' },
];

const FRAMEWORKS = [
  { value: 'langgraph', label: 'LangGraph', strength: 'Stateful orchestration', concepts: 'Graphs, state, checkpoints', best: 'Complex, controllable, long-running agent workflows' },
  { value: 'langchain', label: 'LangChain', strength: 'LLM application development', concepts: 'Chains, tools, agents', best: 'LLM apps that integrate models with external tools' },
  { value: 'crewai', label: 'CrewAI', strength: 'Role-based collaboration', concepts: 'Crews, agents, tasks', best: 'Teams of specialised agents with defined roles' },
  { value: 'autogen', label: 'AutoGen', strength: 'Multi-agent conversations', concepts: 'Messages, teams', best: 'Conversational and distributed multi-agent systems' },
  { value: 'llamaindex', label: 'LlamaIndex', strength: 'Data-centric AI applications', concepts: 'Indexes, retrievers, agents', best: 'Agents over private documents and knowledge sources' },
];

function ArchitectureScene() {
  const [view, setView] = useState('concepts');
  const [fw, setFw] = useState('langgraph');
  const nodes = useMemo(() => ARCH_NODES.map((n) => (view === 'langgraph' ? { ...n, sub: n.lg } : n)), [view]);
  const f = FRAMEWORKS.find((x) => x.value === fw);
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <span class="v-small v-muted">Analyse a CVE, prioritise risk and remediate it — with a person approving the production change.</span>
      <${Segmented} size="sm" label="Node labels" value=${view} onChange=${setView}
        options=${[{ value: 'concepts', label: 'Concepts' }, { value: 'langgraph', label: 'LangGraph primitives' }]} />
    </div>
    <${FlowStepper} nodes=${nodes} edges=${ARCH_EDGES} steps=${ARCH_STEPS} width=${1000} height=${435} minWidth=${700} label="Production multi-agent architecture" />
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="boxes" size=${14} /> Which framework runs a workflow like this?</p>
      <${Segmented} size="sm" label="Agent framework" value=${fw} onChange=${setFw} options=${FRAMEWORKS.map((x) => ({ value: x.value, label: x.label }))} />
      <div class="v-grid" style=${{ '--cols': 3, marginTop: '10px', gap: '10px' }}>
        <${Stat} label="Main strength" value=${html`<span style=${{ fontSize: '15px' }}>${f.strength}</span>`} />
        <${Stat} label="Important concepts" value=${html`<span style=${{ fontSize: '15px' }}>${f.concepts}</span>`} />
        <${Stat} label="Best for" value=${html`<span style=${{ fontSize: '15px' }}>${f.best}</span>`} />
      </div>
      <p class="v-note">${fw === 'langgraph'
        ? 'You define the transitions explicitly — checkpoint after each step, pause for approval, resume, recover — instead of letting the LLM decide every move.'
        : 'Frameworks overlap: these are typical strengths, not exclusive capabilities.'}</p>
    </div>
  </div>`;
}

/* ------------------------------------------------ 2. handoffs vs orchestrator-worker */

const HO_NODES = [
  { id: 'coord', x: 110, y: 115, w: 150, label: 'Coordinator', sub: 'owns the request', icon: 'workflow', tone: 'accent' },
  { id: 'research', x: 370, y: 115, w: 150, label: 'Research', sub: 'gathers details', icon: 'search', tone: 'info' },
  { id: 'risk', x: 630, y: 115, w: 156, label: 'Risk assessment', sub: 'severity & impact', icon: 'gauge', tone: 'warn' },
  { id: 'remed', x: 890, y: 115, w: 150, label: 'Remediation', sub: 'suggests a fix', icon: 'wrench', tone: 'ok' },
  { id: 'tool', x: 370, y: 242, w: 150, h: 44, shape: 'pill', label: 'fetch_cve()', sub: 'CVE API tool', icon: 'plug', tone: 'muted' },
];
const HO_EDGES = [
  { from: 'coord', to: 'research', label: 'handoff' },
  { from: 'research', to: 'risk', label: 'handoff' },
  { from: 'risk', to: 'remed', label: 'handoff' },
  { from: 'research', to: 'tool', both: true, label: 'tool call' },
  { from: 'remed', to: 'coord', curve: 90, label: 'final response' },
];
const HO_NAMES = { coord: 'Coordinator', research: 'Research agent', risk: 'Risk Assessment agent', remed: 'Remediation agent' };
const HO_STEPS = [
  { holder: 'coord', title: 'Coordinator receives the request', body: '“Analyze CVE-2026-12345 and recommend how to fix it.”', edges: [] },
  { holder: 'coord', title: 'It decides research is needed', body: 'Different stages need different expertise, tools, permissions and system prompts.', edges: [] },
  { holder: 'research', kind: 'handoff', title: 'Handoff → Research agent', body: 'Control and responsibility for the next part of the task move to the specialist.', edges: ['coord>research'] },
  { holder: 'research', kind: 'tool', title: 'Research calls fetch_cve() — a tool call', body: 'A tool performs one specific function and returns data. The calling agent keeps control.', edges: ['research>tool'] },
  { holder: 'research', title: 'Research gathers vulnerability details', body: 'Findings are written to shared state so the next agent can use them.', edges: [], patch: { research_result: { description: 'Remote code execution vulnerability', affected_version: '1.2.0' } } },
  { holder: 'risk', kind: 'handoff', title: 'Handoff → Risk Assessment agent', body: 'The receiving agent becomes responsible for evaluating severity and impact.', edges: ['research>risk'] },
  { holder: 'risk', title: 'Risk Assessment scores the finding', body: 'Severity and business impact are evaluated.', edges: [], patch: { risk_score: 9.8 } },
  { holder: 'remed', kind: 'handoff', title: 'Handoff → Remediation agent', body: 'Responsibility moves again, together with the accumulated state.', edges: ['risk>remed'] },
  { holder: 'remed', title: 'Remediation suggests a fix', body: 'The specialist proposes the remediation.', edges: [], patch: { remediation: 'Upgrade to version 1.2.1' } },
  { holder: 'coord', kind: 'return', title: 'Coordinator returns the final response', body: 'Earlier agents’ state was retained, so the coordinator can resume and answer.', edges: ['remed>coord'] },
];

function HandoffPanel() {
  const stepper = useStepper(HO_STEPS.length, { interval: 2000, loop: false });
  const s = HO_STEPS[stepper.step];
  const upto = HO_STEPS.slice(0, stepper.step + 1);
  const state = Object.assign({ cve_id: 'CVE-2026-12345', research_result: null, risk_score: null, remediation: null }, ...upto.map((x) => x.patch || {}));
  const handoffs = upto.filter((x) => x.kind === 'handoff').length;
  const tools = upto.filter((x) => x.kind === 'tool').length;
  return html`<div class="v-stack">
    <${Diagram} nodes=${HO_NODES} edges=${HO_EDGES} width=${1000} height=${285} minWidth=${680} label="Multi-agent handoff chain"
      active=${s.kind === 'tool' ? [s.holder, 'tool'] : [s.holder]} activeEdges=${s.edges} />
    <div class="v-split">
      <div class="v-panel v-stack">
        <div aria-live="polite">
          <div class="v-row" style=${{ gap: '8px' }}>
            <span class="v-small v-muted">Step ${stepper.step + 1} of ${HO_STEPS.length}</span>
            ${s.kind === 'handoff' && html`<${Badge} tone="warn">control moves<//>`}
            ${s.kind === 'tool' && html`<${Badge} tone="info">control stays<//>`}
          </div>
          <h3 style=${{ margin: '4px 0', fontSize: '1em' }}>${s.title}</h3>
          <p class="v-small" style=${{ margin: 0, color: 'var(--text-2)' }}>${s.body}</p>
        </div>
        <${PlayControls} stepper=${stepper} labels=${HO_STEPS.map((x) => x.title)} />
        <${StatRow}>
          <${Stat} label="In control" value=${html`<span style=${{ fontSize: '15px' }}>${HO_NAMES[s.holder]}</span>`} tone="accent" />
          <${Stat} label="Handoffs" value=${handoffs} />
          <${Stat} label="Tool calls" value=${tools} />
        <//>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="database" size=${14} /> Shared state passed along</p>
        <pre class="v-code" style=${codeStyle}>${kv(state)}</pre>
      </div>
    </div>
  </div>`;
}

const OW_PER = 0.1;
const OW_SPLIT = 0.3;

function owPlan(workers, independent, narrow) {
  const base = Math.floor(100 / workers);
  const extra = 100 % workers;
  const rows = [];
  let from = 1;
  let t = OW_SPLIT;
  let end = OW_SPLIT;
  for (let k = 0; k < workers; k += 1) {
    const size = base + (k < extra ? 1 : 0);
    const start = independent ? OW_SPLIT : t;
    const finish = start + size * OW_PER;
    const range = `${from}–${from + size - 1}`;
    rows.push({ key: `w${k}`, label: `Worker ${k + 1}`, segments: [{ start, end: finish, label: narrow ? (workers <= 3 ? range : '') : `vulns ${range}`, title: `Worker ${k + 1}: vulnerabilities ${range}`, tone: 'info' }] });
    from += size;
    t = finish;
    end = Math.max(end, finish);
  }
  const agg = 0.3 + 0.05 * workers;
  rows.unshift({ key: 'orch', label: 'Orchestrator', segments: [{ start: 0, end: OW_SPLIT, label: 'split', tone: 'accent', title: 'Split into batches' }, { start: end, end: end + agg, label: 'aggregate', tone: 'accent', title: 'Aggregate worker results' }] });
  rows.unshift({ key: 'single', label: 'One agent', segments: [{ start: 0, end: 100 * OW_PER, label: narrow ? '1–100' : 'vulns 1–100, one after another', title: 'A single agent analysing all 100 findings sequentially', tone: 'muted', ghost: true }] });
  return { rows, total: end + agg };
}

function OrchestratorPanel() {
  const [workers, setWorkers] = useState(4);
  const [independent, setIndependent] = useState(true);
  const narrow = useNarrow();
  const { rows, total } = useMemo(() => owPlan(workers, independent, narrow), [workers, independent, narrow]);
  const single = 100 * OW_PER;
  const speedup = single / total;
  return html`<div class="v-stack">
    <div class="ctl-row">
      <${Slider} label="Worker agents" min=${1} max=${8} value=${workers} onChange=${setWorkers} hint="the guide uses 4 workers × 25 findings" />
      <${Toggle} label="Subtasks are independent" hint="otherwise each batch waits for the previous one" checked=${independent} onChange=${setIndependent} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="chart-no-axes-combined" size=${14} /> Analyse 100 vulnerabilities — wall-clock time</p>
      <${Timeline} rows=${rows} total=${11} ticks=${narrow ? 2 : 5} unit=${"\u00a0min"} labelWidth=${narrow ? '96px' : '118px'} markers=${[{ at: total, label: !narrow && total < 8.5 ? `done · ${total.toFixed(1)} min` : '', tone: speedup > 1 ? 'ok' : 'bad' }]} />
    </div>
    <${StatRow}>
      <${Stat} label="Wall-clock time" value=${`${total.toFixed(1)} min`} tone=${speedup > 1 ? 'ok' : 'bad'} />
      <${Stat} label="Speed-up vs one agent" value=${`${speedup.toFixed(1)}×`} hint=${`one agent: ${single.toFixed(0)} min`} tone=${speedup > 1 ? 'ok' : 'bad'} />
      <${Stat} label="LLM calls" value=${fmtInt(100 + workers + 2)} hint="100 analyses + setup + split/merge" />
    <//>
    <p class="v-note" style=${{ margin: 0 }}>Illustrative timings: 6 s per finding, plus orchestration overhead for splitting and aggregating.</p>
  </div>`;
}

function PatternsScene() {
  const [mode, setMode] = useState('handoff');
  return html`<div class="v-stack">
    <${Segmented} label="Pattern" value=${mode} onChange=${setMode}
      options=${[{ value: 'handoff', label: 'Multi-agent handoff', icon: 'arrow-right' }, { value: 'ow', label: 'Orchestrator-worker', icon: 'split' }]} />
    ${mode === 'handoff' ? html`<${HandoffPanel} />` : html`<${OrchestratorPanel} />`}
    <${Callout} icon="scale" title=${mode === 'handoff' ? 'Handoff:' : 'Orchestrator-worker:'}>
      ${mode === 'handoff'
        ? 'transfers control between specialists, usually sequentially. Every extra agent adds LLM calls, latency, state to manage and debugging effort — use it when specialisation measurably helps.'
        : 'the orchestrator keeps coordination while workers run in parallel. Parallelism only helps when subtasks genuinely are independent.'}
    <//>
  </div>`;
}

/* ------------------------------------------------ 3. state + checkpoints */

const WF = [
  { id: 'fetch', label: 'Fetch vulnerability data', patch: { cve_id: 'CVE-2026-12345' } },
  { id: 'research', label: 'Research vulnerability', patch: { research_result: { description: 'Remote code execution vulnerability', affected_version: '1.2.0' } } },
  { id: 'risk', label: 'Calculate risk score', patch: { risk_score: 9.8 } },
  { id: 'remediation', label: 'Generate remediation', patch: { remediation: 'Upgrade to version 1.2.1' } },
  { id: 'report', label: 'Generate report', patch: { final_report: 'ready' } },
];
const WF_INIT = { task_id: 'TASK-101', cve_id: null, research_result: null, risk_score: null, remediation: null, final_report: null };
const SAVERS = [
  { value: 'none', label: 'No checkpointer', where: 'nowhere' },
  { value: 'memory', label: 'InMemorySaver', where: 'process memory' },
  { value: 'postgres', label: 'PostgreSQL saver', where: 'PostgreSQL (durable)' },
];
const CK_START = { done: 0, alive: true, failed: false, failedOnce: false, checkpoints: [], executed: 0, redone: 0, note: '' };

function stateAfter(k) {
  const s = { ...WF_INIT };
  WF.slice(0, k).forEach((st) => Object.assign(s, st.patch));
  s.current_step = k < WF.length ? WF[k].id : 'done';
  return s;
}

function ckRun(sim, saver, failStep4) {
  if (!sim.alive || sim.failed || sim.done >= WF.length) return sim;
  if (failStep4 && sim.done === 3 && !sim.failedOnce) {
    return { ...sim, failed: true, failedOnce: true, executed: sim.executed + 1, note: '“Generate remediation” failed — for example, the LLM API timed out.' };
  }
  const done = sim.done + 1;
  return { ...sim, done, executed: sim.executed + 1, wiped: false, checkpoints: saver === 'none' ? sim.checkpoints : [...sim.checkpoints, done], note: '' };
}

function ckCrash(sim, saver) {
  const notes = {
    none: 'Process crashed. Nothing was persisted, so all progress is gone.',
    memory: 'Process crashed. InMemorySaver kept its checkpoints inside that process — they died with it.',
    postgres: 'Process crashed. The checkpoints are safe in PostgreSQL.',
  };
  return { ...sim, alive: false, failed: false, wiped: saver === 'memory' && sim.checkpoints.length > 0, checkpoints: saver === 'memory' ? [] : sim.checkpoints, note: notes[saver] };
}

function ckResume(sim) {
  const latest = sim.checkpoints.length ? sim.checkpoints[sim.checkpoints.length - 1] : 0;
  const lost = Math.max(0, sim.done - latest);
  return {
    ...sim, alive: true, failed: false, done: latest, redone: sim.redone + lost,
    note: latest
      ? `Restored checkpoint #${latest} for thread_id “user-101”. Resuming at “${WF[latest] ? WF[latest].label : 'done'}”.`
      : `No checkpoint to restore — starting again from step 1${lost ? ` (${lost} completed step${lost > 1 ? 's' : ''} must be redone)` : ''}.`,
  };
}

const CK_LOOK = {
  done: { icon: 'check-circle', tone: 'ok', text: 'done' },
  saved: { icon: 'database', tone: 'info', text: 'in a checkpoint' },
  lost: { icon: 'x-circle', tone: 'bad', text: 'lost' },
  failed: { icon: 'alert-triangle', tone: 'bad', text: 'FAILED' },
  next: { icon: 'circle-dot', tone: 'accent', text: 'next' },
  pending: { icon: 'circle', tone: 'muted', text: 'pending' },
};

function CheckpointScene() {
  const [saver, setSaver] = useState('postgres');
  const [failStep4, setFailStep4] = useState(true);
  const [sim, setSim] = useState(CK_START);
  const reset = () => setSim(CK_START);
  const status = (i) => {
    if (!sim.alive) return i < sim.done ? (sim.checkpoints.includes(i + 1) ? 'saved' : 'lost') : 'pending';
    if (i < sim.done) return 'done';
    if (i === sim.done) return sim.failed ? 'failed' : 'next';
    return 'pending';
  };
  const finished = sim.alive && sim.done >= WF.length;
  const where = SAVERS.find((x) => x.value === saver).where;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 20px' }}>
      <${Segmented} label="Checkpointer" value=${saver} onChange=${(v) => { setSaver(v); reset(); }} options=${SAVERS.map((x) => ({ value: x.value, label: x.label }))} />
      <${Toggle} label="Step 4 fails once" hint="like the guide’s recovery example" checked=${failStep4} onChange=${(v) => { setFailStep4(v); reset(); }} />
    </div>
    <div class="v-row">
      <${Button} icon="step-forward" variant="primary" onClick=${() => setSim(ckRun(sim, saver, failStep4))} disabled=${!sim.alive || sim.failed || finished}>Run next step<//>
      <${Button} icon="zap" onClick=${() => setSim(ckCrash(sim, saver))} disabled=${!sim.alive || finished || sim.done === 0}>Crash the process<//>
      <${Button} icon="refresh-cw" onClick=${() => setSim(ckResume(sim))} disabled=${sim.alive && !sim.failed}>${sim.alive ? 'Resume from checkpoint' : 'Restart & resume'}<//>
      <${Button} icon="rotate-ccw" variant="ghost" onClick=${reset}>Reset<//>
    </div>
    <div class="v-split">
      <div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="workflow" size=${14} /> Workflow — thread_id “user-101”</p>
        <div style=${{ display: 'grid', gap: '6px' }}>
          ${WF.map((st, i) => {
            const look = CK_LOOK[status(i)];
            return html`<div key=${st.id} style=${{ ...panelBox, display: 'flex', alignItems: 'center', gap: '10px', borderColor: status(i) === 'failed' || status(i) === 'lost' ? 'var(--bad)' : 'var(--border)' }}>
              <span style=${{ color: tone(look.tone), display: 'inline-flex' }}><${Icon} name=${look.icon} size=${16} /></span>
              <span style=${{ flex: 1, fontSize: '14px' }}>Step ${i + 1}: ${st.label}</span>
              <${Badge} tone=${look.tone}>${look.text}<//>
            </div>`;
          })}
        </div>
        <div aria-live="polite">${sim.note
          ? html`<${Callout} icon=${sim.alive ? 'info' : 'alert-triangle'} tone=${sim.alive ? 'info' : 'bad'}>${sim.note}<//>`
          : finished && html`<${Callout} icon="check-circle" tone="ok" title="Workflow complete.">${sim.redone ? `${sim.redone} completed step${sim.redone > 1 ? 's were' : ' was'} executed again because progress was lost.` : 'No completed work had to be repeated.'}<//>`}
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="cpu" size=${14} /> Runtime state (process memory)</p>
          ${sim.alive
            ? html`<pre class="v-code" style=${codeStyle}>${kv(stateAfter(sim.done))}</pre>`
            : html`<p class="v-small" style=${{ margin: 0, color: 'var(--bad)' }}>Process is down — the in-memory state is gone.</p>`}
        </div>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="database" size=${14} /> Checkpoints · stored in ${where}</p>
          ${sim.checkpoints.length
            ? html`<div class="v-row" style=${{ gap: '6px' }}>${sim.checkpoints.map((c) => html`<span key=${c} class="v-chip is-on" style=${{ '--tone': 'var(--accent-2)', fontSize: '12.5px' }}>#${c} after “${WF[c - 1].label}”</span>`)}</div>`
            : html`<p class="v-small" style=${{ margin: 0, color: sim.wiped ? 'var(--bad)' : 'var(--muted)' }}>${saver === 'none' ? 'No checkpointer configured — nothing is saved between steps.' : sim.wiped ? 'None — the crash wiped the in-memory checkpoints.' : 'No checkpoints yet.'}</p>`}
        </div>
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Step executions" value=${sim.executed} hint="including failed attempts" />
      <${Stat} label="Completed steps lost" value=${sim.redone} hint="work that must run again" tone=${sim.redone ? 'bad' : 'ok'} />
      <${Stat} label="Checkpoints saved" value=${sim.checkpoints.length} tone="info" />
    <//>
    <p class="v-note" style=${{ margin: 0 }}>Try: run three steps, crash, then restart with each checkpointer. InMemorySaver is fine for experiments; production needs durable storage.</p>
  </div>`;
}

/* ------------------------------------------------ 4. human-in-the-loop */

const HITL_PATTERNS = [
  { value: 'approval', label: 'Approval', payload: { question: 'Approve production remediation?', recommendation: 'Upgrade to version 1.2.1' } },
  { value: 'edit', label: 'Review & edit', payload: { question: 'Review and edit the remediation before it runs.', recommendation: 'Upgrade to version 1.2.1' } },
  { value: 'input', label: 'Human input', payload: { question: 'Which maintenance window should I use for this server?' } },
];
const HITL_PRE = ['AI agent identifies the vulnerability', 'Risk Assessment agent determines severity', 'Remediation agent generates a plan'];
const WINDOWS = ['Saturday 02:00–04:00', 'Sunday 01:00–03:00'];
const HITL_START = { phase: 'idle', pre: 0, runs: 0, tickets: 0, decision: null };

function HitlScene() {
  const [pattern, setPattern] = useState('approval');
  const [sideEffect, setSideEffect] = useState(true);
  const [idem, setIdem] = useState(false);
  const [sim, setSim] = useState(HITL_START);
  const [plan, setPlan] = useState('Upgrade PROD-101 to version 1.2.1');
  const reset = () => { setSim(HITL_START); setPlan('Upgrade PROD-101 to version 1.2.1'); };
  const p = HITL_PATTERNS.find((x) => x.value === pattern);
  useInterval(() => {
    if (sim.pre + 1 < HITL_PRE.length) setSim({ ...sim, pre: sim.pre + 1 });
    else setSim({ ...sim, pre: HITL_PRE.length, phase: 'paused', runs: 1, tickets: sideEffect ? 1 : 0 });
  }, sim.phase === 'running' ? 650 : null);
  const start = () => setSim({ ...HITL_START, phase: 'running' });
  const resume = (value, outcome) => setSim({
    ...sim, phase: 'done', runs: sim.runs + 1, tickets: sim.tickets + (sideEffect && !idem ? 1 : 0), decision: { value, outcome },
  });
  const pyValue = (v) => (v === true ? 'True' : v === false ? 'False' : JSON.stringify(v));
  const ticketCall = idem ? 'create_change_ticket(\n        idempotency_key="CVE-2026-12345-PROD-101")' : 'create_change_ticket()';
  const payloadLines = Object.entries(p.payload).map(([k, v]) => `        "${k}": ${k === 'recommendation' ? 'state["remediation"]' : JSON.stringify(v)}`);
  const nodeCode = [
    'def approval_node(state):',
    sideEffect ? '    # side effect BEFORE interrupt — re-runs on resume' : null,
    sideEffect ? `    ${ticketCall}` : null,
    '    answer = interrupt({',
    payloadLines.join(',\n'),
    '    })',
    '    return {"approved": answer}',
  ].filter(Boolean).join('\n');
  const rows = [
    ...HITL_PRE.map((label, i) => ({ label, st: sim.phase === 'idle' ? 'pending' : i < sim.pre || sim.phase !== 'running' ? 'done' : i === sim.pre ? 'running' : 'pending' })),
    { label: 'Approval node: interrupt()', st: sim.phase === 'paused' ? 'paused' : sim.phase === 'done' ? 'done' : 'pending' },
    { label: sim.decision?.outcome === 'stop' ? 'Stop — or request a revised plan' : 'Execute the remediation', st: sim.phase === 'done' ? (sim.decision.outcome === 'stop' ? 'stopped' : 'done') : 'pending' },
  ];
  const ST = { pending: ['circle', 'muted'], running: ['loader-circle', 'warn'], done: ['check-circle', 'ok'], paused: ['pause', 'warn'], stopped: ['ban', 'bad'] };

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 20px' }}>
      <${Segmented} label="HITL pattern" value=${pattern} onChange=${(v) => { setPattern(v); reset(); }} options=${HITL_PATTERNS.map((x) => ({ value: x.value, label: x.label }))} />
      <div class="v-row" style=${{ gap: '10px 20px' }}>
        <${Toggle} label="Side effect before interrupt" hint="creates a change ticket" checked=${sideEffect} onChange=${(v) => { setSideEffect(v); reset(); }} />
        <${Toggle} label="Idempotency key" hint="backend drops duplicates" checked=${idem} onChange=${(v) => { setIdem(v); reset(); }} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="workflow" size=${14} /> Workflow</p>
        <div style=${{ display: 'grid', gap: '6px' }}>
          ${rows.map((r, i) => html`<div key=${i} style=${{ ...panelBox, display: 'flex', alignItems: 'center', gap: '10px', borderColor: r.st === 'paused' ? 'var(--warn)' : 'var(--border)' }}>
            <span style=${{ color: tone(ST[r.st][1]), display: 'inline-flex' }}><${Icon} name=${ST[r.st][0]} size=${16} /></span>
            <span style=${{ flex: 1, fontSize: '14px' }}>${i + 1}. ${r.label}</span>
            ${r.st === 'paused' && html`<${Badge} tone="warn">paused<//>`}
          </div>`)}
        </div>
        <div aria-live="polite">
          ${sim.phase === 'idle' && html`<${Button} icon="play" variant="primary" onClick=${start}>Run workflow<//>`}
          ${sim.phase === 'running' && html`<p class="v-small v-muted" style=${{ margin: 0 }}>Agents are working…</p>`}
          ${sim.phase === 'paused' && html`<div style=${{ ...panelBox, borderColor: 'var(--warn)' }}>
            <div class="v-row" style=${{ gap: '8px', marginBottom: '8px' }}><${Icon} name="user-check" size=${16} /><strong style=${{ fontSize: '14px' }}>Security administrator</strong></div>
            <p style=${{ margin: '0 0 8px', fontSize: '14px' }}>${pattern === 'approval' ? 'Do you approve upgrading production server PROD-101?' : p.payload.question}</p>
            ${pattern === 'approval' && html`<div class="v-row">
              <${Button} icon="check" variant="primary" onClick=${() => resume(true, 'execute')}>Approve<//>
              <${Button} icon="x" onClick=${() => resume(false, 'stop')}>Reject<//>
            </div>`}
            ${pattern === 'edit' && html`<div class="v-stack" style=${{ gap: '8px' }}>
              <label class="sr-only" for="hitl-plan">Remediation plan</label>
              <input id="hitl-plan" value=${plan} onInput=${(e) => setPlan(e.currentTarget.value)}
                style=${{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--text)', font: '13px var(--font-mono)' }} />
              <div class="v-row">
                <${Button} icon="check" variant="primary" onClick=${() => resume({ approved: true, plan }, 'execute')}>Approve edited plan<//>
                <${Button} icon="x" onClick=${() => resume({ approved: false }, 'stop')}>Reject<//>
              </div>
            </div>`}
            ${pattern === 'input' && html`<div class="v-row">
              ${WINDOWS.map((w) => html`<${Button} key=${w} icon="calendar" onClick=${() => resume(w, 'execute')}>${w}<//>`)}
            </div>`}
          </div>`}
          ${sim.phase === 'done' && html`<${Callout} icon=${sim.tickets > 1 ? 'alert-triangle' : sim.decision.outcome === 'stop' ? 'ban' : 'check-circle'}
            tone=${sim.tickets > 1 ? 'bad' : sim.decision.outcome === 'stop' ? 'warn' : 'ok'}
            title=${sim.tickets > 1 ? `Duplicate side effect: ${sim.tickets} change tickets.` : sim.decision.outcome === 'stop' ? 'Rejected — the workflow stops.' : 'Resumed and executed.'}>
            Resuming re-ran the approval node from its beginning${sideEffect ? (idem ? '; the idempotency key let the backend ignore the repeated ticket request.' : ', so the code before interrupt() ran twice.') : '.'} Record who answered and validate the value.
          <//>`}
        </div>
        ${sim.phase !== 'idle' && html`<${Button} icon="rotate-ccw" variant="ghost" onClick=${reset}>Reset<//>`}
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="code" size=${14} /> The approval node</p>
          <pre class="v-code" style=${codeStyle}>${nodeCode}</pre>
          <p class="v-note">Needs a checkpointer and a stable thread_id — the paused run waits there until input arrives.</p>
        </div>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="send" size=${14} /> Your app resumes the graph</p>
          <pre class="v-code" style=${codeStyle}>${sim.phase === 'done' ? `graph.invoke(\n    Command(resume=${pyValue(sim.decision.value)}),\n    config={"configurable": {"thread_id": "user-101"}}\n)` : '# waiting for the human…'}</pre>
        </div>
        <${StatRow}>
          <${Stat} label="Approval node runs" value=${sim.runs} />
          <${Stat} label="Change tickets" value=${sim.tickets} tone=${sim.tickets > 1 ? 'bad' : sim.tickets ? 'ok' : undefined} />
        <//>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 5. stop conditions */

const STOP_TABLE = [
  { id: 'done', cond: 'Task completed', ex: 'Vulnerability report completed' },
  { id: 'iter', cond: 'Maximum iterations', ex: 'Maximum 10 agent iterations' },
  { id: 'tokens', cond: 'Token limit', ex: 'Maximum 20,000 tokens' },
  { id: 'time', cond: 'Time limit', ex: 'Maximum 2 minutes' },
  { id: 'tool', cond: 'Tool failure', ex: 'CVE API unavailable' },
  { id: 'human', cond: 'Human rejection', ex: 'Admin rejects remediation' },
  { id: 'conf', cond: 'Confidence threshold', ex: 'Insufficient evidence to prioritize' },
  { id: 'safety', cond: 'Safety violation', ex: 'Unauthorized production modification' },
];
const STOP_SCENARIOS = [
  { value: 'loop', label: 'Info stays incomplete', event: null },
  { value: 'done', label: 'Report completes', event: { at: 5, id: 'done', text: 'Enough information — vulnerability report completed.' } },
  { value: 'tool', label: 'CVE API down', event: { at: 3, id: 'tool', text: 'CVE API unavailable — a critical dependency failed.' } },
  { value: 'human', label: 'Admin rejects', event: { at: 6, id: 'human', text: 'Remediation proposed — the administrator rejects it.' } },
  { value: 'conf', label: 'Weak evidence', event: { at: 7, id: 'conf', text: 'Confidence 0.4 is below the 0.7 threshold — insufficient evidence to prioritize.' } },
  { value: 'safety', label: 'Unsafe action', event: { at: 4, id: 'safety', text: 'Next action would modify production without authorization.' } },
];
const ITER_TOKENS = 2600;
const ITER_SECONDS = 14;

function stopRun(scn, maxIter, budget, limit) {
  const log = [];
  let tokens = 0;
  let secs = 0;
  for (let i = 1; i < 100; i += 1) {
    if (tokens + ITER_TOKENS > budget) return { log, stop: 'tokens', why: `Another iteration would push usage to ${fmtInt(tokens + ITER_TOKENS)} tokens — over the ${fmtInt(budget)} budget.` };
    if (secs + ITER_SECONDS > limit) return { log, stop: 'time', why: `Another iteration would run past the ${limit}-second deadline.` };
    tokens += ITER_TOKENS;
    secs += ITER_SECONDS;
    const ev = scn.event && scn.event.at === i ? scn.event : null;
    log.push({ i, tokens, secs, text: ev ? ev.text : `Searched vulnerability database ${String.fromCharCode(64 + i)} — information still incomplete.` });
    if (ev) return { log, stop: ev.id, why: ev.text };
    if (i >= maxIter) return { log, stop: 'iter', why: `Reached the maximum of ${maxIter} iterations.` };
  }
  return { log, stop: 'iter', why: '' };
}

function StopScene() {
  const [scn, setScn] = useState('loop');
  const [maxIter, setMaxIter] = useState(10);
  const [budget, setBudget] = useState(20000);
  const [limit, setLimit] = useState(120);
  const run = useMemo(() => stopRun(STOP_SCENARIOS.find((s) => s.value === scn), maxIter, budget, limit), [scn, maxIter, budget, limit]);
  const stepper = useStepper(run.log.length + 1, { interval: 650, loop: false });
  const k = Math.min(stepper.step, run.log.length);
  const last = k ? run.log[k - 1] : { i: 0, tokens: 0, secs: 0 };
  const ended = k === run.log.length;
  const reset = (fn) => (v) => { fn(v); stepper.reset(); };
  const hit = (id) => ended && run.stop === id;
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} size="sm" label="Scenario" value=${scn} onChange=${reset(setScn)} options=${STOP_SCENARIOS.map((s) => ({ value: s.value, label: s.label }))} />
      <${PlayControls} stepper=${stepper} />
    </div>
    <div class="ctl-row">
      <${Slider} label="Max iterations" min=${3} max=${15} value=${maxIter} onChange=${reset(setMaxIter)} />
      <${Slider} label="Token budget" min=${5000} max=${40000} step=${1000} value=${budget} onChange=${reset(setBudget)} format=${fmtInt} />
      <${Slider} label="Time limit" min=${30} max=${240} step=${10} value=${limit} onChange=${reset(setLimit)} format=${(v) => `${v} s`} />
    </div>
    <div class="v-split">
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="gauge" size=${14} /> Budgets used — after iteration ${last.i}</p>
          <${Bars} labelWidth="96px" max=${1} items=${[
            { key: 'it', label: 'Iterations', value: last.i / maxIter, valueLabel: `${last.i}/${maxIter}`, color: hit('iter') ? 'bad' : undefined },
            { key: 'tk', label: 'Tokens', value: last.tokens / budget, valueLabel: `${Math.round((last.tokens / budget) * 100)}%`, color: hit('tokens') ? 'bad' : undefined },
            { key: 'tm', label: 'Time', value: last.secs / limit, valueLabel: `${last.secs}s`, color: hit('time') ? 'bad' : undefined },
          ]} />
          <p class="v-note">Each iteration costs about ${fmtInt(ITER_TOKENS)} tokens and ${ITER_SECONDS} s (illustrative). Budgets are checked before starting the next iteration.</p>
        </div>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="list" size=${14} /> Agent log</p>
          <div style=${{ display: 'grid', gap: '4px', fontSize: '13px', minHeight: '96px' }} aria-live="polite">
            ${run.log.slice(Math.max(0, k - 4), k).map((e) => html`<div key=${e.i}><span class="v-mono v-muted">#${e.i}</span> ${e.text}</div>`)}
            ${!k && html`<div class="v-muted">Press play to start the agent.</div>`}
            ${ended && html`<div style=${{ marginTop: '4px' }}><${Badge} tone=${run.stop === 'done' ? 'ok' : 'bad'}>${run.stop === 'done' ? 'finished' : 'stopped'}<//> ${run.why}</div>`}
          </div>
        </div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="ban" size=${14} /> Stop conditions</p>
        <div style=${{ display: 'grid', gap: '4px' }}>
          ${STOP_TABLE.map((r) => html`<div key=${r.id} style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '8px', alignItems: 'center', padding: '5px 8px', borderRadius: '8px',
            border: `1px solid ${hit(r.id) ? tone(r.id === 'done' ? 'ok' : 'bad') : 'transparent'}`, background: hit(r.id) ? `color-mix(in srgb, ${tone(r.id === 'done' ? 'ok' : 'bad')} 12%, transparent)` : 'transparent' }}>
            <div style=${{ minWidth: 0 }}>
              <div style=${{ fontSize: '13.5px', fontWeight: 600 }}>${r.cond}</div>
              <div class="v-muted" style=${{ fontSize: '12px' }}>${r.ex}</div>
            </div>
            ${hit(r.id) && html`<${Badge} tone=${r.id === 'done' ? 'ok' : 'bad'}>fired<//>`}
          </div>`)}
        </div>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Know when to stop trying.">Stop conditions bound cost, latency and risk, and make every run end in a defined state.<//>
  </div>`;
}

/* ------------------------------------------------ 6. error recovery */

const FAILURES = [
  { value: 'timeout', label: 'API timeout', ex: 'The CVE API takes too long.' },
  { value: 'rate', label: 'HTTP 429', ex: 'The API is rate limiting us.' },
  { value: 'json', label: 'Malformed JSON', ex: 'The LLM returns JSON that fails validation.' },
  { value: 'auth', label: 'HTTP 401', ex: 'Authentication failure — a permanent error.' },
  { value: 'crash', label: 'Workflow crash', ex: 'The application restarts during step 4.' },
];
const LADDER = [
  { label: 'Retry', icon: 'repeat' },
  { label: 'Fallback', icon: 'git-branch' },
  { label: 'Recover from checkpoint', icon: 'database' },
  { label: 'Human intervention', icon: 'user-check' },
  { label: 'Fail safely', icon: 'shield' },
];
const JITTER = [1.3, 0.7, 1.15, 0.85];

function recover(kind, { maxAttempts, recoverAfter, fallback, jitter }) {
  const segs = [];
  let t = 0;
  const add = (row, dur, label, tn, ghost) => {
    segs.push({ row, start: t, end: t + dur, label, tone: tn, ghost, title: `${label} (${dur.toFixed(1)} s)` });
    t += dur;
  };
  if (kind === 'auth') {
    add('Primary API', 0.4, '401', 'bad');
    return { segs, t, attempts: 1, waited: 0, level: 3, tried: [], skipped: [0, 1, 2], text: 'Permanent error: retrying a 401 won’t help. Stop and request a credential correction.' };
  }
  if (kind === 'json') {
    add('LLM call', 1.2, 'malformed', 'bad');
    add('LLM call', 0.3, 'validate', 'warn');
    add('LLM call', 1.2, 'repaired ✓', 'ok');
    return { segs, t, attempts: 2, waited: 0, level: 0, tried: [], skipped: [], text: 'Schema validation caught the bad output; a retry with a repair instruction returned valid JSON.' };
  }
  if (kind === 'crash') {
    add('Workflow', 2.4, 'steps 1–3 ✓', 'ok');
    add('Workflow', 0.6, 'crash', 'bad');
    add('Workflow', 0.9, 'restart', 'muted', true);
    add('Workflow', 0.8, 'restore', 'info');
    add('Workflow', 1.6, 'steps 4–5 ✓', 'ok');
    return { segs, t, attempts: '—', waited: 0, level: 2, tried: [], skipped: [0, 1], text: 'Restored the last checkpoint and resumed at step 4 — steps 1–3 were not repeated.' };
  }
  const failDur = kind === 'timeout' ? 3 : 0.4;
  let waited = 0;
  for (let a = 1; a <= maxAttempts; a += 1) {
    const ok = a > recoverAfter;
    add('Primary API', ok ? 0.8 : failDur, ok ? 'OK' : kind === 'timeout' ? 'timeout' : '429', ok ? 'ok' : 'bad');
    if (ok) return { segs, t, attempts: a, waited, level: 0, tried: [], skipped: [], text: `Attempt ${a} succeeded after ${waited.toFixed(1)} s of backoff.` };
    if (a < maxAttempts) {
      const w = 2 ** (a - 1) * (jitter ? JITTER[a - 1] : 1);
      add('Primary API', w, `wait ${w.toFixed(1)}s`, 'muted', true);
      waited += w;
    }
  }
  if (fallback) {
    add('Secondary API', 0.9, 'fallback OK', 'ok');
    return { segs, t, attempts: maxAttempts, waited, level: 1, tried: [0], skipped: [], text: `All ${maxAttempts} attempts failed; the secondary CVE API answered instead.` };
  }
  return { segs, t, attempts: maxAttempts, waited, level: 4, tried: [0, 1], skipped: [2, 3], text: 'Retries exhausted and no fallback: stop, preserve evidence and state, and report the failure (or park the task in a dead-letter queue).' };
}

function RecoveryScene() {
  const [kind, setKind] = useState('timeout');
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [recoverAfter, setRecoverAfter] = useState(2);
  const [fallback, setFallback] = useState(true);
  const [jitter, setJitter] = useState(false);
  const r = recover(kind, { maxAttempts, recoverAfter, fallback, jitter });
  const narrow = useNarrow();
  const rowNames = [...new Set(r.segs.map((s) => s.row))];
  const total = Math.max(4, Math.ceil(r.t));
  const transient = kind === 'timeout' || kind === 'rate';
  const f = FAILURES.find((x) => x.value === kind);
  const waits = Array.from({ length: Math.max(0, maxAttempts - 1) }, (_, i) => 2 ** i);
  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} size="sm" label="Failure" value=${kind} onChange=${setKind} options=${FAILURES.map((x) => ({ value: x.value, label: x.label }))} />
      <span class="v-small v-muted">${f.ex}</span>
    </div>
    ${transient && html`<div class="ctl-row">
      <${Slider} label="Max attempts" min=${2} max=${5} value=${maxAttempts} onChange=${setMaxAttempts} hint="the guide’s retry budget is 3" />
      <${Slider} label="Primary API recovers after" min=${0} max=${5} value=${recoverAfter} onChange=${setRecoverAfter} format=${(v) => (v >= 5 ? 'never' : `${v} failure${v === 1 ? '' : 's'}`)} hint="the first attempts fail" />
      <${Toggle} label="Fallback API available" hint="secondary_cve_api()" checked=${fallback} onChange=${setFallback} />
      <${Toggle} label="Add jitter" hint="spread out simultaneous retries" checked=${jitter} onChange=${setJitter} />
    </div>`}
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="clock" size=${14} /> What happens over time</p>
      <${Timeline} total=${total} ticks=${narrow ? 2 : 5} unit=${"\u00a0s"} labelWidth=${narrow ? '88px' : '112px'} rows=${rowNames.map((name) => ({ key: name, label: name, segments: r.segs.filter((s) => s.row === name) }))} />
      ${transient && html`<p class="v-note">Exponential backoff: wait 2^(attempt−1) s → ${waits.map((w) => `${w} s`).join(', ') || 'no retries'}${jitter ? ', each randomised ±30% (illustrative)' : ''}. Call durations are illustrative.</p>`}
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="list-tree" size=${14} /> Recovery hierarchy</p>
      <div class="v-row" style=${{ gap: '6px' }}>
        ${LADDER.map((l, i) => {
          const won = i === r.level;
          const tried = r.tried.includes(i);
          const skipped = r.skipped.includes(i) || i > r.level;
          return html`<span key=${l.label} class="v-row" style=${{ gap: '6px' }}>
            <span class=${cx('v-chip', won && 'is-on')} style=${{ '--tone': 'var(--ok)', color: skipped && !won ? 'var(--muted)' : undefined, borderStyle: skipped && !won ? 'dashed' : undefined, borderColor: tried ? 'var(--bad)' : undefined }}>
              <${Icon} name=${won ? 'check-circle' : tried ? 'x-circle' : l.icon} size=${14} />${i + 1}. ${l.label}
            </span>
            ${i < LADDER.length - 1 && html`<${Icon} name="chevron-right" size=${13} class="v-muted" />`}
          </span>`;
        })}
      </div>
      <div aria-live="polite" style=${{ marginTop: '10px' }}>
        <${Callout} icon=${r.level <= 2 ? 'check-circle' : r.level === 3 ? 'user-check' : 'shield'} tone=${r.level <= 2 ? 'ok' : 'warn'} title=${`${LADDER[r.level].label}:`}>${r.text}<//>
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Attempts" value=${r.attempts} />
      <${Stat} label="Time spent waiting" value=${`${r.waited.toFixed(1)} s`} />
      <${Stat} label="Total time" value=${`${r.t.toFixed(1)} s`} />
    <//>
    <${Callout} icon="lightbulb" title="Design recovery at the workflow level.">Also know: timeouts, retry budgets, circuit breakers (pause calls to an unhealthy service), dead-letter queues, compensation for completed steps, and observability.<//>
  </div>`;
}

export default [
  { id: 'architecture', title: 'Walk a production multi-agent workflow', icon: 'route', summary: 'Step through the guide’s vulnerability-remediation system and see where handoffs, workers, checkpoints, approval and recovery fit — then relabel it in LangGraph terms.', guide: ['8. Putting everything together', '7. Agent frameworks', '7.4 LangGraph architecture'], Component: ArchitectureScene },
  { id: 'patterns', title: 'Handoffs vs orchestrator-worker', icon: 'split', summary: 'Pass control along a chain of specialists, then fan 100 findings out to parallel workers and watch the wall-clock time change.', guide: ['1. Multi-agent handoffs', '2. Orchestrator-worker pattern'], Component: PatternsScene },
  { id: 'checkpoints', title: 'Crash, then resume from a checkpoint', icon: 'database', summary: 'Run the five-step workflow, inject a failure or crash the process, and compare no checkpointer, InMemorySaver and durable PostgreSQL.', guide: ['3. State and checkpoints', '6.3 Checkpoint recovery'], Component: CheckpointScene },
  { id: 'hitl', title: 'Pause for a human with interrupt()', icon: 'user-check', summary: 'Approve, edit or answer a paused workflow — and see why code before interrupt() must be idempotent when the node re-runs.', guide: ['4. Human-in-the-loop', 'Important LangGraph behavior', '6.4 Idempotency'], Component: HitlScene },
  { id: 'stop', title: 'Which stop condition fires first?', icon: 'ban', summary: 'Tune iteration, token and time budgets, add events such as an API outage or a rejection, and watch which guard ends the run.', guide: ['5. Stop conditions'], Component: StopScene },
  { id: 'recovery', title: 'Retry, fall back, restore, escalate', icon: 'refresh-cw', summary: 'Pick a failure from the guide’s table and follow the recovery hierarchy — exponential backoff, fallback API, checkpoint, human, fail safely.', guide: ['6. Error recovery', '6.1 Retry mechanism', '6.2 Fallback mechanism', '6.5 Error recovery strategies'], Component: RecoveryScene },
];
