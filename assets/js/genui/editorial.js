import { h, Fragment, cloneElement, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx, hostOf } from '../lib/util.js';
import { href, topicHref } from '../lib/router.js';
import { definitionNodes } from '../lib/definition.js';
import { editorMode } from '../lib/prefs.js';
import { ELEMENTS } from './elements.js';
import { AsyncImage, AsyncImageGroup, Cite, Entity, Link, MemoryCite } from './components.js';
import { EditorialContext, GenUIContext, ImageScopeContext } from './context.js';

/*
 * Clean reading view.
 *
 * Each guide is still rendered by its original GenUI program. EditorialRoot runs the
 * program's root component and reshapes only the presentation of what it returns:
 *   - top-level headings get one size per rank and stable ids (content/index.json outline),
 *   - the reviewed items in scripts/editorial.json (personal sections, asides and table rows)
 *     and the ChatGPT interface parts (the answer's own title, follow-up prompts, memory pills)
 *     are hidden; hidden sections and rows leave a numbered stub,
 *   - web-search images collapse per group until the reader asks for them,
 *   - site additions sit between blocks: visual explainer cards, cross-links to the topic
 *     that teaches a concept in depth, and glossary terms with hover definitions.
 * In guides with adapted examples the runtime (runtime.js) swaps in the reviewed replacements,
 * and web images of the old examples are left out. With mode 'original' the text as shared
 * and everything hidden come back.
 */

const FOLLOWUP_INTRO = 'If you want, I can:';
const TITLE_SIZE = { doc: 'xl', part: 'xl', section: 'xl', sub: 'lg', subsub: 'md' };
const TITLE_TAG = { xl: 'h2', lg: 'h3', md: 'h4' };
const IMAGE_TYPES = new Set([AsyncImage, AsyncImageGroup]);
const OPAQUE = new Set([AsyncImage, AsyncImageGroup, Link, Cite, Entity, MemoryCite]);
const NO_MARK = new Set(
  ['title', 'caption', 'code', 'badge', 'button', 'pressable', 'radio', 'checkbox', 'table-cell', 'math', '__chatgptClientDefinedWidget', 'svg'].map((k) => ELEMENTS[k]),
);

const isVNode = (n) => n != null && typeof n === 'object' && 'type' in n && 'props' in n;
const childList = (c) => (c == null ? [] : Array.isArray(c) ? c : [c]);
const LEAD_RUNS = new Set([ELEMENTS.bold, ELEMENTS.italic]);
/** The first string of a paragraph, looking inside a leading bold or italic run. */
const leadString = (node) => {
  let c = childList(node.props.children)[0];
  while (isVNode(c) && LEAD_RUNS.has(c.type)) c = childList(c.props.children)[0];
  return typeof c === 'string' ? c : null;
};
const onlyString = (node) => {
  const c = node.props.children;
  if (typeof c === 'string') return c;
  return Array.isArray(c) && c.length === 1 && typeof c[0] === 'string' ? c[0] : null;
};
const keyed = (node, key) => (isVNode(node) && node.key == null ? cloneElement(node, { key }) : node);
const deepText = (n) => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(deepText).join('') : isVNode(n) ? deepText(n.props.children) : '');
const rowCells = (row) => childList(row.props.children).filter((c) => isVNode(c) && c.type === ELEMENTS['table-cell']);

/** Root-level items of the answer, with stable path keys (fragments are transparent). */
function flatten(node, key, out) {
  if (Array.isArray(node)) node.forEach((c, i) => flatten(c, `${key}.${i}`, out));
  else if (isVNode(node) && node.type === Fragment) flatten(node.props.children, key, out);
  else out.push({ key, node });
}

function collectImages(node, out) {
  if (Array.isArray(node)) node.forEach((c) => collectImages(c, out));
  else if (isVNode(node)) {
    if (IMAGE_TYPES.has(node.type)) out.push(node.props.__resolutionId);
    else collectImages(node.props.children, out);
  }
  return out;
}

