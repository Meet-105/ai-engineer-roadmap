import { html, useMemo, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { topicHref } from '../lib/router.js';
import { Diagram, PlayControls, useStepper } from './kit.js';

/*
 * "How it all fits together": one production AI system with every roadmap topic placed
 * where it lives. Click components to explore, or play a request through the stack.
 */

const NODES = [
  { id: 'client', x: 94, y: 260, w: 164, label: 'Users & apps', sub: 'chat · API · agents', icon: 'users', tone: 'muted' },
  { id: 'gateway', x: 290, y: 140, w: 170, label: 'LLM gateway', sub: 'auth · rate limits', icon: 'network', tone: '#ff8a3d' },
  { id: 'guardin', x: 490, y: 140, w: 170, label: 'Input guardrails', sub: 'injection · PII', icon: 'shield', tone: '#f0568c' },
  { id: 'cache', x: 690, y: 140, w: 170, label: 'Cache layer', sub: 'semantic · prefix', icon: 'zap', tone: '#ff8a3d' },
  { id: 'agent', x: 890, y: 140, w: 186, label: 'Agent orchestrator', sub: 'loop · plan · memory', icon: 'bot', tone: '#f5a524' },
  { id: 'tools', x: 1088, y: 60, w: 186, label: 'Tools via MCP', sub: 'auth · idempotent', icon: 'plug', tone: '#f5a524' },
  { id: 'rag', x: 1088, y: 200, w: 186, label: 'RAG retriever', sub: 'hybrid · rerank · cite', icon: 'file-search', tone: '#22c3d6' },
  { id: 'vdb', x: 1088, y: 345, w: 186, h: 64, label: 'Vector database', sub: 'embeddings · HNSW', icon: 'database', tone: '#22c3d6', shape: 'cylinder' },
  { id: 'router', x: 890, y: 300, w: 170, label: 'Model router', sub: 'budgets · fallbacks', icon: 'split', tone: '#ff8a3d' },
  { id: 'llm', x: 690, y: 300, w: 170, label: 'LLM', sub: 'attention · sampling', icon: 'brain', tone: '#8b7bff' },
  { id: 'serving', x: 890, y: 445, w: 186, label: 'Self-hosted serving', sub: 'vLLM on K8s GPUs', icon: 'server', tone: '#4c9dff' },
  { id: 'api', x: 690, y: 445, w: 170, label: 'Hosted model APIs', sub: 'multi-provider', icon: 'cloud', tone: '#4c9dff' },
  { id: 'guardout', x: 490, y: 300, w: 170, label: 'Output validation', sub: 'schema · leak checks', icon: 'shield-check', tone: '#f0568c' },
  { id: 'stream', x: 290, y: 300, w: 184, label: 'Streaming response', sub: 'tokens as generated', icon: 'send', tone: '#ff8a3d' },
  { id: 'obs', x: 175, y: 560, w: 300, h: 50, label: 'Observability · tracing · cost', icon: 'activity', tone: '#f0568c', shape: 'pill' },
  { id: 'evals', x: 495, y: 560, w: 300, h: 50, label: 'Evaluation loop', sub: 'golden sets · CI · online', icon: 'test-tube', tone: '#3ccf7a', shape: 'pill' },
  { id: 'gov', x: 815, y: 560, w: 300, h: 50, label: 'Security & governance', sub: 'authz · audit · red team', icon: 'lock', tone: '#f0568c', shape: 'pill' },
  { id: 'ops', x: 1076, y: 560, w: 200, h: 50, label: 'Release & operations', sub: 'canary · shadow · regions', icon: 'rocket', tone: '#4c9dff', shape: 'pill' },
];

const EDGES = [
  { from: 'client', to: 'gateway', label: 'request' },
  { from: 'gateway', to: 'guardin' },
  { from: 'guardin', to: 'cache' },
  { from: 'cache', to: 'agent', label: 'miss', curve: 56 },
  { from: 'agent', to: 'tools', both: true },
  { from: 'agent', to: 'rag', both: true },
  { from: 'rag', to: 'vdb', both: true },
  { from: 'agent', to: 'router' },
  { from: 'router', to: 'llm' },
  { from: 'llm', to: 'serving', both: true, dashed: true },
  { from: 'llm', to: 'api', both: true, dashed: true },
  { from: 'llm', to: 'guardout' },
  { from: 'guardout', to: 'stream' },
  { from: 'stream', to: 'client', label: 'answer', curve: -60, labelDx: -6 },
  { from: 'cache', to: 'stream', label: 'hit', dashed: true, curve: 30 },
];

/* Where each roadmap topic lives in the system. */
const INFO = {
  client: { title: 'Users and applications', text: 'Chat UIs, APIs and other agents (over A2A) send requests, and user feedback flows back into evaluation. Everything else exists to answer them quickly, correctly, safely and affordably.', topics: ['mcp-and-agent-communication', 'agent-and-production-evaluations'] },
  gateway: { title: 'LLM gateway', text: 'A single entry point that authenticates tenants, applies quotas and abuse rate limits, routes to providers and records usage for cost tracking.', topics: ['distributed-processing', 'agent-security-and-governance', 'caching-and-model-routing'] },
  guardin: { title: 'Input guardrails', text: 'Screens requests for prompt injection and jailbreak attempts, redacts PII and applies content moderation before anything reaches a model or tool.', topics: ['application-and-llm-security', 'agent-security-and-governance'] },
  cache: { title: 'Semantic and prefix caching', text: 'Exact and semantic caches answer repeated questions without a model call; prefix (prompt) caching reuses long, stable prompt prefixes to cut latency and cost.', topics: ['caching-and-model-routing', 'prompting-and-model-capabilities', 'embeddings-vector-databases-semantic-search'] },
  agent: { title: 'Agent orchestrator', text: 'Runs the agent loop: plans, calls tools, reflects, manages short- and long-term memory and context, checkpoints state and asks humans for approval when needed.', topics: ['agent-fundamentals', 'advanced-agent-architectures', 'reliability-and-observability'] },
  tools: { title: 'Tools via MCP', text: 'Tools, resources and prompts exposed by MCP servers; calls are authorized with least privilege, sandboxed and made idempotent so retries are safe.', topics: ['mcp-and-agent-communication', 'application-and-llm-security', 'agent-security-and-governance', 'reliability-and-observability'] },
  rag: { title: 'RAG retriever', text: 'Rewrites queries, runs hybrid (BM25 + vector) search with metadata and access-control filters, reranks and returns cited context.', topics: ['advanced-rag-concepts', 'rag-optimization', 'agent-security-and-governance'] },
  vdb: { title: 'Vector database', text: 'Stores chunk embeddings (e.g. PostgreSQL + pgvector) and finds nearest neighbours fast with ANN indexes such as HNSW.', topics: ['embeddings-vector-databases-semantic-search', 'distributed-processing'] },
  router: { title: 'Model router', text: 'Chooses the cheapest model that can handle the request, enforces token budgets and falls back to other models or providers on errors.', topics: ['caching-and-model-routing', 'production-deployment', 'distributed-processing'] },
  llm: { title: 'The LLM', text: 'Tokenizes the prompt, attends over the context window with a KV cache and samples tokens; system prompts, few-shot examples, structured outputs and function calling steer it.', topics: ['llm-fundamentals', 'prompting-and-model-capabilities'] },
  serving: { title: 'Self-hosted model serving', text: 'Quantized open models served with vLLM (PagedAttention, continuous batching, speculative decoding) in containers on Kubernetes GPU nodes with autoscaling.', topics: ['local-and-hosted-model-serving', 'high-performance-inference', 'containerization-and-orchestration'] },
  api: { title: 'Hosted model APIs', text: 'Provider APIs trade control for convenience; rate limits, cost and outages make multi-provider fallbacks and multi-region deployment important.', topics: ['local-and-hosted-model-serving', 'production-deployment', 'distributed-processing'] },
  guardout: { title: 'Output validation', text: 'Validates structured output against schemas, blocks data leakage and unsafe content, and checks that answers stay grounded in retrieved sources.', topics: ['application-and-llm-security', 'prompting-and-model-capabilities', 'rag-optimization'] },
  stream: { title: 'Streaming response', text: 'Tokens are streamed to the user as they are generated, so time to first token — not total generation time — shapes perceived latency.', topics: ['caching-and-model-routing', 'prompting-and-model-capabilities'] },
  obs: { title: 'Observability and cost', text: 'Traces every step (LLM calls, retrieval, tools), measures latency and cost per request and powers dashboards, alerts and optimization.', topics: ['reliability-and-observability', 'agent-and-production-evaluations', 'production-deployment'] },
  evals: { title: 'Evaluation loop', text: 'Golden datasets, LLM-as-a-judge, RAG metrics, regression suites in CI, online evaluations and A/B tests decide what ships.', topics: ['rag-and-llm-evaluation', 'agent-and-production-evaluations', 'rag-optimization'] },
  gov: { title: 'Security and governance', text: 'Secrets management, agent authorization, MCP server trust, audit logs, data-poisoning defences and red teaming across the whole system.', topics: ['agent-security-and-governance', 'application-and-llm-security'] },
  ops: { title: 'Release and operations', text: 'Model versioning, canary releases, shadow traffic, drift monitoring, latency SLOs and multi-region failover keep production healthy.', topics: ['production-deployment', 'containerization-and-orchestration'] },
};

/* One request, start to finish. `badge` numbers the path on the diagram; `topics` are the guides for that step. */
const STEPS = [
  { focus: 'gateway', badge: 'gateway', nodes: ['client', 'gateway'], edges: ['client>gateway'], title: 'A request arrives', text: 'A user asks a question. The gateway authenticates the tenant, checks quotas and rate limits, and starts a trace.', topics: ['distributed-processing', 'agent-security-and-governance', 'reliability-and-observability'] },
  { focus: 'guardin', badge: 'guardin', nodes: ['gateway', 'guardin'], edges: ['gateway>guardin'], title: 'Screen the input', text: 'Input guardrails look for prompt injection and jailbreaks and redact PII before anything else sees the text.', topics: ['application-and-llm-security', 'agent-security-and-governance'] },
  { focus: 'cache', badge: 'cache', nodes: ['guardin', 'cache', 'stream'], edges: ['guardin>cache', 'cache>stream'], title: 'Try the cache', text: 'An exact or semantic cache hit returns a stored answer immediately; on a miss the request continues.', topics: ['caching-and-model-routing', 'prompting-and-model-capabilities', 'embeddings-vector-databases-semantic-search'] },
  { focus: 'agent', badge: 'agent', nodes: ['cache', 'agent'], edges: ['cache>agent'], title: 'Plan with an agent', text: 'The orchestrator plans the work, loads memory and builds the context it will give the model.', topics: ['agent-fundamentals', 'advanced-agent-architectures'] },
  { focus: 'rag', badge: 'rag', nodes: ['agent', 'rag', 'vdb'], edges: ['agent>rag', 'rag>vdb'], title: 'Retrieve knowledge', text: 'Hybrid search over the vector database, filtered by metadata and access rights, then reranked into cited context.', topics: ['embeddings-vector-databases-semantic-search', 'advanced-rag-concepts', 'rag-optimization', 'agent-security-and-governance'] },
  { focus: 'tools', badge: 'tools', nodes: ['agent', 'tools'], edges: ['agent>tools'], title: 'Call tools', text: 'Authorized, least-privilege MCP tools fetch live data or take actions; idempotency keys make retries safe.', topics: ['mcp-and-agent-communication', 'application-and-llm-security', 'reliability-and-observability'] },
  { focus: 'router', badge: 'router', nodes: ['agent', 'router', 'llm'], edges: ['agent>router', 'router>llm'], title: 'Route to a model', text: 'The router picks a model that fits the task and token budget and knows the fallbacks if a provider fails.', topics: ['caching-and-model-routing', 'production-deployment'] },
  { focus: 'llm', badge: 'llm', nodes: ['llm', 'serving', 'api'], edges: ['llm>serving', 'llm>api'], title: 'Generate tokens', text: 'The model reads the tokens in its context window and generates the answer one token at a time, on self-hosted vLLM (paged KV cache, continuous batching) or a hosted API.', topics: ['llm-fundamentals', 'high-performance-inference', 'local-and-hosted-model-serving'] },
  { focus: 'guardout', badge: 'guardout', nodes: ['llm', 'guardout'], edges: ['llm>guardout'], title: 'Validate the output', text: 'Schema checks, leak and policy filters and grounding checks run before anything reaches the user.', topics: ['application-and-llm-security', 'prompting-and-model-capabilities'] },
  { focus: 'stream', badge: 'stream', nodes: ['guardout', 'stream', 'client'], edges: ['guardout>stream', 'stream>client'], title: 'Stream the answer', text: 'Tokens stream back as they are produced — time to first token defines how fast it feels.', topics: ['caching-and-model-routing', 'prompting-and-model-capabilities'] },
  { focus: 'obs', badge: 'obs', nodes: ['obs', 'evals', 'gov', 'ops'], edges: [], title: 'Observe and improve', text: 'Traces, costs, eval scores and drift signals feed dashboards, CI gates and the next canary or shadow release.', topics: ['reliability-and-observability', 'agent-and-production-evaluations', 'rag-and-llm-evaluation', 'production-deployment'] },
];
const STEP_OF = Object.fromEntries(STEPS.map((s, i) => [s.badge, i + 1]));

function TopicLinks({ app, slugs }) {
  return html`<div class="sysmap__topics">
    ${slugs.map((slug) => {
      const t = app.bySlug[slug];
      const phase = app.phaseById[t.phase];
      return html`<a key=${slug} href=${topicHref(slug)} style=${{ '--phase': phase.color }}>
        <span class="phase-dot"></span>${t.title}<small>#${t.order}</small>
      </a>`;
    })}
  </div>`;
}

export function SystemMap({ app }) {
  const [selected, setSelected] = useState('agent');
  const [mode, setMode] = useState('explore');
  const stepper = useStepper(STEPS.length, { interval: 4200 });
  const tour = mode === 'tour';
  const step = STEPS[stepper.step];
  const info = INFO[tour ? step.focus : selected];
  const nodes = useMemo(
    () => NODES.map((n) => (STEP_OF[n.id] ? { ...n, badge: String(STEP_OF[n.id]), badgeLabel: `step ${STEP_OF[n.id]} of the request` } : n)),
    [],
  );

  const onNode = (id) => {
    setMode('explore');
    stepper.pause();
    setSelected(id);
  };
  const startTour = () => {
    setMode('tour');
    stepper.reset();
    stepper.play();
  };
  const endTour = () => {
    stepper.pause();
    setMode('explore');
  };

  return html`<div class="sysmap">
    <div class=${tour ? 'sysmap__bar is-tour' : 'sysmap__bar'}>
      ${tour
        ? html`<div class="sysmap__step" aria-live="polite">
              <span class="sysmap__num" aria-hidden="true">${stepper.step + 1}</span>
              <div>
                <span class="sysmap__kicker">Step ${stepper.step + 1} of ${STEPS.length}</span>
                <strong>${step.title}</strong>
                <p>${step.text}</p>
              </div>
            </div>
            <div class="sysmap__ctl">
              <${PlayControls} stepper=${stepper} labels=${STEPS.map((s) => s.title)} />
              <button type="button" class="vbtn vbtn--ghost" onClick=${endTour}><${Icon} name="x" size=${15} /> Exit tour</button>
            </div>`
        : html`<p class="sysmap__hint">
              <${Icon} name="route" size=${16} />
              <span>Numbers follow one request from <strong>Users & apps</strong> through the stack and back as a streamed answer. Click any component to see which guides explain it.</span>
            </p>
            <button type="button" class="vbtn vbtn--primary" onClick=${startTour}><${Icon} name="play" size=${15} /> Follow one request</button>`}
    </div>
    <${Diagram} nodes=${nodes} edges=${EDGES} width=${1190} height=${600} minWidth=${860}
      active=${tour ? step.nodes : undefined} activeEdges=${tour ? step.edges : undefined}
      onNodeClick=${onNode} selected=${tour ? undefined : selected} selectable label="Production AI system architecture: one request's path through the stack" />
    <aside class="sysmap__info card">
      <div>
        <span class="eyebrow">${tour ? `Step ${stepper.step + 1} · component` : 'Component'}</span>
        <h3>${info.title}</h3>
        <p>${info.text}</p>
      </div>
      <div>
        <p class="v-panel__title">Study it in</p>
        <${TopicLinks} app=${app} slugs=${tour ? step.topics : info.topics} />
      </div>
    </aside>
  </div>`;
}
