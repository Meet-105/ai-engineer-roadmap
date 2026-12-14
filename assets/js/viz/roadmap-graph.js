import { html, useMemo, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx } from '../lib/util.js';
import { topicHref } from '../lib/router.js';

/*
 * Topic dependency graph: phases as columns, topics as nodes, curated "builds on"
 * relations as edges. Hover/focus/click a topic to trace what it builds on and enables.
 */

const LABEL_W = 150;
const NODE_W = 198;
const NODE_H = 52;
const COL_P = 222;
const ROW_P = 96;
const TOP = 24;

function wrap(text, max) {
  if (text.length <= max) return [text];
  const words = text.split(' ');
  let best = [text];
  let score = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const s = Math.max(a.length, b.length);
    if (s < score) {
      score = s;
      best = [a, b.length > max + 2 ? `${b.slice(0, max + 1)}…` : b];
    }
  }
  return best;
}

function layout(app) {
  const pos = {};
  let cols = 0;
  app.phases.forEach((phase, pi) => {
    const topics = app.topics.filter((t) => t.phase === phase.id);
    cols = Math.max(cols, topics.length);
    topics.forEach((t, ci) => {
      pos[t.slug] = { x: LABEL_W + ci * COL_P, y: TOP + pi * ROW_P, phase, row: pi, col: ci };
    });
  });
  // spread edge endpoints so parallel edges do not overlap
  const outs = {};
  const ins = {};
  app.relations.forEach((r) => {
    if (pos[r.from].row === pos[r.to].row) return;
    (outs[r.from] ||= []).push(r);
    (ins[r.to] ||= []).push(r);
  });
  Object.values(outs).forEach((list) => list.sort((a, b) => pos[a.to].x - pos[b.to].x));
  Object.values(ins).forEach((list) => list.sort((a, b) => pos[a.from].x - pos[b.from].x));
  const offset = (list, r) => (list ? (list.indexOf(r) - (list.length - 1) / 2) * 16 : 0);
  const ends = new Map(app.relations.map((r) => [r, { o: offset(outs[r.from], r), i: offset(ins[r.to], r) }]));
  return { pos, ends, width: LABEL_W + cols * COL_P, height: TOP + app.phases.length * ROW_P - 18 };
}

function edgePath(a, b, end) {
  if (a.row === b.row) {
    const forward = b.col > a.col;
    if (Math.abs(b.col - a.col) === 1) {
      const y = a.y + NODE_H / 2;
      const x1 = forward ? a.x + NODE_W : a.x;
      const x2 = forward ? b.x - 3 : b.x + NODE_W + 3;
      return `M${x1},${y} L${x2},${y}`;
    }
    const x1 = a.x + NODE_W / 2;
    const x2 = b.x + NODE_W / 2;
    return `M${x1},${a.y} C${x1},${a.y - 34} ${x2},${b.y - 34} ${x2},${b.y - 3}`;
  }
  const x1 = a.x + NODE_W / 2 + end.o;
  const y1 = a.y + NODE_H;
  const x2 = b.x + NODE_W / 2 + end.i;
  const y2 = b.y - 3;
  const dy = Math.max(28, (y2 - y1) * 0.5);
  return `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`;
}

