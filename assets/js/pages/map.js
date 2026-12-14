import { html, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { useApp } from '../lib/app-context.js';
import { href } from '../lib/router.js';
import { Segmented, Slider, scrollFocusable } from '../viz/kit.js';
import { RoadmapGraph, RelationPanel } from '../viz/roadmap-graph.js';
import { ConceptGraph, ConceptMatrix, ConceptPanel, useConceptGraph } from '../viz/concept-map.js';

function Dependencies({ app, focus }) {
  const select = (slug) => {
    location.hash = href('map', 'dependencies', slug).slice(1);
  };
  return html`<div class="graph-layout">
    <div class="graph-canvas graph-canvas--scroll"><div style=${{ minWidth: '980px' }}>
      <${RoadmapGraph} app=${app} focus=${app.bySlug[focus] ? focus : null} onFocus=${select} />
    </div></div>
    <aside class="graph-side" aria-live="polite"><${RelationPanel} app=${app} slug=${app.bySlug[focus] ? focus : null} /></aside>
  </div>`;
}

function Concepts({ app, focus }) {
  const [view, setView] = useState('matrix');
  const [mins, setMins] = useState({ matrix: 2, network: 5 });
  const minTopics = mins[view];
  const setMinTopics = (v) => setMins((m) => ({ ...m, [view]: v }));
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('roadmap');
  const graph = useConceptGraph(app, minTopics);
  const selected = focus && (graph.byId[focus] || app.bySlug[focus]) ? focus : null;
  const select = (id) => {
    location.hash = href('map', 'concepts', id === selected ? '' : id).slice(1);
  };
  const q = query.trim().toLowerCase();
  const concepts = useMemo(
    () => graph.nodes.filter((n) => n.kind === 'concept' && (!q || n.label.toLowerCase().includes(q))).map((n) => n.concept),
    [graph, q],
  );
  const wrapRef = useRef(null);
  useEffect(() => {
    // keep the selected row in view inside the matrix without scrolling the page
    const wrap = wrapRef.current;
    const row = view === 'matrix' && selected?.startsWith('c:') && document.getElementById(`cmx-${selected.slice(2)}`);
    if (!wrap || !row) return;
    const head = wrap.querySelector('thead')?.offsetHeight || 0;
    if (row.offsetTop < wrap.scrollTop + head || row.offsetTop + row.offsetHeight > wrap.scrollTop + wrap.clientHeight) {
      wrap.scrollTop = Math.max(0, row.offsetTop - head - wrap.clientHeight / 3);
    }
  }, [selected, view, sort]);
  const total = graph.nodes.filter((n) => n.kind === 'concept').length;
  return html`<div class="graph-page">
    <div class="graph-toolbar">
      <${Segmented} label="Concept map view" value=${view} onChange=${setView}
        options=${[{ value: 'matrix', label: 'Matrix', icon: 'table' }, { value: 'network', label: 'Network', icon: 'waypoints' }]} />
      <div style=${{ minWidth: '240px', flex: '1 1 240px', maxWidth: '380px' }}>
        <${Slider} label="Concepts discussed in at least" min=${view === 'network' ? 3 : 2} max=${10} value=${minTopics} onChange=${setMinTopics}
          format=${(v) => `${v} guides`} hint=${`${view === 'matrix' && q ? `${concepts.length} of ` : ''}${total} concepts`} />
      </div>
      ${view === 'matrix' &&
      html`<${Segmented} label="Sort rows" size="sm" value=${sort} onChange=${setSort}
        options=${[{ value: 'roadmap', label: 'Roadmap order' }, { value: 'reach', label: 'Most shared' }]} />`}
      <label class="search-trigger" style=${{ minWidth: '220px', cursor: 'text' }}>
        <${Icon} name="search" size=${16} />
        <input type="search" placeholder=${view === 'matrix' ? 'Filter concepts…' : 'Highlight a concept…'} value=${query} onInput=${(e) => setQuery(e.currentTarget.value)}
          style=${{ border: 0, outline: 0, background: 'transparent', flex: 1, minWidth: 0 }} aria-label=${view === 'matrix' ? 'Filter concepts' : 'Highlight a concept'} />
      </label>
    </div>
    <div class="graph-layout">
      ${view === 'matrix'
        ? html`<div class="graph-canvas cmx-wrap" ref=${(el) => {
            wrapRef.current = el;
            scrollFocusable(el);
          }}>
            <${ConceptMatrix} app=${app} concepts=${concepts} selected=${selected} onSelect=${select} sort=${sort} />
            ${!concepts.length && html`<p class="state-msg">No concept matches “${query}”.</p>`}
          </div>`
        : html`<div class="graph-canvas graph-canvas--scroll"><div style=${{ minWidth: '880px' }}>
            <${ConceptGraph} app=${app} graph=${graph} selected=${selected} onSelect=${select} query=${query} />
          </div></div>`}
      <aside class="graph-side" aria-live="polite"><${ConceptPanel} app=${app} graph=${graph} selected=${selected} view=${view} /></aside>
    </div>
  </div>`;
}

export function MapPage({ view, focus }) {
  const app = useApp();
  const mode = view === 'concepts' ? 'concepts' : 'dependencies';
  useEffect(() => {
    document.title = `${mode === 'concepts' ? 'Concept map' : 'Topic graph'} — AI Engineer Roadmap 2.0`;
  }, [mode]);
  return html`<div class="page page--wide graph-page">
    <div class="section__head" style=${{ marginBottom: 0 }}>
      <div>
        <span class="eyebrow"><${Icon} name=${mode === 'concepts' ? 'waypoints' : 'network'} size=${14} /> How it relates</span>
        <h1 class="section__title" style=${{ fontSize: '30px', marginTop: '6px' }}>${mode === 'concepts' ? 'Concept map' : 'Topic dependency graph'}</h1>
        <p class="section__sub">
          ${mode === 'concepts'
            ? 'Built from the study-guide text: see which guides discuss each concept, so you can follow an idea such as “KV cache” or “guardrails” across the roadmap.'
            : 'Each arrow means one topic builds on another — hover or select a topic to see what it depends on and what it unlocks, with the reason for every link.'}
        </p>
      </div>
      <${Segmented} label="Map view" value=${mode} onChange=${(v) => (location.hash = href('map', v).slice(1))}
        options=${[{ value: 'dependencies', label: 'Topic graph', icon: 'network' }, { value: 'concepts', label: 'Concept map', icon: 'waypoints' }]} />
    </div>
    ${mode === 'concepts' ? html`<${Concepts} app=${app} focus=${focus} />` : html`<${Dependencies} app=${app} focus=${focus} />`}
  </div>`;
}
