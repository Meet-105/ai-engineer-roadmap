import { html, useMemo, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx, fmtInt } from '../lib/util.js';
import { topicHref } from '../lib/router.js';

/*
 * Concept map derived from the study-guide text: every concept node links to the topics
 * whose guides mention it (link weight = number of mentions). Layout is a small,
 * deterministic force simulation computed once per filter setting.
 */

const W = 1240;
const H = 820;
const CX = W / 2;
const CY = H / 2;
const RX = W / 2 - 250;
const RY = H / 2 - 56;
const charW = (size) => size * 0.56;

/*
 * Topics sit on an ellipse in roadmap order; each concept starts at the weighted centre
 * of the topics that mention it (so shared ideas drift to the middle and specialised
 * ones stay near their topics), then label boxes are relaxed apart to stay readable.
 */
function layoutGraph(topicNodes, conceptNodes, links) {
  topicNodes.forEach((n, i) => {
    const a = (i / topicNodes.length) * Math.PI * 2 - Math.PI / 2;
    n.x = CX + Math.cos(a) * RX;
    n.y = CY + Math.sin(a) * RY;
    n.side = Math.cos(a) < -0.1 ? 'left' : Math.cos(a) > 0.1 ? 'right' : 'center';
  });
  const byId = Object.fromEntries(topicNodes.map((n) => [n.id, n]));
  conceptNodes.forEach((n) => {
    const ls = links.filter((l) => l.target === n.id);
    const w = ls.map((l) => Math.sqrt(l.weight));
    const wsum = w.reduce((a, b) => a + b, 0) || 1;
    n.hx = ls.reduce((a, l, i) => a + byId[l.source].x * w[i], 0) / wsum;
    n.hy = ls.reduce((a, l, i) => a + byId[l.source].y * w[i], 0) / wsum;
    // pull slightly towards the centre so nodes clear the topic ring
    n.hx = CX + (n.hx - CX) * 0.82;
    n.hy = CY + (n.hy - CY) * 0.82;
    n.x = n.hx;
    n.y = n.hy;
    n.bw = n.r + 6 + n.label.length * charW(12.5);
    n.bh = 18;
  });
  const fixedBoxes = topicNodes.map((n) => {
    const lw = n.short.length * charW(13.5) + n.r + 10;
    const x0 = n.side === 'left' ? n.x - lw : n.side === 'right' ? n.x - n.r : n.x - lw / 2;
    return { x0, x1: x0 + lw + n.r, y0: n.y - n.r - 4, y1: n.y + n.r + 4 };
  });
  const box = (n) => ({ x0: n.x - n.r - 2, x1: n.x - n.r + n.bw + 2, y0: n.y - n.bh / 2 - 2, y1: n.y + n.bh / 2 + 2 });
  for (let it = 0; it < 420; it += 1) {
    for (let i = 0; i < conceptNodes.length; i += 1) {
      const a = conceptNodes[i];
      for (let j = i + 1; j < conceptNodes.length; j += 1) {
        const b = conceptNodes[j];
        const A = box(a);
        const B = box(b);
        const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0);
        const oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
        if (ox > 0 && oy > 0) {
          if (oy < ox) {
            const d = (a.y < b.y ? -1 : 1) * oy * 0.5;
            a.y += d;
            b.y -= d;
          } else {
            const d = (a.x < b.x ? -1 : 1) * ox * 0.5;
            a.x += d;
            b.x -= d;
          }
        }
      }
      for (const F of fixedBoxes) {
        const A = box(a);
        const ox = Math.min(A.x1, F.x1) - Math.max(A.x0, F.x0);
        const oy = Math.min(A.y1, F.y1) - Math.max(A.y0, F.y0);
        if (ox > 0 && oy > 0) {
          if (oy < ox) a.y += (a.y < (F.y0 + F.y1) / 2 ? -1 : 1) * oy;
          else a.x += (a.x < (F.x0 + F.x1) / 2 ? -1 : 1) * ox;
        }
      }
      a.x += (a.hx - a.x) * 0.015;
      a.y += (a.hy - a.y) * 0.015;
      a.x = Math.min(W - a.bw - 8, Math.max(a.r + 8, a.x));
      a.y = Math.min(H - 12, Math.max(12, a.y));
    }
  }
}

export function useConceptGraph(app, minTopics) {
  return useMemo(() => {
    const concepts = app.concepts.filter((c) => c.topics.length >= minTopics && c.topics.length < app.topics.length);
    const topicNodes = app.topics.map((t) => ({
      id: t.slug, kind: 'topic', label: t.title, short: t.title.length > 30 ? `${t.title.slice(0, 29)}…` : t.title,
      r: 15, color: app.phaseById[t.phase].color, order: t.order,
    }));
    const conceptNodes = concepts.map((c) => ({ id: `c:${c.id}`, kind: 'concept', label: c.label, r: Math.min(11, 3.5 + Math.sqrt(c.total) * 0.6), concept: c }));
    const links = concepts.flatMap((c) => c.topics.map((h) => ({ source: h.slug, target: `c:${c.id}`, weight: h.count })));
    layoutGraph(topicNodes, conceptNodes, links);
    const nodes = [...topicNodes, ...conceptNodes];
    return { nodes, links, byId: Object.fromEntries(nodes.map((n) => [n.id, n])) };
  }, [app, minTopics]);
}

