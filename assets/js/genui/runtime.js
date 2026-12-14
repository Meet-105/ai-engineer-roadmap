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
 * (DIL/__dil/GenUI) and component implementations; the text itself is never altered.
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

function evaluateProgram(program, appData, followupRef) {
  let root = null;
  const DIL = {
    render: (vnode) => {
      root = vnode;
    },
    useConstants: () => program.constants,
    useAppData: (selector) => selector(appData),
    useState: (initial) => useState(initial),
  };
  const GenUI = { issueNewTurn: (prompt) => followupRef.current?.(prompt) };
  // eslint-disable-next-line no-new-func
  const run = new Function('DIL', '__dil', 'GenUI', ...Object.keys(COMPONENTS), ...SHADOWED, `"use strict";\n${program.code}`);
  run(DIL, { jsx, Fragment }, GenUI, ...Object.values(COMPONENTS));
  return root;
}

/**
 * Give every rendered heading the id the build gave it (content/index.json outline, matched in
 * order by text) so deep links survive hidden sections, and keep the document outline valid
 * for assistive tech: skipped heading levels are reported via aria-level (visual size untouched).
 */
function assignHeadingIds(container, outline) {
  const entries = outline || [];
  const used = new Set();
  const seen = new Map();
  let cursor = 0;
  let previous = 1;
  container.querySelectorAll('.g-title').forEach((el) => {
    const text = el.textContent;
    let j = entries.findIndex((o, i) => i >= cursor && o.text === text && !used.has(i));
    if (j < 0) j = entries.findIndex((o, i) => o.text === text && !used.has(i));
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

  const evaluated = useMemo(() => {
    try {
      return { root: evaluateProgram(answer.program, answer.appData, followupRef) };
    } catch (error) {
      console.error('GenUI program failed', error);
      return { error };
    }
  }, [answer]);

  const context = useMemo(() => ({ components: answer.components || {}, widgets: answer.widgets || {} }), [answer]);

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
