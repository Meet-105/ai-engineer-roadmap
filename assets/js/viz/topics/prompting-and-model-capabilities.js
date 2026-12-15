import {
  html, useEffect, useState, useRef, Icon, cx, clamp,
  FlowStepper, Slider, Segmented, Toggle, Button, Stat, StatRow, Bars, Callout, Badge, Timeline, PlayControls,
  useStepper, useInView, useAnimationFrame, scrollFocusable,
} from '../kit.js';
import { fmtInt, fmtNum, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared bits */

const CHECK_STYLE = {
  ok: { icon: 'check-circle', color: 'var(--ok)' },
  bad: { icon: 'x-circle', color: 'var(--bad)' },
  warn: { icon: 'alert-triangle', color: 'var(--warn)' },
  na: { icon: 'circle', color: 'var(--muted)' },
};

function CheckRow({ state = 'na', title, children, first }) {
  const s = CHECK_STYLE[state];
  return html`<div style=${{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr)', gap: '8px', alignItems: 'start', padding: '8px 0', borderTop: first ? 'none' : '1px solid var(--border)' }}>
    <span style=${{ color: s.color, display: 'inline-flex', marginTop: '1px' }}><${Icon} name=${s.icon} size=${17} /></span>
    <div style=${{ minWidth: 0 }}>
      <div style=${{ fontWeight: 600, fontSize: '14px', color: 'var(--text)' }}>${title}</div>
      ${children && html`<div class="v-small v-muted" style=${{ overflowWrap: 'anywhere' }}>${children}</div>`}
    </div>
  </div>`;
}

const ROLE_TONE = { system: 'violet', user: 'info', assistant: 'ok' };

function Message({ role, note, children }) {
  return html`<div style=${{ border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--surface)', padding: '8px 10px', minWidth: 0 }}>
    <div class="v-row" style=${{ gap: '8px', marginBottom: '4px' }}>
      <${Badge} tone=${ROLE_TONE[role] || 'muted'}>${role}<//>
      ${note && html`<span class="v-small v-muted">${note}</span>`}
    </div>
    <div class="v-mono" style=${{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '12.5px', lineHeight: 1.5 }}>${children}</div>
  </div>`;
}

const panelTitle = (icon, text) => html`<p class="v-panel__title"><${Icon} name=${icon} size=${14} /> ${text}</p>`;

/* Scroll container that is keyboard-focusable only while its content overflows (either axis). */
function ScrollBox({ as = 'div', label, follow, class: cls, style, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (follow) el.scrollTop = el.scrollHeight;
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0;
    else el.removeAttribute('tabindex');
  });
  return html`<${as} ref=${ref} class=${cls} style=${style} role="group" aria-label=${label}>${children}</${as}>`;
}

/* ------------------------------------------------ 1. end-to-end assistant */

const FLOW_NODES = [
  { id: 'cache', x: 315, y: 62, w: 210, h: 64, label: 'Prompt cache', sub: 'stable prefix reused', icon: 'database', tone: 'warn', shape: 'cylinder' },
  { id: 'user', x: 95, y: 200, w: 170, label: 'Customer', sub: 'asks a question', icon: 'user', tone: 'muted' },
  { id: 'prompt', x: 315, y: 200, w: 210, label: 'Prompt assembly', sub: 'system, examples, tools', icon: 'file-text', tone: 'accent' },
  { id: 'llm', x: 550, y: 200, w: 190, label: 'LLM', sub: 'picks tool or answer', icon: 'brain', tone: 'violet' },
  { id: 'opt', x: 790, y: 200, w: 200, label: 'Adapt & compress', sub: 'LoRA · INT4 · distill', icon: 'sliders-horizontal', tone: 'orange', ghost: true },
  { id: 'ui', x: 95, y: 338, w: 170, label: 'Chat UI', sub: 'streams via SSE', icon: 'message-square', tone: 'muted' },
  { id: 'out', x: 315, y: 338, w: 210, label: 'Structured JSON', sub: 'schema-validated', icon: 'code', tone: 'pink' },
  { id: 'app', x: 550, y: 338, w: 190, label: 'Your backend', sub: 'validates & executes', icon: 'server', tone: 'info' },
  { id: 'apis', x: 790, y: 338, w: 200, h: 64, label: 'Internal APIs', sub: 'orders · tickets', icon: 'database', tone: 'ok', shape: 'cylinder' },
];
const FLOW_EDGES = [
  { from: 'user', to: 'prompt' },
  { from: 'prompt', to: 'cache', both: true, label: 'reuse prefix' },
  { from: 'prompt', to: 'llm' },
  { from: 'opt', to: 'llm', dashed: true },
  { from: 'llm', to: 'app', curve: 34, label: 'tool call', labelDx: -50 },
  { from: 'app', to: 'llm', curve: 34, label: 'result', labelDx: 46 },
  { from: 'app', to: 'apis', both: true },
  { from: 'app', to: 'out' },
  { from: 'out', to: 'ui' },
];
const FLOW_STEPS = [
  { title: 'A question arrives', nodes: ['user'], edges: [], body: 'The customer types: “Find all my orders delayed by more than 7 days. Also, open a support ticket for the one delayed the longest.”' },
  { title: 'System prompt + few-shot examples', nodes: ['user', 'prompt'], edges: ['user>prompt'], body: 'The app wraps the question with a system prompt (role, security rules, response behaviour), a few examples of ticket prioritization and ticket creation, and the tool definitions.' },
  { title: 'Prompt caching', nodes: ['prompt', 'cache'], edges: ['prompt>cache'], body: 'Instructions and tool schemas sit at the start of every request, so the provider can reuse the cached prefix. Only the new question has to be processed from scratch.' },
  { title: 'The model asks for a tool', nodes: ['prompt', 'llm', 'app'], edges: ['prompt>llm', 'llm>app'], body: 'The LLM cannot reach your systems. It returns a tool call such as get_orders(status="delayed", min_days=7) — a request, not an action.' },
  { title: 'Your backend executes it', nodes: ['app', 'apis'], edges: ['app>apis'], body: 'The backend validates the arguments, enforces the customer’s permissions, calls the internal API and handles failures or timeouts.' },
  { title: 'Results go back to the model', nodes: ['app', 'llm'], edges: ['app>llm'], body: 'The tool output is returned with its call ID. The model now requests create_support_ticket(…) — a sensitive action, so the app asks the customer to confirm before running it.' },
  { title: 'Structured output', nodes: ['llm', 'app', 'out'], edges: ['llm>app', 'app>out'], body: 'The order details come back as JSON that matches a predefined schema, and the backend validates it before using it. Schema-valid still does not mean factually correct.' },
  { title: 'Streaming', nodes: ['out', 'ui'], edges: ['out>ui'], body: 'The reply is streamed with Server-Sent Events, so text appears after the time to first token instead of after the whole answer has been generated.' },
  { title: 'Hallucination guards', nodes: ['apis', 'app', 'out'], edges: [], body: 'Facts come from trusted API results rather than the model’s memory, outputs are validated, and high-impact actions get human review.' },
  { title: 'Adapt & compress the model (optional)', nodes: ['opt', 'llm'], edges: ['opt>llm'], body: 'If prompting is not enough, a LoRA adapter can specialise an open model, quantization shrinks it for local inference, and distillation trains a smaller student for high-volume routine tasks.' },
];

function AssistantFlowScene() {
  return html`<${FlowStepper} nodes=${FLOW_NODES} edges=${FLOW_EDGES} steps=${FLOW_STEPS} width=${900} height=${390} minWidth=${640} label="AI customer-support assistant architecture" />`;
}

/* ------------------------------------------------ 2. system prompt + few-shot */

const LABELS = ['Positive', 'Negative', 'Neutral'];
const SHOT_EXAMPLES = [
  { text: 'The application is amazing.', label: 'Positive' },
  { text: 'The application crashes frequently.', label: 'Negative' },
  { text: 'The application is working as expected.', label: 'Neutral' },
];
const UNSEEN = [
  { text: 'The application is extremely slow.', expected: 'Negative' },
  { text: 'Love the new dark mode!', expected: 'Positive' },
  { text: 'I installed version 2.1 today.', expected: 'Neutral' },
  { text: 'Login works, but exports keep failing.', expected: 'Negative' },
];
const CLASSIFIER_SYSTEM = 'You are a feedback classifier for a software team.\nReply with exactly one label: Positive, Negative or Neutral.';
const SIM_OUTPUTS = {
  '0-0': ['This is Negative.', 'Positive — the user likes the new feature!', 'This feedback seems neutral.', 'Mixed: positive about login, negative about exports.'],
  '1-0': ['Negative', 'Positive', 'Neutral', 'Mixed'],
  '0-1': ['Negative', 'Positive', 'Neutral.', 'Mostly negative'],
  '1-1': ['Negative', 'Positive', 'Neutral', 'Neutral'],
  '0-3': ['Negative', 'Positive', 'Neutral', 'Negative'],
  '1-3': ['Negative', 'Positive', 'Neutral', 'Negative'],
};

function buildMessages(sys, shots, input) {
  const msgs = [];
  if (sys) msgs.push({ role: 'system', content: CLASSIFIER_SYSTEM });
  if (shots === 0) {
    msgs.push({ role: 'user', content: `Classify this feedback as Positive,\nNegative, or Neutral.\n\nFeedback:\n"${input}"` });
  } else {
    const ex = SHOT_EXAMPLES.slice(0, shots).map((e, i) => `Example ${i + 1}:\nFeedback: "${e.text}"\nClassification: ${e.label}`).join('\n\n');
    msgs.push({ role: 'user', content: `Classify customer feedback.\n\n${ex}\n\nNow classify:\n\nFeedback:\n"${input}"\nClassification:` });
  }
  return msgs;
}

