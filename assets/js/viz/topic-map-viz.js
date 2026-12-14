import { html, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx } from '../lib/util.js';
import { topicHref } from '../lib/router.js';
import { Diagram } from './kit.js';

/** Split a title into at most two lines of roughly `max` characters. */
export function wrapLabel(text, max = 26) {
  if (text.length <= max) return text;
  const words = text.split(' ');
  let best = text;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const score = Math.max(a.length, b.length);
    if (score < bestScore) {
      bestScore = score;
      best = `${a}\n${b}`;
    }
  }
  return best;
}

/** Prerequisites → this topic → what it leads to. */
export function TopicRelations({ app, slug }) {
  const t = app.bySlug[slug];
  const incoming = app.incoming[slug] || [];
  const outgoing = app.outgoing[slug] || [];
  const rows = Math.max(incoming.length, outgoing.length, 1);
  const both = incoming.length > 0 && outgoing.length > 0;
  const W = both ? 980 : 760;
  const centerX = both ? 490 : incoming.length ? 590 : 170;
  const inX = 150;
  const outX = both ? 830 : 590;
  const H = Math.max(170, rows * 78 + 30);
  const y = (i, n) => H / 2 + (i - (n - 1) / 2) * 78;
  const node = (s, x, yy) => {
    const o = app.bySlug[s];
    return { id: s, x, y: yy, w: 236, h: 60, label: wrapLabel(o.title, 28), tone: app.phaseById[o.phase].color };
  };
  const nodes = [
    { id: slug, x: centerX, y: H / 2, w: 250, h: 70, label: wrapLabel(t.title, 26), tone: app.phaseById[t.phase].color, static: true },
    ...incoming.map((r, i) => node(r.from, inX, y(i, incoming.length))),
    ...outgoing.map((r, i) => node(r.to, outX, y(i, outgoing.length))),
  ];
  const edges = [...incoming.map((r) => ({ from: r.from, to: slug })), ...outgoing.map((r) => ({ from: slug, to: r.to }))];
  const go = (id) => id !== slug && (location.hash = topicHref(id).slice(1));
  const item = (rel, other) => {
    const o = app.bySlug[other];
    return html`<li key=${other}><a href=${topicHref(other)} style=${{ '--phase': app.phaseById[o.phase].color }}>
      <strong><span class="phase-dot"></span>${o.order}. ${o.title}</strong><span>${rel.label}</span>
    </a></li>`;
  };
  return html`<div class="v-stack">
    <${Diagram} nodes=${nodes} edges=${edges} width=${W} height=${H} minWidth=${both ? 720 : 560} selected=${slug}
      activeEdges=${edges.map((e) => `${e.from}>${e.to}`)} onNodeClick=${go} label=${`How ${t.title} relates to other topics`} />
    <div class="v-grid" style=${{ '--cols': 2 }}>
      <div>
        <p class="v-panel__title"><${Icon} name="arrow-left" size=${13} /> Builds on</p>
        ${incoming.length ? html`<ul class="rel-list">${incoming.map((r) => item(r, r.from))}</ul>` : html`<p class="v-note">A starting point of the roadmap.</p>`}
      </div>
      <div>
        <p class="v-panel__title"><${Icon} name="arrow-right" size=${13} /> Leads to</p>
        ${outgoing.length ? html`<ul class="rel-list">${outgoing.map((r) => item(r, r.to))}</ul>` : html`<p class="v-note">Where the roadmap converges.</p>`}
      </div>
    </div>
  </div>`;
}

/** Concepts in this guide that other guides also discuss. */
export function SharedConcepts({ app, slug }) {
  const list = (app.conceptsByTopic[slug] || []).filter(({ concept }) => concept.topics.length > 1);
  const [sel, setSel] = useState(list[0]?.concept.id || null);
  const current = list.find((x) => x.concept.id === sel);
  return html`<div class="v-split">
    <div>
      <div class="concept-cloud" role="listbox" aria-label="Concepts">
        ${list.slice(0, 32).map(({ concept, hit }) => html`<button key=${concept.id} type="button" role="option" aria-selected=${sel === concept.id}
          class=${cx(sel === concept.id && 'is-on')} onClick=${() => setSel(concept.id)}
          style=${{ fontSize: `${Math.min(16, 12.5 + Math.log2(hit.count + 1) * 0.7)}px` }}>
          ${concept.label} <small>${hit.count}× here · ${concept.topics.length} guides</small>
        </button>`)}
      </div>
      <p class="v-note">Concepts detected in the guide text: mentions in this guide, and how many guides discuss each one.</p>
    </div>
    ${current &&
    html`<div class="v-panel">
      <p class="v-panel__title"><${Icon} name="circle-dot" size=${13} /> ${current.concept.label}</p>
      ${current.hit.section && html`<p class="v-small" style=${{ margin: '0 0 10px' }}>
        Most discussed here in <a href=${topicHref(slug, 'guide', current.hit.section.id)}>${current.hit.section.text}</a>.
      </p>`}
      <div class="concept-detail">
        ${current.concept.topics.filter((h) => h.slug !== slug).map((h) => {
          const o = app.bySlug[h.slug];
          return html`<a key=${h.slug} href=${topicHref(h.slug, 'guide', h.section?.id)} style=${{ '--phase': app.phaseById[o.phase].color }}>
            <span class="phase-dot"></span><span>${o.title}${h.section && html`<small>${h.section.text}</small>`}</span><small>${h.count}×</small>
          </a>`;
        })}
      </div>
    </div>`}
  </div>`;
}
