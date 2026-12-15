/*
 * Capstone project: build a production-ready knowledge assistant, one milestone per roadmap phase.
 * Written for this site; it is not one of the shared ChatGPT study guides.
 * Route: #/capstone[/<phase id> | /architecture | /progress]
 *
 * Milestones are assembled at runtime from the manifest (phases in order, their topics in order), so
 * topic numbers, titles and the phase grouping always match the rest of the site. Steps, acceptance
 * checks and guide links are keyed by topic slug; progress is stored under one localStorage key.
 */
import { html, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { useApp } from '../lib/app-context.js';
import { resolveSection } from '../lib/data.js';
import { href, topicHref } from '../lib/router.js';
import { cx, prefersReducedMotion } from '../lib/util.js';
import { Button, Callout, Diagram, Segmented } from '../viz/kit.js';

const STORAGE_KEY = 'aier:capstone';

/* ------------------------------------------------------------ project content, keyed by topic slug */

const MODULES = {
  'llm-fundamentals': {
    outcome: 'calls the model through one client module that logs tokens and cost and keeps every request inside a token budget',
    steps: [
      { id: 's1', text: 'Wrap the SDK in a single model-client module: timeouts, retries with exponential backoff and jitter, and one log line per call with model, input and output tokens, latency and cost.', primer: [['errors', 'Errors and retries'], ['cost', 'What a request costs']] },
      { id: 's2', text: 'Give every request a token budget: count input tokens before sending, trim or summarise old turns to stay under it, and cap generation with max_output_tokens.', refs: ['2. Tokenization and token counting', '5. Context windows'] },
    ],
    checks: [{ id: 'c1', text: 'A scripted 30-turn conversation never exceeds your input budget (e.g. 8,000 tokens), and every call’s tokens, latency and cost show up in the logs.' }],
    deliverables: ['A model-client module with retries, timeouts and token and cost logging'],
    stretch: [{ text: 'Run 10 hard multi-step questions at two reasoning-effort levels and compare accuracy, latency and tokens.', refs: ['8. Reasoning models'] }],
  },
  'prompting-and-model-capabilities': {
    outcome: 'answers from a versioned developer prompt in a validated JSON format, streams its replies and says “I don’t know” instead of guessing',
    steps: [
      { id: 's1', text: 'Write the developer (system) prompt — role, scope (questions about your domain only), refusal rules and answer format — plus 3–5 few-shot examples of ideal answers. Keep it in version control.', refs: ['2. System Prompts', '3. Few-Shot Prompting'] },
      { id: 's2', text: 'Return structured output (answer, category, sources, confidence) validated against a JSON Schema, for example with Pydantic, and stream the answer text into a minimal chat UI.', refs: ['4. Structured Outputs', '6. Streaming'] },
      { id: 's3', text: 'Add one function tool, such as get_order(order_id) backed by a local JSON file, to learn the round trip: the model asks for the call, your code runs it and sends the result back.', refs: ['5. Function Calling'] },
    ],
    checks: [{ id: 'c1', text: 'On 20 test questions the structured output validates 20 times out of 20, and all 5 out-of-scope questions get an explicit “I don’t know” rather than an invented answer.', refs: ['8. Hallucinations'] }],
    deliverables: ['A versioned prompt file and JSON Schema', 'A CLI or minimal web chat that streams answers'],
    stretch: [{ text: 'Put the long, stable instructions first and measure cached input tokens (usage.input_tokens_details.cached_tokens) and latency over repeated requests.', refs: ['7. Prompt Caching'] }],
  },
  'embeddings-vector-databases-semantic-search': {
    outcome: 'searches a real document collection by meaning, with pgvector and an HNSW index',
    steps: [
      { id: 's1', text: 'Assemble 200–1,000 documents you are allowed to use — for Ask Corner Shop, synthetic product manuals, help articles and the shop’s returns and delivery policies — and chunk them (start around 500 tokens with some overlap), keeping source metadata.', refs: ['4. Chunking'] },
      { id: 's2', text: 'Embed the chunks into PostgreSQL with pgvector, add an HNSW index and compare it with exact search on recall and latency.', refs: ['6. PostgreSQL pgvector', '8. HNSW', '7. Approximate Nearest-Neighbor'] },
    ],
    checks: [{ id: 'c1', text: 'Over 100 sample queries, HNSW returns at least 95% of exact search’s top-5 chunks, with p95 search latency under your target (e.g. 50 ms).' }],
    deliverables: ['An ingestion script (parse → chunk → embed → upsert) and a pgvector schema with an HNSW index'],
    stretch: [{ text: 'Compare two embedding models — for example a hosted model and a Sentence Transformers model — on the same queries.' }],
  },
  'advanced-rag-concepts': {
    outcome: 'combines keyword and vector search with metadata filters, so exact identifiers such as order numbers and error codes are never missed',
    steps: [
      { id: 's1', text: 'Parse documents properly (headings, tables, code blocks) and attach metadata — product, document type, date, source — to every chunk so queries can filter on it.', refs: ['9. Document Parsing', '8. Metadata Filters'] },
      { id: 's2', text: 'Add BM25 next to vector search and merge the two rankings (for example with reciprocal rank fusion); try query rewriting for vague questions and keep it only if results improve.', refs: ['2. BM25', '3. Hybrid Search', '4. Query Rewriting'] },
    ],
    checks: [{ id: 'c1', text: 'On 20 questions that contain exact identifiers (order numbers, error codes), hybrid search puts the right chunk in the top 5 at least 19 times — and beats vector-only search.' }],
    deliverables: ['A hybrid retriever with metadata filters'],
    stretch: [{ text: 'Try contextual retrieval or parent–child chunks and measure the change in Recall@5.', refs: ['6. Contextual Retrieval', '7. Parent-Child Chunks'] }],
  },
  'rag-optimization': {
    outcome: 'reranks its candidates and cites only sources it actually retrieved',
    steps: [
      { id: 's1', text: 'Retrieve about 20 candidates, rerank them with a cross-encoder and pass the top 5 to the model; require inline citations such as [doc-id] and check in code that every cited ID was retrieved.', refs: ['2. Reranking', '3. Citations in RAG'] },
    ],
    checks: [{ id: 'c1', text: 'Recall@5 ≥ 0.8 and MRR ≥ 0.6 on the golden set after reranking, and 100% of citations point to retrieved chunks.', refs: ['8. Recall@K', '9. MRR'] }],
    deliverables: ['A reranking stage and a citation checker'],
    stretch: [{ text: 'Build a small GraphRAG index (product → part → supplier) for multi-hop questions.', refs: ['4. GraphRAG'] }],
  },
  'rag-and-llm-evaluation': {
    outcome: 'is measured on a golden dataset, so every retrieval or prompt change is judged by numbers',
    steps: [
      { id: 's1', text: 'Build a golden dataset of at least 50 questions with expected answers and source document IDs (easy, multi-hop, identifier-heavy and out-of-scope); score it with an LLM judge, for example Ragas or DeepEval, and group the failures by root cause.', refs: ['2. Golden datasets', '3. Error analysis', '4. LLM-as-a-judge'] },
    ],
    checks: [{ id: 'c1', text: 'Faithfulness ≥ 0.9 and answer relevance ≥ 0.85 on the golden set, with the judge agreeing with your own labels on at least 24 of 30 spot-checked answers.', refs: ['7. Faithfulness', '8. Answer relevance'] }],
    deliverables: ['golden_dataset.json and an evaluation report with retrieval and answer metrics'],
    stretch: [{ text: 'Compare two prompt versions with pairwise judging and a scoring rubric.', refs: ['5. Pairwise comparison', '6. Rubric scoring'] }],
  },
  'agent-fundamentals': {
    outcome: 'decides for itself when to search the docs, look up records or answer — within a step budget',
    steps: [
      { id: 's1', text: 'Turn document search and a record lookup (such as get_order) into tools and build a ReAct-style loop: the model reasons, calls tools, reads the results and answers. Cap the number of steps.', refs: ['2. Tool Calling', '3. Agent Loops', '4. ReAct'] },
      { id: 's2', text: 'Engineer the context: keep short-term conversation state, compact it when it grows, and store long-term facts such as the products a customer owns and how they like to be contacted.', refs: ['7. Short-term Memory', '8. Long-term Memory', '10. Context Compaction'] },
    ],
    checks: [{ id: 'c1', text: 'On 20 multi-step tasks the agent finishes at least 18 within the step budget (e.g. at most 8 tool calls) and never runs past it.' }],
    deliverables: ['An agent loop with tools, memory and a step limit'],
    stretch: [{ text: 'Add a reflection step that checks the draft answer against the cited sources before replying.', refs: ['6. Reflection'] }],
  },
  'advanced-agent-architectures': {
    outcome: 'survives crashes with checkpoints and pauses for human approval before any write action',
    steps: [
      { id: 's1', text: 'Persist agent state at every step with checkpoints (for example LangGraph persistence) and add stop conditions: a step limit, a time limit and repeated-action detection.', refs: ['3. State and checkpoints', '5. Stop conditions'] },
      { id: 's2', text: 'Interrupt for human approval before write actions such as issuing a refund, and recover from tool errors with retries, a fallback and a clear failure message.', refs: ['4. Human-in-the-loop', '6. Error recovery'] },
    ],
    checks: [{ id: 'c1', text: 'Kill the process mid-task: it resumes from the last checkpoint without repeating completed tool calls, and no refund is ever issued without an approval record.' }],
    deliverables: ['A checkpointed workflow with an approval step'],
    stretch: [{ text: 'Split checking a request and planning the action into an orchestrator and worker agents with explicit handoffs.', refs: ['2. Orchestrator-worker pattern', '1. Multi-agent handoffs'] }],
  },
  'mcp-and-agent-communication': {
    outcome: 'reaches its tools through an MCP server that authorizes every call',
    steps: [
      { id: 's1', text: 'Expose search_docs, get_orders and issue_refund as MCP tools, the returns policy as a resource and a customer-reply template as a prompt; connect the agent as an MCP client.', refs: ['2. MCP Clients and Servers', '3. MCP Tools, Resources and Prompts'] },
      { id: 's2', text: 'Authorize each call: read tools for every signed-in user, issue_refund only with a write scope; validate arguments on the server.', refs: ['6. Tool Authorization'] },
    ],
    checks: [{ id: 'c1', text: 'The server works from the MCP Inspector or a second MCP client, and calling issue_refund without the write scope is rejected and logged.' }],
    deliverables: ['An MCP server exposing tools, a resource and a prompt'],
    stretch: [{ text: 'Expose the assistant to other agents over A2A, or try a computer-use tool inside a sandbox.', refs: ['4. A2A Protocol', '5. Computer Use'] }],
  },
  'caching-and-model-routing': {
    outcome: 'answers repeated questions from a cache, sends easy ones to a cheaper model and falls back when a provider fails',
    steps: [
      { id: 's1', text: 'Add a semantic cache for repeated questions — a similarity threshold, cache keys that include the user’s access level, a TTL — and put stable prompt content first so prefix caching applies.', refs: ['3. Semantic caching', '4. Prefix caching'] },
      { id: 's2', text: 'Route simple questions to a small model and hard ones to a larger model, add a fallback model or provider, and measure time to first token.', refs: ['1. Model routing', '2. Fallbacks', '7. Time to First Token'] },
    ],
    checks: [{ id: 'c1', text: 'On replayed traffic: at least 20% cache hits with zero wrong answers in a 50-hit spot check, and p95 time to first token under your target (e.g. 1.5 s) while streaming.' }],
    deliverables: ['Gateway configuration: cache, router and fallback chain'],
    stretch: [{ text: 'Cut cost per request by 30% through routing alone without lowering eval scores.' }],
  },
  'distributed-processing': {
    outcome: 'takes real traffic: one gateway for every model call, rate-limit-aware clients and asynchronous ingestion',
    steps: [
      { id: 's1', text: 'Send every model call through an LLM gateway — keys, quotas, rate limits and usage logs in one place — and make clients back off on 429s.', refs: ['2. LLM Gateway', '3. Provider Rate Limits'] },
      { id: 's2', text: 'Move ingestion and re-embedding to an async queue with batched embedding calls, so large uploads never slow down questions.', refs: ['5. Async Pipelines', '4. Batch Inference'] },
    ],
    checks: [{ id: 'c1', text: 'A load test at 3× expected peak completes with 0 failed user requests (429s absorbed by backoff or queueing) while a 10,000-document re-ingestion runs in the background.' }],
    deliverables: ['A load-test script and report: throughput, p50/p95 latency, error rate'],
    stretch: [{ text: 'Add multi-tenancy: separate teams get isolated data and their own quotas.', refs: ['6. Multi-tenancy'] }],
  },
  'reliability-and-observability': {
    outcome: 'is traced end to end with the latency and cost of every request, and its write tools are safe to retry',
    steps: [
      { id: 's1', text: 'Trace every request (for example with OpenTelemetry, Langfuse or LangSmith): spans for retrieval, each LLM call and each tool call, with tokens, cost and latency.', refs: ['4. Observability', '5. Cost Per Request'] },
      { id: 's2', text: 'Make write tools idempotent with idempotency keys, and run long agent jobs from a queue with retries and a dead-letter queue.', refs: ['3. Idempotent Tools', '2. Queue-Based Agents'] },
    ],
    checks: [{ id: 'c1', text: 'A dashboard shows p50/p95 latency, error rate and cost per request, and sending the same issue_refund call twice refunds the order exactly once.' }],
    deliverables: ['Tracing plus a latency and cost dashboard'],
    stretch: [{ text: 'Find your three most expensive request types and cut their cost.', refs: ['6. Cost Optimization'] }],
  },
  'agent-and-production-evaluations': {
    outcome: 'is guarded by evals in CI and watched for quality in production',
    steps: [
      { id: 's1', text: 'Turn the golden set into a regression suite that runs in CI on every prompt, model or retrieval change, and version prompts so each result maps to a prompt version.', refs: ['2. Regression suites', '3. Evals in CI', '8. Prompt versioning'] },
      { id: 's2', text: 'Add trajectory evals for agent tasks (right tools, right order, no wasted calls) and online evals: score a sample of production traces, collect thumbs up/down and A/B test one change.', refs: ['1. Trajectory evaluations', '4. Online evaluations', '6. User feedback', '5. A/B testing'] },
    ],
    checks: [{ id: 'c1', text: 'CI fails a pull request whose regression score drops by more than 2 points, and trajectory evals pass on at least 90% of agent tasks.' }],
    deliverables: ['A CI workflow that runs the evals, and an online-evaluation job'],
    stretch: [{ text: 'Run the red-team suite as a nightly job and track its pass rate over time.', refs: ['10. Red-team evaluations'] }],
  },
  'application-and-llm-security': {
    outcome: 'resists prompt injection and never leaks PII or secrets in its answers or logs',
    steps: [
      { id: 's1', text: 'Add input guardrails (injection and jailbreak detection, topic scope), PII redaction before anything is logged, and output validation (schema, citations, no secrets or PII).', refs: ['5. Input Guardrails', '7. PII Redaction', '6. Output Validation'] },
      { id: 's2', text: 'Plant indirect prompt injections in test documents and customer messages, give every tool least privilege and sandbox anything that executes code or commands.', refs: ['2. Indirect Prompt Injection', '9. Least-Privilege Tools', '10. Tool Sandboxing'] },
    ],
    checks: [{ id: 'c1', text: 'A red-team suite of at least 50 cases (direct and indirect injection, jailbreaks, data exfiltration) passes with 0 critical failures, and a PII scan of 1,000 logged requests finds nothing.' }],
    deliverables: ['A guardrail layer, plus a red-team dataset and report'],
    stretch: [{ text: 'Map every control to the OWASP Top 10 for LLM applications and note the gaps.', refs: ['4. OWASP LLM Top 10'] }],
  },
  'agent-security-and-governance': {
    outcome: 'shows people only the documents they may see, keeps secrets out of the code and audits every action',
    steps: [
      { id: 's1', text: 'Enforce document-level access control inside retrieval — filter by the user’s groups before ranking — and include the access level in cache keys.', refs: ['4. RAG Access Control'] },
      { id: 's2', text: 'Move secrets into a secrets manager, write an audit-log entry for every tool call and approval, and add per-user abuse rate limits.', refs: ['1. Secrets Management', '8. Audit Logs', '9. Abuse Rate Limits'] },
    ],
    checks: [{ id: 'c1', text: 'An access test over every role × document-group pair returns 0 unauthorized chunks, a secret scanner finds nothing in the repository, and every tool call appears in the audit log with user, arguments and decision.' }],
    deliverables: ['Access-control tests, an audit log and secrets held in a manager'],
    stretch: [{ text: 'Vet third-party MCP servers (pinned versions, reviewed permissions) and scan new documents for poisoning before ingestion.', refs: ['5. MCP Server Trust', '6. Data Poisoning'] }],
  },
  'local-and-hosted-model-serving': {
    outcome: 'can run on a self-hosted open model when cost, privacy or latency call for it',
    steps: [
      { id: 's1', text: 'Run an open model locally (for example Ollama or llama.cpp with a 4-bit GGUF) behind the same model-client interface, estimate its GPU memory, and compare GPU and API cost at your traffic.', refs: ['2. Local Models', '4. GPU Memory', '7. GPU vs API Cost'] },
    ],
    checks: [{ id: 'c1', text: 'Switching between the hosted API and the local model is a one-line config change, and both have golden-set scores and cost per 1,000 requests recorded side by side.' }],
    deliverables: ['A self-hosting decision note comparing quality, latency and cost'],
    stretch: [{ text: 'Compare 8-bit and 4-bit quantization on the golden set.', refs: ['6. INT8 and 4-bit Quantization'] }],
  },
  'high-performance-inference': {
    outcome: 'serves the open model efficiently under concurrent load',
    steps: [
      { id: 's1', text: 'Serve the open model with vLLM’s OpenAI-compatible server and load-test it at 1, 8 and 32 concurrent users to see continuous batching at work.', refs: ['2. vLLM', '4. Continuous Batching'] },
    ],
    checks: [{ id: 'c1', text: 'A benchmark table records tokens per second and p95 latency at 1, 8 and 32 concurrent users, and latency at your expected concurrency meets your SLO (e.g. p95 under 3 s for a 300-token answer).' }],
    deliverables: ['A vLLM deployment and a benchmark table'],
    stretch: [{ text: 'Try speculative decoding and measure the change in tokens per second.', refs: ['5. Speculative Decoding'] }],
  },
  'containerization-and-orchestration': {
    outcome: 'runs as containers on Kubernetes, with autoscaling and versioned releases',
    steps: [
      { id: 's1', text: 'Write Dockerfiles for the API, workers and ingestion, and a docker-compose.yml that also starts PostgreSQL with pgvector and Redis.', refs: ['1. Docker', '2. Docker Compose'] },
      { id: 's2', text: 'Deploy to Kubernetes (kind or minikube is fine) with readiness probes, a Horizontal Pod Autoscaler and versioned images, and release a new version as a canary.', refs: ['3. Kubernetes', '4. Autoscaling', '6. Model Versioning', '7. Canary Releases'] },
    ],
    checks: [{ id: 'c1', text: 'docker compose up starts the whole stack on a clean machine, and under load the API scales out and back in with no 5xx errors while new pods start.', refs: ['5. Cold Starts'] }],
    deliverables: ['Dockerfiles, a compose file and Kubernetes manifests (or a Helm chart)'],
    stretch: [{ text: 'Scale the model server to zero when idle and measure the cold start.', refs: ['5. Cold Starts'] }],
  },
  'production-deployment': {
    outcome: 'is released safely and run against explicit latency SLOs, drift alerts and cost dashboards',
    steps: [
      { id: 's1', text: 'Define latency SLOs (for example p95 time to first token) and cost dashboards, and alert on drift in question topics and retrieval scores.', refs: ['3. Latency SLOs', '6. Cost Dashboards', '2. Drift Monitoring'] },
      { id: 's2', text: 'Mirror production traffic to each new version (shadow traffic) before its canary, and configure fallback providers.', refs: ['1. Shadow Traffic', '5. Fallback Providers'] },
    ],
    checks: [{ id: 'c1', text: 'A new model or prompt version is promoted only after shadow and canary runs meet the SLO and eval thresholds, and a simulated provider outage fails over with under 1% failed requests.' }],
    deliverables: ['An SLO document, dashboards and a release runbook'],
    stretch: [{ text: 'Run an active–passive multi-region failover drill.', refs: ['4. Multi-Region Deployment'] }],
  },
};

/** Milestone narratives; each is attached to the phase whose topics it matches best (none if the match is weak). */
const BLUEPRINTS = [
  { slugs: ['llm-fundamentals', 'prompting-and-model-capabilities'], title: 'Talk to the model', goal: 'A minimal assistant that answers questions about your domain from a versioned prompt, returns validated JSON, streams its replies and logs the tokens and cost of every call.' },
  { slugs: ['embeddings-vector-databases-semantic-search', 'advanced-rag-concepts', 'rag-optimization', 'rag-and-llm-evaluation'], title: 'Answer from your documents', goal: 'Ground every answer in your documents: hybrid retrieval with reranking, checked citations, and a golden dataset that proves retrieval and answer quality.' },
  { slugs: ['agent-fundamentals', 'advanced-agent-architectures', 'mcp-and-agent-communication'], title: 'Let it act — safely', goal: 'Turn the assistant into an agent that searches docs, looks up live records and performs one write action through an MCP server, with checkpoints, stop conditions and human approval for every write.' },
  { slugs: ['caching-and-model-routing', 'distributed-processing', 'reliability-and-observability'], title: 'Make it fast, affordable and observable', goal: 'Put a gateway with caching, routing and fallbacks in front of the models, move heavy work onto queues, and trace every request with its latency and cost.' },
  { slugs: ['agent-and-production-evaluations', 'application-and-llm-security', 'agent-security-and-governance'], title: 'Prove it’s good and safe', goal: 'Gate every change on regression and trajectory evals in CI, watch quality in production, and defend against prompt injection, data leakage and over-privileged tools.' },
  { slugs: ['local-and-hosted-model-serving', 'high-performance-inference', 'containerization-and-orchestration', 'production-deployment'], title: 'Ship it', goal: 'Containerise the stack, deploy it to Kubernetes with autoscaling, optionally serve an open model with vLLM, and release changes behind shadow traffic, canaries, SLOs and cost dashboards.' },
];

/**
 * The project's shape is fixed (documents with citations, live records through tools, one write action
 * that needs approval); its domain is the learner's choice. Ask Corner Shop is the worked example whose
 * names the milestones use.
 */
const DOMAINS = [
  {
    id: 'shop',
    label: 'Ask Corner Shop',
    icon: 'package',
    intro: 'an assistant for the customers and support team of Corner Shop, a made-up online store. It answers questions about products, orders and the shop’s policies from your documents, looks up a customer’s orders, and issues a refund once a person approves.',
    questions: [
      ['What’s the return window for opened electronics?', 'documents'],
      ['Which of my orders shipped more than 5 days ago and still haven’t arrived?', 'live records'],
      ['What does error E-1042 on my Lumo Speaker mean?', 'documents with an exact error code'],
      ['Issue a refund for order A-10293.', 'a write action — needs approval'],
    ],
    data: 'made-up product manuals, help articles, a returns policy and a few hundred synthetic orders',
  },
  {
    id: 'courses',
    label: 'Course handbook',
    icon: 'graduation-cap',
    intro: 'an assistant for the students of a university. It answers questions about courses and rules from the course handbook, looks up a student’s enrolments and deadlines, and drops a course once the student confirms.',
    questions: [
      ['What do I need to have passed before I take Machine Learning II?', 'documents'],
      ['Which of my courses have an assignment due this week?', 'live records'],
      ['What does course CS-2041 cover?', 'documents with an exact course code'],
      ['Drop CS-2041 from my timetable.', 'a write action — needs approval'],
    ],
    data: 'a public course catalogue or a made-up handbook, plus synthetic enrolments and deadlines',
    names: 'get_enrolments and drop_course',
  },
  {
    id: 'recipes',
    label: 'Recipe collection',
    icon: 'book-open',
    intro: 'an assistant for home cooks. It answers cooking questions from a recipe collection, checks what is in the pantry, and adds missing ingredients to the shopping list once the cook approves.',
    questions: [
      ['How long does a vegetarian lasagne need in the oven?', 'documents'],
      ['What can I cook tonight with what’s in my pantry?', 'live records'],
      ['Which recipes use gochujang?', 'documents with an exact rare term'],
      ['Add the missing ingredients for the lasagne to my shopping list.', 'a write action — needs approval'],
    ],
    data: 'your own recipes or openly licensed ones, plus a made-up pantry list',
    names: 'get_pantry and add_to_shopping_list',
  },
];

function ProjectDomain() {
  const [id, setId] = useState('shop');
  const d = DOMAINS.find((x) => x.id === id);
  return html`
    <p>
      Every version has the same shape: an assistant that <strong>answers from a document collection</strong> with citations, <strong>looks up live records</strong> through tools and performs <strong>one write action that needs approval</strong>, and runs like a
      production service. Pick a domain you find interesting. <strong>Ask Corner Shop</strong> is the worked example the milestones use.
    </p>
    <div class="cap-domain">
      <${Segmented} label="Project domain" size="sm" value=${id} onChange=${setId} options=${DOMAINS.map((x) => ({ value: x.id, label: x.label, icon: x.icon }))} />
    </div>
    <p><strong>${d.label}</strong> is ${d.intro}</p>
    <h3>Questions it should handle</h3>
    <ul class="cap-questions">
      ${d.questions.map(([q, note]) => html`<li key=${q}>“${q}” <span class="cap-questions__note">(${note})</span></li>`)}
    </ul>
    ${d.names && html`<p class="cap-domain__names">The milestones name Ask Corner Shop’s tools, such as get_order and issue_refund. Use your own instead, for example ${d.names}.</p>`}
    <h3>Suggested stack</h3>
    <div class="cap-stack">
      ${['Python + FastAPI', 'An LLM API (the starter uses OpenAI’s)', 'PostgreSQL + pgvector', 'Redis', 'An MCP server', 'LangGraph (optional)', 'Ragas or DeepEval', 'OpenTelemetry or Langfuse', 'Docker + Kubernetes (kind)', 'vLLM or Ollama (optional)'].map((s) => html`<span key=${s} class="chip">${s}</span>`)}
    </div>
    <${Callout} icon="shield-check" tone="info" title="Ground rules.">
      Use public or synthetic data (for this domain: ${d.data}) unless you have permission for real documents. Keep keys out of the repository from day one, and measure a baseline before each change so every milestone ends with numbers, not impressions.
    <//>
  `;
}

/* Final architecture. Each component lists the topics that add or upgrade it; its milestone is the earliest one. */
const ARCH_W = 1150;
const ARCH_H = 530;
const ARCH_NODES = [
  { id: 'users', x: 92, y: 200, w: 150, label: 'Users', sub: 'chat UI · streaming', icon: 'users', slugs: ['prompting-and-model-capabilities'] },
  { id: 'api', x: 292, y: 200, w: 166, label: 'Assistant API', sub: 'prompts · schemas', icon: 'server', slugs: ['llm-fundamentals', 'prompting-and-model-capabilities'] },
  { id: 'guard', x: 292, y: 72, w: 166, label: 'Guardrails', sub: 'injection · PII · output', icon: 'shield', slugs: ['application-and-llm-security', 'agent-security-and-governance'] },
  { id: 'retriever', x: 292, y: 330, w: 166, label: 'Hybrid retriever', sub: 'BM25 + vectors · rerank', icon: 'file-search', slugs: ['embeddings-vector-databases-semantic-search', 'advanced-rag-concepts', 'rag-optimization', 'agent-security-and-governance'] },
  { id: 'vdb', x: 292, y: 452, w: 150, h: 64, shape: 'cylinder', label: 'pgvector', sub: 'HNSW index', icon: 'database', slugs: ['embeddings-vector-databases-semantic-search'] },
  { id: 'ingest', x: 92, y: 452, w: 150, label: 'Ingestion', sub: 'parse · chunk · embed', icon: 'file-text', slugs: ['embeddings-vector-databases-semantic-search', 'advanced-rag-concepts', 'distributed-processing'] },
  { id: 'agent', x: 548, y: 330, w: 166, label: 'Agent loop', sub: 'plan · tools · approvals', icon: 'bot', slugs: ['agent-fundamentals', 'advanced-agent-architectures', 'reliability-and-observability'] },
  { id: 'tools', x: 548, y: 452, w: 166, label: 'MCP tool server', sub: 'records · actions', icon: 'plug', slugs: ['mcp-and-agent-communication', 'application-and-llm-security', 'reliability-and-observability'] },
  { id: 'gateway', x: 800, y: 200, w: 176, label: 'Model gateway', sub: 'retry · route · cache', icon: 'split', slugs: ['llm-fundamentals', 'caching-and-model-routing', 'distributed-processing', 'production-deployment'] },
  { id: 'llm', x: 1045, y: 130, w: 170, label: 'Hosted LLM API', sub: 'Responses API', icon: 'cloud', slugs: ['llm-fundamentals'] },
  { id: 'selfhost', x: 1045, y: 270, w: 170, label: 'Self-hosted model', sub: 'vLLM · quantized', icon: 'cpu', slugs: ['local-and-hosted-model-serving', 'high-performance-inference'] },
  { id: 'obs', x: 855, y: 410, w: 186, h: 46, shape: 'pill', label: 'Observability', sub: 'traces · cost · SLOs', icon: 'activity', slugs: ['reliability-and-observability', 'production-deployment'] },
  { id: 'evals', x: 1052, y: 410, w: 186, h: 46, shape: 'pill', label: 'Evaluation', sub: 'golden set · CI · online', icon: 'test-tube', slugs: ['rag-and-llm-evaluation', 'agent-and-production-evaluations'] },
  { id: 'gov', x: 855, y: 478, w: 186, h: 46, shape: 'pill', label: 'Governance', sub: 'authz · audit · secrets', icon: 'lock', slugs: ['agent-security-and-governance'] },
  { id: 'platform', x: 1052, y: 478, w: 186, h: 46, shape: 'pill', label: 'Platform', sub: 'Docker · K8s · canary', icon: 'container', slugs: ['containerization-and-orchestration', 'production-deployment'] },
];
const ARCH_EDGES = [
  { from: 'users', to: 'api', both: true },
  { from: 'api', to: 'guard', both: true, dashed: true },
  { from: 'api', to: 'gateway', label: 'model calls' },
  { from: 'gateway', to: 'llm' },
  { from: 'gateway', to: 'selfhost', dashed: true },
  { from: 'api', to: 'retriever', both: true },
  { from: 'retriever', to: 'vdb', both: true },
  { from: 'ingest', to: 'vdb' },
  { from: 'api', to: 'agent' },
  { from: 'agent', to: 'retriever', both: true },
  { from: 'agent', to: 'tools', both: true, label: 'MCP' },
  { from: 'agent', to: 'gateway' },
];

/* ------------------------------------------------------------ plan (built from the manifest) */

function matchBlueprints(phases) {
  const pairs = [];
  for (const p of phases) {
    const slugs = new Set(p.topics.map((t) => t.slug));
    BLUEPRINTS.forEach((b, bi) => {
      const shared = b.slugs.filter((s) => slugs.has(s)).length;
      if (shared) pairs.push({ phase: p.id, bi, score: shared / new Set([...b.slugs, ...slugs]).size });
    });
  }
  pairs.sort((a, b) => b.score - a.score);
  const result = new Map();
  const used = new Set();
  for (const pr of pairs) {
    if (pr.score < 0.6 || result.has(pr.phase) || used.has(pr.bi)) continue;
    result.set(pr.phase, BLUEPRINTS[pr.bi]);
    used.add(pr.bi);
  }
  return result;
}

const fallbackModule = (topic) => ({
  outcome: `applies the ideas of “${topic.title}”`,
  steps: [{ id: 'apply', text: `Read “${topic.title}” and apply its central technique to the assistant; note what changed and how you measured it.` }],
  checks: [],
  deliverables: [],
  stretch: [],
});

function buildPlan(app) {
  const phases = app.phases
    .map((p) => ({ ...p, topics: app.topics.filter((t) => t.phase === p.id).sort((a, b) => a.order - b.order) }))
    .filter((p) => p.topics.length);
  const blueprints = matchBlueprints(phases);
  const milestones = phases.map((phase, index) => {
    const m = { id: phase.id, index, number: index + 1, phase, topics: phase.topics, steps: [], checks: [], deliverables: [], stretch: [], outcomes: [] };
    for (const topic of phase.topics) {
      const mod = MODULES[topic.slug] || fallbackModule(topic);
      const links = (item) => {
        const found = (item.refs || []).map((q) => resolveSection(topic, q)).filter(Boolean);
        const sections = found
          .filter((s, i) => found.findIndex((x) => x.id === s.id) === i)
          .map((s) => ({ href: topicHref(topic.slug, 'guide', s.id), text: s.text, sr: ` (${topic.title})` }));
        const primer = (item.primer || []).map(([id, label]) => ({ href: href('start', id), text: `Starter: ${label}`, icon: 'graduation-cap' }));
        return [...sections, ...primer];
      };
      mod.steps.forEach((s) => m.steps.push({ key: `${topic.slug}:${s.id}`, text: s.text, links: links(s) }));
      mod.checks.forEach((c) => m.checks.push({ key: `${topic.slug}:${c.id}`, text: c.text, links: links(c) }));
      m.deliverables.push(...mod.deliverables);
      (mod.stretch || []).forEach((s, i) => m.stretch.push({ key: `${topic.slug}:x${i}`, text: s.text, links: links(s) }));
      if (mod.outcome) m.outcomes.push(mod.outcome);
    }
    const bp = blueprints.get(phase.id);
    return { ...m, title: bp?.title || phase.title, goal: bp?.goal || null };
  });

  const milestoneOf = {};
  milestones.forEach((m) => m.topics.forEach((t) => (milestoneOf[t.slug] = m.index)));
  const nodes = ARCH_NODES.map((n) => {
    const ms = [...new Set(n.slugs.map((s) => milestoneOf[s]).filter((v) => v !== undefined))].sort((a, b) => a - b);
    return ms.length ? { ...n, m: ms[0], ms, tone: milestones[ms[0]].phase.color, badge: String(ms[0] + 1) } : null;
  }).filter(Boolean);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const edges = ARCH_EDGES.filter((e) => byId[e.from] && byId[e.to]).map((e) => {
    const m = Math.max(byId[e.from].m, byId[e.to].m);
    return { ...e, m, tone: milestones[m].phase.color };
  });
  const items = milestones.flatMap((m) => [...m.steps, ...m.checks]);
  return { milestones, nodes, edges, items };
}

/* ------------------------------------------------------------ progress (one localStorage key) */

function readProgress() {
  let raw;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { available: false, done: {} };
  }
  const done = {};
  try {
    const data = raw ? JSON.parse(raw) : null;
    if (data && typeof data.done === 'object' && data.done) {
      for (const [key, value] of Object.entries(data.done)) if (value === true) done[key] = true;
    }
  } catch {
    /* corrupt data: start fresh */
  }
  return { available: true, done };
}

