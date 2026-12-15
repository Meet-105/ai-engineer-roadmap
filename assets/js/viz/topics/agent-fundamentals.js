import {
  html, useEffect, useMemo, useRef, useState, Icon, cx, tone,
  FlowStepper, Diagram, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Badge, PlayControls, useStepper, useInterval, useInView, PALETTE,
} from '../kit.js';
import { fmtInt, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared bits */

const STATUS = {
  pending: { label: 'pending', tone: 'muted' },
  running: { label: 'running', tone: 'warn' },
  done: { label: 'done', tone: 'ok' },
  skipped: { label: 'skipped', tone: 'muted' },
  waiting: { label: 'decided at runtime', tone: 'info' },
};

function StatusChip({ status }) {
  const s = STATUS[status];
  return html`<span class="vbadge" style=${{ '--tone': tone(s.tone), whiteSpace: 'nowrap', textDecoration: status === 'skipped' ? 'line-through' : undefined }}>${s.label}</span>`;
}

const codeStyle = { maxHeight: 'none', fontSize: '12px', padding: '8px 10px', marginTop: '6px' };

/* ------------------------------------------------ 1. big picture */

const BIG_NODES = [
  { id: 'user', x: 86, y: 100, w: 152, label: 'User request', sub: 'rebook a flight', icon: 'user', tone: 'muted' },
  { id: 'context', x: 290, y: 100, w: 172, label: 'Context builder', sub: 'what the LLM sees', icon: 'layers', tone: 'accent' },
  { id: 'planner', x: 490, y: 100, w: 148, label: 'Planner', sub: 'split into tasks', icon: 'list-checks', tone: 'violet' },
  { id: 'llm', x: 700, y: 100, w: 164, label: 'LLM (ReAct)', sub: 'Thought → Action', icon: 'brain', tone: 'info' },
  { id: 'reflect', x: 905, y: 100, w: 150, label: 'Reflection', sub: 'verify findings', icon: 'scan-eye', tone: 'pink' },
  { id: 'stm', x: 290, y: 240, w: 186, h: 62, shape: 'cylinder', label: 'Short-term memory', sub: 'task state + messages', icon: 'database', tone: 'info' },
  { id: 'compact', x: 490, y: 240, w: 140, label: 'Compaction', sub: 'shrink history', icon: 'minimize', tone: 'warn' },
  { id: 'tools', x: 700, y: 240, w: 172, label: 'Tool runtime', sub: 'booking + flight APIs', icon: 'wrench', tone: 'orange' },
  { id: 'ltm', x: 104, y: 370, w: 184, h: 62, shape: 'cylinder', label: 'Long-term memory', sub: 'reusable facts', icon: 'archive', tone: 'violet' },
  { id: 'report', x: 905, y: 370, w: 150, label: 'Final report', sub: 'for the analyst', icon: 'file-text', tone: 'ok' },
];
const BIG_EDGES = [
  { from: 'user', to: 'context' },
  { from: 'ltm', to: 'context', curve: -60, label: 'recall', labelDx: -14 },
  { from: 'context', to: 'planner' },
  { from: 'planner', to: 'llm' },
  { from: 'llm', to: 'tools', curve: 18, label: 'action', labelDx: -40 },
  { from: 'tools', to: 'llm', curve: 18, label: 'observation', labelDx: 52 },
  { from: 'llm', to: 'stm', label: 'update state' },
  { from: 'stm', to: 'context', label: 'history' },
  { from: 'stm', to: 'compact', both: true },
  { from: 'llm', to: 'reflect' },
  { from: 'reflect', to: 'planner', curve: 90, label: 'gaps → replan' },
  { from: 'reflect', to: 'report', label: 'complete' },
  { from: 'report', to: 'ltm', label: 'save reusable findings' },
];
const BIG_STEPS = [
  { title: 'Context engineering: load what matters', nodes: ['user', 'context', 'ltm'], edges: ['user>context', 'ltm>context'], body: 'The goal arrives: investigate a cancelled flight, identify affected passengers, find rebooking options, prepare a report. The context builder combines it with system instructions, tool definitions and relevant memories.' },
  { title: 'Planning: break the goal into tasks', nodes: ['context', 'planner'], edges: ['context>planner'], body: 'A planner turns the goal into smaller ordered tasks — fetch booking details, check the flight status, find an alternative flight — each with a status the runtime can update.' },
  { title: 'Tool calling: request an action', nodes: ['planner', 'llm', 'tools'], edges: ['planner>llm', 'llm>tools'], body: 'For the next task the LLM emits a structured tool call (a name plus JSON arguments). Your runtime — not the model — validates it and calls the booking or flight API.' },
  { title: 'Agent loop: observe, then decide again', nodes: ['tools', 'llm'], edges: ['tools>llm'], body: 'The tool result comes back as an observation. The LLM reads it and decides whether to call another tool or finish. The loop repeats until a stop condition is met.' },
  { title: 'ReAct: Thought → Action → Observation', nodes: ['llm', 'tools'], edges: ['llm>tools', 'tools>llm'], body: 'Each pass of the loop alternates reasoning with acting, so every next action can depend on what the previous observation revealed.' },
  { title: 'Short-term memory: track progress', nodes: ['llm', 'stm', 'context'], edges: ['llm>stm', 'stm>context'], body: 'Messages, tool results and task status live in thread-scoped state (a LangGraph checkpointer) and are fed into the next call, so the agent knows what it has already done.' },
  { title: 'Reflection: verify before finishing', nodes: ['llm', 'reflect', 'planner'], edges: ['llm>reflect', 'reflect>planner'], body: 'The agent checks its findings. Missing information sends it back to the planner for another round instead of returning an incomplete answer.' },
  { title: 'Context compaction: keep the window small', nodes: ['stm', 'compact', 'context'], edges: ['stm>compact', 'stm>context'], body: 'After many iterations the history is long. Compaction condenses it into findings, completed steps and pending tasks so the next call stays inside the context window.' },
  { title: 'Long-term memory: keep what is reusable', nodes: ['report', 'ltm'], edges: ['report>ltm'], body: 'Reusable findings or preferences (for example, a preferred report format) go to a persistent store (a LangGraph Store) that later conversations can search.' },
  { title: 'Final response', nodes: ['reflect', 'report', 'user'], edges: ['reflect>report'], body: 'The agent returns the investigation report. A real system also needs authorization, observability, retries, error handling and human approval for sensitive actions.' },
];

function BigPictureScene() {
  return html`<${FlowStepper} nodes=${BIG_NODES} edges=${BIG_EDGES} steps=${BIG_STEPS} width=${1000} height=${415} minWidth=${700}
    label="How the agent building blocks work together" />`;
}

/* ------------------------------------------------ 2. tool calling */

const SCHEMA_PARTS = [
  { n: 1, label: 'Tool name', value: '"name": "get_weather"' },
  { n: 2, label: 'What it does', value: '"description": "Get current weather for a city"' },
  { n: 3, label: 'Arguments', value: '"parameters": { city: string } · "required": ["city"]' },
];

const QUESTIONS = [
  { value: 'weather', label: 'Weather in Mumbai', text: 'What is the weather in Mumbai?' },
  { value: 'concept', label: 'Concept question', text: 'What does a tool schema tell you?' },
  { value: 'missing', label: 'City left out', text: 'What is the weather like right now?' },
];

const ACTORS = {
  user: { label: 'User', tone: 'muted', icon: 'user' },
  llm: { label: 'LLM', tone: 'info', icon: 'brain' },
  app: { label: 'Your app', tone: 'accent', icon: 'cog' },
  tool: { label: 'Tool', tone: 'warn', icon: 'wrench' },
};

function toolTrace(q, schema, validate) {
  const ask = QUESTIONS.find((x) => x.value === q).text;
  const steps = [{ actor: 'user', title: 'User asks', text: `“${ask}”`, msg: { role: 'user', content: ask } }];
  if (q === 'concept') {
    steps.push({ actor: 'llm', title: 'No tool needed — answers directly', text: '“A tool’s name, what it does and which arguments it accepts.”', msg: { role: 'assistant', content: 'name + description + arguments' }, outcome: 'ok' });
    return steps;
  }
  if (!schema) {
    steps.push({ actor: 'llm', title: 'No tool in context — cannot ask for one', text: '“I can’t check live weather; I only know my training data.” The model never learns get_weather exists.', msg: { role: 'assistant', content: 'cannot fetch live data' }, outcome: 'warn' });
    return steps;
  }
  const args = q === 'weather' ? { city: 'Mumbai' } : {};
  steps.push({ actor: 'llm', title: 'Decides to call get_weather', code: JSON.stringify({ name: 'get_weather', arguments: args }, null, 2), msg: { role: 'assistant', content: `tool_calls: get_weather(${q === 'weather' ? '"Mumbai"' : ''})` } });
  if (q === 'missing' && validate) {
    steps.push({ actor: 'app', title: 'Validation fails — tool is not executed', text: 'Schema check: required argument “city” is missing. The error goes back to the model as the tool result.', msg: { role: 'tool', content: '{"error": "city is required"}' }, outcome: 'warn' });
    steps.push({ actor: 'llm', title: 'Asks for the missing argument', text: '“Which city would you like the weather for?”', msg: { role: 'assistant', content: 'Which city?' }, outcome: 'ok' });
    return steps;
  }
  steps.push({ actor: 'app', title: q === 'weather' ? 'Validates arguments, then executes' : 'Executes without checking', code: q === 'weather' ? 'get_weather("Mumbai")' : 'get_weather(None)' });
  const result = { city: q === 'weather' ? 'Mumbai' : null, temperature: 29, condition: 'Cloudy' };
  steps.push({ actor: 'tool', title: 'Tool result', code: JSON.stringify(result, null, 2), msg: { role: 'tool', content: JSON.stringify(result) } });
  steps.push(q === 'weather'
    ? { actor: 'llm', title: 'Final answer', text: '“Mumbai is currently 29°C and cloudy.”', msg: { role: 'assistant', content: 'Mumbai is currently 29°C and cloudy.' }, outcome: 'ok' }
    : { actor: 'llm', title: 'Confident answer about… which city?', text: '“It is currently 29°C and cloudy.” The malformed call was executed blindly and produced a meaningless result.', msg: { role: 'assistant', content: 'It is 29°C and cloudy.' }, outcome: 'bad' });
  return steps;
}

const ROLE_TONE = { user: 'muted', assistant: 'info', tool: 'warn' };

function ToolCallingScene() {
  const [q, setQ] = useState('weather');
  const [schema, setSchema] = useState(true);
  const [validate, setValidate] = useState(true);
  const steps = useMemo(() => toolTrace(q, schema, validate), [q, schema, validate]);
  const stepper = useStepper(steps.length, { interval: 1800, loop: false });
  const cur = Math.min(stepper.step, steps.length - 1);
  const change = (fn) => (v) => { fn(v); stepper.reset(); };
  const msgs = steps.slice(0, cur + 1).filter((s) => s.msg).map((s) => s.msg);
  const last = steps[steps.length - 1];
  const finished = cur === steps.length - 1;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 20px' }}>
      <${Segmented} label="User question" value=${q} onChange=${change(setQ)} options=${QUESTIONS.map((x) => ({ value: x.value, label: x.label }))} />
      <div class="v-row" style=${{ gap: '10px 20px' }}>
        <${Toggle} label="Send tool schema" hint="tools=[get_weather]" checked=${schema} onChange=${change(setSchema)} />
        <${Toggle} label="Validate arguments" hint="before executing" checked=${validate} onChange=${change(setValidate)} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="route" size=${14} /> Who does what — step ${cur + 1} of ${steps.length}</p>
        <ol style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '8px' }}>
          ${steps.map((s, i) => {
            const a = ACTORS[s.actor];
            const future = i > cur;
            const outcomeTone = s.outcome === 'bad' ? 'bad' : s.outcome === 'warn' ? 'warn' : null;
            return html`<li key=${`${q}-${i}`} style=${{ padding: '8px 10px', borderRadius: '10px', border: `1px ${future ? 'dashed' : 'solid'} var(--border)`, background: future ? 'transparent' : 'var(--surface)',
              borderLeft: `3px solid ${future ? 'var(--border-strong)' : tone(outcomeTone || a.tone)}`, boxShadow: i === cur ? `0 0 0 1px ${tone(outcomeTone || a.tone)}` : 'none' }}>
              <div class="v-row" style=${{ gap: '8px' }}>
                <${Badge} tone=${future ? 'muted' : a.tone}><${Icon} name=${a.icon} size=${12} />${a.label}<//>
                <strong style=${{ fontSize: '14px', fontWeight: future ? 500 : 700, color: future ? 'var(--muted)' : undefined }}>${s.title}</strong>
              </div>
              ${!future && s.text && html`<div class="v-small" style=${{ marginTop: '4px', color: 'var(--text-2)' }}>${s.text}</div>`}
              ${!future && s.code && html`<pre class="v-code" style=${codeStyle}>${s.code}</pre>`}
            </li>`;
          })}
        </ol>
        <div style=${{ marginTop: '12px' }}><${PlayControls} stepper=${stepper} labels=${steps.map((s) => s.title)} /></div>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="message-square" size=${14} /> messages[] sent on the next call</p>
          <div style=${{ display: 'grid', gap: '6px' }}>
            ${msgs.map((m, i) => html`<div key=${i} class="v-row" style=${{ gap: '8px', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <span style=${{ flexShrink: 0 }}><${Badge} tone=${ROLE_TONE[m.role]}>${m.role}<//></span>
              <span class="v-mono" style=${{ fontSize: '12px', overflowWrap: 'anywhere' }}>${m.content}</span>
            </div>`)}
          </div>
          <p class="v-note">The runtime appends each tool result with role “tool”, then calls the LLM again with the whole list.</p>
        </div>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="file-code" size=${14} /> Tool schema in the request</p>
          ${schema
            ? html`<div style=${{ display: 'grid', gap: '6px' }}>
                ${SCHEMA_PARTS.map((p) => html`<div key=${p.n} style=${{ display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr)', gap: '8px', alignItems: 'start' }}>
                  <span style=${{ display: 'grid', placeItems: 'center', width: '22px', height: '22px', borderRadius: '50%', fontSize: '12px', fontWeight: 700, color: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}>${p.n}</span>
                  <div style=${{ minWidth: 0 }}>
                    <div style=${{ fontSize: '13px', fontWeight: 600 }}>${p.label}</div>
                    <div class="v-mono" style=${{ fontSize: '12px', color: 'var(--text-2)', overflowWrap: 'anywhere' }}>${p.value}</div>
                  </div>
                </div>`)}
              </div>
              <p class="v-note">Sent as a JSON schema in <span class="v-mono">tools=[{"type": "function", …}]</span> — all the model knows about the tool.</p>`
            : html`<p class="v-muted v-small" style=${{ margin: 0 }}>Not sent. Without a schema the model cannot know the tool exists, so it can only answer from what it already knows.</p>`}
        </div>
      </div>
    </div>
    <div aria-live="polite">
      ${finished
        ? html`<${Callout} icon=${last.outcome === 'bad' ? 'alert-triangle' : last.outcome === 'warn' ? 'info' : 'check-circle'} tone=${last.outcome === 'bad' ? 'bad' : last.outcome === 'warn' ? 'warn' : 'ok'}
            title=${last.outcome === 'bad' ? 'Never execute tool calls blindly.' : last.outcome === 'warn' ? 'No tool was executed.' : 'Done.'}>
            ${last.outcome === 'bad' ? 'Validate arguments and enforce authorization in your application before running anything the model asks for.'
              : last.outcome === 'warn' ? 'The model can only request tools it was told about, and your app decides whether a request is valid.'
              : 'The LLM chose; your application executed. The model itself never runs the tool.'}
          <//>`
        : html`<${Callout} icon="lightbulb" title="Press play or step forward.">The LLM only produces structured requests; your application runs the tool and returns the result.<//>`}
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. agent loop + ReAct */

const REACT_SCENARIOS = [
  { value: 'gujarat', label: 'Capital of Gujarat', question: 'What is the population of the capital of Gujarat?' },
  { value: 'flight', label: 'Flight and seats', question: 'Find the latest status of flight BL 482 and check whether a later flight has free seats.' },
  { value: 'failing', label: 'Failing API', question: 'Same flight request — but the flight-search API keeps timing out.' },
];

const KIND = {
  T: { label: 'Thought', tone: 'accent', node: 'thought', edge: 'observe>thought' },
  A: { label: 'Action', tone: 'warn', node: 'action', edge: 'thought>action' },
  O: { label: 'Observation', tone: 'info', node: 'observe', edge: 'action>observe' },
  F: { label: 'Final answer', tone: 'ok', node: 'final', edge: 'thought>final' },
  S: { label: 'Stopped', tone: 'bad', node: 'final', edge: 'thought>final' },
};

function reactTrace(kind, { limit, maxIter, detectLoops }) {
  if (kind === 'gujarat') {
    return [
      { k: 'T', text: 'I need to identify the capital of Gujarat.' },
      { k: 'A', text: 'search("Capital of Gujarat")' },
      { k: 'O', text: 'Gandhinagar is the capital of Gujarat.' },
      { k: 'T', text: 'Now I need the population of Gandhinagar.' },
      { k: 'A', text: 'search("Gandhinagar population")' },
      { k: 'O', text: 'Population information retrieved.' },
      { k: 'T', text: 'I have enough information to answer.' },
      { k: 'F', text: 'Gandhinagar is the capital of Gujarat. Its population is … (check the census year and geographic definition before quoting a figure).' },
    ];
  }
  if (kind === 'flight') {
    return [
      { k: 'T', text: 'I need the flight’s status.' },
      { k: 'A', text: 'get_flight_status("BL 482")' },
      { k: 'O', text: 'BL 482 is cancelled.' },
      { k: 'T', text: 'I need a later flight with free seats.' },
      { k: 'A', text: 'search_flights(origin="Lisbon", destination="Amsterdam", after="10:15")' },
      { k: 'O', text: 'BL 486 at 12:40 has 4 free seats.' },
      { k: 'T', text: 'I have enough information.' },
      { k: 'F', text: 'Final response: BL 482 is cancelled; BL 486 at 12:40 has 4 free seats.' },
    ];
  }
  const out = [
    { k: 'T', text: 'I need the flight’s status.' },
    { k: 'A', text: 'get_flight_status("BL 482")' },
    { k: 'O', text: 'BL 482 is cancelled.' },
  ];
  const cap = limit ? maxIter : 20;
  let iter = 1;
  let fails = 0;
  for (;;) {
    if (detectLoops && fails >= 3) {
      out.push({ k: 'S', text: 'Loop detected: the same failing call was repeated 3 times. Stop, report the partial result and escalate.' });
      break;
    }
    if (iter >= cap) {
      out.push(limit
        ? { k: 'S', text: `Maximum of ${maxIter} iterations reached. Return what is known and say the seat availability is unknown.` }
        : { k: 'S', text: 'Still looping after 20 iterations — nothing stops it. Every retry burns tokens, time and API quota.', runaway: true });
      break;
    }
    out.push({ k: 'T', text: fails ? 'That call failed. Try the flight search again.' : 'I need a later flight with free seats.' });
    out.push({ k: 'A', text: 'search_flights(origin="Lisbon", destination="Amsterdam", after="10:15")' });
    out.push({ k: 'O', text: 'Error: request timed out.', err: true });
    iter += 1;
    fails += 1;
  }
  return out;
}

function ringNodes(end) {
  const final = !end ? { label: 'Final answer', sub: 'task complete', icon: 'check-circle', tone: 'ok' }
    : end.runaway ? { label: 'No exit', sub: 'keeps looping', icon: 'repeat', tone: 'bad' }
    : end.k === 'S' ? { label: 'Stopped', sub: 'guard triggered', icon: 'ban', tone: 'bad' }
    : { label: 'Final answer', sub: 'task complete', icon: 'check-circle', tone: 'ok' };
  return [
    { id: 'final', x: 74, y: 125, w: 140, ...final },
    { id: 'thought', x: 252, y: 125, w: 160, label: 'Thought', sub: 'plan the next step', icon: 'brain', tone: 'accent' },
    { id: 'action', x: 452, y: 50, w: 150, label: 'Action', sub: 'call a tool', icon: 'wrench', tone: 'warn' },
    { id: 'observe', x: 452, y: 200, w: 150, label: 'Observation', sub: 'read the result', icon: 'eye', tone: 'info' },
  ];
}
const RING_EDGES = [
  { from: 'thought', to: 'action' },
  { from: 'action', to: 'observe' },
  { from: 'observe', to: 'thought' },
  { from: 'thought', to: 'final' },
];

function ReActScene() {
  const [kind, setKind] = useState('gujarat');
  const [limit, setLimit] = useState(true);
  const [maxIter, setMaxIter] = useState(6);
  const [detectLoops, setDetectLoops] = useState(false);
  const trace = useMemo(() => reactTrace(kind, { limit, maxIter, detectLoops }), [kind, limit, maxIter, detectLoops]);
  const stepper = useStepper(trace.length, { interval: 1100, loop: false });
  const cur = Math.min(stepper.step, trace.length - 1);
  const shown = trace.slice(0, cur + 1);
  const e = trace[cur];
  const reset = (fn) => (v) => { fn(v); stepper.reset(); };
  const logRef = useRef(null);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [cur, kind]);
  const iterations = shown.filter((x) => x.k === 'A').length;
  const errors = shown.filter((x) => x.err).length;
  const end = trace[trace.length - 1];
  const nodes = useMemo(() => ringNodes(cur === trace.length - 1 ? end : null), [cur, trace]);
  const done = cur === trace.length - 1;
  const status = !done ? 'running' : end.k === 'F' ? 'answered' : end.runaway ? 'runaway' : 'stopped';
  const sc = REACT_SCENARIOS.find((s) => s.value === kind);
  const rootRef = useRef(null);
  const inView = useInView(rootRef, '0px');
  const autoStarted = useRef(false);
  useEffect(() => {
    if (inView && !autoStarted.current && !prefersReducedMotion()) {
      autoStarted.current = true;
      stepper.play();
    }
    if (!inView && stepper.playing) stepper.pause();
  }, [inView]);

  return html`<div class="v-stack" ref=${rootRef}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Scenario" value=${kind} onChange=${reset(setKind)} options=${REACT_SCENARIOS.map((s) => ({ value: s.value, label: s.label }))} />
      <${PlayControls} stepper=${stepper} labels=${trace.map((x) => KIND[x.k].label)} />
    </div>
    ${kind === 'failing' && html`<div class="v-panel">
      <div class="ctl-row">
        <${Toggle} label="Maximum-iteration limit" hint="a production must-have" checked=${limit} onChange=${reset(setLimit)} />
        ${limit
          ? html`<${Slider} label="Max iterations" min=${2} max=${12} value=${maxIter} onChange=${reset(setMaxIter)} />`
          : html`<p class="v-small" style=${{ margin: 0, color: 'var(--muted)' }}>Max iterations: no limit — nothing forces the loop to end.</p>`}
        <${Toggle} label="Loop detection" hint="stop after 3 identical failures" checked=${detectLoops} onChange=${reset(setDetectLoops)} />
      </div>
    </div>`}
    <div class="v-panel" style=${{ fontSize: '14.5px' }}><strong>User:</strong> ${sc.question}</div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="list" size=${14} /> Trace</p>
        <ol ref=${logRef} aria-live="polite" tabindex="0" aria-label="ReAct trace" style=${{ listStyle: 'none', margin: 0, padding: '0 4px 0 0', display: 'grid', gap: '6px', alignContent: 'start', minHeight: '220px', maxHeight: '330px', overflowY: 'auto' }}>
          ${shown.map((x, i) => html`<li key=${i} style=${{ display: 'grid', gridTemplateColumns: '104px minmax(0, 1fr)', gap: '8px', alignItems: 'baseline' }}>
            <span><${Badge} tone=${x.err ? 'bad' : KIND[x.k].tone}>${KIND[x.k].label}<//></span>
            <span class=${cx(x.k === 'A' && 'v-mono')} style=${{ fontSize: x.k === 'A' ? '12.5px' : '14px', overflowWrap: 'anywhere', fontWeight: i === cur ? 600 : 400,
              color: x.err ? 'var(--bad)' : i === cur ? 'var(--text)' : 'var(--text-2)' }}>${x.text}</span>
          </li>`)}
        </ol>
      </div>
      <div class="v-stack">
        <${Diagram} nodes=${nodes} edges=${RING_EDGES} width=${540} height=${250} minWidth=${330} label="ReAct cycle"
          active=${[KIND[e.k].node]} activeEdges=${cur === 0 ? [] : [KIND[e.k].edge]} />
        <${StatRow}>
          <${Stat} label="Iterations" value=${iterations} tone="accent" />
          <${Stat} label="Failed calls" value=${errors} tone=${errors ? 'bad' : undefined} />
          <${Stat} label="Status" value=${status} tone=${status === 'answered' ? 'ok' : status === 'running' ? 'info' : 'bad'} />
        <//>
      </div>
    </div>
    <${Callout} icon="lightbulb" title="Agent loop vs ReAct:">
      the loop is the execution mechanism (call, observe, repeat until a stop condition); ReAct is the reason-then-act pattern running inside it.
      In production, log concise rationales and tool observations rather than exposing private chain-of-thought.
    <//>
  </div>`;
}

/* ------------------------------------------------ 4. planning + reflection */

const PLAN_TYPES = [
  { value: 'fixed', label: 'Fixed', note: 'Steps are set before execution and don’t change — fine when the workflow is predictable.' },
  { value: 'dynamic', label: 'Dynamic', note: 'The next step depends on what the previous step observed.' },
  { value: 'hier', label: 'Hierarchical', note: 'A large goal splits into subgoals, which split into tasks.' },
];
const FIXED_TASKS = ['Fetch customer', 'Fetch orders', 'Calculate total', 'Generate report'];
const HIER = [
  { goal: 'Data ingestion', tasks: ['PDF parsing', 'Cleaning', 'Chunking'] },
  { goal: 'Retrieval', tasks: ['Embeddings', 'Vector search', 'Reranking'] },
  { goal: 'Generation', tasks: ['Context construction', 'LLM generation', 'Evaluation'] },
];
const PLAN_TOTAL = { fixed: 4, dynamic: 3, hier: 9 };
const PLAN_GOAL = { fixed: 'Generate a customer order report', dynamic: 'Rebook a cancelled flight', hier: 'Build a RAG application' };

function planRows(type, done, running, seat) {
  const st = (i) => (i < done ? 'done' : i === done && running ? 'running' : 'pending');
  if (type === 'fixed') return FIXED_TASKS.map((t, i) => ({ key: t, depth: 0, task: t, status: st(i) }));
  if (type === 'dynamic') {
    const rows = [
      { key: 'a', depth: 0, task: 'Check flight status', status: st(0) },
      { key: 'b', depth: 0, task: 'Search later flights', status: st(1) },
    ];
    if (done < 2) rows.push({ key: 'c', depth: 1, task: 'If a seat exists → hold the seat, else → search for alternative routes', status: 'waiting' });
    else {
      rows.push({ key: 'yes', depth: 1, task: 'Seat found → hold the seat', status: seat ? st(2) : 'skipped' });
      rows.push({ key: 'no', depth: 1, task: 'No seat → search for alternative routes', status: seat ? 'skipped' : st(2) });
    }
    return rows;
  }
  const rows = [];
  let i = 0;
  HIER.forEach((g) => {
    const start = i;
    const end = i + g.tasks.length;
    rows.push({ key: g.goal, depth: 0, goal: true, task: g.goal, status: done >= end ? 'done' : done > start || (running && done === start) ? 'running' : 'pending' });
    g.tasks.forEach((t) => {
      rows.push({ key: t, depth: 1, task: t, status: st(i) });
      i += 1;
    });
  });
  return rows;
}

function PlanPanel() {
  const [type, setType] = useState('dynamic');
  const [seat, setSeat] = useState(true);
  const [done, setDone] = useState(0);
  const [running, setRunning] = useState(false);
  const total = PLAN_TOTAL[type];
  useInterval(() => {
    if (done + 1 >= total) {
      setDone(total);
      setRunning(false);
    } else setDone(done + 1);
  }, running ? 850 : null);
  const reset = () => { setDone(0); setRunning(false); };
  const rows = planRows(type, done, running, seat);
  const meta = PLAN_TYPES.find((p) => p.value === type);
  return html`<div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
    <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list-checks" size=${14} /> Planning looks forward</p>
    <${Segmented} size="sm" label="Plan type" value=${type} onChange=${(v) => { setType(v); reset(); }} options=${PLAN_TYPES.map((p) => ({ value: p.value, label: p.label }))} />
    <p class="v-small v-muted" style=${{ margin: 0 }}>${meta.note}</p>
    ${type === 'dynamic' && html`<${Toggle} label="Later flight has seats" hint="what step 2 will observe" checked=${seat} onChange=${(v) => { setSeat(v); reset(); }} />`}
    <div style=${{ border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--surface)', padding: '8px 10px' }}>
      <div class="v-mono v-muted" style=${{ fontSize: '12px', marginBottom: '6px' }}>goal: “${PLAN_GOAL[type]}”</div>
      <div style=${{ display: 'grid', gap: '5px' }} aria-live="polite">
        ${rows.map((r) => html`<div key=${`${type}-${r.key}`} style=${{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'space-between', paddingLeft: `${r.depth * 18}px` }}>
          <span style=${{ fontSize: '13.5px', fontWeight: r.goal ? 700 : 500, minWidth: 0, color: r.status === 'skipped' ? 'var(--muted)' : undefined, textDecoration: r.status === 'skipped' ? 'line-through' : undefined }}>${r.depth ? '↳ ' : ''}${r.task}</span>
          <${StatusChip} status=${r.status} />
        </div>`)}
      </div>
    </div>
    <div class="v-row">
      <${Button} icon=${running ? 'pause' : 'play'} variant="primary" onClick=${() => (done >= total ? (reset(), setRunning(true)) : setRunning(!running))}>${running ? 'Pause' : done >= total ? 'Run again' : 'Execute plan'}<//>
      <${Button} icon="step-forward" onClick=${() => setDone(Math.min(total, done + 1))} disabled=${running || done >= total}>Step<//>
      <${Button} icon="rotate-ccw" variant="ghost" onClick=${reset}>Reset<//>
    </div>
  </div>`;
}

const CHECKS = [
  { q: 'Did I compare both databases?', r1: 'Yes', r2: 'Yes' },
  { q: 'Did I cover indexing?', r1: 'Yes', r2: 'Yes' },
  { q: 'Did I compare filtering capabilities?', r1: 'Partially', r2: 'Yes' },
  { q: 'Did I discuss operational complexity?', r1: 'No', r2: 'Yes' },
  { q: 'Is the recommendation supported?', r1: 'Not sufficiently', r2: 'Yes' },
];
const CHECK_SCORE = { Yes: 1, Partially: 0.5, 'Not sufficiently': 0.5, No: 0 };
const CHECK_TONE = { Yes: 'ok', Partially: 'warn', 'Not sufficiently': 'warn', No: 'bad' };

function ReflectPanel() {
  const [round, setRound] = useState(1);
  const [checked, setChecked] = useState(false);
  const [threshold, setThreshold] = useState(0.8);
  const answers = CHECKS.map((c) => (round === 1 ? c.r1 : c.r2));
  const score = answers.reduce((a, r) => a + CHECK_SCORE[r], 0) / answers.length;
  const pass = score >= threshold - 1e-9;
  const gaps = answers.filter((r) => r !== 'Yes').length;
  return html`<div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
    <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="scan-eye" size=${14} /> Reflection looks backward</p>
    <div style=${{ border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--surface)', padding: '8px 10px' }}>
      <div class="v-row" style=${{ justifyContent: 'space-between' }}>
        <strong style=${{ fontSize: '14px' }}>Draft v${round}: pgvector vs Pinecone</strong>
        <${Badge} tone=${round === 1 ? 'muted' : 'ok'}>${round === 1 ? 'first attempt' : 'after re-retrieval'}<//>
      </div>
      <div style=${{ display: 'grid', gap: '5px', marginTop: '8px' }}>
        ${CHECKS.map((c, i) => html`<div key=${c.q} style=${{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
          <span style=${{ fontSize: '13.5px' }}>${i + 1}. ${c.q}</span>
          ${checked ? html`<${Badge} tone=${CHECK_TONE[answers[i]]}>${answers[i]}<//>` : html`<span class="v-muted v-small">?</span>`}
        </div>`)}
      </div>
    </div>
    <${Slider} label="Evaluator threshold" min=${0.5} max=${1} step=${0.05} value=${threshold} onChange=${setThreshold} format=${(v) => v.toFixed(2)}
      hint="if score < threshold → revise; else → return" />
    <div aria-live="polite">
      ${!checked
        ? html`<p class="v-small v-muted" style=${{ margin: 0 }}>The agent has a draft. Ask it to evaluate its own output.</p>`
        : html`<${Callout} icon=${pass ? (gaps ? 'alert-triangle' : 'check-circle') : 'refresh-cw'} tone=${pass ? (gaps ? 'warn' : 'ok') : 'info'}
            title=${`Score ${score.toFixed(2)} ${pass ? '≥' : '<'} ${threshold.toFixed(2)}.`}>
            ${pass
              ? gaps ? `Returned — but with ${gaps} known gaps. A low bar lets an incomplete comparison through.` : 'Every check passes, so the improved answer is returned.'
              : 'Required action: retrieve operational-complexity information and update the comparison.'}
          <//>`}
    </div>
    <div class="v-row">
      ${!checked && html`<${Button} icon="scan-eye" variant="primary" onClick=${() => setChecked(true)}>Reflect on draft<//>`}
      ${checked && !pass && html`<${Button} icon="search" variant="primary" onClick=${() => { setRound(2); setChecked(false); }}>Retrieve & revise<//>`}
      <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => { setRound(1); setChecked(false); }}>Reset<//>
    </div>
    <p class="v-note" style=${{ margin: 0 }}>Scores are illustrative: Yes = 1, Partially / Not sufficiently = 0.5, No = 0.</p>
  </div>`;
}

function PlanReflectScene() {
  return html`<div class="v-stack">
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <${PlanPanel} />
      <${ReflectPanel} />
    </div>
    <${Callout} icon="alert-triangle" tone="warn" title="Reflection is not proof.">
      An LLM can confidently approve its own wrong answer. Back it with deterministic validation, tests, database checks, grounded retrieval, external evaluators or human review.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. short-term + long-term memory */

const THREAD1 = [
  { role: 'user', text: 'I am building a RAG application.' },
  { role: 'assistant', text: 'Which vector database are you using?' },
  { role: 'user', text: 'PostgreSQL with pgvector.' },
  { role: 'assistant', text: 'What embedding model are you using?' },
  { role: 'user', text: 'all-MiniLM-L6-v2.' },
  { role: 'user', text: 'What chunk size should I use?' },
];
const THREAD2 = [{ role: 'user', text: 'Write the retrieval code for my RAG app.' }];

const MEM_TYPE_TONE = { semantic: 'info', episodic: 'bad', procedural: 'accent', preference: 'warn' };
const OLD_MEMORIES = [
  { id: 'lang', type: 'preference', text: 'preferred_language = Python', rel: 0.82 },
  { id: 'style', type: 'preference', text: 'Likes practical code examples', rel: 0.71 },
  { id: 'gradio', type: 'episodic', text: 'Hit a Gradio / huggingface-hub version conflict', rel: 0.22 },
  { id: 'deploy', type: 'procedural', text: 'Deploy: evaluate → validate retrieval → check API config → deploy', rel: 0.34 },
];
const NEW_MEMORIES = [
  { id: 'db', type: 'semantic', text: 'Uses PostgreSQL with pgvector', rel: 0.91 },
  { id: 'emb', type: 'semantic', text: 'Embedding model: all-MiniLM-L6-v2', rel: 0.88 },
];
const REL_CUTOFF = 0.5;
const LTM_STAGES = ['Extraction', 'Storage', 'Retrieval', 'Context injection'];

function MemoryScene() {
  const [stage, setStage] = useState(1);
  const [stm, setStm] = useState(true);
  const [ltm, setLtm] = useState(true);
  const thread = stage === 3 ? THREAD2 : THREAD1;
  const store = ltm ? (stage >= 2 ? [...NEW_MEMORIES, ...OLD_MEMORIES] : OLD_MEMORIES) : [];
  const recalled = stage === 3 && ltm ? store.filter((m) => m.rel >= REL_CUTOFF) : [];
  const activeStages = stage === 2 ? [0, 1] : stage === 3 && ltm ? [2, 3] : [];

  const history = stage === 3 ? null : stm;
  const chips = [
    { label: 'System instructions', on: true },
    stage === 3
      ? { label: stm ? 'Thread 2 history: empty' : 'No history', on: false, plain: stm }
      : { label: stm ? '5 earlier turns' : 'No history', on: stm },
    ...recalled.map((m) => ({ label: m.text, on: true, tone: MEM_TYPE_TONE[m.type] })),
    { label: `“${thread[thread.length - 1].text}”`, on: true, tone: 'accent' },
  ];
  let reply;
  if (stage < 3) {
    reply = history
      ? { tone: 'ok', icon: 'check-circle', title: 'Answers in context:', text: 'chunk-size advice for your RAG app on PostgreSQL + pgvector with all-MiniLM-L6-v2 — nothing is asked twice.' }
      : { tone: 'bad', icon: 'x-circle', title: 'Re-asks:', text: '“Which vector database and embedding model are you using?” The model only received the last message.' };
  } else if (recalled.length) {
    reply = { tone: 'ok', icon: 'check-circle', title: 'Personalised:', text: 'Python retrieval code against pgvector, embedding queries with all-MiniLM-L6-v2, shown as a practical example.' };
  } else {
    reply = { tone: 'bad', icon: 'x-circle', title: 'Starts from zero:', text: '“Which language, database and embedding model do you use?” A new thread has empty short-term state.' };
  }

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 20px' }}>
      <${Segmented} label="Moment in time" value=${stage} onChange=${setStage}
        options=${[{ value: 1, label: '1 · Thread 1 (today)' }, { value: 2, label: '2 · Thread 1 ends' }, { value: 3, label: '3 · Thread 2 (next week)' }]} />
      <div class="v-row" style=${{ gap: '10px 20px' }}>
        <${Toggle} label="Short-term memory" hint="thread state (checkpointer)" checked=${stm} onChange=${setStm} />
        <${Toggle} label="Long-term memory" hint="cross-thread store" checked=${ltm} onChange=${setLtm} />
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="message-circle" size=${14} /> ${stage === 3 ? 'Thread 2 — a new conversation' : 'Thread 1 — the ongoing conversation'}</p>
        <div style=${{ display: 'grid', gap: '6px' }}>
          ${thread.map((m, i) => {
            const isLast = i === thread.length - 1;
            const inContext = isLast || (stage < 3 && stm);
            return html`<div key=${`${stage}-${i}`} style=${{ justifySelf: m.role === 'user' ? 'end' : 'start', maxWidth: '85%', padding: '6px 10px', borderRadius: '12px', fontSize: '13.5px',
              background: !inContext ? 'transparent' : m.role === 'user' ? 'color-mix(in srgb, var(--phase) 14%, var(--surface))' : 'var(--surface)',
              border: `1px ${inContext ? 'solid' : 'dashed'} ${isLast ? 'var(--phase)' : inContext ? 'var(--border)' : 'var(--border-strong)'}`,
              color: inContext ? undefined : 'var(--muted)' }}>${m.text}</div>`;
          })}
        </div>
        <div>
          <p class="v-small v-muted" style=${{ margin: '0 0 6px' }}>Context sent with the last message:</p>
          <div class="v-row" style=${{ gap: '6px' }}>
            ${chips.map((c, i) => html`<span key=${i} class=${cx('v-chip', c.on && 'is-on')} style=${{ '--tone': tone(c.tone || 'muted'), fontSize: '12.5px',
              ...(c.on ? {} : { color: 'var(--muted)', borderStyle: 'dashed', background: 'transparent', fontStyle: c.plain ? 'italic' : undefined, textDecoration: c.plain ? undefined : 'line-through' }) }}>${c.label}</span>`)}
          </div>
        </div>
        <div aria-live="polite"><${Callout} icon=${reply.icon} tone=${reply.tone} title=${reply.title}>${reply.text}<//></div>
      </div>
      <div class="v-panel v-stack" style=${{ alignContent: 'start' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="archive" size=${14} /> Long-term memory store</p>
        <div class="v-row" style=${{ gap: '4px' }}>
          ${LTM_STAGES.map((s, i) => html`<span key=${s} class="v-row" style=${{ gap: '4px' }}>
            <span class=${cx('v-chip', activeStages.includes(i) && 'is-on')} style=${{ '--tone': 'var(--phase)', fontSize: '12.5px', padding: '3px 8px' }}>${i + 1}. ${s}</span>
            ${i < LTM_STAGES.length - 1 && html`<${Icon} name="chevron-right" size=${13} class="v-muted" />`}
          </span>`)}
        </div>
        ${!ltm
          ? html`<p class="v-muted v-small" style=${{ margin: 0 }}>No store configured — nothing survives the end of a thread.</p>`
          : stage === 3
            ? html`<div>
                <p class="v-small v-muted" style=${{ margin: '0 0 8px' }}>Search by relevance to “${THREAD2[0].text}” — only memories above ${REL_CUTOFF} are injected.</p>
                <${Bars} labelWidth="230px" max=${1} items=${store.map((m) => ({ key: m.id, label: m.text, value: m.rel, dim: m.rel < REL_CUTOFF, color: m.rel >= REL_CUTOFF ? MEM_TYPE_TONE[m.type] : 'muted', valueLabel: m.rel.toFixed(2) }))} />
                <p class="v-note">Relevance scores are illustrative.</p>
              </div>`
            : html`<div style=${{ display: 'grid', gap: '6px' }}>
                ${store.map((m) => {
                  const isNew = NEW_MEMORIES.includes(m);
                  return html`<div key=${m.id} class="v-row" style=${{ gap: '8px', flexWrap: 'nowrap', padding: '6px 8px', borderRadius: '8px', background: 'var(--surface)', border: `1px solid ${isNew ? 'var(--phase)' : 'var(--border)'}` }}>
                    <span style=${{ flexShrink: 0 }}><${Badge} tone=${MEM_TYPE_TONE[m.type]}>${m.type}<//></span>
                    <span style=${{ fontSize: '13px', minWidth: 0, flex: 1 }}>${m.text}</span>
                    ${isNew && html`<${Badge} tone="warn">new<//>`}
                  </div>`;
                })}
                ${stage === 2
                  ? html`<pre class="v-code" style=${{ ...codeStyle, marginTop: '2px' }}>${'{ "type": "semantic",\n  "key": "vector_database",\n  "value": "PostgreSQL with pgvector" }'}</pre>
                    <p class="v-note" style=${{ margin: 0 }}>Not stored: the one-off chunk-size question — not worth remembering.</p>`
                  : html`<p class="v-note" style=${{ margin: 0 }}>Memories from earlier sessions. Thread 1’s new facts aren’t stored until the thread ends.</p>`}
              </div>`}
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <${Callout} icon="history" tone="info" title="Short-term:">the current thread’s messages and state, kept by the application and re-sent each call — not stored inside the model.<//>
      <${Callout} icon="archive" tone="violet" title="Long-term:">selected facts in an external store, searched and injected only when relevant — with privacy, updates and deletion to manage.<//>
    </div>
  </div>`;
}

/* ------------------------------------------------ 6. context engineering + compaction */

const RAG_MODES = [
  { value: 'all', label: 'Send all 10,000 docs', chain: ['User query', 'All 10,000 documents', 'LLM', 'Answer'], tokens: 10000 * 1000 + 600 },
  { value: 'top10', label: 'Vector search: top 10', chain: ['User query', 'Query processing', 'Vector search', 'Top 10 documents', 'Construct context', 'LLM', 'Answer'], tokens: 10 * 1000 + 600 },
  { value: 'top3', label: 'Rerank → top 3 chunks', chain: ['User query', 'Query processing', 'Vector search', 'Top 10 documents', 'Reranking', 'Top 3 chunks', 'Construct context', 'LLM', 'Answer with citations'], tokens: 3 * 400 + 600 },
];
const RAG_WINDOW = 128000;

const CW_LIMIT = 32000;
const CW_MAX = 30;
const CW_PINNED = 1500;
const CW_TOOLS = 2000;
const CW_USER = 150;
const CW_RESERVE = 4000;
const CW_KEEP = 3;
const CW_SUMMARY = { summary: 650, state: 420, external: 260 };
const TECHNIQUES = [
  { value: 'summary', label: 'Summarization' },
  { value: 'state', label: 'Structured state' },
  { value: 'external', label: 'Externalize' },
];
const iterSize = (i) => 1100 + ((i * 389) % 600);
const ITER_WHAT = ['', 'booking details', 'connecting flight', 'flight status', 'later flights', 'seat availability'];
const iterLabel = (i) => `Retrieved ${ITER_WHAT[i] || 'additional metadata'}`;
const CW_FACTS = [
  { id: 'objective', label: 'Objective: rebook booking BK-10045', src: 'user' },
  { id: 'constraint', label: 'Constraint: don’t assume the passenger accepted the new flight', src: 'user' },
  { id: 'connection', label: 'Connection: BL 911 to Oslo at 18:30', src: 2 },
  { id: 'status', label: 'BL 482 status: cancelled', src: 3 },
  { id: 'later', label: 'Later flights: retrieved', src: 4 },
  { id: 'seat', label: 'Alternative: BL 486 at 12:40, 4 seats', src: 5 },
  { id: 'security', label: 'Security rules and authorization limits', src: 'pinned' },
];
const CW_START = { n: 0, firstRaw: 1, userKept: true, summary: null, note: '' };

function cwHistory(s, technique) {
  const items = [];
  if (s.summary) items.push({ kind: 'summary', size: CW_SUMMARY[technique] });
  if (s.userKept) items.push({ kind: 'user', size: CW_USER });
  for (let i = s.firstRaw; i <= s.n; i += 1) items.push({ kind: 'iter', i, size: iterSize(i) });
  return items;
}
const cwTotal = (s, technique) => CW_PINNED + CW_TOOLS + CW_RESERVE + cwHistory(s, technique).reduce((a, b) => a + b.size, 0);
const cwCanCompact = (s) => s.n - CW_KEEP >= s.firstRaw;

function cwCompact(s) {
  if (!cwCanCompact(s)) return s;
  const upTo = Math.max(s.firstRaw - 1, s.n - CW_KEEP);
  const facts = new Set(s.summary ? s.summary.facts : []);
  if (s.userKept) {
    facts.add('objective');
    facts.add('constraint');
  }
  CW_FACTS.forEach((f) => typeof f.src === 'number' && f.src >= s.firstRaw && f.src <= upTo && facts.add(f.id));
  return { ...s, userKept: false, firstRaw: upTo + 1, summary: { upTo, facts: [...facts] } };
}

function cwTruncate(s, technique) {
  const items = cwHistory(s, technique);
  const total = items.reduce((a, b) => a + b.size, 0);
  let dropped = 0;
  const next = { ...s };
  for (const it of items) {
    if (dropped >= total / 2) break;
    dropped += it.size;
    if (it.kind === 'summary') next.summary = null;
    else if (it.kind === 'user') next.userKept = false;
    else next.firstRaw = it.i + 1;
  }
  return next;
}

function factStatus(f, s) {
  if (f.src === 'pinned') return 'pinned';
  const inSummary = !!s.summary && s.summary.facts.includes(f.id);
  if (f.src === 'user') return s.userKept || inSummary ? 'kept' : 'lost';
  if (f.src > s.n) return 'unknown';
  return f.src >= s.firstRaw || inSummary ? 'kept' : 'lost';
}
const FACT_LOOK = {
  pinned: { icon: 'lock', tone: 'info', text: 'kept outside history' },
  kept: { icon: 'check-circle', tone: 'ok', text: 'available' },
  lost: { icon: 'x-circle', tone: 'bad', text: 'lost' },
  unknown: { icon: 'circle', tone: 'muted', text: 'not found yet' },
};

function summaryText(s, technique) {
  const has = (id) => s.summary.facts.includes(id);
  const done = s.summary.upTo ? `iterations 1–${s.summary.upTo}` : 'none yet';
  if (technique === 'state') {
    const findings = {};
    if (has('status')) findings.flight_status = 'Cancelled';
    if (has('connection')) findings.connection = 'BL 911 18:30';
    if (has('seat')) findings.alternative = 'BL 486 12:40';
    return JSON.stringify({ goal: has('objective') ? 'Rebook booking BK-10045' : null, completed_steps: [done], findings, pending_steps: ['Check connecting flight BL 911', 'Generate report'] }, null, 2);
  }
  if (technique === 'external') {
    return [
      `Full tool outputs → PostgreSQL table "findings" (${done})`,
      'Notes → artifacts/bk-10045.md',
      `In context: ${has('objective') ? 'goal, ' : ''}key findings, pending steps + these references`,
    ].join('\n');
  }
  const f = [has('status') && 'BL 482: cancelled', has('connection') && 'Connection: BL 911 at 18:30', has('later') && 'Later flights: retrieved', has('seat') && 'Alternative: BL 486 at 12:40'].filter(Boolean);
  return [
    has('objective') ? 'TASK: Rebook booking BK-10045.' : 'TASK: ??? (objective was lost)',
    `FINDINGS: ${f.length ? f.join('; ') : 'none yet'}`,
    `COMPLETED: ${done}`,
    'PENDING: check that BL 486 lands in time for BL 911; prepare rebooking recommendation',
    has('constraint') && 'IMPORTANT: Do not assume the passenger has accepted the new flight.',
  ].filter(Boolean).join('\n');
}

function RagPanel() {
  const [mode, setMode] = useState('top3');
  const m = RAG_MODES.find((x) => x.value === mode);
  const fits = m.tokens <= RAG_WINDOW;
  const rel = m.tokens / RAG_MODES[2].tokens;
  return html`<div class="v-panel v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <span class="v-small"><strong>User:</strong> “What is the refund policy for product X?” <span class="v-muted">— the knowledge base has 10,000 documents.</span></span>
      <${Segmented} size="sm" label="How context is built" value=${mode} onChange=${setMode} options=${RAG_MODES.map((x) => ({ value: x.value, label: x.label }))} />
    </div>
    <div class="v-row" style=${{ gap: '4px' }}>
      ${m.chain.map((c, i) => html`<span key=${c} class="v-row" style=${{ gap: '4px' }}>
        <span class="v-chip is-on" style=${{ '--tone': c.startsWith('All') ? 'var(--bad)' : 'var(--phase)', fontSize: '12.5px', padding: '3px 8px' }}>${c}</span>
        ${i < m.chain.length - 1 && html`<${Icon} name="arrow-right" size=${13} class="v-muted" />`}
      </span>`)}
    </div>
    <${StatRow}>
      <${Stat} label="Tokens sent to the LLM" value=${fmtInt(m.tokens)} tone=${fits ? 'ok' : 'bad'} />
      <${Stat} label="Fits a 128K window?" value=${fits ? 'Yes' : 'No'} tone=${fits ? 'ok' : 'bad'} />
      <${Stat} label="Input cost vs top-3" value=${rel < 1.05 ? '1×' : `${fmtInt(rel)}×`} hint="same price per token" />
    <//>
    <p class="v-note" style=${{ margin: 0 }}>${mode === 'all'
      ? 'Too many tokens, higher cost and latency, and mostly irrelevant text that can confuse the model.'
      : mode === 'top10' ? 'Much smaller — but still several documents the model doesn’t need.' : 'Only the most relevant chunks reach the model, so it can answer with citations.'} Token sizes are illustrative (1,000 per document, 400 per chunk).</p>
  </div>`;
}

const SEG_COLORS = { pinned: PALETTE[0], tools: PALETTE[5], user: PALETTE[3], summary: PALETTE[2], reserve: PALETTE[4] };

function CompactionPanel() {
  const [s, setS] = useState(CW_START);
  const [technique, setTechnique] = useState('summary');
  const [auto, setAuto] = useState(false);
  const total = cwTotal(s, technique);
  const over = total > CW_LIMIT;
  const scale = Math.max(total, CW_LIMIT);
  const run = (k) => {
    let next = { ...s, note: '' };
    for (let j = 0; j < k; j += 1) {
      if (next.n >= CW_MAX || cwTotal(next, technique) > CW_LIMIT) break;
      next = { ...next, n: next.n + 1 };
      if (auto && cwTotal(next, technique) > 0.8 * CW_LIMIT && cwCanCompact(next)) next = { ...cwCompact(next), note: `Auto-compacted at iteration ${next.n}: usage crossed 80%.` };
    }
    setS(next);
  };
  const segs = [
    { key: 'pinned', label: 'System + security rules', size: CW_PINNED, color: SEG_COLORS.pinned },
    { key: 'tools', label: 'Tool definitions', size: CW_TOOLS, color: SEG_COLORS.tools },
    ...cwHistory(s, technique).map((it) => (it.kind === 'iter'
      ? { key: `i${it.i}`, label: `Iteration ${it.i}`, size: it.size, color: it.i % 2 ? PALETTE[1] : 'color-mix(in srgb, #22c3d6 62%, var(--surface))' }
      : { key: it.kind, label: it.kind === 'user' ? 'User request' : 'Compacted summary', size: it.size, color: SEG_COLORS[it.kind] })),
    { key: 'reserve', label: 'Output allowance', size: CW_RESERVE, color: SEG_COLORS.reserve },
  ];
  const raw = [];
  for (let i = s.firstRaw; i <= s.n; i += 1) raw.push(i);
  const shownRaw = raw.slice(-4);
  const facts = CW_FACTS.map((f) => ({ ...f, status: factStatus(f, s) }));
  const known = facts.filter((f) => f.status !== 'unknown');
  const keptCount = known.filter((f) => f.status !== 'lost').length;

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '10px 18px' }}>
      <div class="v-row">
        <${Button} icon="step-forward" variant="primary" onClick=${() => run(1)} disabled=${over || s.n >= CW_MAX}>Run iteration<//>
        <${Button} icon="repeat" onClick=${() => run(5)} disabled=${over || s.n >= CW_MAX}>Run 5<//>
        <${Button} icon="minimize" onClick=${() => setS({ ...cwCompact(s), note: 'Older turns were condensed; the last 3 iterations stay verbatim.' })} disabled=${!cwCanCompact(s)}>Compact<//>
        <${Button} icon="scissors" onClick=${() => setS({ ...cwTruncate(s, technique), note: 'The oldest half of the history was dropped by position.' })} disabled=${!cwHistory(s, technique).length}>Truncate oldest<//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => setS(CW_START)}>Reset<//>
      </div>
      <${Toggle} label="Auto-compact at 80%" hint="monitor usage, then summarise" checked=${auto} onChange=${setAuto} />
    </div>
    <div class="v-row" style=${{ gap: '8px 14px' }}>
      <span class="v-small v-muted">Compaction technique:</span>
      <${Segmented} size="sm" label="Compaction technique" value=${technique} onChange=${setTechnique} options=${TECHNIQUES} />
    </div>
    <div>
      <div style=${{ position: 'relative', height: '34px', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface-3)', display: 'flex' }}>
        ${segs.map((g) => html`<div key=${g.key} title=${`${g.label}: ${fmtInt(g.size)} tokens`}
          style=${{ width: `${(g.size / scale) * 100}%`, background: g.color, transition: 'width .3s', boxShadow: 'inset -1px 0 0 var(--surface)' }}></div>`)}
        ${auto && html`<div title="Auto-compact threshold (80%)" style=${{ position: 'absolute', top: 0, bottom: 0, left: `${((0.8 * CW_LIMIT) / scale) * 100}%`, borderLeft: '2px dashed var(--text-2)' }}></div>`}
        <div title="Context limit" style=${{ position: 'absolute', top: 0, bottom: 0, left: `calc(${(CW_LIMIT / scale) * 100}% - 3px)`, width: '3px', background: over ? 'var(--bad)' : 'var(--ok)' }}></div>
      </div>
      <div class="legend" style=${{ marginTop: '8px' }}>
        ${[['System + security rules', SEG_COLORS.pinned], ['Tool definitions', SEG_COLORS.tools], ['User request', SEG_COLORS.user], ['Compacted summary', SEG_COLORS.summary], ['Iterations (tool call + result)', PALETTE[1]], ['Output allowance', SEG_COLORS.reserve]]
          .map(([l, c]) => html`<span key=${l}><i style=${{ background: c }}></i>${l}</span>`)}
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Iterations run" value=${`${s.n} / ${CW_MAX}`} />
      <${Stat} label="Context used" value=${`${fmtInt(total)}`} hint=${`of a ${fmtInt(CW_LIMIT)}-token window (${Math.round((total / CW_LIMIT) * 100)}%)`} tone=${over ? 'bad' : total > 0.8 * CW_LIMIT ? 'warn' : 'ok'} />
      <${Stat} label="Critical facts kept" value=${`${keptCount} / ${known.length}`} tone=${keptCount < known.length ? 'bad' : 'ok'} />
    <//>
    <div aria-live="polite">
      ${over
        ? html`<${Callout} icon="alert-triangle" tone="bad" title="Context overflow.">The next call would exceed the window. Compact (condense) or truncate (remove) before continuing.<//>`
        : s.note && html`<${Callout} icon="info" tone="info">${s.note}<//>`}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="eye" size=${14} /> What the model sees next call</p>
        <div style=${{ display: 'grid', gap: '6px', fontSize: '13px' }}>
          <div><${Badge} tone="accent">pinned<//> System instructions + security rules</div>
          <div><${Badge} tone="muted">tools<//> Tool definitions</div>
          ${s.userKept
            ? html`<div><${Badge} tone="ok">user<//> “Rebook booking BK-10045 … don’t assume the passenger accepted the new flight.”</div>`
            : !s.summary && html`<div class="v-muted"><${Badge} tone="bad">dropped<//> The original request is gone.</div>`}
          ${s.summary && html`<div><${Badge} tone="warn">summary<//> ${TECHNIQUES.find((t) => t.value === technique).label} — ${fmtInt(CW_SUMMARY[technique])} tokens
            <pre class="v-code" style=${codeStyle}>${summaryText(s, technique)}</pre></div>`}
          ${raw.length > shownRaw.length && html`<div class="v-muted">… ${raw.length - shownRaw.length} earlier iterations, verbatim</div>`}
          ${shownRaw.map((i) => html`<div key=${i}><${Badge} tone="info">iter ${i}<//> ${iterLabel(i)} <span class="v-muted">· ${fmtInt(iterSize(i))}</span></div>`)}
          ${!s.n && html`<div class="v-muted">No iterations yet — press “Run iteration”.</div>`}
        </div>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="shield-check" size=${14} /> Must survive compaction</p>
        <div style=${{ display: 'grid', gap: '6px' }}>
          ${facts.map((f) => {
            const look = FACT_LOOK[f.status];
            return html`<div key=${f.id} style=${{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '13.5px' }}>
              <span style=${{ color: tone(look.tone), display: 'inline-flex', marginTop: '2px' }}><${Icon} name=${look.icon} size=${15} /></span>
              <span style=${{ color: f.status === 'unknown' ? 'var(--muted)' : undefined }}>${f.label} <span class="v-muted v-small">— ${look.text}</span></span>
            </div>`;
          })}
        </div>
        <p class="v-note">Truncation removes by position; compaction condenses by relevance. Security rules stay pinned — never only inside an LLM summary.</p>
      </div>
    </div>
  </div>`;
}

function ContextScene() {
  return html`<div class="v-stack">
    <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="filter" size=${14} /> A · Context engineering: select what the model receives</p>
    <${RagPanel} />
    <p class="v-panel__title" style=${{ margin: '8px 0 0' }}><${Icon} name="minimize" size=${14} /> B · Context compaction: a long investigation in a ${fmtInt(CW_LIMIT)}-token window</p>
    <${CompactionPanel} />
  </div>`;
}

export default [
  { id: 'big-picture', title: 'Follow one agent run end to end', icon: 'route', summary: 'Step through the guide’s flight-rebooking agent and see where each building block — context, planning, tools, memory, reflection, compaction — does its job.', guide: ['1. Understanding the big picture', '11. How these concepts work together', '12. Understanding LangGraph'], Component: BigPictureScene },
  { id: 'tool-calling', title: 'Tool calling: the model asks, your app executes', icon: 'wrench', summary: 'Step through the guide’s weather example, then remove the schema or leave out the city to see why your application validates every call.', guide: ['2. Tool Calling', 'How does the model know which tool to call?'], Component: ToolCallingScene },
  { id: 'react', title: 'ReAct inside the agent loop', icon: 'repeat', summary: 'Play Thought → Action → Observation traces from the guide, then break the flight-search API and see which guard stops a runaway loop.', guide: ['3. Agent Loops', '4. ReAct', 'What makes an agent loop production-ready?'], Component: ReActScene },
  { id: 'plan-reflect', title: 'Plan forward, reflect backward', icon: 'list-checks', summary: 'Execute fixed, dynamic and hierarchical plans, then let the agent critique its pgvector-vs-Pinecone draft against an evaluator threshold.', guide: ['5. Planning', '6. Reflection'], Component: PlanReflectScene },
  { id: 'memory', title: 'Short-term vs long-term memory', icon: 'history', summary: 'Toggle each memory type and move from today’s thread to next week’s to see what the model receives — and what it has to ask again.', guide: ['7. Short-term Memory', '8. Long-term Memory'], Component: MemoryScene },
  { id: 'context', title: 'Engineer the context, then compact it', icon: 'layers', summary: 'Pick how much retrieved text reaches the model, then run a 30-iteration investigation and compare compaction with truncation.', guide: ['9. Context Engineering', '10. Context Compaction'], Component: ContextScene },
];