export function ConceptGraph({ app, graph, selected, onSelect, query }) {
  const [hover, setHover] = useState(null);
  const active = hover || selected;
  const neighbours = useMemo(() => {
    if (!active) return null;
    const set = new Set([active]);
    graph.links.forEach((l) => {
      if (l.source === active) set.add(l.target);
      if (l.target === active) set.add(l.source);
    });
    return set;
  }, [active, graph]);
  const q = query.trim().toLowerCase();
  const maxW = Math.max(...graph.links.map((l) => l.weight), 1);

  // Drawing every link at once is a hairball: show only the links of the node in focus.
  const shown = active ? graph.links.filter((l) => l.source === active || l.target === active) : [];
  return html`<svg viewBox=${`0 0 ${W} ${H}`} role="group" aria-label="Concept map linking concepts to the topics that discuss them">
    ${shown.map((l) => {
      const a = graph.byId[l.source];
      const b = graph.byId[l.target];
      return html`<line key=${`${l.source}-${l.target}`} x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y}
        class="cm-link is-on" stroke-width=${0.8 + (l.weight / maxW) * 3.2} />`;
    })}
    ${graph.nodes.map((n) => {
      const match = q && n.label.toLowerCase().includes(q);
      const dim = (neighbours && !neighbours.has(n.id)) || (q && !match && !(neighbours && neighbours.has(n.id)));
      const fill = n.kind === 'topic' ? n.color : match ? 'var(--accent)' : 'var(--text-2)';
      return html`<g key=${n.id} class=${cx('cm-node', n.kind === 'topic' && 'is-topic', dim && 'is-dim', (active === n.id || match) && 'is-on')}
        transform=${`translate(${n.x},${n.y})`} tabindex="0" role="button" aria-label=${n.kind === 'topic' ? `${n.order} ${n.short}${n.short !== n.label ? ` (${n.label})` : ''}` : n.label}
        onMouseEnter=${() => setHover(n.id)} onMouseLeave=${() => setHover(null)} onFocus=${() => setHover(n.id)} onBlur=${() => setHover(null)}
        onClick=${() => onSelect(n.id)} onKeyDown=${(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(n.id))}>
        <circle r=${n.r} fill=${fill} />
        ${n.kind === 'topic' && html`<text text-anchor="middle" y="4" style=${{ fill: '#fff', stroke: 'none', fontSize: '10.5px', fontWeight: 800 }}>${n.order} </text>`}
        ${n.kind === 'topic'
          ? html`<text x=${n.side === 'left' ? -(n.r + 7) : n.side === 'right' ? n.r + 7 : 0} y=${n.side === 'center' ? (n.y < CY ? -(n.r + 8) : n.r + 18) : 5}
              text-anchor=${n.side === 'left' ? 'end' : n.side === 'right' ? 'start' : 'middle'}>${n.short}</text>`
          : html`<text x=${n.r + 5} y="4.5">${n.label}</text>`}
      </g>`;
    })}
  </svg>`;
}

export function ConceptPanel({ app, graph, selected, view = 'matrix' }) {
  if (!selected && view === 'network') {
    return html`<div class="v-panel">
      <h2>How to read this map</h2>
      <p>Large numbered circles are the 19 topics in roadmap order; small dots are concepts, placed near the topics that discuss them most. Shared ideas drift to the middle.</p>
      <p>Hover or select a concept to draw its links to every guide that discusses it (thicker lines mean more mentions), or select a topic to see its concepts.</p>
    </div>`;
  }
  if (!selected) {
    return html`<div class="v-panel">
      <h2>How to read this map</h2>
      <p>Each row is a concept and each column a topic (numbered in roadmap order). A dot means that topic's study guide discusses the concept; bigger dots mean more mentions. Rows are grouped by the topic that discusses each concept most, so you can read the roadmap from top left to bottom right.</p>
      <p>Select a concept or a topic to list every guide that discusses it and jump straight to the section where it is covered most. Terms you just want defined are in the <a href="#/glossary">glossary</a>.</p>
    </div>`;
  }
  if (!selected.startsWith('c:')) {
    const t = app.bySlug[selected];
    const phase = app.phaseById[t.phase];
    const list = (app.conceptsByTopic[selected] || []).filter(({ concept }) => graph.byId[`c:${concept.id}`]);
    return html`<div class="v-panel" style=${{ '--phase': phase.color }}>
      <span class="pill"><span class="phase-dot"></span>${phase.title}</span>
      <h2 style=${{ marginTop: '10px' }}>${t.order}. ${t.title}</h2>
      <p>${list.length} shared concepts on this map. Mentions in this guide:</p>
      <div class="concept-detail">
        ${list.slice(0, 18).map(({ concept, hit }) => html`<a key=${concept.id} href=${topicHref(t.slug, 'guide', hit.section?.id)}>
          <${Icon} name="circle-dot" size=${14} /><span>${concept.label}${hit.section && html`<small>${hit.section.text}</small>`}</span><small>${hit.count}×</small>
        </a>`)}
      </div>
      <div class="v-row" style=${{ marginTop: '12px' }}>
        <a class="btn btn--sm btn--primary" href=${topicHref(t.slug)}><${Icon} name="book-open" size=${14} /> Open the guide</a>
      </div>
    </div>`;
  }
  const concept = graph.byId[selected]?.concept;
  if (!concept) return null;
  return html`<div class="v-panel">
    <span class="eyebrow"><${Icon} name="circle-dot" size=${13} /> Concept</span>
    <h2 style=${{ marginTop: '6px' }}>${concept.label}</h2>
    <p>Discussed in ${concept.topics.length} of ${app.topics.length} study guides · ${fmtInt(concept.total)} mentions.</p>
    <div class="concept-detail">
      ${concept.topics.map((hit) => {
        const t = app.bySlug[hit.slug];
        return html`<a key=${hit.slug} href=${topicHref(hit.slug, 'guide', hit.section?.id)} style=${{ '--phase': app.phaseById[t.phase].color }}>
          <span class="phase-dot"></span>
          <span>${t.title}${hit.section && html`<small>${hit.section.text}</small>`}</span>
          <small>${hit.count}×</small>
        </a>`;
      })}
    </div>
  </div>`;
}

