import { html, render, useEffect, useRef, useState } from './lib/preact.js';
import { deriveManifest, loadManifest } from './lib/data.js';
import { useRoute } from './lib/router.js';
import { AppContext } from './lib/app-context.js';
import { OverlayHost } from './lib/overlay.js';
import { Header } from './components/header.js';
import { Footer } from './components/footer.js';
import { SearchModal } from './components/search.js';
import { HomePage } from './pages/home.js';
import { TopicPage } from './pages/topic.js';
import { MapPage } from './pages/map.js';
import { NotFound } from './pages/not-found.js';

/** Loads a page module on first use (keeps the initial download small). */
function LazyPage({ load, name, props }) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    let alive = true;
    load()
      .then((mod) => alive && setState({ status: 'ready', Page: mod[name] }))
      .catch((error) => {
        console.error(error);
        if (alive) setState({ status: 'error' });
      });
    return () => {
      alive = false;
    };
  }, [name]);
  if (state.status === 'loading') return html`<div class="page"><div class="state-msg"><div class="spinner"></div>Loading…</div></div>`;
  if (state.status === 'error') return html`<div class="page"><div class="state-msg">Could not load this page.</div></div>`;
  return html`<${state.Page} ...${props} />`;
}

const loadPrimer = () => import('./pages/primer.js');
const loadCapstone = () => import('./pages/capstone.js');
const loadGlossaryPage = () => import('./pages/glossary.js');

function App({ data }) {
  const route = useRoute();
  const [page, a, b, c] = route.parts;
  const pageKey = page === 'topic' ? `topic/${a}/${b || 'guide'}` : `${page || 'home'}/${a || ''}`;
  const lastKey = useRef(null);

  useEffect(() => {
    // New page or tab: start at the top (topic deep links scroll themselves).
    if (lastKey.current !== null && lastKey.current !== pageKey && !(page === 'topic' && c)) window.scrollTo(0, 0);
    lastKey.current = pageKey;
  }, [pageKey]);

  let view;
  if (!page) view = html`<${HomePage} />`;
  else if (page === 'topic' && data.bySlug[a]) view = html`<${TopicPage} key=${a} slug=${a} tab=${b || 'guide'} section=${c} />`;
  else if (page === 'map') view = html`<${MapPage} view=${a || 'dependencies'} focus=${b} />`;
  else if (page === 'start') view = html`<${LazyPage} key="start" load=${loadPrimer} name="PrimerPage" props=${{ section: a }} />`;
  else if (page === 'capstone') view = html`<${LazyPage} key="capstone" load=${loadCapstone} name="CapstonePage" props=${{ section: a }} />`;
  else if (page === 'glossary') view = html`<${LazyPage} key="glossary" load=${loadGlossaryPage} name="GlossaryPage" props=${{ term: a }} />`;
  else view = html`<${NotFound} />`;

  return html`<${AppContext.Provider} value=${data}>
    <${Header} route=${route} />
    <main id="main" class="main" tabindex="-1">${view}</main>
    <${Footer} />
    <${SearchModal} />
    <${OverlayHost} />
  </${AppContext.Provider}>`;
}

// In-page anchors would collide with hash routing, so the skip link focuses <main> directly.
document.addEventListener('click', (e) => {
  const link = e.target.closest?.('a.skip-link');
  if (!link) return;
  e.preventDefault();
  document.getElementById('main')?.focus();
});

const root = document.getElementById('app');
loadManifest()
  .then((manifest) => {
    root.textContent = '';
    render(html`<${App} data=${deriveManifest(manifest)} />`, root);
  })
  .catch((error) => {
    console.error(error);
    root.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'boot-error';
    box.textContent = `Could not load the roadmap content (${error.message}). If you opened index.html directly from disk, serve the folder over HTTP instead.`;
    root.appendChild(box);
  });