function hasText(node) {
  if (typeof node === 'string') return node.trim() !== '';
  if (typeof node === 'number') return true;
  if (Array.isArray(node)) return node.some(hasText);
  if (!isVNode(node) || IMAGE_TYPES.has(node.type)) return false;
  return hasText(node.props.children);
}

const isFollowups = (node) =>
  childList(node.props.children).some((c) => isVNode(c) && c.type === ELEMENTS.text && onlyString(c) === FOLLOWUP_INTRO);

/* ------------------------------------------------------------- glossary */

/**
 * Glossary terms that may be marked in one guide: never terms the guide teaches itself.
 * Terms taught later on the roadmap are marked once per section, earlier ones once per page.
 * Example terms (words of the made-up examples, defined by this site) are marked once per page,
 * only in the guides they belong to and only where the adapted examples are shown.
 */
export function compileGlossary(glossary, slug, order, bySlug, { examples = false } = {}) {
  const eligible = (glossary || []).flatMap((t) => {
    if (t.kind === 'example') return examples && t.usedIn.includes(slug) ? [{ ...t, example: true, forward: false }] : [];
    if (!t.mark || t.taughtIn.includes(slug) || !bySlug[t.slug]) return [];
    return [{ ...t, order: bySlug[t.slug].order, forward: bySlug[t.slug].order > order }];
  });
  const group = (ci) => {
    const list = eligible.filter((t) => t.flags.includes('i') === ci);
    if (!list.length) return null;
    return { list, rx: new RegExp(list.map((t, i) => `(?<g${i}>${t.pattern})`).join('|'), ci ? 'gi' : 'g') };
  };
  return [group(true), group(false)].filter(Boolean);
}

function markString(text, ctx, state) {
  const matches = [];
  for (const set of ctx.glossary) {
    set.rx.lastIndex = 0;
    let m;
    while ((m = set.rx.exec(text))) {
      if (!m[0]) {
        set.rx.lastIndex += 1;
        continue;
      }
      const name = Object.keys(m.groups).find((g) => m.groups[g] !== undefined);
      matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], term: set.list[Number(name.slice(1))] });
    }
  }
  if (!matches.length) return text;
  matches.sort((a, b) => a.index - b.index || b.end - a.end);
  const parts = [];
  let last = 0;
  for (const mt of matches) {
    if (mt.index < last) continue;
    const seen = mt.term.forward ? state.section : state.page;
    if (seen.has(mt.term.id)) continue;
    seen.add(mt.term.id);
    parts.push(text.slice(last, mt.index), h(GlossaryTerm, { term: mt.term, text: mt.text }));
    last = mt.end;
  }
  if (!parts.length) return text;
  parts.push(text.slice(last));
  return parts;
}

/** Hide reviewed asides and add glossary terms below one root-level block. */
function walk(node, ctx, state, inText) {
  if (node == null || typeof node === 'boolean' || typeof node === 'number') return node;
  if (typeof node === 'string') return inText && ctx.glossary.length ? markString(node, ctx, state) : node;
  if (Array.isArray(node)) {
    let changed = false;
    const out = node.map((c) => {
      const r = walk(c, ctx, state, inText);
      if (r !== c) changed = true;
      return r;
    });
    return changed ? out : node;
  }
  if (!isVNode(node) || OPAQUE.has(node.type)) return node;
  if (node.type === ELEMENTS.text && ctx.mode === 'clean' && ctx.asides.has(leadString(node))) return null;
  if (node.type === ELEMENTS['table-row'] && ctx.mode === 'clean' && ctx.rows.has(JSON.stringify(rowCells(node).map(deepText)))) {
    return h(HiddenRow, { row: node });
  }
  const mark = NO_MARK.has(node.type) ? false : inText || node.type === ELEMENTS.text;
  const children = node.props.children;
  if (children == null) return node;
  const next = walk(children, ctx, state, mark);
  return next === children ? node : cloneElement(node, { children: next });
}

/* ------------------------------------------------------------- transform */

