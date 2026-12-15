import { h, Fragment, Component, useEffect, useMemo, useRef, useState } from '../lib/preact.js';
import { slugify } from '../lib/util.js';
import { ELEMENTS, unknownElement } from './elements.js';
import { Link, Cite, Entity, AsyncImage, AsyncImageGroup, MemoryCite } from './components.js';
import { EditorialContext, GenUIContext } from './context.js';
import { EditorialRoot } from './editorial.js';

/*
 * Runs the GenUI program ChatGPT stored with each shared answer (model_dil_v2).
 * The program is a compiled render function: it calls DIL.render() with a component
 * that builds the answer from text constants via __dil.jsx(). We supply the runtime
 * (DIL/__dil/GenUI) and component implementations. In the clean view of a guide with
 * adapted examples (scripts/editorial.json "adapted"), the reviewed replacements are
 * swapped in for whole text constants, code blocks and string literals; "Show original"
 * renders the program's own text.
 *
 * Programs are validated at build time (scripts/build_content.py). As defence in depth
 * they run in strict mode with browser globals shadowed by undefined parameters.
 */
const SHADOWED = [
  'window', 'document', 'globalThis', 'self', 'top', 'parent', 'frames', 'opener', 'fetch', 'XMLHttpRequest',
  'WebSocket', 'EventSource', 'Worker', 'SharedWorker', 'Function', 'importScripts', 'localStorage',
  'sessionStorage', 'indexedDB', 'caches', 'navigator', 'location', 'history', 'setTimeout', 'setInterval',
  'requestAnimationFrame', 'postMessage', 'Reflect', 'Proxy', 'WebAssembly', 'alert', 'confirm', 'prompt', 'open',
];
const COMPONENTS = { Link, AsyncImage, AsyncImageGroup, Entity, Cite, MemoryCite };

function jsx(type, props, ...children) {
  const resolved = typeof type === 'string' ? ELEMENTS[type] || unknownElement(type) : type;
  return h(resolved, props, ...children);
}

function evaluateProgram(code, constantsRef, appData, followupRef) {
  let root = null;
  const DIL = {
    render: (vnode) => {
      root = vnode;
    },
    // read on every render of the root, so switching views swaps the text in place
    useConstants: () => constantsRef.current,
    useAppData: (selector) => selector(appData),
    useState: (initial) => useState(initial),
  };
  const GenUI = { issueNewTurn: (prompt) => followupRef.current?.(prompt) };
  // eslint-disable-next-line no-new-func
  const run = new Function('DIL', '__dil', 'GenUI', ...Object.keys(COMPONENTS), ...SHADOWED, `"use strict";\n${code}`);
  run(DIL, { jsx, Fragment }, GenUI, ...Object.values(COMPONENTS));
  return root;
}

function tryEvaluate(code, constantsRef, appData, followupRef) {
  try {
    return { root: evaluateProgram(code, constantsRef, appData, followupRef) };
  } catch (error) {
    console.error('GenUI program failed', error);
    return { error };
  }
}

/**
 * Give every rendered heading the id the build gave it (content/index.json outline, matched in
 * order by text, as adapted or as shared) so deep links survive hidden sections and both views,
 * and keep the document outline valid for assistive tech: skipped heading levels are reported via
 * aria-level (visual size untouched).
 */
function assignHeadingIds(container, outline) {
  const entries = outline || [];
  const used = new Set();
  const seen = new Map();
  let cursor = 0;
  let previous = 1;
  const same = (o, text) => o.text === text || o.original === text;
  container.querySelectorAll('.g-title').forEach((el) => {
    const text = el.textContent;
    let j = entries.findIndex((o, i) => i >= cursor && same(o, text) && !used.has(i));
    if (j < 0) j = entries.findIndex((o, i) => same(o, text) && !used.has(i));
    if (j >= 0) {
      used.add(j);
      cursor = j + 1;
      el.id = `s-${entries[j].id}`;
    } else {
      const base = slugify(text);
      let n = seen.get(base) || 0;
      let id;
      do {
        n += 1;
        id = `s-${base}-x${n}`;
      } while (document.getElementById(id) && document.getElementById(id) !== el);
      seen.set(base, n);
      el.id = id;
    }
    if (el.parentElement === container) el.classList.add('g-title--section');
    const natural = Number(el.tagName.slice(1));
    const level = Math.min(natural, previous + 1);
    if (level !== natural) el.setAttribute('aria-level', String(level));
    else el.removeAttribute('aria-level');
    previous = level;
  });
}

class Boundary extends Component {
  constructor() {
    super();
    this.state = { error: null };
  }
  componentDidCatch(error) {
    console.error('GenUI render failed', error);
    this.setState({ error });
  }
  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}

function FallbackAnswer({ markdown }) {
  return h(
    'div',
    { class: 'g-fallback' },
    h('p', { class: 'g-fallback__note' }, 'Interactive rendering is unavailable here, so the plain-text version shared by ChatGPT is shown instead.'),
    h('pre', { class: 'g-fallback__text' }, markdown || ''),
  );
}

export function GenUIAnswer({ answer, editorial, outline, onFollowup, onReady }) {
  const followupRef = useRef(onFollowup);
  followupRef.current = onFollowup;
  const containerRef = useRef(null);
  const constantsRef = useRef(answer.program.constants);

  // The clean view of an adapted guide shows the reviewed replacements; "Show original" the shared text.
  const adapted = editorial?.adapted || null;
  const clean = !!adapted && editorial.mode === 'clean';
  const views = useMemo(() => {
    const shared = { constants: answer.program.constants, widgets: answer.widgets || {} };
    if (!adapted) return { shared, adapted: shared, code: null };
    const widgets = { ...shared.widgets };
    Object.entries(adapted.widgets || {}).forEach(([id, content]) => {
      widgets[id] = { ...widgets[id], content };
    });
    const code = (adapted.literals || []).reduce((src, [from, to]) => src.split(from).join(to), answer.program.code);
    return { shared, adapted: { constants: { ...shared.constants, ...adapted.constants }, widgets }, code: code !== answer.program.code ? code : null };
  }, [answer, adapted]);
  const view = clean ? views.adapted : views.shared;
  constantsRef.current = view.constants;

  const evaluatedShared = useMemo(() => tryEvaluate(answer.program.code, constantsRef, answer.appData, followupRef), [answer]);
  // Only string literals differ (checked by the build), so hooks keep their order and state across views.
  const evaluatedAdapted = useMemo(
    () => (views.code ? tryEvaluate(views.code, constantsRef, answer.appData, followupRef) : null),
    [answer, views],
  );
  const evaluated = clean && evaluatedAdapted ? evaluatedAdapted : evaluatedShared;

  const context = useMemo(() => ({ components: answer.components || {}, widgets: view.widgets }), [answer, view]);

  // Every commit: the clean view and its toggles add and remove headings.
  useEffect(() => {
    if (containerRef.current) assignHeadingIds(containerRef.current, outline);
  });
  useEffect(() => {
    if (containerRef.current) onReady?.(containerRef.current);
  }, [evaluated]);

  const fallback = h(FallbackAnswer, { markdown: answer.fallbackMarkdown });
  const root = evaluated.root;
  if (evaluated.error || !root) return fallback;
  const body =
    editorial && typeof root.type === 'function'
      ? h(EditorialContext.Provider, { value: editorial }, h(EditorialRoot, { render: root.type, props: root.props }))
      : root;
  return h(
    GenUIContext.Provider,
    { value: context },
    h(Boundary, { fallback }, h('div', { class: 'g-root', ref: containerRef }, body)),
  );
}
