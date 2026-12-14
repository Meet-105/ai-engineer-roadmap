import {
  html, useState, useMemo, useRef, useEffect, Icon, cx, clamp,
  Diagram, PlayControls, useStepper, useInterval, useInView, scrollFocusable,
  Slider, Segmented, Toggle, Button, Stat, StatRow, Callout, Legend, PALETTE, tone,
} from '../kit.js';
import { fmtInt, fmtNum, fmtPct, prefersReducedMotion } from '../../lib/util.js';

/* ------------------------------------------------ shared helpers */

const Formula = ({ children }) => html`<div class="v-formula" style=${{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>${children}</div>`;
const ink = (color) => `color-mix(in srgb, ${color} 50%, var(--text))`;
/** Badge with text dark/light enough for AA contrast in both themes (same look as the kit's Badge). */
const Tag = ({ tone: t = 'accent', children }) => html`<span class="vbadge" style=${{ '--tone': tone(t), color: ink(tone(t)) }}>${children}</span>`;
const Field = ({ label, hint, children }) => html`<div class="ctl">
  <div class="ctl__top"><span style=${{ color: 'var(--text-2)', fontWeight: 600 }}>${label}</span></div>
  ${children}
  ${hint && html`<div class="ctl__hint">${hint}</div>`}
</div>`;

function useWidth(ref, initial = 640) {
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    if (!('ResizeObserver' in window)) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return width;
}

function niceStep(max, count = 4) {
  const raw = Math.max(max, 1e-9) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
}

/** FlowStepper variant that can draw extra SVG (e.g. a cluster boundary) on the diagram. */
function Walkthrough({ nodes, edges, steps, width, height, label, decor }) {
  const stepper = useStepper(steps.length, { interval: 3400 });
  const s = steps[stepper.step];
  return html`<div class="stepper">
    <${Diagram} nodes=${nodes} edges=${edges} width=${width} height=${height} active=${s.nodes} activeEdges=${s.edges || []} label=${label}>
      ${decor}
    <//>
    <div class="stepper__panel">
      <div class="stepper__caption" aria-live="polite">
        <span class="stepper__num">Step ${stepper.step + 1} of ${steps.length}</span>
        <h3>${s.title}</h3>
        <div class="stepper__body">${s.body}</div>
      </div>
      <${PlayControls} stepper=${stepper} labels=${steps.map((x) => x.title)} />
    </div>
  </div>`;
}

const boundaryLabel = { font: '700 11px var(--font-sans)', letterSpacing: '.06em', textTransform: 'uppercase', fill: 'var(--muted)' };

/* ------------------------------------------------ 1. release lifecycle */

const LC_NODES = [
  { id: 'dev', x: 95, y: 65, w: 180, label: 'Develop', sub: 'FastAPI + Dockerfile', icon: 'code', tone: 'muted' },
  { id: 'build', x: 320, y: 65, w: 170, label: 'Build image', sub: 'docker build …:v2', icon: 'package', tone: 'info' },
  { id: 'ireg', x: 545, y: 65, w: 175, label: 'Image registry', sub: 'docker push', icon: 'archive', tone: 'info' },
  { id: 'mreg', x: 800, y: 65, w: 185, label: 'Model registry', sub: 'v2 + eval results', icon: 'git-branch', tone: 'violet' },
  { id: 'users', x: 95, y: 325, w: 170, label: 'Users', sub: 'production traffic', icon: 'users', tone: 'muted' },
  { id: 'gw', x: 320, y: 325, w: 180, label: 'Service / gateway', sub: 'splits traffic', icon: 'split', tone: 'accent' },
  { id: 'canary', x: 570, y: 265, w: 160, label: 'Canary v2', sub: '1 Pod · ~10%', icon: 'flag', tone: 'warn' },
  { id: 'stable', x: 570, y: 390, w: 160, label: 'Stable v1', sub: '9 Pods · ~90%', icon: 'boxes', tone: 'ok' },
  { id: 'monitor', x: 815, y: 265, w: 170, label: 'Monitoring', sub: 'errors · latency', icon: 'activity', tone: 'pink' },
  { id: 'hpa', x: 815, y: 390, w: 170, label: 'HPA', sub: 'min 2 · max 10', icon: 'trending-up', tone: 'info' },
];
const LC_EDGES = [
  { from: 'dev', to: 'build' },
  { from: 'build', to: 'ireg' },
  { from: 'ireg', to: 'canary', label: 'kubectl apply' },
  { from: 'mreg', to: 'canary', label: 'load v2' },
  { from: 'users', to: 'gw' },
  { from: 'gw', to: 'canary', label: '~10%' },
  { from: 'gw', to: 'stable', label: '~90%' },
  { from: 'canary', to: 'monitor', label: 'metrics' },
  { from: 'stable', to: 'monitor', dashed: true },
  { from: 'hpa', to: 'stable', label: 'scale' },
];
const LC_STEPS = [
  { title: 'Development', nodes: ['dev'], edges: [],
    body: 'Build and test the FastAPI assistant locally — Docker Compose runs Redis, Postgres and Chroma next to it.' },
  { title: 'Containerization', nodes: ['dev', 'build'], edges: ['dev>build'],
    body: '`docker build -t ai-assistant:v2 .` packages the code and its dependencies into an image that runs the same everywhere.' },
  { title: 'Image registry', nodes: ['build', 'ireg'], edges: ['build>ireg'],
    body: '`docker push myregistry/ai-assistant:v2` stores the image (Docker Hub, Amazon ECR…) so every cluster node can pull it.' },
  { title: 'Model registry', nodes: ['mreg'], edges: [],
    body: 'Register the new model version with its evaluation results. The image version and the model version are tracked separately.' },
  { title: 'Deployment', nodes: ['ireg', 'mreg', 'canary'], edges: ['ireg>canary', 'mreg>canary'],
    body: 'Kubernetes creates the v2 Pods: pull the image, load the model, and only mark them ready once the readiness probe passes.' },
  { title: 'Canary release', nodes: ['users', 'gw', 'canary', 'stable'], edges: ['users>gw', 'gw>canary', 'gw>stable'],
    body: 'A small share of real traffic reaches v2 — here 9 stable Pods + 1 canary Pod ≈ 10% — while v1 keeps serving everyone else.' },
  { title: 'Monitoring', nodes: ['canary', 'stable', 'monitor'], edges: ['canary>monitor', 'stable>monitor'],
    body: 'Compare both versions: error rate, latency, hallucinations, token usage and user feedback.' },
  { title: 'Promotion or rollback', nodes: ['gw', 'canary', 'stable', 'monitor', 'mreg'], edges: ['gw>canary', 'canary>monitor'],
    body: 'Healthy → raise v2’s share step by step to 100%. Unhealthy → route all traffic back to v1.' },
  { title: 'Autoscaling', nodes: ['hpa', 'stable', 'canary'], edges: ['hpa>stable'],
    body: 'The Horizontal Pod Autoscaler adds or removes Pods as traffic changes — and each new Pod pays the cold-start cost before it is ready.' },
];

function LifecycleScene() {
  const decor = html`<g>
    <rect x="455" y="200" width="475" height="245" rx="18" fill="none" stroke="var(--border-strong)" stroke-dasharray="6 5" />
    <text x="918" y="219" text-anchor="end" style=${boundaryLabel}>Kubernetes cluster</text>
  </g>`;
  return html`<${Walkthrough} nodes=${LC_NODES} edges=${LC_EDGES} steps=${LC_STEPS} width=${960} height=${460} decor=${decor}
    label="Production deployment lifecycle of an AI assistant" />`;
}

/* ------------------------------------------------ 2. Docker: layers, cache, containers */

const DF_LINES = {
  from: { ins: 'FROM', arg: 'python:3.12-slim', size: 130, secs: 6, deps: ['base'] },
  workdir: { ins: 'WORKDIR', arg: '/app', size: 0, secs: 0.1, deps: [] },
  req: { ins: 'COPY', arg: 'requirements.txt .', size: 0.01, secs: 0.2, deps: ['req'] },
  pip: { ins: 'RUN', arg: 'pip install --no-cache-dir -r requirements.txt', size: 420, secs: 48, deps: [] },
  code: { ins: 'COPY', arg: '. .', size: 2, secs: 0.4, deps: ['code', 'req'] },
  expose: { ins: 'EXPOSE', arg: '8000', size: 0, secs: 0, deps: [], meta: true },
  cmd: { ins: 'CMD', arg: '["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]', size: 0, secs: 0, deps: [], meta: true },
};
const DF_GOOD = ['from', 'workdir', 'req', 'pip', 'code', 'expose', 'cmd'];
const DF_BAD = ['from', 'workdir', 'code', 'pip', 'expose', 'cmd'];
const DF_ACTIONS = {
  cold: { label: 'First build', changed: [], cold: true, icon: 'package' },
  code: { label: 'Edit main.py → rebuild', changed: ['code'], icon: 'file-code' },
  req: { label: 'Add a package → rebuild', changed: ['req'], icon: 'list' },
};