function findTop(tops, from, text) {
  for (let j = from; j < Math.min(tops.length, from + 8); j += 1) if (tops[j].text === text || tops[j].original === text) return j;
  return -1;
}

function transform(tree, ctx) {
  const items = [];
  flatten(tree, 'r', items);
  const clean = ctx.mode === 'clean';
  const state = { section: new Set(), page: new Set() };
  const out = [];
  let ti = 0;
  let hidden = null;
  let images = null;
  let scenes = null;

  const emit = (vnode) => (hidden ? hidden.items : out).push(vnode);
  const flushImages = () => {
    if (images) emit(h(ImageGroup, { key: `ig-${images.key}`, rids: images.rids }, images.nodes));
    images = null;
  };
  const flushScenes = () => {
    if (scenes) scenes.forEach((item) => emit(h(InlineScene, { key: `sc-${item.scene.id}`, item })));
    scenes = null;
  };
  const closeHidden = () => {
    if (!hidden) return;
    const { stub, items: content } = hidden;
    hidden = null;
    out.push(h(HiddenSection, { key: `hs-${stub.id}`, stub }, content));
  };

  for (const { key, node } of items) {
    if (!isVNode(node)) {
      if (node != null && typeof node !== 'boolean') emit(node);
      continue;
    }
    const titleText = node.type === ELEMENTS.title ? onlyString(node) : null;
    const j = titleText != null ? findTop(ctx.tops, ti, titleText) : -1;
    if (j >= 0) {
      const t = ctx.tops[j];
      ti = j + 1;
      flushImages();
      flushScenes();
      if (hidden && !(t.hidden && t.nlevel > hidden.nlevel)) closeHidden();
      if (t.nlevel <= 1) state.section = new Set();
      if (t.kind === 'doc') {
        // the answer's own title repeats the topic name shown above the guide
        if (!clean) emit(h(SectionHeading, { key: `t-${t.id}`, t }));
        continue;
      }
      const stub = ctx.stubs.get(t.id);
      if (stub) hidden = { stub, nlevel: t.nlevel, items: [] };
      emit(h(SectionHeading, { key: `t-${t.id}`, t }));
      if (!t.hidden) {
        if (ctx.crossLinks[t.id]) emit(h(CrossLinkNote, { key: `xl-${t.id}`, links: ctx.crossLinks[t.id] }));
        scenes = ctx.scenesBySection.get(t.id) || null;
      }
      continue;
    }
    if (isFollowups(node)) {
      flushImages();
      if (!clean) emit(keyed(node, key));
      continue;
    }
    const rids = collectImages(node, []);
    const loose = rids.some((r) => !ctx.keep.has(r));
    if (loose && !hasText(node)) {
      // nothing but web images: runs of these collapse into one line
      images ||= { key, rids: [], nodes: [] };
      images.rids.push(...rids);
      images.nodes.push(keyed(node, key));
      continue;
    }
    flushImages();
    const next = walk(node, ctx, state, false);
    if (next == null) continue;
    emit(loose ? h(ImageScope, { key: `is-${key}`, rids }, keyed(next, key)) : keyed(next, key));
    flushScenes();
  }
  flushImages();
  flushScenes();
  closeHidden();
  return out;
}

/** Wraps the program's root component; see the comment at the top of this file. */
export function EditorialRoot({ render, props }) {
  const ctx = useContext(EditorialContext);
  const tree = render(props);
  if (!ctx) return tree;
  try {
    return h(Fragment, null, transform(tree, ctx));
  } catch (error) {
    console.error('Clean reading view failed; showing the answer as shared', error);
    return tree;
  }
}

/* ------------------------------------------------------------ components */

function SectionHeading({ t }) {
  const ctx = useContext(EditorialContext);
  const size = TITLE_SIZE[t.kind] || 'lg';
  return h(
    TITLE_TAG[size],
    { id: `s-${t.id}`, class: cx('g-title', `g-title--${size}`, 'g-title--section', `g-title--${t.kind}`), 'data-section': t.kind },
    ctx.mode === 'original' && t.original ? t.original : t.text,
  );
}