function writeProgress(done) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, done, updatedAt: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

function useProgress() {
  const [state, setState] = useState(readProgress);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === STORAGE_KEY || e.key === null) setState(readProgress());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const commit = (done) => {
    const next = { available: latest.current.available && writeProgress(done), done };
    latest.current = next;
    setState(next);
  };
  return {
    ...state,
    set(key, value) {
      const done = { ...latest.current.done };
      if (value) done[key] = true;
      else delete done[key];
      commit(done);
    },
    reset: () => commit({}),
  };
}

/* ------------------------------------------------------------ navigation helpers */

const sectionDomId = (id) => (id === 'architecture' || id === 'progress' ? `cap-${id}` : `cap-m-${id}`);

function scrollToTarget(id, smooth) {
  const el = document.getElementById(sectionDomId(id));
  if (!el) return false;
  el.scrollIntoView({ behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto', block: 'start' });
  return true;
}

/** Scroll without a hash change (the router would jump to the top first) but keep the URL shareable. */
function jumpTo(id) {
  return (e) => {
    if (e && (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    e?.preventDefault();
    if (!scrollToTarget(id, true)) return;
    try {
      history.replaceState(history.state, '', href('capstone', id));
    } catch {
      /* the URL update is optional */
    }
    document.getElementById(`${sectionDomId(id)}-h`)?.focus({ preventScroll: true });
  };
}

function useDeepLink(section, valid) {
  useEffect(() => {
    if (!section || !valid.has(section)) return undefined;
    let expected = null;
    const pin = () => {
      if (expected !== null && Math.abs(window.scrollY - expected) > 4) return;
      if (scrollToTarget(section, false)) expected = window.scrollY;
    };
    const frame = requestAnimationFrame(pin);
    const timers = [250, 700].map((ms) => setTimeout(pin, ms));
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [section]);
}

/* ------------------------------------------------------------ components */

function Meter({ done, total, label, large }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return html`<div class=${cx('cap-meter', large && 'cap-meter--lg')}>
    <div class="cap-meter__top"><span>${done} of ${total} done</span><strong>${pct}%</strong></div>
    <div class="cap-meter__bar" role="progressbar" aria-label=${label} aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${done} aria-valuetext=${`${done} of ${total} done`}>
      <span style=${{ width: `${pct}%` }}></span>
    </div>
  </div>`;
}

function ItemLinks({ links }) {
  if (!links.length) return null;
  return html`<div class="cap-links">
    ${links.map((l) => html`<a key=${l.href} class="chip chip--sm" href=${l.href}>${l.icon ? html`<${Icon} name=${l.icon} size=${12} />` : html`<${Icon} name="book-open" size=${12} />`}${l.text}${l.sr && html`<span class="sr-only">${l.sr}</span>`}</a>`)}
  </div>`;
}

function CheckItem({ item, checked, onChange }) {
  const id = `cap-item-${item.key.replace(/[^a-z0-9]+/gi, '-')}`;
  return html`<li class=${cx('cap-check', checked && 'is-done')}>
    <input type="checkbox" id=${id} checked=${checked} onChange=${(e) => onChange(item.key, e.currentTarget.checked)} />
    <div class="cap-check__body">
      <label for=${id}>${item.text}</label>
      <${ItemLinks} links=${item.links} />
    </div>
  </li>`;
}

function Milestone({ m, count, progress }) {
  const items = [...m.steps, ...m.checks];
  const done = items.filter((i) => progress.done[i.key]).length;
  const dom = sectionDomId(m.id);
  return html`<section class="milestone" id=${dom} aria-labelledby=${`${dom}-h`} style=${{ '--phase': m.phase.color }}>
    <header class="milestone__head">
      <span class="milestone__num" aria-hidden="true">${m.number}</span>
      <div class="milestone__intro">
        <p class="milestone__kicker">Milestone ${m.number} of ${count} · ${m.phase.title}</p>
        <h2 id=${`${dom}-h`} tabindex="-1">${m.title}</h2>
        ${m.goal
          ? html`<p class="milestone__goal"><strong>Goal:</strong> ${m.goal}</p>`
          : html`<div class="milestone__goal"><strong>Goal — by the end of this milestone the assistant:</strong>
              <ul>${m.outcomes.map((o) => html`<li key=${o}>${o}</li>`)}</ul></div>`}
      </div>
      <div class="milestone__meter"><${Meter} done=${done} total=${items.length} label=${`Milestone ${m.number} progress`} /></div>
    </header>
    <div class="milestone__guides">
      <span class="milestone__guides-label"><${Icon} name="book-open" size=${14} /> Guides</span>
      ${m.topics.map(
        (t) => html`<span key=${t.slug} class="cap-topic">
          <a class="chip" href=${topicHref(t.slug)}>Topic ${t.order} · ${t.title}</a>
          <a class="chip chip--visual" href=${topicHref(t.slug, 'visual')}><${Icon} name="sparkles" size=${13} /> Visual<span class="sr-only"> explainer for ${t.title}</span></a>
        </span>`,
      )}
    </div>
    <div class="milestone__body">
      <div>
        <h3><${Icon} name="list-checks" size=${15} /> Steps</h3>
        <ol class="cap-list">
          ${m.steps.map((s) => html`<${CheckItem} key=${s.key} item=${s} checked=${!!progress.done[s.key]} onChange=${progress.set} />`)}
        </ol>
      </div>
      <div>
        <h3><${Icon} name="target" size=${15} /> Done when…</h3>
        ${m.checks.length
          ? html`<ul class="cap-list">${m.checks.map((c) => html`<${CheckItem} key=${c.key} item=${c} checked=${!!progress.done[c.key]} onChange=${progress.set} />`)}</ul>`
          : html`<p class="cap-empty">You can show the steps working end to end.</p>`}
        ${m.deliverables.length > 0 &&
        html`<h3><${Icon} name="package" size=${15} /> Deliverables</h3>
          <ul class="cap-deliverables">${m.deliverables.map((d) => html`<li key=${d}>${d}</li>`)}</ul>`}
      </div>
    </div>
    ${m.stretch.length > 0 &&
    html`<details class="cap-stretch">
      <summary><${Icon} name="chevron-right" size=${15} /> Stretch goals <span>(optional · ${m.stretch.length})</span></summary>
      <ul>
        ${m.stretch.map((s) => html`<li key=${s.key}><span>${s.text}</span><${ItemLinks} links=${s.links} /></li>`)}
      </ul>
    </details>`}
  </section>`;
}

function Architecture({ plan }) {
  const [sel, setSel] = useState('all');
  const [picked, setPicked] = useState(null);
  const { milestones, nodes: baseNodes, edges } = plan;
  const m = sel === 'all' ? null : milestones[sel];
  const nodes = m ? baseNodes.map((n) => ({ ...n, ghost: n.m > m.index })) : baseNodes;
  const touched = m ? baseNodes.filter((n) => n.ms.includes(m.index)) : [];
  const added = touched.filter((n) => n.m === m?.index);
  const upgraded = touched.filter((n) => n.m !== m?.index);
  const pick = (id) => {
    const node = baseNodes.find((n) => n.id === id);
    if (!node) return;
    setPicked(id);
    setSel(node.m);
  };
  const choose = (v) => {
    setPicked(null);
    setSel(v);
  };
  const chips = (list) => list.map((n) => html`<span key=${n.id} class="cap-node-chip" style=${{ '--tone': n.tone }}>${n.label}</span>`);

  return html`<div class="cap-arch">
    <div class="cap-arch__controls">
      <span class="cap-arch__label" aria-hidden="true">Show</span>
      <${Segmented} label="Architecture view" size="sm" value=${sel} onChange=${choose}
        options=${[{ value: 'all', label: 'Finished system' }, ...milestones.map((x) => ({ value: x.index, label: `${x.number}. ${x.phase.title}` }))]} />
    </div>
    <${Diagram} nodes=${nodes} edges=${edges} width=${ARCH_W} height=${ARCH_H} minWidth=${760} selected=${picked}
      active=${m ? touched.map((n) => n.id) : undefined} activeEdges=${m ? edges.filter((e) => e.m === m.index).map((e) => `${e.from}>${e.to}`) : undefined}
      onNodeClick=${pick} label="Capstone architecture: select a component to see the milestone that adds it">
      <g class="cap-arch__group" aria-hidden="true">
        <rect x="752" y="378" width="396" height="136" rx="14" />
        <text x="764" y="371">Across the whole system</text>
      </g>
    <//>
    <div class="cap-arch__caption" aria-live="polite">
      ${m
        ? html`<p class="cap-arch__kicker" style=${{ '--phase': m.phase.color }}>Milestone ${m.number} · ${m.phase.title}</p>
            <h3>${m.title}</h3>
            <div class="cap-arch__rows">
              ${added.length > 0 && html`<p><span class="cap-arch__tag">Adds</span>${chips(added)}</p>`}
              ${upgraded.length > 0 && html`<p><span class="cap-arch__tag">Upgrades</span>${chips(upgraded)}</p>`}
            </div>
            <a class="btn btn--sm" href=${href('capstone', m.id)} onClick=${jumpTo(m.id)}>Go to the milestone ${m.number} steps <${Icon} name="arrow-down" size=${14} /></a>`
        : html`<p class="cap-arch__kicker">The finished system</p>
            <h3>${nodes.length} components, built over ${milestones.length} milestones</h3>
            <p class="cap-arch__text">Numbers show the milestone that adds each component, and colours match its phase. Pick a milestone above — or click a component — to highlight what that milestone adds (bright), what it upgrades, and what comes later (dashed).</p>`}
    </div>
  </div>`;
}

/* ------------------------------------------------------------ page */

export function CapstonePage({ section }) {
  const app = useApp();
  const plan = useMemo(() => buildPlan(app), [app]);
  const progress = useProgress();
  const [confirmReset, setConfirmReset] = useState(false);
  const valid = useMemo(() => new Set(['architecture', 'progress', ...plan.milestones.map((m) => m.id)]), [plan]);
  useDeepLink(section, valid);
  useEffect(() => {
    document.title = 'Capstone project — AI Engineer Roadmap 2.0';
  }, []);

  const { milestones, items } = plan;
  const doneTotal = items.filter((i) => progress.done[i.key]).length;
  const stepCount = milestones.reduce((n, m) => n + m.steps.length, 0);
  const checkCount = milestones.reduce((n, m) => n + m.checks.length, 0);
  const first = milestones[0];

  return html`<article class="doc-page cap-page" style=${{ '--phase': 'var(--accent)' }}>
    <header class="topic-hero doc-hero">
      <div class="topic-hero__inner">
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="#/">Roadmap</a><${Icon} name="chevron-right" size=${13} /><span>Capstone project</span>
        </nav>
        <h1>Capstone: build a production-ready knowledge assistant</h1>
        <p class="written-badge"><${Icon} name="info" size=${14} /> Written for this site · not part of the ChatGPT study guides</p>
        <p class="doc-hero__lead">
          One project that grows with the roadmap, in a domain you choose: an assistant that answers from your documents with citations, looks up live records and acts through tools with human approval, and ships like a real service — cached, traced, evaluated, secured and deployed. Each phase adds one milestone.
        </p>
        <div class="topic-hero__meta">
          <span><${Icon} name="flag" size=${14} />${milestones.length} milestones, one per phase</span>
          <span><${Icon} name="list-checks" size=${14} />${stepCount} steps · ${checkCount} acceptance checks</span>
          <span><${Icon} name="save" size=${14} />Progress saved in this browser</span>
        </div>
        <div class="doc-hero__ctas">
          ${first && html`<a class="btn btn--primary" href=${href('capstone', first.id)} onClick=${jumpTo(first.id)}><${Icon} name="play" size=${15} /> Start milestone 1</a>`}
          <a class="btn" href=${href('start')}><${Icon} name="graduation-cap" size=${15} /> New to LLM APIs? Read the starter</a>
        </div>
      </div>
    </header>

    <div class="page cap-body">
      <div class="cap-intro">
        <section class="cap-project" aria-labelledby="cap-project-h">
          <h2 id="cap-project-h" class="section__title">The project</h2>
          <${ProjectDomain} />
        </section>

        <section class="card cap-progress" id="cap-progress" aria-labelledby="cap-progress-h">
          <h2 id="cap-progress-h" tabindex="-1">Your progress</h2>
          <${Meter} done=${doneTotal} total=${items.length} label="Overall capstone progress" large />
          <ol class="cap-progress__list">
            ${milestones.map((m) => {
              const list = [...m.steps, ...m.checks];
              const done = list.filter((i) => progress.done[i.key]).length;
              return html`<li key=${m.id} style=${{ '--phase': m.phase.color }}>
                <a href=${href('capstone', m.id)} onClick=${jumpTo(m.id)}><span class="phase-dot"></span>${m.number}. ${m.title}</a>
                <span class="cap-progress__count">${done}/${list.length}</span>
                <div class="cap-progress__bar" aria-hidden="true"><span style=${{ width: `${list.length ? (done / list.length) * 100 : 0}%` }}></span></div>
              </li>`;
            })}
          </ol>
          ${doneTotal === items.length && items.length > 0 &&
          html`<${Callout} icon="check-circle" tone="ok" title="Capstone complete.">Every step and check is ticked — time to write it up.<//>`}
          <p class="cap-progress__note">
            ${progress.available
              ? 'Ticks are saved in this browser only, under one local-storage entry.'
              : 'This browser isn’t letting the page store data, so ticks last only until you leave the page.'}
          </p>
          ${doneTotal > 0 &&
          (confirmReset
            ? html`<div class="cap-reset" role="group" aria-label="Confirm reset">
                <span>Clear all ${doneTotal} ticks?</span>
                <${Button} variant="primary" size="sm" onClick=${() => { progress.reset(); setConfirmReset(false); }}>Yes, reset</${Button}>
                <${Button} size="sm" onClick=${() => setConfirmReset(false)}>Cancel</${Button}>
              </div>`
            : html`<${Button} icon="rotate-ccw" variant="ghost" size="sm" onClick=${() => setConfirmReset(true)}>Reset progress</${Button}>`)}
        </section>
      </div>

      <section class="section cap-section" id="cap-architecture" aria-labelledby="cap-architecture-h">
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="workflow" size=${14} /> Final architecture</span>
            <h2 id="cap-architecture-h" class="section__title" tabindex="-1">What you’ll have built</h2>
            <p class="section__sub">Every component maps to a phase of the roadmap. Step through the milestones to watch the system grow.</p>
          </div>
        </div>
        <${Architecture} plan=${plan} />
      </section>

      <section class="section cap-section" aria-labelledby="cap-milestones-h">
        <div class="section__head">
          <div>
            <span class="eyebrow"><${Icon} name="route" size=${14} /> Milestones</span>
            <h2 id="cap-milestones-h" class="section__title">One milestone per phase</h2>
            <p class="section__sub">Read the linked guide sections, build the steps, then tick each “Done when…” check once you can show the number.</p>
          </div>
        </div>
        <${Callout} icon="target" tone="accent" title="The targets are examples.">
          Measure a baseline first, then set targets that fit your data and traffic. A check counts as done when you can demonstrate it, not when the code exists.
        <//>
      </section>
      <div class="cap-milestones">
        ${milestones.map((m) => html`<${Milestone} key=${m.id} m=${m} count=${milestones.length} progress=${progress} />`)}
      </div>

      <section class="section cap-section cap-finish" aria-labelledby="cap-finish-h">
        <h2 id="cap-finish-h" class="section__title">When you’re done</h2>
        <ul>
          <li>Write a README with the final architecture, each milestone’s numbers (baseline → result) and what you would do next.</li>
          <li>Record a three-minute demo: a cited answer, an approved tool call, a blocked prompt injection and a canary release.</li>
          <li>Keep the eval suite and dashboards running — they are the proof that the system still works.</li>
        </ul>
        <div class="doc-hero__ctas">
          <a class="btn" href="#/"><${Icon} name="route" size=${15} /> Back to the roadmap</a>
          <a class="btn btn--ghost" href=${href('start')}><${Icon} name="graduation-cap" size=${15} /> Calling an LLM API</a>
        </div>
      </section>
    </div>
  </article>`;
}
