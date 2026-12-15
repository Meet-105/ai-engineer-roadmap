import { html, useEffect, useMemo, useState } from '../lib/preact.js';
import { useApp } from '../lib/app-context.js';
import { loadGlossary } from '../lib/data.js';
import { Icon } from '../lib/icons.js';
import { cx } from '../lib/util.js';
import { href, topicHref } from '../lib/router.js';
import { definitionNodes } from '../lib/definition.js';

/** A word of the made-up examples in the adapted guides, defined by this site (not quoted). */
function ExampleTerm({ term, app, active }) {
  return html`<div class=${cx('gloss-item', 'gloss-item--example', active && 'is-target')} id=${`g-${term.id}`}>
    <dt>
      <a class="gloss-item__anchor" href=${href('glossary', term.id)} aria-label=${`Link to ${term.term}`}><${Icon} name="hash" size=${14} /></a>
      ${term.term}
      <span class="gloss-item__tag">Example term</span>
    </dt>
    <dd>
      <p class="gloss-item__def">${term.definition}</p>
      <p class="gloss-item__meta">
        ${term.usedIn.map((s) => {
          const t = app.bySlug[s];
          return html`<a key=${s} href=${topicHref(s)} style=${{ '--phase': app.phaseById[t.phase].color }}><span class="phase-dot"></span>Topic ${t.order} · ${t.title}</a>`;
        })}
      </p>
    </dd>
  </div>`;
}

function Term({ term, app, active }) {
  if (term.kind === 'example') return html`<${ExampleTerm} term=${term} app=${app} active=${active} />`;
  const home = app.bySlug[term.slug];
  const phase = app.phaseById[home.phase];
  const before = term.usedIn.filter((s) => app.bySlug[s].order < home.order);
  return html`<div class=${cx('gloss-item', active && 'is-target')} id=${`g-${term.id}`} style=${{ '--phase': phase.color }}>
    <dt>
      <a class="gloss-item__anchor" href=${href('glossary', term.id)} aria-label=${`Link to ${term.term}`}><${Icon} name="hash" size=${14} /></a>
      ${term.term}
    </dt>
    <dd>
      <blockquote class="gloss-item__def">${definitionNodes(term, true)}</blockquote>
      <p class="gloss-item__meta">
        <a href=${topicHref(term.slug, 'guide', term.section)}><span class="phase-dot"></span>Topic ${home.order} · ${home.title}: ${term.heading}</a>
      </p>
      ${before.length > 0 &&
      html`<p class="gloss-item__note">
        Mentioned before it is taught, in ${before.map((s, i) => html`${i ? ', ' : ''}<a key=${s} href=${topicHref(s)}>Topic ${app.bySlug[s].order}</a>`)}.
      </p>`}
    </dd>
  </div>`;
}

export function GlossaryPage({ term: target }) {
  const app = useApp();
  const [state, setState] = useState({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [view, setView] = useState('topic');

  useEffect(() => {
    document.title = 'Glossary — AI Engineer Roadmap 2.0';
    let alive = true;
    loadGlossary()
      .then((terms) => alive && setState({ status: 'ready', terms }))
      .catch((error) => alive && setState({ status: 'error', error }));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (state.status !== 'ready' || !target) return;
    setQuery('');
    requestAnimationFrame(() => document.getElementById(`g-${target}`)?.scrollIntoView({ block: 'center' }));
  }, [state.status, target]);

  const filtered = useMemo(() => {
    if (state.status !== 'ready') return [];
    const q = query.trim().toLowerCase();
    return state.terms.filter((t) => !q || t.term.toLowerCase().includes(q) || t.definition.toLowerCase().includes(q));
  }, [state, query]);

  const groups = useMemo(() => {
    if (view === 'az') {
      const by = new Map();
      [...filtered]
        .sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }))
        .forEach((t) => {
          const letter = /[a-z]/i.test(t.term[0]) ? t.term[0].toUpperCase() : '#';
          if (!by.has(letter)) by.set(letter, []);
          by.get(letter).push(t);
        });
      return [...by].map(([letter, terms]) => ({ id: letter, title: letter, terms }));
    }
    return [
      ...app.topics.map((topic) => ({
        id: topic.slug,
        title: `Topic ${topic.order} · ${topic.title}`,
        phase: app.phaseById[topic.phase],
        terms: filtered.filter((t) => t.kind !== 'example' && t.slug === topic.slug),
      })),
      {
        id: 'examples',
        title: 'Terms from the examples',
        note: 'Everyday words from the made-up examples of the adapted guides (Lumo, SkyCast and the others), defined by this site. In the guides they have a dashed underline.',
        terms: filtered.filter((t) => t.kind === 'example'),
      },
    ].filter((g) => g.terms.length);
  }, [filtered, view, app]);
  const counts = useMemo(() => {
    const terms = state.status === 'ready' ? state.terms : [];
    const examples = terms.filter((t) => t.kind === 'example').length;
    return { concepts: terms.length - examples, examples };
  }, [state]);

  return html`<div class="page glossary-page">
    <header class="page-head">
      <p class="page-head__kicker"><${Icon} name="book-open" size=${15} /> Reference</p>
      <h1>Glossary</h1>
      <p class="page-head__lead">
        ${state.status === 'ready' ? counts.concepts : 'All'} terms, each defined in the words of the guide that teaches it, and
        ${state.status === 'ready' ? ` ${counts.examples}` : ''} terms from the made-up examples, defined by this site. In the guides, terms
        taught in another guide are underlined: hover or tap them for the same definition.
      </p>
    </header>
    <div class="glossary-tools">
      <label class="glossary-search">
        <${Icon} name="search" size=${16} />
        <span class="sr-only">Filter terms</span>
        <input type="search" placeholder="Filter terms or definitions…" value=${query} onInput=${(e) => setQuery(e.currentTarget.value)} />
      </label>
      <div class="view-toggle" role="group" aria-label="Group terms">
        <button type="button" aria-pressed=${view === 'topic'} class=${cx(view === 'topic' && 'is-on')} onClick=${() => setView('topic')}>By topic</button>
        <button type="button" aria-pressed=${view === 'az'} class=${cx(view === 'az' && 'is-on')} onClick=${() => setView('az')}>A–Z</button>
      </div>
    </div>
    ${state.status === 'loading' && html`<div class="state-msg"><div class="spinner"></div>Loading the glossary…</div>`}
    ${state.status === 'error' && html`<div class="state-msg">Could not load the glossary (${state.error.message}).</div>`}
    ${state.status === 'ready' && !groups.length && html`<p class="state-msg">No terms match “${query}”.</p>`}
    ${groups.map(
      (g) => html`<section key=${g.id} class="gloss-group" style=${g.phase ? { '--phase': g.phase.color } : undefined} aria-labelledby=${`gh-${g.id}`}>
        <h2 id=${`gh-${g.id}`}>${g.phase && html`<span class="phase-dot"></span>`}${g.title}</h2>
        ${g.note && html`<p class="gloss-group__note">${g.note}</p>`}
        <dl>${g.terms.map((t) => html`<${Term} key=${t.id} term=${t} app=${app} active=${t.id === target} />`)}</dl>
      </section>`,
    )}
  </div>`;
}
