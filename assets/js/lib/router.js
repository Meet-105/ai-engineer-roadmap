import { useEffect, useState } from './preact.js';

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  return { parts, query: new URLSearchParams(query), key: raw };
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash());
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export const href = (...parts) => `#/${parts.filter((p) => p != null && p !== '').map(encodeURIComponent).join('/')}`;

export function navigate(...parts) {
  const target = href(...parts);
  if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = target;
}

export const topicHref = (slug, tab, section) =>
  section ? href('topic', slug, tab || 'guide', section) : tab && tab !== 'guide' ? href('topic', slug, tab) : href('topic', slug);