function PromptScene() {
  const [sys, setSys] = useState(false);
  const [shots, setShots] = useState(0);
  const [sel, setSel] = useState(0);
  const [raw, setRaw] = useState(false);
  const outputs = SIM_OUTPUTS[`${sys ? 1 : 0}-${shots}`];
  const messages = buildMessages(sys, shots, UNSEEN[sel].text);
  const chars = messages.reduce((a, m) => a + m.content.length, 0);
  const valid = outputs.filter((o) => LABELS.includes(o)).length;
  const correct = outputs.filter((o, i) => o === UNSEEN[i].expected).length;
  let lesson;
  if (!sys && shots === 0) lesson = 'With no instructions or examples the model answers in free-form sentences — hard for code to parse.';
  else if (shots === 0) lesson = 'The system prompt sets the rules, yet the model still invents “Mixed”: instructions guide behaviour but cannot guarantee it.';
  else if (shots === 1) lesson = 'One example shows the pattern. Examples that cover different scenarios (Positive, Negative, Neutral) teach it more reliably.';
  else lesson = 'Three varied examples teach the task pattern — paid for with extra prompt tokens on every request. No model weights changed.';

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 18px' }}>
      <${Toggle} label="System prompt" hint="role + output rules" checked=${sys} onChange=${setSys} />
      <${Segmented} label="Number of examples" value=${shots} onChange=${setShots}
        options=${[{ value: 0, label: 'Zero-shot' }, { value: 1, label: 'One-shot' }, { value: 3, label: 'Few-shot (3)' }]} />
      <${Toggle} label="Show API messages" hint="the raw messages array" checked=${raw} onChange=${setRaw} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('file-text', 'What the model receives')}
        ${raw
          ? html`<${ScrollBox} as="pre" class="v-code" label="API messages">${JSON.stringify(messages, null, 2)}<//>`
          : html`<div class="v-stack" style=${{ gap: '8px' }}>
              ${messages.map((m) => html`<${Message} key=${m.role} role=${m.role} note=${m.role === 'system' ? 'set by the developer · persists across turns' : 'changes with every request'}>${m.content}<//>`)}
            </div>`}
        <p class="v-note">Pick a feedback row to place it in the prompt.</p>
      </div>
      <div class="v-panel">
          ${panelTitle('list-checks', 'Output on unseen feedback (illustrative)')}
          <div class="v-stack" style=${{ gap: '6px' }}>
            ${UNSEEN.map((u, i) => {
              const o = outputs[i];
              const fmt = LABELS.includes(o);
              const ok = o === u.expected;
              const st = ok ? 'ok' : fmt ? 'warn' : 'bad';
              return html`<button key=${u.text} type="button" onClick=${() => setSel(i)} aria-pressed=${i === sel}
                style=${{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '4px 10px', alignItems: 'center', textAlign: 'left', width: '100%', padding: '8px 10px', borderRadius: '10px', cursor: 'pointer', color: 'var(--text)',
                  border: `1px solid ${i === sel ? 'var(--phase)' : 'var(--border)'}`, background: i === sel ? 'color-mix(in srgb, var(--phase) 10%, var(--surface))' : 'var(--surface)' }}>
                <span class="v-small v-muted" style=${{ gridColumn: '1 / -1' }}>“${u.text}”</span>
                <span class="v-mono" style=${{ overflowWrap: 'anywhere' }}>→ ${o}</span>
                <span style=${{ color: CHECK_STYLE[st].color, display: 'inline-flex' }} title=${ok ? 'correct label' : fmt ? 'valid label, wrong class' : 'not a valid label'}><${Icon} name=${CHECK_STYLE[st].icon} size=${16} /></span>
              </button>`;
            })}
          </div>
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Prompt size" value=${`≈${fmtInt(chars / 4)} tokens`} hint="≈ 4 characters per token" tone="accent" />
      <${Stat} label="Valid labels" value=${`${valid} / 4`} hint="exactly Positive, Negative or Neutral" tone=${valid === 4 ? 'ok' : 'warn'} />
      <${Stat} label="Correct labels" value=${`${correct} / 4`} tone=${correct === 4 ? 'ok' : 'warn'} />
      <${Stat} label="Weights changed" value="0" hint="it all lives in the context" />
    <//>
    <div aria-live="polite"><${Callout} icon="lightbulb" title="What changed:">${lesson}<//></div>
  </div>`;
}

/* ------------------------------------------------ 3. structured outputs + function calling */

