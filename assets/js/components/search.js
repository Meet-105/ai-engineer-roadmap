import { html, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx } from '../lib/util.js';
import { loadGlossary, loadSearchIndex } from '../lib/data.js';
import { onOpenSearch, useApp } from '../lib/app-context.js';
import { href, topicHref } from '../lib/router.js';

const tokenize = (q) => q.toLowerCase().split(/[^a-z0-9@+#.-]+/).filter((t) => t.length > 1);

function highlight(text, tokens) {
  if (!tokens.length) return text;
  const rx = new RegExp(`(${tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  return text.split(rx).map((part, i) => (i % 2 ? html`<mark>${part}</mark>` : part));
}

function snippet(text, tokens) {
  const lower = text.toLowerCase();
  let at = -1;
  for (const t of tokens) {
    at = lower.indexOf(t);
    if (at >= 0) break;
  }
  if (at < 0) return text.slice(0, 160);
  const start = Math.max(0, at - 60);
  return `${start ? '…' : ''}${text.slice(start, start + 180)}…`;
}

const DEFINITION = /^(\d+(\.\d+)*\.?\s+)?what (is|are)\b/i;

function search(index, app, query) {
  const tokens = tokenize(query);
  if (!tokens.length) return { tokens, hits: [] };
  const phrase = tokens.join(' ');
  const hits = [];
  for (const doc of index) {
    const topic = app.bySlug[doc.slug];
    const topicTitle = topic.title.toLowerCase();
    for (const section of doc.sections) {
      const title = (section.title || '').toLowerCase();
      const text = section.text.toLowerCase();
      let score = 0;
      let matched = 0;
      let inAllTitles = true;
      for (const t of tokens) {
        const inTitle = title.includes(t);
        const inTopic = topicTitle.includes(t);
        let count = 0;
        for (let i = text.indexOf(t); i >= 0 && count < 30; i = text.indexOf(t, i + t.length)) count += 1;
        if (inTitle || inTopic || count) matched += 1;
        if (!inTitle) inAllTitles = false;
        // log damping: a long section that repeats a word shouldn't outrank the section about it
        score += (inTitle ? 10 : 0) + (inTopic ? 3 : 0) + 3 * Math.log2(1 + count);
      }
      if (matched !== tokens.length || score <= 0) continue;
      if (title.includes(phrase)) score += 25;
      else if (text.includes(phrase)) score += 8;
      if (inAllTitles && DEFINITION.test(section.title || '')) score += 40;
      hits.push({ topic, section, score });
    }
  }
  hits.sort((a, b) => b.score - a.score || a.topic.order - b.topic.order);
  return { tokens, hits: hits.slice(0, 40) };
}

/** Glossary terms whose name matches the whole query. */
function glossaryHits(glossary, query) {
  const q = query.trim().toLowerCase();
  if (q.length < 2 || !glossary) return [];
  const name = (t) => t.term.toLowerCase();
  const bare = (t) => name(t).replace(/\s*\(.*\)$/, '');
  return glossary
    .filter((t) => bare(t) === q || name(t).startsWith(q) || name(t).includes(`(${q}`) || (q.length > 3 && bare(t).includes(q)))
    .sort((a, b) => (bare(b) === q) - (bare(a) === q) || name(a).length - name(b).length)
    .slice(0, 2);
}

export function SearchModal() {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(null);
  const [glossary, setGlossary] = useState(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => onOpenSearch(() => setOpen(true)), []);
  useEffect(() => {
    if (!open) return undefined;
    loadSearchIndex().then(setIndex).catch(() => setIndex([]));
    loadGlossary().then(setGlossary).catch(() => setGlossary([]));
    setTimeout(() => inputRef.current?.focus(), 10);
    document.documentElement.classList.add('no-scroll');
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.classList.remove('no-scroll');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const { tokens, hits } = useMemo(() => (index ? search(index, app, query) : { tokens: [], hits: [] }), [index, query]);
  const topicHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? app.topics.filter((t) => t.title.toLowerCase().includes(q) || t.promptTopics.some((p) => p.toLowerCase().includes(q))) : app.topics;
  }, [query]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const items = [
    ...glossaryHits(glossary, query).map((g) =>
      g.kind === 'example'
        ? { key: `g-${g.id}`, href: href('glossary', g.id), kind: 'example', term: g }
        : { key: `g-${g.id}`, href: topicHref(g.slug, 'guide', g.section), kind: 'term', term: g, topic: app.bySlug[g.slug] },
    ),
    ...topicHits.slice(0, query ? 4 : 19).map((t) => ({ key: `t-${t.slug}`, href: topicHref(t.slug), kind: 'topic', topic: t })),
    ...hits.map((h) => ({ key: `s-${h.topic.slug}-${h.section.id}`, href: topicHref(h.topic.slug, 'guide', h.section.id || undefined), kind: 'section', ...h })),
  ];

  const go = (item) => {
    if (!item) return;
    setOpen(false);
    location.hash = item.href.slice(1);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(items[active]);
    }
  };

  return html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setOpen(false)}>
    <div class="overlay__panel search" role="dialog" aria-modal="true" aria-label="Search">
      <button class="icon-btn overlay__close" aria-label="Close search" onClick=${() => setOpen(false)}><${Icon} name="x" size=${18} /></button>
      <div class="search__field">
        <${Icon} name="search" size=${18} />
        <input ref=${inputRef} type="search" placeholder="Search topics, sections and text — e.g. “KV cache”, “RRF”, “canary”" value=${query}
          onInput=${(e) => setQuery(e.currentTarget.value)} onKeyDown=${onKeyDown} aria-label="Search query" aria-controls="search-results" />
      </div>
      <ul class="search__results" id="search-results" ref=${listRef} aria-label="Search results">
        ${!index && query && html`<li class="search__empty">Loading search index…</li>`}
        ${index && query && !items.length && html`<li class="search__empty">No matches for “${query}”.</li>`}
        ${items.map(
          (item, i) => html`<li key=${item.key}>
            <a href=${item.href} class=${cx(i === active && 'is-active')} aria-current=${i === active ? 'true' : undefined}
              onClick=${(e) => { e.preventDefault(); go(item); }} onMouseMove=${() => setActive(i)}>
              ${item.kind === 'term'
                ? html`<div class="search__hit-top"><${Icon} name="book-open" size=${13} /> Definition · Topic ${item.topic.order}, ${item.term.heading}</div>
                    <div class="search__hit-title">${highlight(item.term.term, tokens)}</div>
                    <div class="search__hit-snippet">“${item.term.definition}${item.term.truncated ? ' …' : ''}”</div>`
                : item.kind === 'example'
                ? html`<div class="search__hit-top"><${Icon} name="book-open" size=${13} /> Example term · defined by this site</div>
                    <div class="search__hit-title">${highlight(item.term.term, tokens)}</div>
                    <div class="search__hit-snippet">${item.term.definition}</div>`
                : item.kind === 'topic'
                ? html`<div class="search__hit-top"><span class="phase-dot" style=${{ '--phase': app.phaseById[item.topic.phase].color }}></span>Topic ${item.topic.order}</div>
                    <div class="search__hit-title">${highlight(item.topic.title, tokenize(query))}</div>
                    <div class="search__hit-snippet">${item.topic.promptTopics.join(' · ')}</div>`
                : html`<div class="search__hit-top"><span class="phase-dot" style=${{ '--phase': app.phaseById[item.topic.phase].color }}></span>${item.topic.title}</div>
                    <div class="search__hit-title">${highlight(item.section.title || 'Introduction', tokens)}</div>
                    <div class="search__hit-snippet">${highlight(snippet(item.section.text, tokens), tokens)}</div>`}
            </a>
          </li>`,
        )}
      </ul>
    </div>
  </div>`;
}