function HiddenSection({ stub, children }) {
  const ctx = useContext(EditorialContext);
  const [open, setOpen] = useState(false);
  if (ctx.mode === 'original') return children;
  if (!editorMode()) return null; // learners see nothing where a personal note was
  const label = `${stub.number ? `${stub.number} · ` : ''}Personal note (hidden)`;
  if (!open) {
    return h(
      'div',
      { class: 'ed-stub', id: `s-${stub.id}` },
      h(Icon, { name: 'eye-off', size: 15 }),
      h('span', null, label),
      h('button', { type: 'button', class: 'ed-link-btn', 'aria-expanded': 'false', onClick: () => setOpen(true) }, 'show'),
    );
  }
  return h(
    Fragment,
    null,
    h(
      'div',
      { class: 'ed-stub is-open' },
      h(Icon, { name: 'eye', size: 15 }),
      h('span', null, 'Personal note: about the setup of the person who asked the original questions'),
      h('button', { type: 'button', class: 'ed-link-btn', 'aria-expanded': 'true', onClick: () => setOpen(false) }, 'hide'),
    ),
    children,
  );
}

/** A reviewed table row: the first cell (its number) stays, the rest waits behind “show”. */
function HiddenRow({ row }) {
  const [open, setOpen] = useState(false);
  if (!editorMode()) return null;
  const cells = rowCells(row);
  const toggle = (label, expanded) =>
    h('button', { type: 'button', class: 'ed-link-btn', 'aria-expanded': expanded ? 'true' : 'false', onClick: () => setOpen(!expanded) }, label);
  if (open) {
    const last = cells[cells.length - 1];
    const note = h('span', { class: 'ed-row-stub__inner' }, h(Icon, { name: 'eye', size: 14 }), h('span', null, 'Personal note'), toggle('hide', true));
    return h('tr', { class: 'ed-row-stub is-open' }, cells.slice(0, -1), cloneElement(last, { children: [last.props.children, note] }));
  }
  return h(
    'tr',
    { class: 'ed-row-stub' },
    cells[0],
    h('td', { colSpan: cells.length - 1 }, h('span', { class: 'ed-row-stub__inner' }, h(Icon, { name: 'eye-off', size: 14 }), h('span', null, 'Personal note (hidden)'), toggle('show', false))),
  );
}

function imagesOf(components, rids) {
  return rids.flatMap((rid) => components?.[rid]?.state?.images || []);
}

function ImageLine({ images, rids, open, onToggle }) {
  const sources = [...new Set(images.map((img) => hostOf(img.url)).filter(Boolean))];
  const n = images.length;
  return h(
    'div',
    // data-rids: which images the line controls (scripts/check_site.py checks hidden ones stay out)
    { class: 'ed-images', 'data-rids': rids.join(' ') },
    h(Icon, { name: 'image', size: 15 }),
    open
      ? h('span', null, `${n === 1 ? 'Image' : 'Images'} from the web · ${sources.join(', ')}`)
      : h('span', null, `${n} ${n === 1 ? 'image' : 'images'} from the web`),
    h('button', { type: 'button', class: 'ed-link-btn', 'aria-expanded': open ? 'true' : 'false', onClick: onToggle }, open ? 'hide' : 'show'),
  );
}

/** A block mixing text and web images: the text stays, the images wait for "show". */
function ImageScope({ rids, children }) {
  const ctx = useContext(EditorialContext);
  const { components } = useContext(GenUIContext);
  const [open, setOpen] = useState(false);
  const clean = ctx.mode === 'clean';
  const looseIds = rids.filter((r) => !ctx.keep.has(r) && !ctx.dropImages.has(r));
  const loose = imagesOf(components, looseIds);
  return h(
    Fragment,
    null,
    h(ImageScopeContext.Provider, { value: { hidden: clean && !open, keep: ctx.keep, drop: ctx.dropImages } }, children),
    clean && loose.length > 0 && h(ImageLine, { images: loose, rids: looseIds, open, onToggle: () => setOpen(!open) }),
  );
}