function typeOf(v) {
  if (Array.isArray(v)) return 'array';
  if (v === null) return 'null';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function validateSchema(schema, value, path = '$') {
  const errs = [];
  const actual = typeOf(value);
  const typeOk = schema.type === 'number' ? actual === 'number' || actual === 'integer' : actual === schema.type;
  if (schema.type && !typeOk) return [`${path} should be ${schema.type}, got ${actual}`];
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${path} must be one of ${schema.enum.join(' | ')}`);
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${path} does not match ${schema.pattern}`);
  if (schema.type === 'object') {
    (schema.required || []).forEach((r) => { if (!(r in value)) errs.push(`missing required “${r}”`); });
    Object.keys(value).forEach((k) => {
      if (schema.properties?.[k]) errs.push(...validateSchema(schema.properties[k], value[k], `${path}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`unexpected property “${k}”`);
    });
  }
  if (schema.type === 'array' && schema.items) value.forEach((v, i) => errs.push(...validateSchema(schema.items, v, `${path}[${i}]`)));
  return errs;
}

const SCHEMA_EXAMPLES = {
  resume: {
    source: 'Alex — 3 years of experience. Skills: Python, JavaScript.',
    schema: {
      type: 'object',
      properties: { name: { type: 'string' }, experience_years: { type: 'integer' }, skills: { type: 'array', items: { type: 'string' } } },
      required: ['name', 'experience_years', 'skills'],
      additionalProperties: false,
    },
    presets: {
      text: 'The candidate is Alex, has 3 years\nof experience and knows Python.',
      json: '{\n  "candidate": "Alex",\n  "experience": "3 years",\n  "skills": "Python, JavaScript"\n}',
      schema: '{\n  "name": "Alex",\n  "experience_years": 3,\n  "skills": ["Python", "JavaScript"]\n}',
    },
    tries: [
      { label: 'Valid schema, wrong fact', value: '{\n  "name": "Alex",\n  "experience_years": 5,\n  "skills": ["Python", "JavaScript"]\n}' },
      { label: 'Break a business rule', value: '{\n  "name": "Alex",\n  "experience_years": -2,\n  "skills": []\n}' },
    ],
    rules: (v) => [
      ...(v.experience_years < 0 || v.experience_years > 50 ? ['experience_years must be between 0 and 50'] : []),
      ...(v.skills.length ? [] : ['at least one skill is required']),
      ...(v.name.trim() ? [] : ['name must not be empty']),
    ],
    facts: (v, src) => {
      const s = src.toLowerCase();
      const e = [];
      if (!s.includes(v.name.toLowerCase())) e.push(`name “${v.name}” is not in the source`);
      if (!(src.match(/\d+/g) || []).includes(String(v.experience_years))) e.push(`the source does not say ${v.experience_years} years`);
      v.skills.filter((k) => !s.includes(k.toLowerCase())).forEach((k) => e.push(`skill “${k}” is not in the source`));
      return e;
    },
  },
  ticket: {
    source: 'Order A-10293 arrived damaged. The customer is asking for a refund.',
    schema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', pattern: '^A-\\d{5}$' },
        issue: { type: 'string', enum: ['damaged_item', 'late_delivery', 'wrong_item', 'missing_item'] },
        requested_action: { type: 'string', enum: ['refund', 'replacement', 'store_credit'] },
        requires_attention: { type: 'boolean' },
      },
      required: ['order_id', 'issue', 'requested_action', 'requires_attention'],
      additionalProperties: false,
    },
    presets: {
      text: 'Order A-10293 arrived damaged and the\ncustomer wants a refund. Needs attention.',
      json: '{\n  "id": "A-10293",\n  "issue": "damaged",\n  "action": "refund",\n  "requires_attention": "yes"\n}',
      schema: '{\n  "order_id": "A-10293",\n  "issue": "damaged_item",\n  "requested_action": "refund",\n  "requires_attention": true\n}',
    },
    tries: [
      { label: 'Valid schema, wrong fact', value: '{\n  "order_id": "A-10293",\n  "issue": "late_delivery",\n  "requested_action": "refund",\n  "requires_attention": true\n}' },
      { label: 'Break a business rule', value: '{\n  "order_id": "A-10293",\n  "issue": "damaged_item",\n  "requested_action": "refund",\n  "requires_attention": false\n}' },
    ],
    rules: (v) => (v.requested_action === 'refund' && !v.requires_attention ? ['refund requests must set requires_attention = true'] : []),
    facts: (v, src) => {
      const s = src.toLowerCase();
      // enum values are codes, so check the words the source would use for each
      const said = { damaged_item: 'damaged', late_delivery: 'late', wrong_item: 'wrong item', missing_item: 'missing', refund: 'refund', replacement: 'replacement', store_credit: 'store credit' };
      const e = [];
      if (!s.includes(v.order_id.toLowerCase())) e.push(`${v.order_id} is not in the source`);
      if (!s.includes(said[v.issue])) e.push(`the source does not describe a ${v.issue.replace('_', ' ')}`);
      if (!s.includes(said[v.requested_action])) e.push(`the customer did not ask for “${v.requested_action}”`);
      return e;
    },
  },
};

const MODE_NOTES = {
  text: 'Free text: readable for people, but your backend has nothing reliable to parse.',
  json: 'JSON mode: guarantees valid JSON syntax, not your fields or types.',
  schema: 'Structured Outputs: the model is constrained to your JSON Schema.',
};

function ErrList({ errs }) {
  return html`<span>${errs.slice(0, 4).join(' · ')}${errs.length > 4 ? ` · +${errs.length - 4} more` : ''}</span>`;
}

function SchemaPanel() {
  const [ex, setEx] = useState('resume');
  const [mode, setMode] = useState('text');
  const [text, setText] = useState(SCHEMA_EXAMPLES.resume.presets.text);
  const def = SCHEMA_EXAMPLES[ex];
  const pick = (nextEx, nextMode) => {
    setEx(nextEx);
    setMode(nextMode);
    setText(SCHEMA_EXAMPLES[nextEx].presets[nextMode]);
  };
  let parsed;
  let parseErr = null;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    parseErr = e.message;
  }
  const schemaErrs = parseErr ? null : validateSchema(def.schema, parsed);
  const schemaOk = schemaErrs && schemaErrs.length === 0;
  const ruleErrs = schemaOk ? def.rules(parsed) : null;
  const factErrs = schemaOk ? def.facts(parsed, def.source) : null;
  const allOk = schemaOk && !ruleErrs.length && !factErrs.length;
  const verdict = allOk
    ? { tone: 'ok', icon: 'check-circle', title: 'Safe to store.', text: 'Parsed, schema-valid, passes your rules and matches the source.' }
    : parseErr
      ? { tone: 'bad', icon: 'x-circle', title: 'Rejected.', text: 'Nothing to parse — retry, or handle the refusal or missing output.' }
      : !schemaOk
        ? { tone: 'bad', icon: 'x-circle', title: 'Rejected.', text: 'Valid JSON is not the same as your schema.' }
        : { tone: 'warn', icon: 'alert-triangle', title: 'Schema-valid but not trustworthy.', text: 'Schema compliance does not mean factual or business correctness.' };

  return html`<div class="v-stack">
    <div class="v-row" style=${{ gap: '10px 16px' }}>
      <${Segmented} label="Example" size="sm" value=${ex} onChange=${(v) => pick(v, mode)}
        options=${[{ value: 'resume', label: 'Resume parser' }, { value: 'ticket', label: 'Ticket analyzer' }]} />
      <${Segmented} label="Output mode" size="sm" value=${mode} onChange=${(v) => pick(ex, v)}
        options=${[{ value: 'text', label: 'Free text' }, { value: 'json', label: 'JSON mode' }, { value: 'schema', label: 'Structured Outputs' }]} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('file-text', 'Input')}
        <p style=${{ margin: '0 0 10px', fontSize: '14px' }}>${def.source}</p>
        <label class="v-panel__title" for="so-output" style=${{ marginBottom: '6px' }}><${Icon} name="code" size=${14} /> Model output — edit it</label>
        <textarea id="so-output" rows="7" spellcheck="false" value=${text} onInput=${(e) => setText(e.currentTarget.value)}
          style=${{ width: '100%', resize: 'vertical', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg-soft)', color: 'var(--text)', font: '12.5px/1.55 var(--font-mono)' }}></textarea>
        <p class="v-note">${MODE_NOTES[mode]}</p>
        <div class="v-row" style=${{ gap: '6px', marginTop: '8px' }}>
          <span class="v-small v-muted">Try:</span>
          ${def.tries.map((t) => html`<${Button} key=${t.label} size="sm" onClick=${() => setText(t.value)}>${t.label}<//>`)}
        </div>
        <details style=${{ marginTop: '10px' }}>
          <summary class="v-small" style=${{ cursor: 'pointer', color: 'var(--text-2)' }}>Show the JSON Schema</summary>
          <${ScrollBox} as="pre" class="v-code" style=${{ marginTop: '8px' }} label="JSON Schema">${JSON.stringify(def.schema, null, 2)}<//>
        </details>
      </div>
      <div class="v-panel" aria-live="polite">
        ${panelTitle('shield-check', 'Your backend checks it')}
        <${CheckRow} first state=${parseErr ? 'bad' : 'ok'} title="1 · Parse as JSON">${parseErr ? parseErr : 'JSON.parse succeeded'}<//>
        <${CheckRow} state=${schemaErrs == null ? 'na' : schemaOk ? 'ok' : 'bad'} title="2 · Match the JSON Schema">
          ${schemaErrs == null ? 'skipped — nothing parsed' : schemaOk ? 'types, required fields and no extra properties' : html`<${ErrList} errs=${schemaErrs} />`}
        <//>
        <${CheckRow} state=${ruleErrs == null ? 'na' : ruleErrs.length ? 'bad' : 'ok'} title="3 · Business rules (your code)">
          ${ruleErrs == null ? 'skipped until the schema passes' : ruleErrs.length ? html`<${ErrList} errs=${ruleErrs} />` : 'all rules pass'}
        <//>
        <${CheckRow} state=${factErrs == null ? 'na' : factErrs.length ? 'bad' : 'ok'} title="4 · Facts match the source">
          ${factErrs == null ? 'skipped until the schema passes' : factErrs.length ? html`<${ErrList} errs=${factErrs} />` : 'every value is supported by the input'}
        <//>
        <div style=${{ marginTop: '8px' }}><${Callout} icon=${verdict.icon} tone=${verdict.tone} title=${verdict.title}>${verdict.text}<//></div>
      </div>
    </div>
  </div>`;
}

const TOOL_SCHEMA = `{
  "type": "function",
  "name": "get_order_status",
  "description": "Retrieve order status",
  "parameters": {
    "type": "object",
    "properties": {
      "order_id": { "type": "string", "description": "Customer order ID" }
    },
    "required": ["order_id"],
    "additionalProperties": false
  },
  "strict": true
}`;

const LANES = [
  { label: 'User', icon: 'user' },
  { label: 'Your app', icon: 'server' },
  { label: 'LLM', icon: 'brain' },
  { label: 'Order API', icon: 'database' },
];

const callJson = (name, args, id) => `{\n  "type": "function_call",\n  "name": "${name}",\n  "arguments": "${args.replace(/"/g, '\\"')}",\n  "call_id": "${id}"\n}`;
const outputJson = (id, out) => `{\n  "type": "function_call_output",\n  "call_id": "${id}",\n  "output": "${out.replace(/"/g, '\\"')}"\n}`;

const TOOL_SCENARIOS = {
  status: [
    { from: 0, to: 1, label: '“status of #12345?”', title: 'The user asks', body: '“What is the status of my order #12345?”' },
    { from: 1, to: 2, label: 'question + tools', title: 'Your app calls the model with tools', body: 'The request carries the question plus a JSON-Schema description of get_order_status. The description matters: the model uses it to choose tools.', code: TOOL_SCHEMA },
    { from: 2, to: 1, label: 'function_call', title: 'The model requests a tool', body: 'It decides it needs live data and returns only a function name and JSON arguments. Nothing has been executed.', code: callJson('get_order_status', '{"order_id":"12345"}', 'call_1') },
    { at: 1, label: 'validate ✓', tone: 'ok', title: 'Your app validates the call', body: 'Check the arguments against the schema and your business rules (5-digit ID, the order belongs to this user) before anything runs.' },
    { from: 1, to: 3, label: 'GET /api/orders/12345', title: 'Your app executes the real function', body: 'Only your backend talks to the order system, with its own credentials, timeouts and error handling.' },
    { from: 3, to: 1, label: '200 OK', title: 'The API responds', body: 'Live, trusted data — not something the model guessed.', code: '{\n  "order_id": "12345",\n  "status": "Shipped",\n  "estimated_delivery": "Tomorrow"\n}' },
    { from: 1, to: 2, label: 'function_call_output', title: 'The result goes back to the model', body: 'It is sent with the same call_id so the model can match the result to its request.', code: outputJson('call_1', '{"status":"Shipped","estimated_delivery":"Tomorrow"}') },
    { from: 2, to: 1, label: 'final text', title: 'The model writes the answer', body: '“Your order has been shipped and should arrive tomorrow.”' },
    { from: 1, to: 0, label: '“shipped, tomorrow”', title: 'The user gets a grounded answer', body: 'The model understood the request and phrased the reply; your application did the actual work.' },
  ],
  cancel: [
    { from: 0, to: 1, label: '“cancel #12345”', title: 'The user asks', body: '“Cancel my order #12345.”' },
    { from: 1, to: 2, label: 'question + tools', title: 'Your app calls the model with tools', body: 'This time the tool list also includes cancel_order — a destructive action.' },
    { from: 2, to: 1, label: 'function_call', title: 'The model requests cancel_order', body: 'Still only a request.', code: callJson('cancel_order', '{"order_id":"12345"}', 'call_7') },
    { from: 1, to: 0, label: 'confirm?', tone: 'warn', title: 'Your app asks for confirmation', body: 'Sensitive or destructive operations need explicit user confirmation. The model can ask for them; it can never authorise them.' },
    { from: 0, to: 1, label: '“yes, cancel”', title: 'The user confirms', body: 'Only now does the app proceed — after re-checking that this user owns the order.' },
    { from: 1, to: 3, label: 'POST …/12345/cancel', title: 'Your app executes', body: 'Ideally idempotent: retrying the same cancel must not cause a second side effect.' },
    { from: 3, to: 1, label: '200 OK', title: 'The API confirms', code: '{\n  "order_id": "12345",\n  "status": "Cancelled"\n}' },
    { from: 1, to: 2, label: 'function_call_output', title: 'The result goes back to the model', code: outputJson('call_7', '{"status":"Cancelled"}') },
    { from: 2, to: 1, label: 'final text', title: 'The model confirms', body: '“Done — order #12345 has been cancelled.”' },
    { from: 1, to: 0, label: '“cancelled”', title: 'The user sees the result', body: 'A human approved the irreversible step.' },
  ],
  invalid: [
    { from: 0, to: 1, label: '“where is #12-34?”', title: 'The user asks', body: '“Where is order #12-34?”' },
    { from: 1, to: 2, label: 'question + tools', title: 'Your app calls the model with tools', body: 'Same tool definition as before.' },
    { from: 2, to: 1, label: 'function_call', title: 'The model requests a tool', body: 'The arguments look plausible but are malformed.', code: callJson('get_order_status', '{"order_id":"12-34"}', 'call_3') },
    { at: 1, label: 'validate ✗', tone: 'bad', title: 'Validation fails', body: 'Order IDs have five digits, so the app refuses to call the API with this argument.' },
    { from: 1, to: 2, label: 'error as output', title: 'The error goes back as the tool result', body: 'Failures are data too — return them instead of crashing.', code: outputJson('call_3', '{"error":"order_id must be 5 digits"}') },
    { from: 2, to: 1, label: 'final text', title: 'The model asks for clarification', body: '“I couldn’t look that up — order numbers have five digits. Could you check it?”' },
    { from: 1, to: 0, label: 'clarifying question', title: 'Nothing unsafe ran', body: 'Argument validation stopped a bad call before it reached your systems.' },
  ],
  none: [
    { from: 0, to: 1, label: '“what is Shipped?”', title: 'The user asks', body: '“What does ‘Shipped’ mean?”' },
    { from: 1, to: 2, label: 'question + tools', title: 'Your app calls the model with tools', body: 'The same tools are offered.' },
    { from: 2, to: 1, label: 'plain text', title: 'No tool needed', body: 'This is general knowledge, so the model answers directly instead of calling get_order_status. Tool use is decided per request.' },
    { from: 1, to: 0, label: 'answer', title: 'The user gets the answer', body: 'No function ran and no API was called.' },
  ],
};

const LANE_COLORS = { ok: 'var(--ok)', bad: 'var(--bad)', warn: 'var(--warn)' };

function SeqRow({ s, current }) {
  const lane = (i) => `${((i + 0.5) / LANES.length) * 100}%`;
  const color = s.tone ? LANE_COLORS[s.tone] : current ? 'var(--phase)' : 'var(--border-strong)';
  if (s.at != null) {
    return html`<div style=${{ position: 'relative', height: '34px' }}>
      <span style=${{ position: 'absolute', left: lane(s.at), top: '50%', transform: 'translate(-50%, -50%)', padding: '2px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, whiteSpace: 'nowrap',
        border: `1.5px solid ${color}`, background: `color-mix(in srgb, ${color} 16%, var(--surface))`, color: 'var(--text)' }}>${s.label}</span>
    </div>`;
  }
  const lo = Math.min(s.from, s.to);
  const hi = Math.max(s.from, s.to);
  const right = s.to > s.from;
  return html`<div style=${{ position: 'relative', height: '34px' }}>
    <div style=${{ position: 'absolute', left: lane(lo), width: `${((hi - lo) / LANES.length) * 100}%`, top: '20px', height: '2px', background: color }}>
      <span style=${{ position: 'absolute', top: '-5px', [right ? 'right' : 'left']: '-1px', width: 0, height: 0, borderTop: '6px solid transparent', borderBottom: '6px solid transparent', [right ? 'borderLeft' : 'borderRight']: `9px solid ${color}` }}></span>
      <span style=${{ position: 'absolute', left: '8px', right: '8px', bottom: '4px', textAlign: 'center', fontSize: '11.5px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: current ? 'var(--text)' : 'var(--muted)' }}>${s.label}</span>
    </div>
  </div>`;
}

function ToolSequence({ scenario }) {
  const steps = TOOL_SCENARIOS[scenario];
  const stepper = useStepper(steps.length, { interval: 2600 });
  const s = steps[stepper.step];
  const actor = s.at != null ? LANES[s.at].label : `${LANES[s.from].label} → ${LANES[s.to].label}`;
  return html`<div class="v-stack">
    <div style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
      <div style=${{ position: 'relative', minWidth: '520px', padding: '4px 0 6px' }}>
        ${LANES.map((l, i) => html`<div key=${`life${i}`} aria-hidden="true" style=${{ position: 'absolute', top: '34px', bottom: 0, left: `${((i + 0.5) / LANES.length) * 100}%`, borderLeft: '1.5px dashed var(--border-strong)' }}></div>`)}
        <div style=${{ display: 'grid', gridTemplateColumns: `repeat(${LANES.length}, minmax(0, 1fr))`, position: 'relative' }}>
          ${LANES.map((l) => html`<div key=${l.label} style=${{ display: 'flex', justifyContent: 'center' }}>
            <span class="v-chip" style=${{ fontWeight: 700, fontSize: '12.5px' }}><${Icon} name=${l.icon} size=${14} />${l.label}</span>
          </div>`)}
        </div>
        <div style=${{ position: 'relative' }}>
          ${steps.map((st, i) => html`<div key=${i} style=${{ visibility: i > stepper.step ? 'hidden' : 'visible' }} aria-hidden=${i > stepper.step}>
            <${SeqRow} s=${st} current=${i === stepper.step} />
          </div>`)}
        </div>
      </div>
    </div>
    <div class="stepper__panel">
      <div class="stepper__caption" aria-live="polite">
        <span class="stepper__num">Step ${stepper.step + 1} of ${steps.length} · ${actor}</span>
        <h3>${s.title}</h3>
        ${s.body && html`<div class="stepper__body">${s.body}</div>`}
        ${s.code && html`<${ScrollBox} as="pre" class="v-code" style=${{ marginTop: '8px', maxHeight: '200px' }} label="Message payload">${s.code}<//>`}
      </div>
      <${PlayControls} stepper=${stepper} labels=${steps.map((x) => x.title)} />
    </div>
  </div>`;
}

function ToolsPanel() {
  const [scenario, setScenario] = useState('status');
  return html`<div class="v-stack">
    <${Segmented} label="Scenario" size="sm" value=${scenario} onChange=${setScenario}
      options=${[{ value: 'status', label: 'Order status' }, { value: 'cancel', label: 'Cancel order' }, { value: 'invalid', label: 'Invalid argument' }, { value: 'none', label: 'No tool needed' }]} />
    <${ToolSequence} key=${scenario} scenario=${scenario} />
    <${Callout} icon="info" tone="info" title="Who did what?">
      The LLM only chose a tool and wrote its arguments. Your app validated them, asked for confirmation when needed, executed the call and returned the result.
    <//>
  </div>`;
}

function DataOrActionScene() {
  const [mode, setMode] = useState('schema');
  return html`<div class="v-stack">
    <${Segmented} label="Capability" value=${mode} onChange=${setMode}
      options=${[{ value: 'schema', label: 'Structured output · return data', icon: 'code' }, { value: 'tools', label: 'Function calling · request an action', icon: 'wrench' }]} />
    ${mode === 'schema' ? html`<${SchemaPanel} />` : html`<${ToolsPanel} />`}
  </div>`;
}

/* ------------------------------------------------ 4. streaming + prompt caching */

const ANSWER_TEXT = 'Machine learning is a branch of AI in which systems learn patterns from data instead of following hand-written rules. '
  + 'A model is trained on many examples and adjusts its internal parameters to reduce its errors on a task, such as classifying emails or predicting prices. '
  + 'Once trained, it can make predictions on new data it has never seen. Common approaches include supervised learning, unsupervised learning and reinforcement learning. '
  + 'Good results depend on representative data, careful evaluation and monitoring after deployment. '
  + 'Engineers also watch for overfitting, where a model memorises its training examples but fails on new ones.';
const ANSWER_TOKENS = ANSWER_TEXT.match(/ ?[A-Za-z0-9'-]+| ?[^\sA-Za-z0-9]/g);
const JSON_ANSWER = JSON.stringify({ topic: 'machine learning', definition: 'AI systems that learn patterns from data', approaches: ['supervised', 'unsupervised', 'reinforcement'], needs: ['representative data', 'evaluation'] });
const JSON_TOKENS = JSON_ANSWER.match(/[\s\S]{1,4}/g);

const PROMPT_PARTS = {
  system: { label: 'System instructions', short: 'System', tokens: 500, color: '#8b7bff' },
  system2: { label: 'System instructions (edited)', short: 'System*', tokens: 500, color: '#f0568c' },
  docs: { label: 'Company documentation', short: 'Documentation', tokens: 10000, color: '#22c3d6' },
  qA: { label: 'User question A', short: 'Q·A', tokens: 100, color: '#3ccf7a' },
  qB: { label: 'User question B', short: 'Q·B', tokens: 100, color: '#f5a524' },
};
const PROMPT_LAYOUTS = {
  stable: { label: 'Stable prefix first', a: ['system', 'docs', 'qA'], b: ['system', 'docs', 'qB'] },
  dynamic: { label: 'Question first', a: ['qA', 'system', 'docs'], b: ['qB', 'system', 'docs'] },
  edited: { label: 'Edited system prompt', a: ['system', 'docs', 'qA'], b: ['system2', 'docs', 'qB'] },
};
const PROMPT_TOTAL = 10600;
const NET_S = 0.1;
const PREFILL_TPS = 26500;
const TPOT_S = 0.05;

function matchLength(a, b) {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n += 1;
  return n;
}

function PromptStrip({ title, parts, matched, cacheOn }) {
  const widths = { system: 18, system2: 18, docs: 64, qA: 18, qB: 18 };
  return html`<div style=${{ display: 'grid', gap: '4px' }}>
    <span class="v-small" style=${{ color: 'var(--text-2)', fontWeight: 600 }}>${title}</span>
    <div style=${{ display: 'flex', gap: '3px', minWidth: 0 }}>
      ${parts.map((key, i) => {
        const p = PROMPT_PARTS[key];
        const hit = matched != null && i < matched;
        const state = matched == null ? '' : hit ? (cacheOn ? ' · cached' : ' · matches') : ' · compute';
        return html`<div key=${key} title=${`${p.label}: ${fmtInt(p.tokens)} tokens${state}`}
          style=${{ flex: `${widths[key]} 1 0`, minWidth: 0, height: '34px', borderRadius: '7px', padding: '2px 7px', display: 'flex', flexDirection: 'column', justifyContent: 'center',
            background: `color-mix(in srgb, ${p.color} ${hit && cacheOn ? 34 : 16}%, var(--surface))`, border: `1.5px ${matched != null && !hit ? 'dashed' : 'solid'} color-mix(in srgb, ${p.color} 60%, var(--border))` }}>
          <span style=${{ fontSize: '11.5px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text)' }}>${hit && cacheOn ? '✓ ' : ''}${p.short}</span>
          <span style=${{ fontSize: '10.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-2)' }}>${fmtInt(p.tokens)}${state}</span>
        </div>`;
      })}
    </div>
  </div>`;
}

function StreamCacheScene() {
  const [stream, setStream] = useState(true);
  const [cacheOn, setCacheOn] = useState(false);
  const [layout, setLayout] = useState('stable');
  const [kind, setKind] = useState('text');
  const [outTok, setOutTok] = useState(91);
  const [clock, setClock] = useState(null);
  const box = useRef(null);
  const inView = useInView(box);
  const clockRef = useRef(clock);
  clockRef.current = clock;

  const L = PROMPT_LAYOUTS[layout];
  const matchedParts = matchLength(L.a, L.b);
  const matchedTokens = L.b.slice(0, matchedParts).reduce((s, k) => s + PROMPT_PARTS[k].tokens, 0);
  const cached = cacheOn ? matchedTokens : 0;
  const computeTok = PROMPT_TOTAL - cached;
  const tokens = kind === 'json' ? JSON_TOKENS : ANSWER_TOKENS.slice(0, outTok);
  const N = tokens.length;
  const ttft = NET_S + computeTok / PREFILL_TPS;
  const total = ttft + (N - 1) * TPOT_S;
  const firstVisible = stream ? ttft : total;
  const scale = Math.ceil((NET_S + PROMPT_TOTAL / PREFILL_TPS + (N - 1) * TPOT_S) * 1.2 * 2) / 2;
  const t = clock ?? total;
  const running = clock !== null;
  const generated = t < ttft ? 0 : Math.min(N, 1 + Math.floor((t - ttft) / TPOT_S + 1e-9));
  const shown = stream ? generated : t >= total - 1e-9 ? N : 0;
  const shownText = tokens.slice(0, shown).join('');
  let jsonState = null;
  if (kind === 'json' && shown > 0) {
    try {
      JSON.parse(shownText);
      jsonState = { ok: true, msg: 'complete object parsed' };
    } catch {
      jsonState = { ok: false, msg: 'incomplete — keep accumulating chunks' };
    }
  }

  useAnimationFrame((dt) => {
    const next = (clockRef.current ?? 0) + dt / 1000;
    setClock(next >= total ? null : next);
  }, running && inView);

  const reset = (fn) => (v) => {
    fn(v);
    setClock(null);
  };
  const send = () => setClock(prefersReducedMotion() ? null : 0);
  const thousand = cacheOn ? PROMPT_TOTAL + 999 * computeTok : 1000 * PROMPT_TOTAL;
  const events = stream ? tokens.slice(Math.max(0, shown - 3), shown) : [];

  return html`<div class="v-stack" ref=${box}>
    <div class="ctl-row">
      <${Toggle} label="Stream the response" hint="Server-Sent Events" checked=${stream} onChange=${reset(setStream)} />
      <${Toggle} label="Prompt caching" hint="provider reuses a matching prefix" checked=${cacheOn} onChange=${reset(setCacheOn)} />
      ${kind === 'text'
        ? html`<${Slider} label="Output tokens" min=${10} max=${ANSWER_TOKENS.length} value=${outTok} onChange=${reset(setOutTok)} format=${(v) => `${v} tokens`} />`
        : html`<div class="v-small v-muted">JSON answer: ${JSON_TOKENS.length} chunks — it only parses once complete.</div>`}
    </div>
    <div class="v-row" style=${{ gap: '10px 16px' }}>
      <${Segmented} label="Request B prompt layout" size="sm" value=${layout} onChange=${reset(setLayout)}
        options=${Object.entries(PROMPT_LAYOUTS).map(([value, l]) => ({ value, label: l.label }))} />
      <${Segmented} label="Response type" size="sm" value=${kind} onChange=${reset(setKind)}
        options=${[{ value: 'text', label: 'Text answer' }, { value: 'json', label: 'JSON object' }]} />
    </div>

    <div class="v-panel">
      ${panelTitle('layers', 'Prompt caching: does request B share request A’s prefix?')}
      <div class="v-stack" style=${{ gap: '8px' }}>
        <${PromptStrip} title="Request A" parts=${L.a} />
        <${PromptStrip} title="Request B" parts=${L.b} matched=${matchedParts} cacheOn=${cacheOn} />
      </div>
      <p class="v-note">
        ${matchedTokens
          ? `Matching prefix: ${fmtInt(matchedTokens)} tokens${cacheOn ? ' reused from the cache — only the new question is processed.' : ' — turn caching on to reuse it.'}`
          : 'The very first block differs, so nothing after it can be reused — keep stable content first and dynamic content last.'}
        ${' Blocks are not to scale.'}
      </p>
    </div>

    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('timer', 'Request timeline (illustrative speeds)')}
        <${Timeline} total=${scale} unit="s" labelWidth="104px" rows=${[
          { label: 'Process prompt', segments: [{ start: 0, end: NET_S, label: 'send', tone: 'muted' }, { start: NET_S, end: ttft, label: `${fmtInt(computeTok)} tok`, tone: 'info' }] },
          { label: 'Generate', segments: [{ start: ttft, end: total, label: `${N} output tokens`, tone: 'accent' }] },
          { label: 'User sees', segments: stream ? [{ start: ttft, end: total, label: 'streaming text', tone: 'ok' }] : [{ start: Math.max(0, total - scale * 0.012), end: total, label: '', tone: 'ok' }] },
        ]} markers=${[{ at: firstVisible, label: 'first text', tone: 'ok' }]} />
        <${ScrollBox} class="v-formula" label="Formula" style=${{ marginTop: '12px' }}>total ≈ TTFT + (N − 1) × TPOT = ${ttft.toFixed(2)} + ${N - 1} × ${TPOT_S} = ${total.toFixed(2)} s<//>
      </div>
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '8px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="message-square" size=${14} /> Chat UI</p>
          <${Button} icon=${running ? 'rotate-ccw' : 'send'} variant="primary" size="sm" onClick=${send}>${running ? 'Restart' : 'Send request'}<//>
        </div>
        <div class="v-small v-muted" style=${{ marginBottom: '6px' }}>You: Explain machine learning.</div>
        <${ScrollBox} label="Assistant response" follow=${running} style=${{ minHeight: '124px', maxHeight: '170px', overflow: 'auto', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)',
          fontSize: '14px', lineHeight: 1.55, fontFamily: kind === 'json' ? 'var(--font-mono)' : undefined, overflowWrap: 'anywhere' }}>
          ${shown > 0
            ? html`${shownText}${running && stream && shown < N ? html`<span style=${{ color: 'var(--phase)' }}>▍</span>` : ''}`
            : html`<span class="v-muted"><${Icon} name="clock" size=${14} /> ${stream ? 'waiting for the first token…' : 'waiting for the complete response…'}</span>`}
        <//>
        <div class="v-row" style=${{ justifyContent: 'space-between', marginTop: '6px' }}>
          <span class="v-small v-mono">t = ${t.toFixed(2)} s</span>
          ${jsonState
            ? html`<span class="v-small" style=${{ color: jsonState.ok ? 'var(--ok)' : 'var(--bad)' }}>JSON.parse: ${jsonState.ok ? '✓ ' : '✗ '}${jsonState.msg}</span>`
            : html`<span class="v-small v-muted">${shown}/${N} tokens shown</span>`}
        </div>
        ${stream && html`<pre class="v-code" style=${{ marginTop: '8px', fontSize: '11.5px', maxHeight: 'none' }}>${events.length
          ? events.map((e) => `response.output_text.delta  ${JSON.stringify(e)}`).join('\n') + (shown >= N ? '\nresponse.completed' : '')
          : 'event stream — nothing received yet'}</pre>`}
      </div>
    </div>

    <${StatRow}>
      <${Stat} label="First text visible" value=${`${firstVisible.toFixed(2)} s`} hint=${stream ? 'time to first token' : 'only after the full answer'} tone="ok" />
      <${Stat} label="Total generation" value=${`${total.toFixed(2)} s`} hint="streaming does not shorten it" />
      <${Stat} label="Prompt tokens computed" value=${fmtInt(computeTok)} hint=${cached ? `${fmtInt(cached)} reused from cache` : 'no prefix reused'} tone="accent" />
      <${Stat} label="…for 1,000 requests" value=${fmtInt(thousand)} hint=${cacheOn && matchedTokens ? 'if the cache stays warm' : '1,000 × 10,600'} tone="warn" />
    <//>
    <${Callout} icon="info" tone="info" title="Prompt caching ≠ KV cache:">
      prompt caching reuses the computed prefix across requests; the KV cache reuses attention keys and values while one response is generated. Neither caches the answer itself — output tokens are always generated fresh.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. hallucinations */

const HALLU_DOCS = {
  correct: { file: 'api-x-auth.md', text: 'API X supports OAuth 2.0.' },
  outdated: { file: 'api-x-v1-archive.md', text: 'API X (v1, deprecated) used Basic authentication.' },
};
const HALLU_ANSWERS = {
  'none-0': { claims: [{ t: 'API X uses API-key authentication', s: null, c: false }, { t: 'send the key in the X-API-Key header.', s: null, c: false }], join: ' — ', type: 'Technical hallucination', note: 'Sounds official, but it was generated from patterns, not looked up.' },
  'none-1': { abstain: 'I don’t have enough information to answer that.', type: null, note: 'No hallucination — but no answer either. Add retrieval or a tool to make it useful.' },
  'correct-0': { claims: [{ t: 'API X supports OAuth 2.0', s: true, c: true }, { t: 'it also accepts API keys.', s: false, c: false }], join: ', and ', type: 'Contextual hallucination', note: 'Grounded in part — then the model mixed in an unsupported claim.' },
  'correct-1': { claims: [{ t: 'API X supports OAuth 2.0.', s: true, c: true }], cite: 'api-x-auth.md', type: null, note: 'Every claim is supported by the retrieved context and matches the truth.' },
  'outdated-0': { claims: [{ t: 'API X uses Basic authentication.', s: true, c: false }], type: 'Wrong source', note: 'Perfectly faithful to the context — and still wrong, because retrieval returned an outdated document.' },
  'outdated-1': { claims: [{ t: 'According to the documentation, API X uses Basic authentication.', s: true, c: false }], cite: 'api-x-v1-archive.md', type: 'Wrong source', note: 'The instruction cannot help: the context does contain an (incorrect) answer.' },
};
const HALLU_TYPES = [
  ['Factual', 'Inventing a historical fact'],
  ['Citation', 'A non-existent research paper'],
  ['Technical', 'Inventing an API method'],
  ['Contextual', 'Misrepresenting supplied documents'],
  ['Numerical', 'Incorrect calculations'],
];

function HallucinationScene() {
  const [ctx, setCtx] = useState('none');
  const [instruct, setInstruct] = useState(false);
  const a = HALLU_ANSWERS[`${ctx}-${instruct ? 1 : 0}`];
  const doc = HALLU_DOCS[ctx];
  const claims = a.claims || [];
  const supported = claims.filter((c) => c.s).length;
  const faith = ctx === 'none' || !claims.length ? null : supported / claims.length;
  const correct = claims.length ? claims.every((c) => c.c) : null;
  const retrieval = ctx === 'none' ? null : ctx === 'correct';
  const typeKey = a.type?.split(' ')[0];

  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14.5px' }}>
      <strong>Question:</strong> “What is the authentication method for API X?”
      <span class="v-muted v-small"> — verified ground truth: OAuth 2.0</span>
    </div>
    <div class="v-row" style=${{ justifyContent: 'space-between', gap: '12px 18px' }}>
      <${Segmented} label="Context given to the model" value=${ctx} onChange=${setCtx}
        options=${[{ value: 'none', label: 'No retrieval' }, { value: 'correct', label: 'RAG · correct doc' }, { value: 'outdated', label: 'RAG · outdated doc' }]} />
      <${Toggle} label="Uncertainty instruction" hint="answer only from context, else say so" checked=${instruct} onChange=${setInstruct} />
    </div>
    <div class="v-split">
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('file-text', 'Prompt')}
          <div class="v-stack" style=${{ gap: '8px' }}>
            ${instruct && html`<${Message} role="system">${'If the provided context does not contain\nthe answer, say that you don’t have\nenough information.'}<//>`}
            <${Message} role="user" note=${doc ? `retrieved: ${doc.file}` : 'model memory only'}>${doc ? `Retrieved documentation:\n${doc.text}\n\n` : ''}What is the authentication method for API X?<//>
          </div>
        </div>
        <div class="v-panel" aria-live="polite">
          ${panelTitle('bot', 'Model answer (illustrative)')}
          <p style=${{ margin: 0, fontSize: '15px', lineHeight: 1.7 }}>
            ${a.abstain
              ? html`<span>${a.abstain}</span>`
              : claims.map((c, i) => html`<span key=${i}>${i > 0 ? a.join || ' ' : ''}<span title=${c.s === null ? 'no context to check against' : c.s ? 'supported by the context' : 'not supported by the context'}
                  style=${{ padding: '1px 2px', borderRadius: '4px', borderBottom: `2px solid ${c.s === null ? 'var(--warn)' : c.s ? 'var(--ok)' : 'var(--bad)'}`,
                    background: `color-mix(in srgb, ${c.s === null ? 'var(--warn)' : c.s ? 'var(--ok)' : 'var(--bad)'} 12%, transparent)` }}>${c.t}</span></span>`)}
            ${a.cite && html` <${Badge} tone="info">source: ${a.cite}<//>`}
          </p>
          <p class="v-note">${a.note}</p>
        </div>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          ${panelTitle('scale', 'Evaluate both stages')}
          <${CheckRow} first state=${retrieval == null ? 'na' : retrieval ? 'ok' : 'bad'} title="Retrieval quality">
            ${retrieval == null ? 'no retrieval step' : retrieval ? 'the correct document was retrieved' : 'retrieved an outdated document'}
          <//>
          <${CheckRow} state=${faith == null ? 'na' : faith === 1 ? 'ok' : 'bad'} title=${`Faithfulness ${faith == null ? '—' : `${supported}/${claims.length} = ${faith.toFixed(2)}`}`}>
            ${faith == null ? 'nothing to check against' : 'share of claims supported by the context'}
          <//>
          <${CheckRow} state=${correct == null ? 'na' : correct ? 'ok' : 'bad'} title="Factual correctness">
            ${correct == null ? 'abstained — nothing claimed' : correct ? 'matches the ground truth' : 'contradicts the ground truth (OAuth 2.0)'}
          <//>
          <${ScrollBox} class="v-formula" label="Formula" style=${{ marginTop: '6px' }}>faithfulness = supported claims ÷ all claims<//>
        </div>
        <div class="v-panel">
          ${panelTitle('list', 'Types of hallucination')}
          <div class="v-row" style=${{ gap: '6px' }}>
            ${HALLU_TYPES.map(([k, ex]) => html`<span key=${k} class=${cx('v-chip', typeKey === k && 'is-on')} title=${ex} style=${{ '--tone': 'var(--bad)', fontSize: '12.5px' }}>${k}</span>`)}
          </div>
          <p class="v-note">${typeKey && HALLU_TYPES.some(([k]) => k === typeKey)
            ? `This answer: ${a.type.toLowerCase()} — like the guide’s example, “${HALLU_TYPES.find(([k]) => k === typeKey)[1].toLowerCase()}”.`
            : a.type ? `This answer: ${a.type.toLowerCase()} — the model faithfully repeated bad context.` : 'This answer: no hallucination.'}</p>
        </div>
      </div>
    </div>
    <${Callout} icon="alert-triangle" tone="warn" title="RAG does not eliminate hallucinations.">
      Measure retrieval quality and generation quality separately — a confident, well-formatted answer can still be wrong.
    <//>
  </div>`;
}

/* ------------------------------------------------ 6. customising & compressing models */

const NEEDS = [
  { key: 'behavior', q: 'Change the role, rules or output format', yes: 'Prompting', icon: 'file-text' },
  { key: 'knowledge', q: 'Answer from knowledge that changes often (e.g. docs updated weekly)', yes: 'RAG', icon: 'database' },
  { key: 'style', q: 'Need consistent specialised behaviour that prompting alone could not achieve', yes: 'Fine-tuning', icon: 'graduation-cap' },
  { key: 'data', q: 'Have hundreds or thousands of high-quality examples', yes: null, icon: 'table' },
];

function DecidePanel() {
  const [need, setNeed] = useState({ behavior: true, knowledge: true, style: false, data: false });
  const set = (k) => (v) => setNeed((n) => ({ ...n, [k]: v }));
  const plan = [
    { label: 'Prompting', on: true, why: need.behavior ? 'start here: role, rules, format, examples' : 'always the cheapest first step' },
    { label: 'RAG', on: need.knowledge, why: need.knowledge ? 'update the knowledge base — no retraining' : 'not needed: no changing knowledge' },
    { label: 'Fine-tuning (e.g. LoRA)', on: need.style && need.data, warn: need.style && !need.data, why: need.style ? (need.data ? 'evaluate it: learned behaviour, weights change' : 'collect high-quality examples first') : 'not needed yet' },
  ];
  return html`<div class="v-split">
    <div class="v-panel">
      ${panelTitle('list-checks', 'What does your application need?')}
      <div class="v-stack" style=${{ gap: '10px' }}>
        ${NEEDS.map((n) => html`<${Toggle} key=${n.key} label=${n.q} checked=${need[n.key]} onChange=${set(n.key)} />`)}
      </div>
    </div>
    <div class="v-stack" aria-live="polite">
      <div class="v-panel">
        ${panelTitle('route', 'Recommended approach')}
        ${plan.map((p, i) => html`<${CheckRow} key=${p.label} first=${i === 0} state=${p.on ? 'ok' : p.warn ? 'warn' : 'na'} title=${p.label}>${p.why}<//>`)}
      </div>
      <${StatRow}>
        <${Stat} label="Model weights change?" value=${plan[2].on ? 'Yes' : 'No'} tone=${plan[2].on ? 'warn' : 'ok'} />
        <${Stat} label="New information arrives via" value=${need.knowledge ? 'Re-indexing' : 'Prompt edits'} hint=${plan[2].on ? 'fine-tuning is not a knowledge update' : undefined} />
      <//>
    </div>
  </div>`;
}

const LORA_RANKS = [1, 2, 4, 8, 16, 32, 64];
const LORA_FILL = { fill: 'color-mix(in srgb, var(--phase) 55%, var(--surface))', stroke: 'var(--phase)' };

function LoraPanel() {
  const [d, setD] = useState(4096);
  const [r, setR] = useState(8);
  const [alpha, setAlpha] = useState(16);
  const full = d * d;
  const lora = r * (d + d);
  const thick = 5 + Math.log2(r) * 3.2;
  const W = 124;
  return html`<div class="v-stack">
    <div class="ctl-row">
      <div><div class="ctl__top"><label>Weight matrix W (d × k)</label></div>
        <${Segmented} label="Matrix size" size="sm" value=${d} onChange=${setD} options=${[1024, 4096, 8192].map((v) => ({ value: v, label: `${fmtInt(v)}²` }))} /></div>
      <div><div class="ctl__top"><label>LoRA rank r</label></div>
        <${Segmented} label="LoRA rank" size="sm" value=${r} onChange=${setR} options=${LORA_RANKS.map((v) => ({ value: v, label: String(v) }))} /></div>
      <${Slider} label="lora_alpha (α)" min=${1} max=${64} value=${alpha} onChange=${setAlpha} format=${(v) => `${v} → α/r = ${fmtNum(v / r, 2)}`} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('layers', 'Frozen weights + a low-rank update')}
        <div style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
          <svg viewBox="0 0 396 178" style=${{ width: '100%', maxWidth: '560px', minWidth: '300px', display: 'block', margin: '0 auto' }} role="img" aria-label=${`Frozen ${d} by ${d} matrix W plus trainable B (${d} by ${r}) times A (${r} by ${d})`}>
            <rect x="6" y="24" width=${W} height=${W} rx="6" style=${{ fill: 'color-mix(in srgb, var(--muted) 18%, var(--surface))', stroke: 'var(--border-strong)' }} />
            <text x=${6 + W / 2} y=${24 + W / 2 - 4} text-anchor="middle" style=${{ font: '700 15px var(--font-sans)', fill: 'var(--text)' }}>W</text>
            <text x=${6 + W / 2} y=${24 + W / 2 + 15} text-anchor="middle" style=${{ font: '500 12px var(--font-sans)', fill: 'var(--muted)' }}>frozen</text>
            <text x=${6 + W / 2} y="168" text-anchor="middle" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${fmtInt(d)} × ${fmtInt(d)}</text>
            <text x="144" y=${24 + W / 2 + 6} text-anchor="middle" style=${{ font: '700 19px var(--font-sans)', fill: 'var(--text-2)' }}>+</text>
            <text x="178" y=${24 + W / 2 + 5} text-anchor="middle" style=${{ font: '600 12.5px var(--font-mono)', fill: 'var(--text-2)' }}>${fmtNum(alpha / r, 2)}·</text>
            <rect x="206" y="24" width=${thick} height=${W} rx="3" style=${LORA_FILL} />
            <text x=${206 + thick / 2} y="16" text-anchor="middle" style=${{ font: '700 13px var(--font-sans)', fill: 'var(--text)' }}>B</text>
            <text x=${206 + thick / 2} y="168" text-anchor="middle" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${fmtInt(d)}×${r}</text>
            <text x=${206 + thick + 15} y=${24 + W / 2 + 5} text-anchor="middle" style=${{ font: '700 16px var(--font-sans)', fill: 'var(--text-2)' }}>×</text>
            <rect x=${206 + thick + 30} y=${24 + W / 2 - thick / 2} width=${W} height=${thick} rx="3" style=${LORA_FILL} />
            <text x=${206 + thick + 30 + W / 2} y=${24 + W / 2 - thick / 2 - 8} text-anchor="middle" style=${{ font: '700 13px var(--font-sans)', fill: 'var(--text)' }}>A</text>
            <text x=${206 + thick + 30 + W / 2} y=${24 + W / 2 + thick / 2 + 17} text-anchor="middle" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>${r}×${fmtInt(d)}</text>
          </svg>
        </div>
        <${ScrollBox} class="v-formula" label="Formula">W′ = W + (α / r) · B·A = W + (${alpha} / ${r}) · B·A<//>
        <p class="v-note">B and A are trainable; W stays frozen. Their thickness is exaggerated — at r = ${r} they are ${fmtNum((r / d) * 100, 2)}% as wide as W.</p>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Full fine-tuning (this matrix)" value=${fmtInt(full)} hint="d × k trainable" tone="bad" />
          <${Stat} label="LoRA trainable" value=${fmtInt(lora)} hint="r × (d + k)" tone="ok" />
        <//>
        <${Bars} labelWidth="96px" items=${[
          { label: 'Full update', value: full, valueLabel: '100%', color: 'bad' },
          { label: 'LoRA (B + A)', value: lora, valueLabel: `${fmtNum((lora / full) * 100, 2)}%`, color: 'ok' },
        ]} />
        <${Callout} icon="sigma" title=${`${fmtNum((1 - lora / full) * 100, 2)}% fewer trainable parameters.`}>
          The guide’s example — 4096 × 4096 at r = 8 — gives 65,536 vs 16,777,216. A higher rank adds capacity but costs more memory.
        <//>
      </div>
    </div>
  </div>`;
}

const PRECISIONS = [
  { key: 'fp32', label: 'FP32', bytes: 4 },
  { key: 'fp16', label: 'FP16', bytes: 2 },
  { key: 'bf16', label: 'BF16', bytes: 2 },
  { key: 'int8', label: 'INT8', bytes: 1 },
  { key: 'int4', label: 'INT4', bytes: 0.5 },
];

function roundMantissa(v, bits, minExp) {
  if (v === 0) return 0;
  const e = Math.max(minExp, Math.floor(Math.log2(Math.abs(v))));
  const step = 2 ** (e - bits);
  return Math.round(v / step) * step;
}

function quantize(v, key) {
  if (key === 'fp32') return Math.fround(v);
  if (key === 'fp16') return roundMantissa(v, 10, -14);
  if (key === 'bf16') return roundMantissa(v, 7, -126);
  const half = key === 'int8' ? 128 : 8;
  return clamp(Math.round(v * half), -half, half - 1) / half;
}

function NumberLine({ value, stored, fmt }) {
  const X0 = 20;
  const X1 = 580;
  const x = (v) => X0 + ((v + 1) / 2) * (X1 - X0);
  const levels = fmt === 'int4' ? 16 : fmt === 'int8' ? 256 : 0;
  return html`<svg viewBox="0 0 600 74" style=${{ width: '100%', display: 'block' }} role="img" aria-label=${`Original ${value} stored as ${stored}`}>
    <line x1=${X0} x2=${X1} y1="38" y2="38" stroke-width="2" style=${{ stroke: 'var(--border-strong)' }} />
    ${levels
      ? Array.from({ length: levels }, (_, i) => -1 + (i * 2) / levels).map((lv, i) => html`<line key=${i} x1=${x(lv)} x2=${x(lv)} y1=${levels === 16 ? 28 : 31} y2=${levels === 16 ? 48 : 45} stroke-width=${levels === 16 ? 2 : 0.7} style=${{ stroke: 'var(--muted)' }} />`)
      : html`<rect x=${X0} y="31" width=${X1 - X0} height="14" rx="3" style=${{ fill: 'color-mix(in srgb, var(--muted) 30%, transparent)' }} />`}
    <line x1=${x(value)} x2=${x(value)} y1="14" y2="38" stroke-width="2.5" style=${{ stroke: 'var(--accent-2)' }} />
    <circle cx=${x(value)} cy="14" r="5" style=${{ fill: 'var(--accent-2)' }} />
    <line x1=${x(stored)} x2=${x(stored)} y1="38" y2="62" stroke-width="2.5" style=${{ stroke: 'var(--warn)' }} />
    <circle cx=${x(stored)} cy="62" r="5" style=${{ fill: 'var(--warn)' }} />
    <text x=${X0} y="70" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>−1</text>
    <text x=${X1} y="70" text-anchor="end" style=${{ font: '500 11px var(--font-mono)', fill: 'var(--muted)' }}>+1</text>
  </svg>`;
}

function QuantPanel() {
  const [params, setParams] = useState(7);
  const [budget, setBudget] = useState(16);
  const [fmt, setFmt] = useState('int4');
  const [w, setW] = useState(0.123456789);
  const stored = quantize(w, fmt);
  const levels = fmt === 'int4' ? '16 levels' : fmt === 'int8' ? '256 levels' : 'floating point';
  return html`<div class="v-stack">
    <div class="ctl-row">
      <div><div class="ctl__top"><label>Model size</label></div>
        <${Segmented} label="Model size" size="sm" value=${params} onChange=${setParams} options=${[7, 13, 70].map((v) => ({ value: v, label: `${v}B params` }))} /></div>
      <div><div class="ctl__top"><label>Memory available</label></div>
        <${Segmented} label="Memory available" size="sm" value=${budget} onChange=${setBudget} options=${[8, 16, 24, 80].map((v) => ({ value: v, label: `${v} GB` }))} /></div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        ${panelTitle('hard-drive', `Weights only: ${params}B × bytes per value`)}
        <${Bars} labelWidth="56px" items=${PRECISIONS.map((p) => {
          const gb = params * p.bytes;
          return { key: p.key, label: p.label, value: gb, valueLabel: `${fmtNum(gb, 1)} GB`, color: gb <= budget ? 'ok' : 'bad', highlight: p.key === fmt };
        })} />
        <p class="v-note">Green fits in ${budget} GB. Runtime memory, the KV cache and metadata come on top — a 4-bit model needs more than 4 bits per parameter in practice.</p>
      </div>
      <div class="v-panel">
        ${panelTitle('binary', 'Why lower precision loses accuracy')}
        <${Segmented} label="Precision" size="sm" value=${fmt} onChange=${setFmt} options=${PRECISIONS.map((p) => ({ value: p.key, label: p.label }))} />
        <div style=${{ marginTop: '10px' }}>
          <${Slider} label="Original weight" min=${-1} max=${1} step=${0.001} value=${w} onChange=${setW} format=${(v) => v.toFixed(9)} hint="the guide’s example is 0.123456789" />
        </div>
        <${NumberLine} value=${w} stored=${stored} fmt=${fmt} />
        <div class="v-row" style=${{ justifyContent: 'space-between' }}>
          <span class="v-small"><span style=${{ color: 'var(--accent-2)' }}>●</span> original · <span style=${{ color: 'var(--warn)' }}>●</span> stored (${levels}${fmt.startsWith('int') ? `, step ${fmt === 'int4' ? '1/8' : '1/128'}` : ''})</span>
          <${Button} size="sm" icon="rotate-ccw" onClick=${() => setW(0.123456789)}>Guide’s example<//>
        </div>
        <table class="v-mono" aria-live="polite" style=${{ width: '100%', borderCollapse: 'collapse', marginTop: '8px', fontSize: '12.5px' }}>
          <thead><tr style=${{ color: 'var(--muted)', textAlign: 'left' }}><th style=${{ padding: '3px 4px', fontWeight: 600 }}>Format</th><th style=${{ padding: '3px 4px', fontWeight: 600 }}>Stored value</th><th style=${{ padding: '3px 4px', fontWeight: 600, textAlign: 'right' }}>Error</th></tr></thead>
          <tbody>
            ${PRECISIONS.map((p) => {
              const q = quantize(w, p.key);
              return html`<tr key=${p.key} style=${{ background: p.key === fmt ? 'color-mix(in srgb, var(--phase) 14%, transparent)' : undefined, fontWeight: p.key === fmt ? 700 : 400 }}>
                <td style=${{ padding: '3px 4px' }}>${p.label}</td>
                <td style=${{ padding: '3px 4px' }}>${q.toFixed(9)}</td>
                <td style=${{ padding: '3px 4px', textAlign: 'right' }}>${Math.abs(q - w) < 5e-10 ? '≈ 0' : Math.abs(q - w).toExponential(1)}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
}

const DISTILL_CLASSES = ['positive', 'negative', 'neutral'];
const TEACHER = [0.01, 0.95, 0.04];

const softmax = (z) => {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
};
const klDiv = (q, p) => q.reduce((a, qi, i) => a + (qi > 0 ? qi * Math.log(qi / Math.max(p[i], 1e-12)) : 0), 0);

function DistillPanel() {
  const [target, setTarget] = useState('soft');
  const [logits, setLogits] = useState([0, 0, 0]);
  const [steps, setSteps] = useState(0);
  const [hist, setHist] = useState([klDiv(TEACHER, [1 / 3, 1 / 3, 1 / 3])]);
  const p = softmax(logits);
  const goal = target === 'soft' ? TEACHER : [0, 1, 0];
  const train = (n) => {
    let z = logits;
    const h = [...hist];
    for (let k = 0; k < n; k += 1) {
      const pk = softmax(z);
      z = z.map((v, i) => v - 0.8 * (pk[i] - goal[i]));
      h.push(klDiv(TEACHER, softmax(z)));
    }
    setLogits(z);
    setSteps((s) => s + n);
    setHist(h.slice(-60));
  };
  const reset = (t = target) => {
    setTarget(t);
    setLogits([0, 0, 0]);
    setSteps(0);
    setHist([klDiv(TEACHER, [1 / 3, 1 / 3, 1 / 3])]);
  };
  const kl = klDiv(TEACHER, p);
  const ratio = p[2] / p[0];
  const maxH = Math.max(...hist, 0.5);
  const pts = hist.map((v, i) => `${(i / Math.max(1, hist.length - 1)) * 200},${46 - (Math.min(v, maxH) / maxH) * 40}`).join(' ');
  return html`<div class="v-stack">
    <div class="v-panel" style=${{ fontSize: '14px' }}>
      Feedback: <span class="v-mono">“The application is slow and crashes frequently.”</span>
      <span class="v-muted v-small"> — teacher (70B) output: negative 0.95 · neutral 0.04 · positive 0.01</span>
    </div>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <${Segmented} label="Training target" value=${target} onChange=${(t) => reset(t)}
        options=${[{ value: 'hard', label: 'Hard label: Negative' }, { value: 'soft', label: 'Soft labels from teacher' }]} />
      <div class="v-row" style=${{ gap: '8px' }}>
        <${Button} icon="step-forward" variant="primary" onClick=${() => train(1)}>Train 1 step<//>
        <${Button} icon="repeat" onClick=${() => train(10)}>Train 10 steps<//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => reset()}>Reset<//>
      </div>
    </div>
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div class="v-panel">
        ${panelTitle('graduation-cap', 'Teacher · 70B')}
        <${Bars} labelWidth="70px" max=${1} items=${DISTILL_CLASSES.map((c, i) => ({ label: c, value: TEACHER[i], valueLabel: TEACHER[i].toFixed(2), color: 'violet' }))} />
        <p class="v-note">Training signal now: ${target === 'soft' ? 'the full distribution — including that “neutral” is more plausible than “positive”.' : 'only “negative = 1”, every other class = 0.'}</p>
      </div>
      <div class="v-panel" aria-live="polite">
        ${panelTitle('box', `Student · 7B — after ${steps} step${steps === 1 ? '' : 's'}`)}
        <${Bars} labelWidth="70px" max=${1} items=${DISTILL_CLASSES.map((c, i) => ({ label: c, value: p[i], valueLabel: p[i].toFixed(3), color: 'ok' }))} />
        <div class="v-row" style=${{ justifyContent: 'space-between', marginTop: '8px' }}>
          <span class="v-small v-muted">KL(teacher ‖ student)</span>
          <svg viewBox="0 0 200 50" width="140" height="35" aria-hidden="true"><polyline points=${pts} fill="none" stroke-width="2" style=${{ stroke: 'var(--phase)' }} /></svg>
        </div>
      </div>
    </div>
    <${StatRow}>
      <${Stat} label="Neutral : positive" value=${`${fmtNum(ratio, 1)} : 1`} hint="teacher’s ratio is 4 : 1" tone=${Math.abs(ratio - 4) < 0.6 ? 'ok' : 'warn'} />
      <${Stat} label="KL to teacher" value=${fmtNum(kl, 3)} hint="0 = identical distributions" tone="accent" />
      <${Stat} label="Weights in FP16" value="140 → 14 GB" hint="70B teacher → 7B student" tone="info" />
    <//>
  </div>`;
}

function CustomizeScene() {
  const [tab, setTab] = useState('decide');
  return html`<div class="v-stack">
    <${Segmented} label="Technique" value=${tab} onChange=${setTab} options=${[
      { value: 'decide', label: 'Prompt, RAG or fine-tune?', icon: 'route' },
      { value: 'lora', label: 'LoRA', icon: 'layers' },
      { value: 'quant', label: 'Quantization', icon: 'binary' },
      { value: 'distill', label: 'Distillation', icon: 'graduation-cap' },
    ]} />
    ${tab === 'decide' && html`<${DecidePanel} />`}
    ${tab === 'lora' && html`<${LoraPanel} />`}
    ${tab === 'quant' && html`<${QuantPanel} />`}
    ${tab === 'distill' && html`<${DistillPanel} />`}
    <${Callout} icon="lightbulb" title="Different problems, different tools:">
      LoRA trains small adapters (efficient fine-tuning), quantization stores weights in fewer bits (efficient inference), distillation trains a smaller student (a smaller model). QLoRA combines 4-bit weights with LoRA adapters.
    <//>
  </div>`;
}

export default [
  { id: 'assistant-flow', title: 'Follow one request through an AI assistant', icon: 'route', summary: 'Step through the guide’s customer-support assistant to see where each technique sits — from system prompt to tool calls, streaming and model optimisation.', guide: ['13. Real-world example', '1. First, understand the bigger picture'], Component: AssistantFlowScene },
  { id: 'prompt-steering', title: 'Steer the output with a system prompt and examples', icon: 'message-square', summary: 'Toggle a system prompt and add examples, then watch how a feedback classifier’s outputs and prompt size change.', guide: ['2. System Prompts', '3. Few-Shot Prompting'], Component: PromptScene },
  { id: 'data-or-action', title: 'Return data or request an action', icon: 'wrench', summary: 'Validate model output against a JSON Schema, then step through a tool-calling round trip where your app — not the model — does the work.', guide: ['4. Structured Outputs', '5. Function Calling'], Component: DataOrActionScene },
  { id: 'stream-cache', title: 'Streaming and prompt caching cut the wait', icon: 'zap', summary: 'Send a request with and without streaming and prompt caching to see when the first text appears and how much of the prompt is recomputed.', guide: ['6. Streaming', '7. Prompt Caching', '14. Quick comparison cheat sheet'], Component: StreamCacheScene },
  { id: 'hallucinations', title: 'Where hallucinations come from — and how to measure them', icon: 'shield-alert', summary: 'Change what the model is given and check each answer for retrieval quality, faithfulness and factual correctness.', guide: ['8. Hallucinations'], Component: HallucinationScene },
  { id: 'customize', title: 'Customise and compress models', icon: 'sliders-horizontal', summary: 'Decide between prompting, RAG and fine-tuning, then calculate LoRA parameters, quantized memory and watch a student distil a teacher.', guide: ['9. Fine-Tuning vs Prompting', '10. LoRA', '11. Quantization', '12. Knowledge Distillation'], Component: CustomizeScene },
];
