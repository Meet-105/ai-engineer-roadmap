/*
 * Visualization toolkit shared by every visual explainer.
 *
 * Conventions
 *  - Components are Preact + htm (`html\`...\``), no external dependencies.
 *  - Diagram node coordinates are the node CENTRE in SVG viewBox units.
 *  - Edges are referenced as 'from>to' strings in FlowStepper steps.
 *  - Tones: 'accent' | 'info' | 'ok' | 'warn' | 'bad' | 'muted' | 'violet' | 'pink' | any CSS colour.
 */
import { html, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { ICONS } from '../../vendor/lucide/icons.js';
import { clamp, cx, prefersReducedMotion } from '../lib/util.js';
import { resolveSection } from '../lib/data.js';
import { topicHref } from '../lib/router.js';

export { html, useEffect, useMemo, useRef, useState, Icon, cx, clamp };

export const TONES = {
  accent: 'var(--accent)',
  info: 'var(--accent-2)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  muted: 'var(--muted)',
  violet: '#a78bfa',
  pink: '#f472b6',
  blue: '#4c9dff',
  orange: '#ff8a3d',
};
export const PALETTE = ['#8b7bff', '#22c3d6', '#f5a524', '#3ccf7a', '#f0568c', '#4c9dff', '#ff8a3d', '#a78bfa'];
export const tone = (t) => (t ? TONES[t] || t : 'var(--accent)');

let uidCounter = 0;

/** Ref callback: make an overflow container keyboard-scrollable only when it actually scrolls. */
export const scrollFocusable = (el) => {
  if (!el) return;
  requestAnimationFrame(() => {
    if (el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0;
    else el.removeAttribute('tabindex');
  });
};
export const useUid = (prefix = 'v') => useMemo(() => `${prefix}${(uidCounter += 1)}`, []);

/* ------------------------------------------------------------------ hooks */

export function useInterval(callback, delay) {
  const saved = useRef(callback);
  saved.current = callback;
  useEffect(() => {
    if (delay == null) return undefined;
    const id = setInterval(() => saved.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
}

/** Calls callback(dtMs, now) every animation frame while running. */
export function useAnimationFrame(callback, running = true) {
  const saved = useRef(callback);
  saved.current = callback;
  useEffect(() => {
    if (!running) return undefined;
    let id;
    let last = performance.now();
    const loop = (now) => {
      saved.current(Math.min(64, now - last), now);
      last = now;
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [running]);
}

/** True while the element is on screen (used to pause off-screen animations). */
export function useInView(ref, rootMargin = '120px') {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return inView;
}

/** Step state for walkthroughs: { step, playing, play, pause, toggle, next, prev, go, reset }. */
export function useStepper(total, { interval = 3000, autoPlay = false, loop = true } = {}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(autoPlay && !prefersReducedMotion());
  const stepRef = useRef(step);
  stepRef.current = step;
  useInterval(
    () => {
      if (stepRef.current + 1 < total) setStep(stepRef.current + 1);
      else if (loop) setStep(0);
      else setPlaying(false);
    },
    playing ? interval : null,
  );
  return {
    step,
    total,
    playing,
    play: () => {
      if (stepRef.current + 1 >= total && !loop) setStep(0);
      setPlaying(true);
    },
    pause: () => setPlaying(false),
    toggle: () => setPlaying((p) => !p),
    next: () => setStep((s) => Math.min(total - 1, s + 1)),
    prev: () => setStep((s) => Math.max(0, s - 1)),
    go: (i) => setStep(clamp(i, 0, total - 1)),
    reset: () => {
      setPlaying(false);
      setStep(0);
    },
  };
}

/* --------------------------------------------------------------- controls */

export function Slider({ label, min, max, step = 1, value, onChange, format = (v) => v, hint }) {
  const id = useUid('sl');
  const pct = ((value - min) / (max - min || 1)) * 100;
  return html`<div class="ctl ctl--slider">
    <div class="ctl__top"><label for=${id}>${label}</label><output for=${id}>${format(value)}</output></div>
    <input id=${id} type="range" min=${min} max=${max} step=${step} value=${value} style=${{ '--pct': `${pct}%` }}
      onInput=${(e) => onChange(Number(e.currentTarget.value))} />
    ${hint && html`<div class="ctl__hint">${hint}</div>`}
  </div>`;
}

export function Segmented({ options, value, onChange, label, size }) {
  return html`<div class=${cx('seg', size === 'sm' && 'seg--sm')} role="radiogroup" aria-label=${label}>
    ${options.map(
      (o) => html`<button key=${String(o.value)} type="button" role="radio" aria-checked=${o.value === value}
        class=${cx('seg__opt', o.value === value && 'is-on')} onClick=${() => onChange(o.value)} title=${o.title}>
        ${o.icon && html`<${Icon} name=${o.icon} size=${15} />`}${o.label}
      </button>`,
    )}
  </div>`;
}

export function Toggle({ label, checked, onChange, hint }) {
  return html`<label class=${cx('toggle', checked && 'is-on')}>
    <input type="checkbox" checked=${checked} onChange=${(e) => onChange(e.currentTarget.checked)} />
    <span class="toggle__track" aria-hidden="true"><span class="toggle__thumb"></span></span>
    <span class="toggle__text">${label}${hint && html`<small>${hint}</small>`}</span>
  </label>`;
}

export function Button({ onClick, icon, children, variant = 'default', disabled, title, size }) {
  return html`<button type="button" class=${cx('vbtn', `vbtn--${variant}`, size === 'sm' && 'vbtn--sm')} onClick=${onClick} disabled=${disabled} title=${title}>
    ${icon && html`<${Icon} name=${icon} size=${15} />`}${children}
  </button>`;
}

export function PlayControls({ stepper, labels }) {
  const { step, total, playing, toggle, next, prev, go, reset } = stepper;
  return html`<div class="playctl">
    <button type="button" class="vbtn vbtn--icon" onClick=${prev} disabled=${step === 0} aria-label="Previous step"><${Icon} name="step-back" size=${16} /></button>
    <button type="button" class="vbtn vbtn--primary vbtn--icon" onClick=${toggle} aria-label=${playing ? 'Pause' : 'Play'}><${Icon} name=${playing ? 'pause' : 'play'} size=${16} /></button>
    <button type="button" class="vbtn vbtn--icon" onClick=${next} disabled=${step >= total - 1} aria-label="Next step"><${Icon} name="step-forward" size=${16} /></button>
    <button type="button" class="vbtn vbtn--icon vbtn--ghost" onClick=${reset} aria-label="Restart"><${Icon} name="rotate-ccw" size=${15} /></button>
    <div class="playctl__dots" role="tablist" aria-label="Steps">
      ${Array.from({ length: total }, (_, i) => html`<button key=${i} type="button" role="tab" aria-selected=${i === step}
        class=${cx('playctl__dot', i === step && 'is-on', i < step && 'is-done')} onClick=${() => go(i)}
        aria-label=${labels?.[i] ? `Step ${i + 1}: ${labels[i]}` : `Step ${i + 1}`}></button>`)}
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- display */

export function Stat({ label, value, hint, tone: t }) {
  return html`<div class="stat" style=${t ? { '--tone': tone(t) } : undefined} data-toned=${t ? '1' : undefined}>
    <div class="stat__value">${value}</div>
    <div class="stat__label">${label}</div>
    ${hint && html`<div class="stat__hint">${hint}</div>`}
  </div>`;
}
export const StatRow = ({ children }) => html`<div class="stat-row">${children}</div>`;

export function Bars({ items, max, format = (v) => v, labelWidth }) {
  const m = max ?? Math.max(1e-9, ...items.map((i) => i.value));
  return html`<div class="bars" style=${labelWidth ? { '--bars-label': labelWidth } : undefined}>
    ${items.map(
      (it, i) => html`<div key=${it.key ?? i} class=${cx('bars__row', it.highlight && 'is-hi', it.dim && 'is-dim')}>
        <div class="bars__label" title=${it.label}>${it.label}</div>
        <div class="bars__track"><div class="bars__fill" style=${{ width: `${clamp(it.value / m, 0, 1) * 100}%`, background: it.color ? tone(it.color) : undefined }}></div></div>
        <div class="bars__value">${it.valueLabel ?? format(it.value)}</div>
      </div>`,
    )}
  </div>`;
}

export function Legend({ items }) {
  return html`<div class="legend">
    ${items.map((it) => html`<span key=${it.label}><i style=${{ background: tone(it.color) }}></i>${it.label}</span>`)}
  </div>`;
}

export function Callout({ icon = 'lightbulb', tone: t = 'accent', title, children }) {
  return html`<div class="callout" style=${{ '--tone': tone(t) }}>
    <${Icon} name=${icon} size=${17} />
    <div>${title && html`<strong>${title} </strong>`}${children}</div>
  </div>`;
}

export const Badge = ({ tone: t = 'accent', children }) => html`<span class="vbadge" style=${{ '--tone': tone(t) }}>${children}</span>`;

/** Gantt-style timeline. rows: [{ label, segments: [{ start, end, label, tone, title }] }] */
export function Timeline({ rows, total, unit = '', ticks = 5, markers = [], labelWidth }) {
  const pct = (v) => `${clamp(v / (total || 1), 0, 1) * 100}%`;
  const tickValues = Array.from({ length: ticks + 1 }, (_, i) => (total / ticks) * i);
  return html`<div class="tl" style=${labelWidth ? { '--tl-label': labelWidth } : undefined}>
    ${rows.map(
      (r, ri) => html`<div class="tl__row" key=${r.key ?? ri}>
        <div class="tl__label" title=${r.label}>${r.label}</div>
        <div class="tl__track">
          ${r.segments.map(
            (s, si) => html`<div key=${si} class=${cx('tl__seg', s.ghost && 'is-ghost')} title=${s.title || s.label}
              style=${{ left: pct(s.start), width: pct(Math.max(0, s.end - s.start)), '--tone': tone(s.tone) }}>
              ${(s.end - s.start) / (total || 1) >= 0.07 && html`<span>${s.label}</span>`}
            </div>`,
          )}
          ${markers.map((m, mi) => html`<div key=${`m${mi}`} class="tl__marker" style=${{ left: pct(m.at), '--tone': tone(m.tone || 'warn') }}>${ri === 0 && html`<span>${m.label}</span>`}</div>`)}
        </div>
      </div>`,
    )}
    <div class="tl__axis">
      <div></div>
      <div class="tl__ticks">${tickValues.map((v, i) => html`<span key=${i} style=${{ left: pct(v) }}>${Math.round(v * 10) / 10}${unit}</span>`)}</div>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------- diagram */

function normNode(n) {
  const shape = n.shape || 'rect';
  const w = n.w ?? (shape === 'circle' ? 64 : 150);
  const h = n.h ?? (shape === 'circle' ? w : 56);
  return { ...n, shape, w, h };
}

function boundaryPoint(node, toward) {
  const dx = toward.x - node.x;
  const dy = toward.y - node.y;
  if (!dx && !dy) return { x: node.x, y: node.y };
  if (node.shape === 'circle') {
    const r = node.w / 2;
    const len = Math.hypot(dx, dy);
    return { x: node.x + (dx / len) * r, y: node.y + (dy / len) * r };
  }
  const s = 1 / Math.max(Math.abs(dx) / (node.w / 2), Math.abs(dy) / (node.h / 2));
  return { x: node.x + dx * s, y: node.y + dy * s };
}

export function edgeGeometry(a, b, curve = 0) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const c = { x: mx - (dy / len) * curve, y: my + (dx / len) * curve };
  const p0 = boundaryPoint(a, curve ? c : b);
  let p1 = boundaryPoint(b, curve ? c : a);
  const bx = p1.x - (curve ? c.x : p0.x);
  const by = p1.y - (curve ? c.y : p0.y);
  const bl = Math.hypot(bx, by) || 1;
  p1 = { x: p1.x - (bx / bl) * 3, y: p1.y - (by / bl) * 3 };
  const d = curve ? `M${p0.x},${p0.y} Q${c.x},${c.y} ${p1.x},${p1.y}` : `M${p0.x},${p0.y} L${p1.x},${p1.y}`;
  const mid = curve
    ? { x: 0.25 * p0.x + 0.5 * c.x + 0.25 * p1.x, y: 0.25 * p0.y + 0.5 * c.y + 0.25 * p1.y }
    : { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
  return { d, mid };
}

function NodeShape({ n }) {
  const { w, h } = n;
  if (n.shape === 'circle') return html`<circle class="dg-shape" cx=${w / 2} cy=${h / 2} r=${w / 2} />`;
  if (n.shape === 'diamond') return html`<path class="dg-shape" d=${`M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`} />`;
  if (n.shape === 'cylinder') {
    const e = Math.min(10, h / 5);
    return html`<g>
      <path class="dg-shape" d=${`M0,${e} L0,${h - e} A${w / 2},${e} 0 0 0 ${w},${h - e} L${w},${e} A${w / 2},${e} 0 0 0 0,${e} Z`} />
      <ellipse class="dg-shape dg-shape--cap" cx=${w / 2} cy=${e} rx=${w / 2} ry=${e} />
    </g>`;
  }
  const r = n.shape === 'pill' ? h / 2 : n.r ?? 12;
  return html`<rect class="dg-shape" width=${w} height=${h} rx=${r} ry=${r} />`;
}

function NodeText({ n }) {
  const lines = String(n.label ?? '').split('\n');
  const sub = n.sub ? String(n.sub).split('\n') : [];
  const hasIcon = n.icon && ICONS[n.icon] && n.shape !== 'circle' && n.w >= 110;
  const x = hasIcon ? 40 : n.w / 2;
  const anchor = hasIcon ? 'start' : 'middle';
  const lineH = 16;
  const subH = 14;
  const block = lines.length * lineH + sub.length * subH;
  let y = n.h / 2 - block / 2 + 12;
  return html`<g>
    ${hasIcon &&
    html`<svg x="12" y=${n.h / 2 - 10} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" class="dg-icon" dangerouslySetInnerHTML=${{ __html: ICONS[n.icon] }}></svg>`}
    ${lines.map((l, i) => html`<text key=${`l${i}`} class="dg-label" x=${x} y=${y + i * lineH} text-anchor=${anchor}>${l} </text>`)}
    ${sub.map((l, i) => html`<text key=${`s${i}`} class="dg-sub" x=${x} y=${y + lines.length * lineH + i * subH} text-anchor=${anchor}>${l} </text>`)}
  </g>`;
}

/**
 * Horizontal scroller for wide diagrams: keyboard-focusable only when it actually scrolls,
 * shows a "swipe" cue while more is hidden to the right, and scrolls `focus`
 * ({ x0, x1 } in viewBox units, out of viewWidth) into view when it changes.
 */
function useWideScroller(focus, viewWidth) {
  const ref = useRef(null);
  const [cue, setCue] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      const over = el.scrollWidth > el.clientWidth + 1;
      if (over) el.tabIndex = 0;
      else el.removeAttribute('tabindex');
      setCue(over && el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    };
    update();
    const ro = 'ResizeObserver' in window ? new ResizeObserver(update) : null;
    ro?.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      ro?.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);
  const key = focus ? `${Math.round(focus.x0)}:${Math.round(focus.x1)}` : '';
  useEffect(() => {
    const el = ref.current;
    const instant = first.current;
    first.current = false;
    if (!el || !focus || el.scrollWidth <= el.clientWidth + 1) return;
    const scale = el.scrollWidth / viewWidth;
    const left = focus.x0 * scale;
    const right = focus.x1 * scale;
    if (left >= el.scrollLeft + 8 && right <= el.scrollLeft + el.clientWidth - 8) return;
    const target = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, (left + right) / 2 - el.clientWidth / 2));
    el.scrollTo({ left: target, behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [key]);
  return { ref, cue };
}

/**
 * Static or interactive node-link diagram.
 * nodes: [{ id, x, y, w?, h?, label, sub?, icon?, tone?, shape?: 'rect'|'pill'|'circle'|'cylinder'|'diamond', badge? }]
 * edges: [{ from, to, label?, dashed?, curve?, tone? }]
 * active: node ids to highlight (others dim); activeEdges: ['from>to', ...] animate
 * underlay: SVG drawn behind edges and nodes (e.g. a region grouping a loop)
 * selectable: clicking a node selects it (nodes report aria-pressed) rather than navigating
 * On narrow screens the diagram scrolls sideways; the selected or active nodes are kept in view.
 */
export function Diagram({ nodes, edges = [], width = 900, height = 360, active, activeEdges, onNodeClick, selected, selectable = false, minWidth = 620, label = 'Diagram', underlay, children }) {
  const uid = useUid('dg');
  const reduced = prefersReducedMotion();
  const byId = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, normNode(n)])), [nodes]);
  const activeSet = active ? new Set(active) : null;
  const edgeSet = activeEdges ? new Set(activeEdges) : null;
  const dimming = !!(activeSet && activeSet.size);
  const focusNodes = (selected ? [selected] : active || []).map((id) => byId[id]).filter(Boolean);
  const focus = focusNodes.length
    ? { x0: Math.min(...focusNodes.map((n) => n.x - n.w / 2)), x1: Math.max(...focusNodes.map((n) => n.x + n.w / 2)) }
    : null;
  const scroller = useWideScroller(focus, width);
  return html`<div class="dg-outer">
    <div class="dg-wrap" style=${{ '--dg-min': `${minWidth}px` }} ref=${scroller.ref}>
    <svg class="dg" viewBox=${`0 0 ${width} ${height}`} role=${onNodeClick ? 'group' : 'img'} aria-label=${label}>
      <defs>
        <marker id=${`${uid}-a`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" class="dg-arrow" />
        </marker>
        <marker id=${`${uid}-aa`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" class="dg-arrow dg-arrow--on" />
        </marker>
      </defs>
      ${underlay}
      ${edges.map((e, i) => {
        const a = byId[e.from];
        const b = byId[e.to];
        if (!a || !b) return null;
        const key = `${e.from}>${e.to}`;
        const on = edgeSet?.has(key);
        const dim = (edgeSet && edgeSet.size && !on) || (dimming && !edgeSet?.size && !(activeSet.has(e.from) && activeSet.has(e.to)));
        const { d, mid } = edgeGeometry(a, b, e.curve || 0);
        return html`<g key=${`${key}-${i}`} class=${cx('dg-edge', on && 'is-on', dim && 'is-dim', e.dashed && 'is-dashed')} style=${e.tone ? { '--tone': tone(e.tone) } : undefined}>
          <path d=${d} marker-end=${e.noArrow ? undefined : `url(#${uid}-${on ? 'aa' : 'a'})`} marker-start=${e.both ? `url(#${uid}-${on ? 'aa' : 'a'})` : undefined} />
          ${on && !reduced && html`<circle r="4.5" class="dg-pulse"><animateMotion dur=${e.dur || '1.5s'} repeatCount="indefinite" path=${d} /></circle>`}
          ${e.label &&
          html`<g class="dg-edge-label" transform=${`translate(${mid.x + (e.labelDx || 0)},${mid.y + (e.labelDy || 0)})`}>
            <rect x=${-(String(e.label).length * 3.4 + 7)} y="-10" width=${String(e.label).length * 6.8 + 14} height="20" rx="6" />
            <text text-anchor="middle" y="4">${e.label}</text>
          </g>`}
        </g>`;
      })}
      ${Object.values(byId).map((n) => {
        const on = activeSet?.has(n.id);
        const clickable = !!onNodeClick && !n.static;
        return html`<g key=${n.id} transform=${`translate(${n.x - n.w / 2},${n.y - n.h / 2})`}
          class=${cx('dg-node', `dg-node--${n.shape}`, on && 'is-on', dimming && !on && 'is-dim', clickable && 'is-clickable', selected === n.id && 'is-selected', n.ghost && 'is-ghost')}
          style=${{ '--tone': tone(n.tone) }}
          role=${clickable ? 'button' : undefined} tabindex=${clickable ? 0 : undefined} aria-label=${clickable ? `${n.label} ${n.sub || ''} ${n.badge || ''}${n.badgeLabel ? ` (${n.badgeLabel})` : ''}`.replace(/\s+/g, ' ').trim() : undefined}
          aria-pressed=${clickable && selectable ? String(selected === n.id) : undefined}
          onClick=${clickable ? () => onNodeClick(n.id) : undefined}
          onKeyDown=${clickable ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), onNodeClick(n.id)) : undefined}>
          <${NodeShape} n=${n} />
          <${NodeText} n=${n} />
          ${n.badge && html`<g class="dg-badge" transform=${`translate(${n.w - 6},-6)`}><circle r="11" /><text text-anchor="middle" y="4">${n.badge}</text></g>`}
        </g>`;
      })}
      ${children}
    </svg>
    </div>
    ${scroller.cue && html`<span class="dg-cue" aria-hidden="true">Swipe <${Icon} name="arrow-right" size=${13} /></span>`}
  </div>`;
}

/**
 * Step-by-step walkthrough over a Diagram.
 * steps: [{ title, body, nodes: [ids], edges: ['a>b'] }]
 */
export function FlowStepper({ nodes, edges, steps, width, height, minWidth, interval = 3400, autoPlay = false, label, underlay }) {
  const stepper = useStepper(steps.length, { interval, autoPlay });
  const s = steps[stepper.step];
  return html`<div class="stepper">
    <${Diagram} nodes=${nodes} edges=${edges} width=${width} height=${height} minWidth=${minWidth}
      active=${s.nodes} activeEdges=${s.edges || []} label=${label || s.title} underlay=${underlay} />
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

/* ------------------------------------------------------------ scene shell */

/**
 * One visual explainer with its "In the study guide" links.
 * Inside a guide (inline) pass idPrefix so ids stay unique, and the heading level that
 * follows the surrounding section heading.
 */
export function SceneCard({ scene, meta, index, idPrefix = 'scene', level = 2, inline = false }) {
  const links = (scene.guide || []).map((q) => resolveSection(meta, q)).filter(Boolean);
  const unique = links.filter((s, i) => links.findIndex((x) => x.id === s.id) === i);
  const headingId = `${idPrefix}-h-${scene.id}`;
  const Component = scene.Component;
  const Heading = `h${Math.min(6, Math.max(2, level))}`;
  return html`<section class=${cx('scene', inline && 'scene--inline')} id=${`${idPrefix}-${scene.id}`} aria-labelledby=${headingId}>
    <header class="scene__head">
      <span class="scene__icon"><${Icon} name=${scene.icon || 'sparkles'} size=${20} /></span>
      <div>
        <p class="scene__kicker">Visual ${index + 1}</p>
        <${Heading} id=${headingId}>${scene.title}</${Heading}>
        ${scene.summary && html`<p class="scene__summary">${scene.summary}</p>`}
      </div>
    </header>
    <div class="scene__body"><${Component} meta=${meta} /></div>
    ${!inline &&
    unique.length > 0 &&
    html`<footer class="scene__foot">
      <span><${Icon} name="book-open" size=${14} /> In the study guide:</span>
      ${unique.map((s) => html`<a key=${s.id} class="chip" href=${topicHref(meta.slug, 'guide', s.id)}>${s.text}</a>`)}
    </footer>`}
  </section>`;
}