/** Topic with the most mentions of a concept (ties go to the earlier topic). */
const mainTopic = (app, concept) =>
  concept.topics.reduce((best, h) => (!best || h.count > best.count || (h.count === best.count && app.bySlug[h.slug].order < app.bySlug[best.slug].order) ? h : best), null);

/**
 * Concept × topic matrix: rows are concepts, columns the topics in roadmap order.
 * sort 'roadmap' groups rows by the topic that discusses the concept most; 'reach' puts the most widely shared first.
 */
export function ConceptMatrix({ app, concepts, selected, onSelect, sort }) {
  const rows = useMemo(() => {
    const list = concepts.map((c) => ({ c, main: mainTopic(app, c), hits: Object.fromEntries(c.topics.map((h) => [h.slug, h])) }));
    if (sort === 'reach') list.sort((a, b) => b.c.topics.length - a.c.topics.length || b.c.total - a.c.total);
    else list.sort((a, b) => app.bySlug[a.main.slug].order - app.bySlug[b.main.slug].order || b.c.total - a.c.total);
    return list;
  }, [app, concepts, sort]);
  const max = Math.max(1, ...concepts.flatMap((c) => c.topics.map((h) => h.count)));
  const size = (n) => 6 + 13 * Math.sqrt(Math.log1p(n) / Math.log1p(max));
  const selTopic = selected && !selected.startsWith('c:') ? selected : null;
  const go = (slug, hit) => {
    location.hash = topicHref(slug, 'guide', hit.section?.id).slice(1);
  };
  return html`<table class="cmx">
    <caption class="sr-only">Concepts (rows) and the study guides that discuss them (columns, in roadmap order)</caption>
    <thead>
      <tr>
        <th scope="col" class="cmx__corner">Concept <span class="muted">· guides</span></th>
        ${app.topics.map((t) => {
          const phase = app.phaseById[t.phase];
          return html`<th key=${t.slug} scope="col" class=${cx('cmx__topic', selTopic === t.slug && 'is-on')} style=${{ '--phase': phase.color }}>
            <button type="button" onClick=${() => onSelect(t.slug)} aria-pressed=${selTopic === t.slug} title=${`${t.order}. ${t.title}`}>
              <span aria-hidden="true">${t.order}</span><span class="sr-only">Topic ${t.order}: ${t.title}</span>
            </button>
          </th>`;
        })}
      </tr>
    </thead>
    <tbody>
      ${rows.map(({ c, main, hits }) => {
        const id = `c:${c.id}`;
        const on = selected === id;
        return html`<tr key=${c.id} id=${`cmx-${c.id}`} class=${cx(on && 'is-on')}>
          <th scope="row">
            <button type="button" onClick=${() => onSelect(id)} aria-pressed=${on}>${c.label}</button>
            <span class="cmx__reach">${c.topics.length}</span>
          </th>
          ${app.topics.map((t) => {
            const hit = hits[t.slug];
            const phase = app.phaseById[t.phase].color;
            if (!hit) return html`<td key=${t.slug} class=${cx(selTopic === t.slug && 'is-col')}></td>`;
            const label = `${c.label} in ${t.order}. ${t.title}: ${hit.count} mention${hit.count === 1 ? '' : 's'}${hit.section ? `, most in “${hit.section.text}”` : ''}`;
            return html`<td key=${t.slug} class=${cx('has-hit', selTopic === t.slug && 'is-col', hit === main && 'is-main')} title=${label} onClick=${() => go(t.slug, hit)}>
              <span class="cmx__dot" style=${{ width: `${size(hit.count)}px`, height: `${size(hit.count)}px`, background: phase }} aria-hidden="true"></span>
              <span class="sr-only">${hit.count} mentions</span>
            </td>`;
          })}
        </tr>`;
      })}
    </tbody>
  </table>`;
}