/** Consecutive blocks that hold only web images, collapsed into one line. */
function ImageGroup({ rids, children }) {
  const ctx = useContext(EditorialContext);
  const { components } = useContext(GenUIContext);
  const [open, setOpen] = useState(false);
  if (ctx.mode === 'original') return children;
  const looseIds = rids.filter((r) => !ctx.keep.has(r) && !ctx.dropImages.has(r));
  const loose = imagesOf(components, looseIds);
  const kept = rids.some((r) => ctx.keep.has(r));
  const scoped = (hidden) => h(ImageScopeContext.Provider, { value: { hidden, keep: ctx.keep, drop: ctx.dropImages } }, children);
  // an image search that returned nothing has nothing to show
  if (!loose.length) return kept ? scoped(true) : null;
  return h(
    Fragment,
    null,
    h(ImageLine, { images: loose, rids: looseIds, open, onToggle: () => setOpen(!open) }),
    open || kept ? scoped(!open) : null,
  );
}

function CrossLinkNote({ links }) {
  const ctx = useContext(EditorialContext);
  return h(
    'div',
    { class: 'ed-xlink', role: 'note' },
    h(Icon, { name: 'link', size: 16 }),
    h(
      'div',
      null,
      links.map((l) => {
        const t = ctx.bySlug[l.slug];
        const lead = l.kind === 'home' ? `covered in depth ${t.order > ctx.order ? 'later' : 'earlier'} in` : 'also covered in';
        return h(
          'p',
          { key: `${l.slug}-${l.section}` },
          h('strong', null, l.label),
          ` is ${lead} `,
          h('a', { href: topicHref(l.slug, 'guide', l.section) }, `Topic ${t.order} · ${t.title}: ${l.heading}`),
          l.note ? ` (${l.note}).` : '.',
        );
      }),
    ),
  );
}

function InlineScene({ item }) {
  const ctx = useContext(EditorialContext);
  const [open, setOpen] = useState(false);
  const { scene } = item;
  if (!open) {
    return h(
      'button',
      { type: 'button', class: 'ed-scene', 'aria-expanded': 'false', onClick: () => setOpen(true) },
      h('span', { class: 'ed-scene__icon' }, h(Icon, { name: 'play', size: 15 })),
      h('span', { class: 'ed-scene__text' }, h('span', { class: 'ed-scene__kicker' }, 'See it'), h('strong', null, scene.title), scene.summary && h('span', { class: 'ed-scene__sum' }, scene.summary)),
      h('span', { class: 'ed-scene__cta' }, 'Open interactive ', h(Icon, { name: 'arrow-down', size: 14 })),
    );
  }
  return h(
    'div',
    { class: 'ed-scene-open' },
    h(
      'div',
      { class: 'ed-scene-open__bar' },
      h('span', null, h(Icon, { name: 'sparkles', size: 14 }), ' Visual explainer'),
      h('button', { type: 'button', class: 'ed-link-btn', 'aria-expanded': 'true', onClick: () => setOpen(false) }, 'close'),
    ),
    ctx.renderScene(scene, item.index, item.level),
  );
}

