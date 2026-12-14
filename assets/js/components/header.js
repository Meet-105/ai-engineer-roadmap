import { html, useEffect, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx } from '../lib/util.js';
import { openSearch } from '../lib/app-context.js';

const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;

export function Header({ route }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark');
  const [page, sub] = route.parts;

  useEffect(() => setMenuOpen(false), [route.key]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      } else if (e.key === '/' && !isTyping(e)) {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0a0d14' : '#f6f7fb');
    try {
      localStorage.setItem('theme', next);
    } catch {
      /* storage unavailable */
    }
    setTheme(next);
  };

  const current = (cond) => (cond ? 'page' : undefined);

  return html`<header class="site-header">
    <div class="site-header__inner">
      <a class="brand" href="#/">
        <span class="brand__mark" aria-hidden="true">AI</span>
        <span class="brand__text">AI Engineer Roadmap<small>2.0 · 19 study guides</small></span>
      </a>
      <nav class=${cx('nav', menuOpen && 'is-open')} id="primary-nav" aria-label="Primary">
        <a href="#/" aria-current=${current(!page)}><${Icon} name="route" size=${16} /> Roadmap</a>
        <a href="#/map" aria-current=${current(page === 'map' && sub !== 'concepts')}><${Icon} name="network" size=${16} /> Topic graph</a>
        <a href="#/map/concepts" aria-current=${current(page === 'map' && sub === 'concepts')}><${Icon} name="waypoints" size=${16} /> Concept map</a>
        <a href="#/glossary" aria-current=${current(page === 'glossary')}><${Icon} name="book-open" size=${16} /> Glossary</a>
        <a href="#/capstone" aria-current=${current(page === 'capstone')}><${Icon} name="flag" size=${16} /> Capstone</a>
      </nav>
      <div class="header-actions">
        <button class="search-trigger" type="button" onClick=${openSearch} aria-keyshortcuts="Meta+K">
          <${Icon} name="search" size=${16} /><span>Search guides</span><kbd aria-hidden="true">⌘K</kbd>
        </button>
        <button class="icon-btn" type="button" onClick=${toggleTheme} aria-label=${theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          <${Icon} name=${theme === 'dark' ? 'sun' : 'moon'} size=${17} />
        </button>
        <button class="icon-btn menu-btn" type="button" aria-expanded=${menuOpen} aria-controls="primary-nav" aria-label="Menu" onClick=${() => setMenuOpen(!menuOpen)}>
          <${Icon} name=${menuOpen ? 'x' : 'menu'} size=${18} />
        </button>
      </div>
    </div>
  </header>`;
}