export function RoadmapGraph({ app, focus, onFocus }) {
  const [hover, setHover] = useState(null);
  const { pos, ends, width, height } = useMemo(() => layout(app), [app]);
  const active = hover || focus;
  const related = useMemo(() => {
    if (!active) return null;
    const set = new Set([active]);
    (app.outgoing[active] || []).forEach((r) => set.add(r.to));
    (app.incoming[active] || []).forEach((r) => set.add(r.from));
    return set;
  }, [active]);

  return html`<svg viewBox=${`0 0 ${width} ${height}`} role="group" aria-label="Topic dependency graph: phases from top to bottom, arrows show which topic builds on which">
    <defs>
      <marker id="rg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--border-strong)" /></marker>
      <marker id="rg-arrow-on" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)" /></marker>
      <marker id="rg-arrow-in" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent-2)" /></marker>
    </defs>
    ${app.phases.map(
      (p, i) => html`<g key=${p.id}>
        <rect x="4" y=${TOP + i * ROW_P - 12} width=${width - 8} height=${NODE_H + 24} rx="14" fill=${p.color} opacity="0.07" />
        <text x="18" y=${TOP + i * ROW_P + 20} class="rg-phase-label" fill=${p.color}>Phase ${i + 1}</text>
        <text x="18" y=${TOP + i * ROW_P + 38} class="rg-phase-name">${p.title}</text>
      </g>`,
    )}
    ${app.relations.map((r) => {
      const out = active && r.from === active;
      const inn = active && r.to === active;
      const on = out || inn;
      return html`<path key=${`${r.from}>${r.to}`} d=${edgePath(pos[r.from], pos[r.to], ends.get(r))} class=${cx('rg-edge', on && 'is-on', inn && 'is-in', active && !on && 'is-dim')}
        marker-end=${`url(#${inn ? 'rg-arrow-in' : out ? 'rg-arrow-on' : 'rg-arrow'})`}><title>${r.label}</title></path>`;
    })}
    ${app.topics.map((t) => {
      const p = pos[t.slug];
      const lines = wrap(t.title, 22);
      return html`<g key=${t.slug} class=${cx('rg-node', active === t.slug && 'is-on', related && !related.has(t.slug) && 'is-dim')}
        transform=${`translate(${p.x},${p.y})`} style=${{ '--phase': p.phase.color }} tabindex="0" role="button"
        aria-label=${`${t.order} ${lines.join(' ')}${lines.join(' ') !== t.title ? ` (${t.title})` : ''}`} aria-pressed=${focus === t.slug}
        onMouseEnter=${() => setHover(t.slug)} onMouseLeave=${() => setHover(null)} onFocus=${() => setHover(t.slug)} onBlur=${() => setHover(null)}
        onClick=${() => onFocus(t.slug)} onKeyDown=${(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFocus(t.slug))}>
        <rect width=${NODE_W} height=${NODE_H} rx="12" />
        <circle cx="20" cy=${NODE_H / 2} r="11" class="rg-badge" />
        <text x="20" y=${NODE_H / 2 + 4} text-anchor="middle" class="rg-num">${t.order} </text>
        ${lines.map((l, i) => html`<text key=${i} x="38" y=${NODE_H / 2 + 5 + (i - (lines.length - 1) / 2) * 15} class="rg-title">${l} </text>`)}
      </g>`;
    })}
  </svg>`;
}

/** Side panel listing what a topic builds on and what it leads to. */
export function RelationPanel({ app, slug }) {
  if (!slug) {
    return html`<div class="v-panel">
      <h2>Pick a topic</h2>
      <p>Hover or select any topic to trace what it builds on (cyan) and what it unlocks next (violet). Each arrow is labelled with how the two topics connect.</p>
    </div>`;
  }
  const t = app.bySlug[slug];
  const phase = app.phaseById[t.phase];
  const item = (rel, other) => {
    const o = app.bySlug[other];
    return html`<li key=${other}><a href=${topicHref(other)} style=${{ '--phase': app.phaseById[o.phase].color }}>
      <strong><span class="phase-dot"></span>${o.order}. ${o.title}</strong><span>${rel.label}</span>
    </a></li>`;
  };
  return html`<div class="v-panel" style=${{ '--phase': phase.color }}>
    <span class="pill"><span class="phase-dot"></span>${phase.title}</span>
    <h2 style=${{ marginTop: '10px' }}>${t.order}. ${t.title}</h2>
    <p>${t.promptTopics.join(' · ')}</p>
    <div class="v-row" style=${{ marginBottom: '14px' }}>
      <a class="btn btn--sm btn--primary" href=${topicHref(slug)}><${Icon} name="book-open" size=${14} /> Study guide</a>
      <a class="btn btn--sm" href=${topicHref(slug, 'visual')}><${Icon} name="sparkles" size=${14} /> Visuals</a>
    </div>
    <p class="v-panel__title"><${Icon} name="arrow-left" size=${13} /> Builds on</p>
    ${(app.incoming[slug] || []).length ? html`<ul class="rel-list">${app.incoming[slug].map((r) => item(r, r.from))}</ul>` : html`<p class="v-note">A starting point — no prerequisites in this roadmap.</p>`}
    <p class="v-panel__title" style=${{ marginTop: '14px' }}><${Icon} name="arrow-right" size=${13} /> Leads to</p>
    ${(app.outgoing[slug] || []).length ? html`<ul class="rel-list">${app.outgoing[slug].map((r) => item(r, r.to))}</ul>` : html`<p class="v-note">The end of this path — everything converges here.</p>`}
  </div>`;
}