function GlossaryTerm({ term, text }) {
  const ctx = useContext(EditorialContext);
  const [open, setOpen] = useState(false);
  const id = useId();
  const timer = useRef(0);
  const wrap = useRef(null);
  const button = useRef(null);
  const card = useRef(null);
  const show = () => {
    clearTimeout(timer.current);
    setOpen(true);
  };
  const hide = (delay = 150) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), delay);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!open) return undefined;
    // Fixed to the viewport so scrolling tables and clipped boxes can't cut the card off.
    const place = () => {
      const el = card.current;
      const anchor = button.current;
      if (!el || !anchor) return;
      const r = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const left = Math.max(12, Math.min(r.left, vw - 12 - el.offsetWidth));
      let top = r.bottom + 6;
      if (top + el.offsetHeight > vh - 12 && r.top - 6 - el.offsetHeight > 12) top = r.top - 6 - el.offsetHeight;
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    const away = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', away);
    return () => {
      window.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', away);
    };
  }, [open]);
  const home = term.example ? null : ctx.bySlug[term.slug];
  return h(
    'span',
    {
      class: 'gl',
      ref: wrap,
      onMouseEnter: show,
      onMouseLeave: () => hide(),
      onFocusOut: (e) => !e.currentTarget.contains(e.relatedTarget) && hide(0),
      onKeyDown: (e) => e.key === 'Escape' && setOpen(false),
    },
    h('button', { type: 'button', class: cx('gl__term', term.example && 'gl__term--example'), ref: button, 'aria-expanded': open ? 'true' : 'false', 'aria-controls': open ? id : undefined, onClick: () => setOpen(!open), onFocus: show }, text),
    open &&
      h(
        'span',
        { class: cx('gl__card', term.example && 'gl__card--example'), id, ref: card, role: 'note' },
        h('span', { class: 'gl__head' }, h('strong', null, term.term), h('span', { class: 'gl__tag' }, term.example ? 'Example term' : term.forward ? `Topic ${home.order} · ahead` : `Topic ${home.order}`)),
        // example terms are written by this site, not quoted from a guide
        h('span', { class: 'gl__def' }, term.example ? term.definition : definitionNodes(term)),
        term.example
          ? h('a', { class: 'gl__link', href: href('glossary', term.id) }, 'Terms from the examples →')
          : h('a', { class: 'gl__link', href: topicHref(term.slug, 'guide', term.section) }, `Taught in ${home.title} →`),
      ),
  );
}

/**
 * Build the editorial context for one guide.
 * scenes: the topic's visual explainers (optional); renderScene(scene, index) renders one inline.
 */
export function createEditorial({ app, meta, topic, mode, scenes, renderScene, glossary }) {
  const tops = meta.outline.filter((o) => o.top);
  const scenesBySection = new Map();
  const SCENE_LEVEL = { part: 3, section: 3, sub: 4, subsub: 5 };
  (scenes || []).forEach((scene, index) => {
    const target = sceneSection(meta, scene);
    if (!target) return;
    if (!scenesBySection.has(target.id)) scenesBySection.set(target.id, []);
    // the explainer's heading sits one level below the section it belongs to
    scenesBySection.get(target.id).push({ scene, index, level: SCENE_LEVEL[target.kind] || 3 });
  });
  return {
    mode,
    slug: meta.slug,
    order: meta.order,
    bySlug: app.bySlug,
    tops,
    stubs: new Map((topic.editorial?.hiddenSections || []).map((s) => [s.id, s])),
    asides: new Set(topic.editorial?.asides || []),
    rows: new Set((topic.editorial?.hiddenRows || []).map((cells) => JSON.stringify(cells))),
    keep: new Set(topic.editorial?.imageKeep || []),
    adapted: topic.editorial?.adapted || null,
    // web images of the old examples: left out where the adapted examples are shown
    dropImages: new Set(mode === 'clean' ? topic.editorial?.adapted?.images || [] : []),
    crossLinks: topic.crossLinks || {},
    scenesBySection,
    renderScene,
    glossary: glossary || [],
  };
}

/** The top-level section a visual explainer belongs to (first of its guide links that resolves). */
export function sceneSection(meta, scene) {
  const outline = meta.outline;
  for (const q of scene.guide || []) {
    const lower = String(q).toLowerCase();
    let i = outline.findIndex((o) => o.id === q);
    if (i < 0) i = outline.findIndex((o) => o.top && o.text.toLowerCase().startsWith(lower));
    if (i < 0) i = outline.findIndex((o) => o.top && o.text.toLowerCase().includes(lower));
    if (i < 0) i = outline.findIndex((o) => o.text.toLowerCase().includes(lower));
    while (i >= 0 && !outline[i].top) i -= 1;
    const top = outline[i];
    if (top && top.kind !== 'doc' && !top.hidden) return top;
  }
  return null;
}