function buildLayers(order, action) {
  const a = DF_ACTIONS[action];
  let broken = !!a.cold;
  return order.map((id) => {
    const l = { id, ...DF_LINES[id] };
    const invalid = broken || l.deps.some((d) => a.changed.includes(d));
    if (invalid) broken = true;
    return { ...l, status: invalid ? 'built' : 'cached', took: invalid ? l.secs : 0 };
  });
}
const fmtSize = (mb) => (mb >= 1 ? `${fmtInt(mb)} MB` : mb > 0 ? `${Math.round(mb * 1000)} KB` : '—');

function DockerScene() {
  const [action, setAction] = useState('cold');
  const [badOrder, setBadOrder] = useState(false);
  const [volume, setVolume] = useState(false);
  const [layerFiles, setLayerFiles] = useState([]);
  const [volFiles, setVolFiles] = useState([]);
  const [runs, setRuns] = useState(1);
  const [note, setNote] = useState('Container started from ai-assistant:v1.');
  const layers = buildLayers(badOrder ? DF_BAD : DF_GOOD, action);
  const total = layers.reduce((s, l) => s + l.took, 0);
  const size = layers.reduce((s, l) => s + l.size, 0);
  const rebuilt = layers.filter((l) => l.status === 'built' && !l.meta).length;
  const fsLayers = layers.filter((l) => !l.meta);

  const upload = () => {
    const name = `report-${layerFiles.length + volFiles.length + 1}.pdf`;
    if (volume) setVolFiles((f) => [...f, name]);
    else setLayerFiles((f) => [...f, name]);
    setNote(volume ? `${name} was written to the volume “uploads”.` : `${name} was written to the container’s writable layer.`);
  };
  const recreate = () => {
    const lost = layerFiles.length;
    setLayerFiles([]);
    setRuns((r) => r + 1);
    setNote(lost
      ? `docker rm + docker run: the new container starts with an empty writable layer — ${lost} file${lost > 1 ? 's' : ''} lost.${volFiles.length ? ' Files in the volume are still there.' : ''}`
      : `Container recreated.${volFiles.length ? ' Files in the volume survived.' : ''}`);
  };

  return html`<div class="v-stack">
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <div class="v-row">
        ${Object.entries(DF_ACTIONS).map(([k, a]) => html`<${Button} key=${k} icon=${a.icon} variant=${action === k ? 'primary' : 'default'} onClick=${() => setAction(k)}>${a.label}<//>`)}
      </div>
      <${Toggle} label="Copy all code before pip install" hint="a common Dockerfile mistake" checked=${badOrder} onChange=${setBadOrder} />
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="file-code" size=${14} /> Dockerfile → build (docker build -t ai-assistant:v1 .)</p>
        <div style=${{ display: 'grid', gap: '4px' }} aria-live="polite">
          ${layers.map((l, i) => html`<div key=${l.id} style=${{ display: 'grid', gridTemplateColumns: '18px minmax(0, 1fr) auto', gap: '8px', alignItems: 'center', padding: '6px 8px', borderRadius: '8px',
            background: l.status === 'built' && !l.meta ? 'color-mix(in srgb, var(--warn) 10%, var(--surface))' : 'var(--surface)', border: '1px solid var(--border)' }}>
            <span class="v-mono v-muted" style=${{ fontSize: '11px' }}>${i + 1}</span>
            <span class="v-mono" style=${{ fontSize: '12.5px', overflowWrap: 'anywhere' }}><strong style=${{ color: ink('var(--phase)') }}>${l.ins}</strong> ${l.arg}</span>
            <span style=${{ display: 'inline-flex', gap: '6px', alignItems: 'center', whiteSpace: 'nowrap' }}>
              ${l.meta
                ? html`<${Tag} tone="muted">config<//>`
                : l.status === 'built' ? html`<${Tag} tone="warn">built ${fmtNum(l.took, 1)}s<//>` : html`<${Tag} tone="ok">cached<//>`}
            </span>
          </div>`)}
        </div>
      </div>
      <div class="v-stack">
        <${StatRow}>
          <${Stat} label="Build time" value=${`${fmtNum(total, 1)} s`} tone=${total > 10 ? 'warn' : 'ok'} hint="illustrative" />
          <${Stat} label="Layers rebuilt" value=${`${rebuilt} of ${fsLayers.length}`} />
          <${Stat} label="Image size" value=${`≈${fmtInt(size)} MB`} />
        <//>
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="layers" size=${14} /> Image layers (read-only, stacked)</p>
          <div style=${{ display: 'flex', flexDirection: 'column-reverse', gap: '3px' }}>
            ${fsLayers.map((l) => html`<div key=${l.id} title=${`${l.ins} ${l.arg}`} style=${{ display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '4px 10px', borderRadius: '6px',
              minHeight: `${18 + Math.round(Math.log10(1 + l.size) * 9)}px`, alignItems: 'center', fontSize: '12.5px',
              background: l.status === 'built' ? 'color-mix(in srgb, var(--warn) 22%, var(--surface))' : 'color-mix(in srgb, var(--phase) 14%, var(--surface))',
              border: `1px solid ${l.status === 'built' ? 'var(--warn)' : 'color-mix(in srgb, var(--phase) 45%, var(--border))'}` }}>
              <span class="v-mono" style=${{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${l.ins} ${l.arg.length > 22 ? `${l.arg.slice(0, 22)}…` : l.arg}</span>
              <span class="v-mono" style=${{ color: 'var(--text-2)' }}>${fmtSize(l.size)}</span>
            </div>`)}
          </div>
          <p class="v-note">A changed layer invalidates every layer above it. Copying requirements.txt first keeps the slow pip layer cached when only code changes.</p>
        </div>
      </div>
    </div>

    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="container" size=${14} /> Run it: image → container</p>
      <div class="v-formula" style=${{ whiteSpace: 'normal', overflowWrap: 'anywhere', marginBottom: '10px' }}>docker run -d -p 8000:8000 ${volume ? '-v uploads:/app/uploads ' : ''}--name ai-assistant ai-assistant:v1</div>
      <div class="v-split">
        <div class="v-stack" style=${{ gap: '4px' }}>
          <div style=${{ padding: '8px 12px', borderRadius: '10px', border: '1.5px dashed var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, var(--surface))' }}>
            <div class="v-small" style=${{ fontWeight: 700 }}>Container #${runs} · writable layer</div>
            <div class="v-row" style=${{ gap: '6px', marginTop: '6px', minHeight: '26px' }}>
              ${layerFiles.length ? layerFiles.map((f) => html`<span key=${f} class="v-chip"><${Icon} name="file-pdf" size=${14} />${f}</span>`) : html`<span class="v-small v-muted">empty</span>`}
            </div>
          </div>
          <div style=${{ padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface-3)' }}>
            <div class="v-small" style=${{ fontWeight: 700 }}>Image ai-assistant:v1 · ${fsLayers.length} read-only layers · ≈${fmtInt(size)} MB</div>
            <div class="v-small v-muted">shared by every container started from this image</div>
          </div>
          <div style=${{ padding: '8px 12px', borderRadius: '10px', border: `1px ${volume ? 'solid' : 'dashed'} var(--warn)`, background: volume ? 'color-mix(in srgb, var(--warn) 12%, var(--surface))' : 'transparent' }}>
            <div class="v-small" style=${{ fontWeight: 700 }}><${Icon} name="hard-drive" size=${13} /> Volume “uploads” ${volume ? '· mounted at /app/uploads' : '· not mounted'}</div>
            <div class="v-row" style=${{ gap: '6px', marginTop: '6px', minHeight: '26px' }}>
              ${volFiles.length ? volFiles.map((f) => html`<span key=${f} class="v-chip"><${Icon} name="file-pdf" size=${14} />${f}</span>`) : html`<span class="v-small v-muted">empty</span>`}
            </div>
          </div>
        </div>
        <div class="v-stack">
          <${Toggle} label="Mount a volume for uploads" hint="-v uploads:/app/uploads" checked=${volume} onChange=${setVolume} />
          <div class="v-row">
            <${Button} icon="file-pdf" variant="primary" onClick=${upload}>Upload a report<//>
            <${Button} icon="refresh-cw" onClick=${recreate}>docker rm + docker run<//>
          </div>
          <${Callout} icon="info" tone=${note.includes('lost') ? 'bad' : 'info'}><span aria-live="polite">${note}</span><//>
          <p class="v-note" style=${{ margin: 0 }}>Containers share the host OS kernel — they are isolated processes, not virtual machines. Sizes and times are illustrative.</p>
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 3. Docker Compose */

const CP_NODES = [
  { id: 'host', x: 95, y: 190, w: 165, label: 'Your laptop', sub: 'browser · curl', icon: 'monitor', tone: 'muted' },
  { id: 'api', x: 380, y: 110, w: 180, label: 'api', sub: 'FastAPI · 8000:8000', icon: 'server', tone: 'accent', group: 'app' },
  { id: 'worker', x: 380, y: 280, w: 180, label: 'worker', sub: 'python worker.py', icon: 'cog', tone: 'accent', group: 'app' },
  { id: 'redis', x: 660, y: 70, w: 180, label: 'redis', sub: 'redis:7 · 6379', icon: 'zap', tone: 'orange', group: 'dep' },
  { id: 'postgres', x: 660, y: 190, w: 180, label: 'postgres', sub: 'postgres:16', icon: 'database', tone: 'info', group: 'dep' },
  { id: 'chroma', x: 660, y: 310, w: 180, label: 'chroma', sub: 'chromadb · 8001:8000', icon: 'boxes', tone: 'violet', group: 'dep' },
  { id: 'vol', x: 875, y: 190, w: 130, h: 62, label: 'postgres_data', sub: 'named volume', shape: 'cylinder', tone: 'warn' },
];
const CP_CHROMA_VOL = { id: 'cvol', x: 875, y: 310, w: 130, h: 62, label: 'chroma_data', sub: 'named volume', shape: 'cylinder', tone: 'warn' };
const CP_EDGES = [
  { from: 'host', to: 'api', label: ':8000' },
  { from: 'api', to: 'redis' },
  { from: 'api', to: 'postgres' },
  { from: 'api', to: 'chroma' },
  { from: 'worker', to: 'redis' },
  { from: 'postgres', to: 'vol', label: 'mount' },
  { from: 'host', to: 'chroma', label: ':8001', curve: 150, dashed: true },
];
const CP_TESTS = [
  { id: 'r-local', from: 'api', url: 'redis://localhost:6379', ok: false, nodes: ['api'], edges: [],
    why: 'Inside the api container, localhost is the api container itself — nothing listens on 6379 there.' },
  { id: 'r-name', from: 'api', url: 'redis://redis:6379', ok: true, nodes: ['api', 'redis'], edges: ['api>redis'],
    why: 'Compose puts the services on one network where each service name works as a hostname.' },
  { id: 'c-host', from: 'api', url: 'http://chroma:8001', ok: false, nodes: ['api', 'chroma'], edges: ['api>chroma'],
    why: '8001 is the port published on your laptop. Inside the network, chroma listens on its container port 8000.' },
  { id: 'c-name', from: 'api', url: 'http://chroma:8000', ok: true, nodes: ['api', 'chroma'], edges: ['api>chroma'],
    why: 'Service name + container port — the same CHROMA_URL the guide’s compose.yaml sets.' },
  { id: 'c-laptop', from: 'your laptop', url: 'http://localhost:8001', ok: true, nodes: ['host', 'chroma'], edges: ['host>chroma'],
    why: 'The published port "8001:8000" forwards your laptop’s port 8001 to chroma’s port 8000.' },
];
const UP_LOG = (chromaVol) => [
  '$ docker compose up -d',
  '[+] Running 8/8',
  ' ✔ Network ai_default        Created',
  ' ✔ Container redis           Started',
  ' ✔ Container postgres        Started   (volume postgres_data)',
  ` ✔ Container chroma          Started${chromaVol ? '   (volume chroma_data)' : ''}`,
  ' ✔ Container ai-api          Started   (after redis, postgres, chroma)',
  ' ✔ Container worker          Started   (after redis)',
];
const DOWN_LOG = (chromaVol) => [
  '$ docker compose down',
  ' ✔ Container ai-api          Removed',
  ' ✔ Container worker          Removed',
  ' ✔ Container redis           Removed',
  ' ✔ Container postgres        Removed',
  ' ✔ Container chroma          Removed',
  ' ✔ Network ai_default        Removed',
  `   named volumes kept: postgres_data${chromaVol ? ', chroma_data' : ''}`,
];

function ComposeScene() {
  const [phase, setPhase] = useState('up');
  const [test, setTest] = useState('r-name');
  const [rows, setRows] = useState(2);
  const [docs, setDocs] = useState(2);
  const [chromaVol, setChromaVol] = useState(false);
  const [log, setLog] = useState(UP_LOG(false));
  const [note, setNote] = useState('');

  useEffect(() => {
    if (phase !== 'deps' && phase !== 'app') return undefined;
    const id = setTimeout(() => setPhase(phase === 'deps' ? 'app' : 'up'), 750);
    return () => clearTimeout(id);
  }, [phase]);

  const running = (n) => !n.group || (n.group === 'dep' ? phase !== 'down' : phase === 'app' || phase === 'up');
  const starting = phase === 'deps' || phase === 'app';
  const nodes = [...CP_NODES, ...(chromaVol ? [CP_CHROMA_VOL] : [])].map((n) => ({
    ...n,
    ghost: !running(n),
    badge: starting && n.group ? (n.group === 'dep' ? '1' : '2') : undefined,
  }));
  const t = CP_TESTS.find((x) => x.id === test);
  const up = phase === 'up';
  const edges = [...CP_EDGES, ...(chromaVol ? [{ from: 'chroma', to: 'cvol', label: 'mount' }] : [])]
    .map((e) => (t && !t.ok && t.edges.includes(`${e.from}>${e.to}`) ? { ...e, tone: 'bad' } : e));

  const composeUp = () => {
    setLog(UP_LOG(chromaVol));
    setPhase(prefersReducedMotion() ? 'up' : 'deps');
    setNote(phase === 'down'
      ? `Back up: postgres still has ${rows} rows (its volume survived)${chromaVol ? ', and chroma reloaded its data from chroma_data.' : ', but chroma starts empty — its data lived only in the removed container.'}`
      : '');
  };
  const composeDown = () => {
    setLog(DOWN_LOG(chromaVol));
    setPhase('down');
    if (!chromaVol) setDocs(0);
    setNote(chromaVol ? 'Containers removed; both named volumes were kept.' : 'Containers removed. postgres_data is a named volume and was kept; chroma had no volume, so its embeddings are gone.');
  };
  const save = () => {
    setRows((r) => r + 1);
    setDocs((d) => d + 1);
    setNote('Saved: one row in postgres and one embedding in chroma.');
  };

  return html`<div class="v-stack">
    <${Diagram} nodes=${nodes} edges=${edges} width=${960} height=${380} label="Docker Compose stack for the AI assistant"
      active=${up && t ? t.nodes : undefined} activeEdges=${up && t ? t.edges : []}>
      <rect x="268" y="20" width="500" height="345" rx="18" fill="none" stroke="var(--border-strong)" stroke-dasharray="6 5" />
      <text x="284" y="42" style=${boundaryLabel}>Compose network</text>
    <//>
    <div class="v-split">
      <div class="v-stack">
        <div class="v-row">
          <${Button} icon="play" variant="primary" onClick=${composeUp} disabled=${phase !== 'down'}>docker compose up -d<//>
          <${Button} icon="x-circle" onClick=${composeDown} disabled=${phase !== 'up'}>docker compose down<//>
          <${Button} icon="save" variant="ghost" onClick=${save} disabled=${!up}>Save a document<//>
        </div>
        <${Toggle} label="Give chroma a named volume too" hint="volumes: chroma_data:/data" checked=${chromaVol} onChange=${(v) => { setChromaVol(v); setNote(v ? 'chroma now stores its data in the volume chroma_data.' : ''); }} />
        <div class="v-grid" style=${{ '--cols': 2 }}>
          <${Stat} label="postgres rows" value=${rows} hint="stored in volume postgres_data" tone="info" />
          <${Stat} label="chroma embeddings" value=${docs} hint=${chromaVol ? 'stored in volume chroma_data' : 'only in the container layer'} tone=${chromaVol ? 'info' : 'warn'} />
        </div>
        ${note && html`<${Callout} icon="hard-drive" tone=${note.includes('gone') || note.includes('starts empty') ? 'warn' : 'info'}><span aria-live="polite">${note}</span><//>`}
        <pre class="v-code" aria-label="Docker Compose output">${log.join('\n')}</pre>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="plug" size=${14} /> Which connection string works?</p>
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${CP_TESTS.map((x) => html`<button key=${x.id} type="button" class=${cx('v-chip', x.id === test && 'is-on')} onClick=${() => setTest(x.id)} aria-pressed=${x.id === test}
            style=${{ cursor: 'pointer', justifyContent: 'space-between', width: '100%', textAlign: 'left', '--tone': 'var(--phase)' }}>
            <span><span class="v-small" style=${{ color: 'var(--text-2)' }}>from ${x.from}: </span><span class="v-mono" style=${{ overflowWrap: 'anywhere' }}>${x.url}</span></span>
          </button>`)}
        </div>
        <div style=${{ marginTop: '10px' }} aria-live="polite">
          ${t && (up
            ? html`<${Callout} icon=${t.ok ? 'check-circle' : 'x-circle'} tone=${t.ok ? 'ok' : 'bad'} title=${t.ok ? 'Connects.' : 'Connection refused.'}>${t.why}<//>`
            : html`<${Callout} icon="alert-triangle" tone="warn" title="Nothing is running.">Start the stack with docker compose up -d first.<//>`)}
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------ 4. Kubernetes autoscaling + cold starts */

const POD_CAP = 300;
const HPA_TARGET = 0.7;
const HPA_MAX = 10;
const HPA_SYNC = 15;
const HPA_WINDOW = 60;
const QUEUE_MAX = 1000;
const HIST_LEN = 180;
const TRAFFIC = [
  { value: 50, label: 'Night · 50' },
  { value: 100, label: 'Normal · 100' },
  { value: 2000, label: 'Peak · 2,000' },
];
const coldTotal = (load) => 2 + 3 + load + 5;
const podPhase = (age, load) => (age < 2 ? 'starting container' : age < 5 ? 'initializing runtime' : age < 5 + load ? 'loading model' : 'warming up');

function hpaInit() {
  return { t: 0, nextId: 3, pods: [{ id: 1, age: 999, ready: true }, { id: 2, age: 999, ready: true }], desired: 2, recs: [], queue: 0, failed: 0, calc: null, hist: [], events: [] };
}

function reconcile(pods, desired, nextId) {
  let next = pods;
  let id = nextId;
  const added = [];
  if (next.length < desired) {
    next = [...next];
    while (next.length < desired) {
      next.push({ id, age: 0, ready: false });
      added.push(id);
      id += 1;
    }
  } else if (next.length > desired) {
    const readyFirst = [...next.filter((x) => x.ready), ...next.filter((x) => !x.ready)];
    next = readyFirst.slice(0, desired).sort((a, b) => a.id - b.id);
  }
  return { pods: next, nextId: id, added };
}

function hpaTick(s, p) {
  const t = s.t + 1;
  const cold = coldTotal(p.load);
  const events = [...s.events];
  const pods = s.pods.map((x) => {
    const age = x.age + 1;
    const ready = x.ready || age >= cold;
    if (ready && !x.ready) events.push(`t=${t}s · Pod ${x.id} ready`);
    return { ...x, age, ready };
  });
  const ready = pods.filter((x) => x.ready).length;
  const starting = pods.length - ready;
  const demand = p.traffic / 60;
  const toStarting = p.readiness || !pods.length ? 0 : (demand * starting) / pods.length;
  const capacity = (ready * POD_CAP) / 60;
  let queue = s.queue + demand - toStarting;
  queue -= Math.min(queue, capacity);
  let failed = s.failed + toStarting;
  if (queue > QUEUE_MAX) {
    failed += queue - QUEUE_MAX;
    queue = QUEUE_MAX;
  }
  let { desired, recs, calc } = s;
  if (t % HPA_SYNC === 0) {
    const load = ((demand - toStarting) * 60) / POD_CAP;
    const avg = pods.length ? load / pods.length : 0;
    const ratio = avg / HPA_TARGET;
    const raw = Math.abs(ratio - 1) <= 0.1 ? pods.length : Math.ceil(pods.length * ratio - 1e-9);
    const rec = clamp(raw, p.minPods, HPA_MAX);
    recs = [...recs.filter((r) => r.t > t - HPA_WINDOW), { t, n: rec }];
    const nextDesired = rec >= pods.length ? rec : Math.max(...recs.map((r) => r.n));
    if (nextDesired !== desired) events.push(`t=${t}s · HPA: ${desired} → ${nextDesired} replicas`);
    desired = nextDesired;
    calc = { current: pods.length, avg, raw, rec, desired, tolerance: Math.abs(ratio - 1) <= 0.1 };
  }
  desired = Math.max(desired, p.minPods);
  const r = reconcile(pods, desired, s.nextId);
  const nowReady = r.pods.filter((x) => x.ready).length;
  const hist = [...s.hist, { t, demand: p.traffic, ready: nowReady, desired }].slice(-HIST_LEN);
  return { ...s, t, pods: r.pods, nextId: r.nextId, queue, failed, desired, recs, calc, hist, events: events.slice(-4) };
}

function hpaScripted(p) {
  let s = hpaInit();
  for (let i = 0; i < 40; i += 1) s = hpaTick(s, { ...p, traffic: 100 });
  for (let i = 0; i < 22; i += 1) s = hpaTick(s, { ...p, traffic: 2000 });
  return s;
}

function HpaChart({ hist }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const H = 210;
  const pad = { l: 50, r: 12, t: 12, b: 26 };
  const iw = Math.max(40, width - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const x0 = hist.length ? hist[0].t : 0;
  const x1 = Math.max(x0 + 60, hist.length ? hist[hist.length - 1].t : 60);
  const peak = Math.max(1, ...hist.map((h) => Math.max(h.demand, h.desired * POD_CAP, h.ready * POD_CAP)));
  const step = niceStep(peak * 1.05);
  const yMax = Math.ceil((peak * 1.05) / step) * step;
  const sx = (x) => pad.l + ((x - x0) / (x1 - x0)) * iw;
  const sy = (y) => pad.t + ih - (clamp(y, 0, yMax) / yMax) * ih;
  const stepPath = (key, scale = 1) => hist.map((h, i) => `${i ? `L${sx(h.t).toFixed(1)},${sy(hist[i - 1][key] * scale).toFixed(1)} L` : 'M'}${sx(h.t).toFixed(1)},${sy(h[key] * scale).toFixed(1)}`).join(' ');
  const cap = stepPath('ready', POD_CAP);
  const area = hist.length ? `${cap} L${sx(hist[hist.length - 1].t)},${sy(0)} L${sx(hist[0].t)},${sy(0)} Z` : '';
  const over = hist.filter((h, i) => i > 0 && h.demand > h.ready * POD_CAP);
  const yTicks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const mono = { font: '500 11px var(--font-mono)', fill: 'var(--muted)' };
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${H}`} width="100%" height=${H} role="img" style=${{ display: 'block' }}
      aria-label="Demand versus ready serving capacity over time">
      ${over.map((h) => html`<rect key=${`o${h.t}`} x=${sx(h.t - 1)} y=${pad.t} width=${Math.max(1, sx(h.t) - sx(h.t - 1) + 0.5)} height=${ih} fill="color-mix(in srgb, var(--bad) 13%, transparent)" />`)}
      ${yTicks.map((y, i) => html`<g key=${`y${i}`}>
        <line x1=${pad.l} x2=${pad.l + iw} y1=${sy(y)} y2=${sy(y)} stroke="var(--border)" stroke-dasharray=${i ? '3 4' : ''} />
        <text x=${pad.l - 7} y=${sy(y) + 4} text-anchor="end" style=${mono}>${y >= 1000 ? `${fmtNum(y / 1000, 1)}K` : y}</text>
      </g>`)}
      <text x=${pad.l} y=${H - 8} style=${mono}>${x0}s</text>
      <text x=${pad.l + iw} y=${H - 8} text-anchor="end" style=${mono}>${x1}s</text>
      ${hist.length > 1 && html`<g>
        <path d=${area} fill="color-mix(in srgb, var(--phase) 16%, transparent)" stroke="none" />
        <path d=${cap} fill="none" stroke="var(--phase)" stroke-width="2.2" />
        <path d=${stepPath('desired', POD_CAP)} fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 5" />
        <path d=${stepPath('demand')} fill="none" stroke="var(--accent)" stroke-width="2.6" />
      </g>`}
    </svg>
  </div>`;
}

function ColdStartBar({ load }) {
  const total = coldTotal(load);
  const parts = [
    { label: 'start container', short: 'container', secs: 2, color: 'var(--muted)' },
    { label: 'initialize runtime', short: 'runtime', secs: 3, color: 'var(--accent-2)' },
    { label: 'load model', short: `load model · ${load} s`, secs: load, color: 'var(--warn)' },
    { label: 'warm up', short: 'warm-up', secs: 5, color: '#a78bfa' },
  ];
  return html`<div class="v-stack" style=${{ gap: '6px' }}>
    <div role="img" aria-label=${`Cold start: ${parts.map((x) => `${x.label} ${x.secs} s`).join(', ')}; ${total} s in total`}
      style=${{ display: 'flex', height: '30px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border)' }}>
      ${parts.map((x) => html`<div key=${x.label} title=${`${x.label} · ${x.secs} s`} style=${{ width: `${(x.secs / total) * 100}%`, display: 'flex', alignItems: 'center',
        padding: '0 6px', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: '11.5px', fontWeight: 600, color: 'var(--text)', transition: 'width .3s',
        background: `color-mix(in srgb, ${x.color} 30%, var(--surface))`, boxShadow: `inset 0 -3px 0 ${x.color}` }}>${x.secs / total >= 0.15 ? x.short : ''}</div>`)}
    </div>
    <div class="v-row" style=${{ justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--text-2)' }}><span>0 s</span><span>${total} s until the Pod is ready</span></div>
    <${Legend} items=${parts.map((x) => ({ label: `${x.label} · ${x.secs} s`, color: x.color }))} />
  </div>`;
}

function AutoscaleScene() {
  const DEFAULTS = { load: 15, minPods: 2, readiness: true };
  const [traffic, setTraffic] = useState(2000);
  const [load, setLoad] = useState(DEFAULTS.load);
  const [minPods, setMinPods] = useState(DEFAULTS.minPods);
  const [readiness, setReadiness] = useState(true);
  const [sim, setSim] = useState(() => hpaScripted(DEFAULTS));
  const [playing, setPlaying] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref);
  const params = { traffic, load, minPods, readiness };
  useInterval(() => setSim((s) => hpaTick(s, params)), playing && inView ? 120 : null);

  const ready = sim.pods.filter((x) => x.ready);
  const starting = sim.pods.filter((x) => !x.ready);
  const routedToReady = readiness ? traffic : (traffic * ready.length) / Math.max(1, sim.pods.length);
  const util = ready.length ? routedToReady / (ready.length * POD_CAP) : 0;
  const capPerSec = (ready.length * POD_CAP) / 60;
  const wait = sim.queue > 0.5 ? (capPerSec ? sim.queue / capPerSec : Infinity) : 0;
  const c = sim.calc;
  const crash = () => {
    setSim((s) => {
      const victim = s.pods.find((x) => x.ready);
      if (!victim) return s;
      const left = s.pods.filter((x) => x.id !== victim.id);
      const r = reconcile(left, s.desired, s.nextId);
      return { ...s, pods: r.pods, nextId: r.nextId, events: [...s.events, `t=${s.t}s · Pod ${victim.id} crashed${r.added.length ? ` → Deployment creates Pod ${r.added[0]}` : ""}`].slice(-4) };
    });
  };
  const reset = () => {
    setPlaying(false);
    setTraffic(2000);
    setSim(hpaScripted({ load, minPods, readiness }));
  };

  return html`<div class="v-stack" ref=${ref}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <div class="v-row">
        <${Button} icon=${playing ? 'pause' : 'play'} variant="primary" onClick=${() => setPlaying((v) => !v)}>${playing ? 'Pause' : 'Run'}<//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${reset}>Replay spike<//>
        <${Button} icon="bug" onClick=${crash}>Crash a Pod<//>
      </div>
      <${Field} label="Incoming traffic (requests/min)">
        <${Segmented} label="Incoming traffic" size="sm" value=${traffic} onChange=${setTraffic} options=${TRAFFIC} />
      <//>
    </div>
    <div class="ctl-row">
      <${Slider} label="Model load time" min=${5} max=${90} step=${5} value=${load} onChange=${setLoad} format=${(v) => `${v} s`}
        hint=${`cold start = 2 + 3 + ${load} + 5 = ${coldTotal(load)} s`} />
      <${Slider} label="minReplicas (warm Pods)" min=${1} max=${4} value=${minPods} onChange=${setMinPods} hint="the guide's HPA uses 2" />
      <${Toggle} label="Readiness probe" hint="send traffic only to Pods whose model is loaded" checked=${readiness} onChange=${setReadiness} />
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="boxes" size=${14} /> Deployment ai-assistant · t = ${sim.t}s · ${sim.pods.length} Pods</p>
      <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '8px' }}>
        ${sim.pods.map((pod) => {
          const pct = pod.ready ? Math.min(1, util) : Math.min(1, pod.age / coldTotal(load));
          const color = pod.ready ? (util > 1 ? 'var(--bad)' : 'var(--ok)') : 'var(--warn)';
          return html`<div key=${pod.id} style=${{ padding: '8px', borderRadius: '10px', border: `1px ${pod.ready ? 'solid' : 'dashed'} ${color}`, background: `color-mix(in srgb, ${color} 9%, var(--surface))` }}>
            <div class="v-row" style=${{ justifyContent: 'space-between', gap: '4px' }}>
              <strong style=${{ fontSize: '13px' }}>Pod ${pod.id}</strong>
              <${Icon} name=${pod.ready ? 'check-circle' : 'loader-circle'} size=${14} />
            </div>
            <div class="v-small" style=${{ fontSize: '11.5px', minHeight: '30px', color: 'var(--text-2)' }}>${pod.ready ? `CPU ${Math.round(util * 100)}%${util > 1 ? ' · overloaded' : ''}` : podPhase(pod.age, load)}</div>
            <div style=${{ height: '6px', borderRadius: '4px', background: 'var(--surface-3)', overflow: 'hidden' }}>
              <div style=${{ width: `${pct * 100}%`, height: '100%', background: color, transition: 'width .2s' }}></div>
            </div>
          </div>`;
        })}
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="chart-line" size=${14} /> Demand vs ready capacity (requests/min)</p>
        <${HpaChart} hist=${sim.hist} />
        <${Legend} items=${[{ label: 'demand', color: 'var(--accent)' }, { label: 'ready capacity (ready Pods × 300)', color: 'var(--phase)' }, { label: 'HPA target capacity', color: 'var(--warn)' }, { label: 'overloaded', color: 'color-mix(in srgb, var(--bad) 45%, transparent)' }]} />
      </div>
      <div class="v-stack">
        <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          <${Stat} label="Ready Pods" value=${`${ready.length} / ${sim.desired}`} hint=${`${starting.length} still cold-starting`} tone="info" />
          <${Stat} label="CPU per ready Pod" value=${`${Math.round(util * 100)}%`} hint="HPA target 70%" tone=${util > 1 ? 'bad' : util > 0.8 ? 'warn' : 'ok'} />
          <${Stat} label="Queued requests" value=${fmtInt(sim.queue)} hint=${wait === Infinity ? 'no ready Pods' : `≈${fmtNum(wait, 1)} s extra wait`} tone=${sim.queue > 1 ? 'warn' : undefined} />
          <${Stat} label="Failed requests" value=${fmtInt(sim.failed)} hint=${readiness ? 'timeouts only' : 'sent to loading Pods'} tone=${sim.failed > 0 ? 'bad' : undefined} />
        </div>
        ${c && html`<${Formula}>desired = ceil(${c.current} × ${Math.round(c.avg * 100)}% ÷ 70%) = ${c.tolerance ? `${c.current} (within 10% tolerance)` : c.raw} → [${minPods}, ${HPA_MAX}] → ${c.rec}${c.desired > c.rec ? ` · scale-down waits: keep ${c.desired}` : ''}<//>`}
        <div class="v-code" style=${{ maxHeight: 'none' }} aria-live="polite">${sim.events.length ? sim.events.join('\n') : 'No scaling events yet.'}</div>
      </div>
    </div>
    <div class="v-panel">
      <p class="v-panel__title"><${Icon} name="timer" size=${14} /> Cold start of one new Pod (the guide's example with your model load time)</p>
      <${ColdStartBar} load=${load} />
    </div>
    <${Callout} icon="lightbulb" title="Autoscaling adds capacity; cold starts decide how fast it arrives.">
      Simplified model: each Pod serves 300 requests/min at 100% CPU (so 2,000/min needs ⌈2,000 ÷ 210⌉ = 10 Pods at a 70% target); Pods still starting count as 0% CPU; scale-down waits 60 s (Kubernetes defaults to 5 min). Raising minReplicas, caching model weights and readiness probes all shorten the painful gap.
    <//>
  </div>`;
}

/* ------------------------------------------------ 5. model versioning */

const MV_VERSIONS = [
  { v: 1, note: 'first release' },
  { v: 2, note: 'improved with user feedback' },
  { v: 3, note: 'fine-tuned on company conversations' },
];
const MV_METRICS = [
  { id: 'acc', label: 'Answer accuracy', old: 91, neu: 94, kind: 'min', min: 85, max: 96, step: 1, def: 90, fmt: (v) => `${v}%` },
  { id: 'faith', label: 'Faithfulness', old: 93, neu: 89, kind: 'min', min: 85, max: 96, step: 1, def: 90, fmt: (v) => `${v}%` },
  { id: 'lat', label: 'Average latency', old: 1.2, neu: 1.8, kind: 'max', min: 1, max: 2.5, step: 0.1, def: 1.5, fmt: (v) => `${v.toFixed(1)} s` },
  { id: 'cost', label: 'Cost / request', old: 0.02, neu: 0.03, kind: 'max', min: 0.015, max: 0.05, step: 0.005, def: 0.025, fmt: (v) => `$${v.toFixed(3)}` },
];

function VersioningScene() {
  const [limits, setLimits] = useState(() => Object.fromEntries(MV_METRICS.map((m) => [m.id, m.def])));
  const [newEmb, setNewEmb] = useState(false);
  const [reindexed, setReindexed] = useState(false);
  const [champion, setChampion] = useState(2);
  const [msg, setMsg] = useState('');
  const checks = MV_METRICS.map((m) => ({ ...m, pass: m.kind === 'min' ? m.neu >= limits[m.id] : m.neu <= limits[m.id] }));
  const embMismatch = newEmb && !reindexed;
  const failing = checks.filter((c) => !c.pass).length + (embMismatch ? 1 : 0);
  const artifacts = [
    { label: 'Model weights', old: 'customer-support-llm v2', neu: 'customer-support-llm v3' },
    { label: 'Training dataset', old: 'dataset-v11', neu: 'dataset-v12' },
    { label: 'Tokenizer', old: 'tokenizer-v2', neu: 'tokenizer-v2' },
    { label: 'Prompt template', old: 'system-prompt-v8', neu: 'system-prompt-v9' },
    { label: 'Embedding model', old: 'embedding-v2', neu: newEmb ? 'embedding-v3' : 'embedding-v2' },
    { label: 'Vector index', old: 'built with embedding-v2', neu: newEmb && reindexed ? 'rebuilt with embedding-v3' : 'built with embedding-v2', bad: embMismatch },
    { label: 'RAG config', old: 'chunk 500 · overlap 100', neu: 'chunk 500 · overlap 100' },
    { label: 'Inference config', old: 'temperature 0.2 · 2048 tokens', neu: 'temperature 0.2 · 2048 tokens' },
    { label: 'Evaluation results', old: 'evaluation-run-45', neu: 'evaluation-run-46' },
    { label: 'App image', old: 'ai-assistant:v2.4', neu: 'ai-assistant:v2.4' },
  ];
  const promote = () => {
    setChampion(3);
    setMsg('Alias moved: champion → v3. Anything loading @champion now gets v3; nothing else had to be redeployed.');
  };
  const rollback = () => {
    setChampion(2);
    setMsg('Rolled back: champion → v2 again. Version 3 is still in the registry for later analysis.');
  };

  return html`<div class="v-stack">
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="git-branch" size=${14} /> Model registry · customer-support-llm</p>
        <div class="v-stack" style=${{ gap: '6px' }}>
          ${MV_VERSIONS.map((x) => html`<div key=${x.v} style=${{ display: 'flex', gap: '10px', alignItems: 'center', padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', flexWrap: 'wrap' }}>
            <strong class="v-mono">v${x.v}</strong>
            <span class="v-small" style=${{ flex: 1, minWidth: '140px', color: 'var(--text-2)' }}>${x.note}</span>
            ${champion === x.v && html`<${Tag} tone="ok">@champion<//>`}
            ${x.v === 3 && html`<${Tag} tone="warn">@candidate<//>`}
          </div>`)}
        </div>
        <div class="v-stack" style=${{ gap: '6px', marginTop: '10px' }}>
          <${Formula}>models:/customer-support-llm@champion → v${champion}<//>
          <${Formula}>models:/customer-support-llm/3 → v3 (pinned, reproducible)<//>
        </div>
        <div class="v-row" style=${{ marginTop: '10px' }}>
          <${Button} icon="rocket" variant="primary" onClick=${promote} disabled=${champion === 3 || failing > 0}
            title=${failing ? 'Fix the failing checks first' : 'Move the champion alias to v3'}>Promote candidate<//>
          <${Button} icon="rotate-ccw" onClick=${rollback} disabled=${champion === 2}>Roll back<//>
        </div>
        <p class="v-note" aria-live="polite">${msg || (failing ? `Promotion is blocked: ${failing} check${failing > 1 ? 's' : ''} failing.` : 'All checks pass — the candidate can be promoted.')}</p>
      </div>
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="list-checks" size=${14} /> Evaluation gate · champion vs candidate</p>
        <div class="v-stack" style=${{ gap: '10px' }}>
          ${checks.map((c) => html`<div key=${c.id}>
            <div class="v-row" style=${{ justifyContent: 'space-between', gap: '6px' }}>
              <span style=${{ fontSize: '13.5px', fontWeight: 600 }}>${c.label}: <span class="v-mono">${c.fmt(c.old)} → ${c.fmt(c.neu)}</span></span>
              <${Tag} tone=${c.pass ? 'ok' : 'bad'}>${c.pass ? 'pass' : 'fail'}<//>
            </div>
            <${Slider} label=${c.kind === 'min' ? 'required at least' : 'allowed at most'} min=${c.min} max=${c.max} step=${c.step} value=${limits[c.id]}
              onChange=${(v) => setLimits((l) => ({ ...l, [c.id]: Math.round(v * 1000) / 1000 }))} format=${c.fmt} />
          </div>`)}
          <div class="v-row" style=${{ justifyContent: 'space-between' }}>
            <span style=${{ fontSize: '13.5px', fontWeight: 600 }}>Embeddings consistent with the index</span>
            <${Tag} tone=${embMismatch ? 'bad' : 'ok'}>${embMismatch ? 'fail' : 'pass'}<//>
          </div>
        </div>
      </div>
    </div>
    <div class="v-panel">
      <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '8px' }}>
        <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="table" size=${14} /> Everything that ships with the model</p>
        <div class="v-row">
          <${Toggle} label="Switch embedding model" checked=${newEmb} onChange=${(v) => { setNewEmb(v); if (!v) setReindexed(false); }} />
          ${newEmb && html`<${Toggle} label="Re-embed & re-index documents" checked=${reindexed} onChange=${setReindexed} />`}
        </div>
      </div>
      <div style=${{ overflowX: 'auto' }} ref=${scrollFocusable}>
        <table style=${{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead><tr style=${{ color: 'var(--muted)', textAlign: 'left' }}>
            <th style=${{ padding: '5px 6px', fontWeight: 600 }}>artifact</th><th style=${{ padding: '5px 6px', fontWeight: 600 }}>champion (v2)</th><th style=${{ padding: '5px 6px', fontWeight: 600 }}>candidate (v3)</th>
          </tr></thead>
          <tbody>
            ${artifacts.map((a) => {
              const changed = a.old !== a.neu;
              return html`<tr key=${a.label} style=${{ borderTop: '1px solid var(--border)', background: a.bad ? 'color-mix(in srgb, var(--bad) 10%, transparent)' : 'transparent' }}>
                <td style=${{ padding: '5px 6px', fontWeight: 600 }}>${a.label}</td>
                <td class="v-mono" style=${{ padding: '5px 6px', color: 'var(--text-2)', fontSize: '12px' }}>${a.old}</td>
                <td class="v-mono" style=${{ padding: '5px 6px', fontSize: '12px', color: a.bad ? 'var(--bad)' : changed ? ink('var(--warn)') : 'var(--text-2)', fontWeight: changed || a.bad ? 700 : 400 }}>${a.neu}${a.bad ? ' ✗ stale' : ''}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
      ${embMismatch && html`<div style=${{ marginTop: '10px' }}><${Callout} icon="alert-triangle" tone="bad" title="Embedding spaces no longer match.">Queries would be embedded with embedding-v3 but the stored documents with embedding-v2, so retrieval quality drops. Re-embed and re-index before releasing.<//></div>`}
      <p class="v-note">Orange = changed in this release. The app image stays ai-assistant:v2.4 — image and model versions are tracked separately. Metric values are the guide's example; artifact names are illustrative.</p>
    </div>
  </div>`;
}

/* ------------------------------------------------ 6. canary release */

const CN_STAGES = [0, 5, 20, 50, 100];
const CN_TICK = 1000;
const CN_WINDOW = 10;
const CN_V1_ERR = 0.005;
const V1_COLOR = PALETTE[5];
const V2_COLOR = PALETTE[6];

const cnEffective = (pct, routing) => (routing === 'weighted' || pct === 0 || pct === 100 ? pct / 100 : Math.max(1, Math.round(pct / 10)) / 10);
const cnRate = (x) => (x[0] ? x[1] / x[0] : 0);
const cnInit = () => ({ stage: 0, tick: 0, inStage: 0, status: 'idle', win: { v1: [0, 0], v2: [0, 0] }, tot: { v1: [0, 0], v2: [0, 0] }, series: [], log: ['v1 serves 100% of traffic. Press “Start canary” to send 5% to v2.'] });

function cnTick(s, p) {
  if (s.status !== 'running') return s;
  const w = cnEffective(CN_STAGES[s.stage], p.routing);
  let a = 0;
  let ae = 0;
  let b = 0;
  let be = 0;
  for (let i = 0; i < CN_TICK; i += 1) {
    if (Math.random() < w) {
      b += 1;
      if (Math.random() < p.v2err) be += 1;
    } else {
      a += 1;
      if (Math.random() < CN_V1_ERR) ae += 1;
    }
  }
  const win = { v1: [s.win.v1[0] + a, s.win.v1[1] + ae], v2: [s.win.v2[0] + b, s.win.v2[1] + be] };
  const tot = { v1: [s.tot.v1[0] + a, s.tot.v1[1] + ae], v2: [s.tot.v2[0] + b, s.tot.v2[1] + be] };
  const tick = s.tick + 1;
  const series = [...s.series, { tick, v1: win.v1[0] ? cnRate(win.v1) : null, v2: win.v2[0] ? cnRate(win.v2) : null }];
  let { stage, status } = s;
  let inStage = s.inStage + 1;
  let nextWin = win;
  const log = [...s.log];
  if (inStage >= CN_WINDOW) {
    const r2 = cnRate(win.v2);
    const head = `${CN_STAGES[stage]}% stage, ${fmtInt(win.v1[0] + win.v2[0])} requests: v2 errors ${fmtPct(r2, 1)} (${win.v2[1]}/${fmtInt(win.v2[0])}) vs v1 ${win.v1[0] ? fmtPct(cnRate(win.v1), 1) : 'n/a (no traffic)'}`;
    if (r2 > p.threshold) {
      status = 'rolled-back';
      log.push(`${head} > ${fmtPct(p.threshold, 1)} → automatic rollback: 100% back to v1.`);
    } else if (stage === CN_STAGES.length - 1) {
      status = 'promoted';
      log.push(`${head} → healthy at 100%: v2 is the new stable version.`);
    } else {
      stage += 1;
      log.push(`${head} → healthy, raise v2 to ${CN_STAGES[stage]}%.`);
    }
    inStage = 0;
    nextWin = { v1: [0, 0], v2: [0, 0] };
  }
  return { ...s, tick, stage, status, inStage, win: nextWin, tot, series, log: log.slice(-5) };
}

function RateChart({ series, threshold }) {
  const ref = useRef(null);
  const width = useWidth(ref);
  const H = 170;
  const pad = { l: 46, r: 12, t: 12, b: 24 };
  const iw = Math.max(40, width - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const n = Math.max(CN_WINDOW * (CN_STAGES.length - 1), series.length);
  const peak = Math.max(threshold * 1.6, ...series.map((d) => Math.max(d.v1 ?? 0, d.v2 ?? 0)));
  const step = niceStep(peak, 4);
  const yMax = Math.ceil(peak / step) * step;
  const sx = (i) => pad.l + (i / n) * iw;
  const sy = (y) => pad.t + ih - (clamp(y, 0, yMax) / yMax) * ih;
  const line = (key) => series.filter((d) => d[key] != null).map((d, i) => `${i ? 'L' : 'M'}${sx(d.tick).toFixed(1)},${sy(d[key]).toFixed(1)}`).join(' ');
  const mono = { font: '500 11px var(--font-mono)', fill: 'var(--muted)' };
  const yTicks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  return html`<div ref=${ref} style=${{ width: '100%' }}>
    <svg viewBox=${`0 0 ${width} ${H}`} width="100%" height=${H} role="img" style=${{ display: 'block' }} aria-label="Error rate of v1 and v2 during the rollout">
      ${yTicks.map((y, i) => html`<g key=${i}>
        <line x1=${pad.l} x2=${pad.l + iw} y1=${sy(y)} y2=${sy(y)} stroke="var(--border)" stroke-dasharray=${i ? '3 4' : ''} />
        <text x=${pad.l - 7} y=${sy(y) + 4} text-anchor="end" style=${mono}>${y === 0 ? '0%' : fmtPct(y, step < 0.01 ? 1 : 0)}</text>
      </g>`)}
      ${Array.from({ length: CN_STAGES.length - 1 }, (_, i) => html`<line key=${`st${i}`} x1=${sx((i + 1) * CN_WINDOW)} x2=${sx((i + 1) * CN_WINDOW)} y1=${pad.t} y2=${pad.t + ih} stroke="var(--border)" />`)}
      <line x1=${pad.l} x2=${pad.l + iw} y1=${sy(threshold)} y2=${sy(threshold)} stroke="var(--bad)" stroke-width="1.5" stroke-dasharray="6 4" />
      <text x=${pad.l + iw} y=${sy(threshold) - 5} text-anchor="end" style=${{ font: '600 11px var(--font-sans)', fill: 'var(--bad)' }}>rollback threshold</text>
      ${series.some((d) => d.v1 != null) && html`<path d=${line('v1')} fill="none" stroke=${V1_COLOR} stroke-width="2.2" />`}
      ${series.some((d) => d.v2 != null) && html`<path d=${line('v2')} fill="none" stroke=${V2_COLOR} stroke-width="2.4" />`}
      <text x=${pad.l} y=${H - 6} style=${mono}>requests →</text>
      ${series.length === 0 && html`<text x=${pad.l + iw / 2} y=${pad.t + ih * 0.2} text-anchor="middle" style=${{ font: '500 13px var(--font-sans)', fill: 'var(--muted)' }}>Start the canary to see live error rates</text>`}
    </svg>
  </div>`;
}

function CanaryScene() {
  const [v2err, setV2err] = useState(0.045);
  const [threshold, setThreshold] = useState(0.02);
  const [routing, setRouting] = useState('weighted');
  const [sim, setSim] = useState(cnInit);
  const ref = useRef(null);
  const inView = useInView(ref);
  useInterval(() => setSim((s) => cnTick(s, { v2err, threshold, routing })), sim.status === 'running' && inView ? 280 : null);
  const pct = CN_STAGES[sim.stage];
  const share = sim.status === 'rolled-back' || sim.status === 'idle' ? 0 : sim.status === 'promoted' ? 1 : cnEffective(pct, routing);
  const canaryPods = Math.round(share * 10);
  const start = () => {
    if (sim.status === 'idle') setSim((s) => ({ ...s, stage: 1, status: 'running', log: [...s.log, 'Deployed v2 as a canary: 5% of traffic.'].slice(-5) }));
    else if (sim.status === 'running') setSim((s) => ({ ...s, status: 'paused' }));
    else if (sim.status === 'paused') setSim((s) => ({ ...s, status: 'running' }));
  };
  const finished = sim.status === 'rolled-back' || sim.status === 'promoted';
  const statusBadge = { idle: ['muted', 'not started'], running: ['info', `rolling out · ${pct}%`], paused: ['warn', `paused at ${pct}%`], 'rolled-back': ['bad', 'rolled back'], promoted: ['ok', 'promoted'] }[sim.status];

  return html`<div class="v-stack" ref=${ref}>
    <div class="v-row" style=${{ justifyContent: 'space-between' }}>
      <div class="v-row">
        <${Button} icon=${sim.status === 'running' ? 'pause' : 'play'} variant="primary" onClick=${start} disabled=${finished}>
          ${sim.status === 'idle' ? 'Start canary' : sim.status === 'running' ? 'Pause' : 'Resume'}
        <//>
        <${Button} icon="rotate-ccw" variant="ghost" onClick=${() => setSim(cnInit())}>Reset<//>
        <${Tag} tone=${statusBadge[0]}>${statusBadge[1]}<//>
      </div>
      <${Segmented} label="Traffic splitting" size="sm" value=${routing} onChange=${setRouting} options=${[
        { value: 'weighted', label: 'Weighted routing', title: 'Gateway API / service mesh: exact percentages' },
        { value: 'replicas', label: 'Replica ratio (Service)', title: 'Plain Service: share ≈ canary Pods ÷ all Pods' },
      ]} />
    </div>
    <div class="ctl-row">
      <${Slider} label="v2's real error rate (unknown to you)" min=${0.001} max=${0.08} step=${0.001} value=${v2err} onChange=${setV2err} format=${(v) => fmtPct(v, 1)} hint="the guide's example: 4.5% vs v1's 0.5%" />
      <${Slider} label="Rollback threshold" min=${0.005} max=${0.05} step=${0.0025} value=${threshold} onChange=${setThreshold} format=${(v) => fmtPct(v, 2)} hint="checked after every 10,000 requests" />
    </div>
    <div class="v-panel">
      <div class="v-row" style=${{ gap: '6px', marginBottom: '10px' }}>
        ${CN_STAGES.map((st, i) => {
          const done = i < sim.stage || sim.status === 'promoted';
          const cur = i === sim.stage && !finished && sim.status !== 'idle';
          const failed = sim.status === 'rolled-back' && i === sim.stage;
          const t = failed ? 'var(--bad)' : cur ? 'var(--phase)' : done ? 'var(--ok)' : 'var(--muted)';
          return html`<span key=${st} style=${{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span class=${cx('v-chip', (cur || done || failed) && 'is-on')} style=${{ '--tone': t }}>${failed ? '✗ ' : done ? '✓ ' : ''}${st}% v2</span>
            ${i < CN_STAGES.length - 1 && html`<span class="v-muted" style=${{ display: 'inline-flex' }}><${Icon} name="chevron-right" size=${14} /></span>`}
          </span>`;
        })}
      </div>
      <div style=${{ display: 'flex', height: '30px', borderRadius: '9px', overflow: 'hidden', border: '1px solid var(--border)' }} role="img" aria-label=${`v1 ${Math.round((1 - share) * 100)}%, v2 ${Math.round(share * 100)}%`}>
        <div style=${{ width: `${(1 - share) * 100}%`, background: `color-mix(in srgb, ${V1_COLOR} 55%, var(--surface))`, display: 'grid', placeItems: 'center', fontSize: '12.5px', fontWeight: 700, transition: 'width .4s' }}>${share < 0.97 ? `v1 · ${Math.round((1 - share) * 100)}%` : ''}</div>
        <div style=${{ width: `${share * 100}%`, background: `color-mix(in srgb, ${V2_COLOR} 60%, var(--surface))`, display: 'grid', placeItems: 'center', fontSize: '12.5px', fontWeight: 700, transition: 'width .4s' }}>${share >= 0.08 ? `v2 · ${Math.round(share * 100)}%` : ''}</div>
      </div>
      ${routing === 'replicas' && html`<div class="v-row" style=${{ gap: '4px', marginTop: '8px' }}>
        ${Array.from({ length: 10 }, (_, i) => html`<span key=${i} title=${i < 10 - canaryPods ? 'stable Pod (v1)' : 'canary Pod (v2)'} style=${{ width: '22px', height: '22px', borderRadius: '6px', background: `color-mix(in srgb, ${i < 10 - canaryPods ? V1_COLOR : V2_COLOR} 60%, var(--surface))` }}></span>`)}
        <span class="v-small v-muted">${10 - canaryPods} stable + ${canaryPods} canary Pods${pct === 5 && sim.status !== 'idle' && !finished ? ' — 5% is impossible with 10 Pods, so you get 10%' : ''}</span>
      </div>`}
    </div>
    <div class="v-split">
      <div class="v-panel">
        <p class="v-panel__title"><${Icon} name="activity" size=${14} /> Error rate in the current 10,000-request window</p>
        <${RateChart} series=${sim.series} threshold=${threshold} />
        <${Legend} items=${[{ label: 'v1 (stable)', color: V1_COLOR }, { label: 'v2 (canary)', color: V2_COLOR }, { label: 'rollback threshold', color: 'var(--bad)' }]} />
      </div>
      <div class="v-stack">
        <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          <${Stat} label="v1 requests · errors" value=${`${fmtInt(sim.tot.v1[0])}`} hint=${`${fmtInt(sim.tot.v1[1])} errors · ${fmtPct(cnRate(sim.tot.v1), 1)}`} tone="info" />
          <${Stat} label="v2 requests · errors" value=${`${fmtInt(sim.tot.v2[0])}`} hint=${`${fmtInt(sim.tot.v2[1])} errors · ${fmtPct(cnRate(sim.tot.v2), 1)}`} tone=${cnRate(sim.tot.v2) > threshold ? 'bad' : 'warn'} />
        </div>
        <pre class="v-code" aria-live="polite" style=${{ maxHeight: '200px' }}>${sim.log.join('\n')}</pre>
      </div>
    </div>
    <${Callout} icon="git-compare" tone="info" title="Canary ≠ A/B test.">
      A canary asks “is v2 safe to ship?” and can roll back within minutes; an A/B test asks “which version do users prefer?” and runs until there is enough evidence. For AI releases, also watch hallucinations, token usage, latency and user feedback — not just HTTP errors.
    <//>
  </div>`;
}

export default [
  { id: 'release-lifecycle', title: 'Ship a new version: laptop to production', icon: 'workflow',
    summary: 'Step through the guide’s deployment lifecycle: build an image, register the model, deploy, canary, monitor, promote or roll back, autoscale.',
    guide: ['8. How all these concepts work together', '8.3 Example production deployment lifecycle', '8.1 Complete AI deployment architecture'], Component: LifecycleScene },
  { id: 'docker', title: 'Docker: from Dockerfile to running container', icon: 'container',
    summary: 'Rebuild the guide’s Dockerfile after different edits to see which layers come from cache, then run a container and find out what happens to its data.',
    guide: ['1. Docker', '1.3 Understanding Dockerfile', '1.2 How Docker works'], Component: DockerScene },
  { id: 'compose', title: 'Docker Compose: one command, five services', icon: 'boxes',
    summary: 'Start and stop the guide’s AI stack, test which connection strings work inside the Compose network, and see which data survives a restart.',
    guide: ['2. Docker Compose', '2.4 Important concepts', '2.3 Example: Docker Compose for an AI application'], Component: ComposeScene },
  { id: 'autoscaling', title: 'Kubernetes autoscaling meets cold starts', icon: 'trending-up',
    summary: 'Hit the Deployment with the guide’s 2,000 requests/min peak: the HPA computes new replicas instantly, but each Pod must load its model first.',
    guide: ['4. Autoscaling', '5. Cold Starts', '5.5 Cold starts and autoscaling', '3. Kubernetes (K8s)'], Component: AutoscaleScene },
  { id: 'model-versioning', title: 'Model versioning: aliases, artifacts and release gates', icon: 'git-branch',
    summary: 'Move the champion alias between registered versions, track every artifact that ships with a model, and see why better accuracy alone should not trigger a release.',
    guide: ['6. Model Versioning', '6.4 What is a Model Registry?', '6.6 Model versioning in LLM applications'], Component: VersioningScene },
  { id: 'canary', title: 'Canary release with automatic rollback', icon: 'flag',
    summary: 'Roll v2 out through 5% → 20% → 50% → 100% and let a monitored error-rate threshold decide whether to promote it or roll back.',
    guide: ['7. Canary Releases', '7.4 How to implement a canary deployment in Kubernetes', '7.6 Canary vs A/B testing'], Component: CanaryScene },
];
