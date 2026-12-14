const CONTENT_BASE = new URL('../../../content/', import.meta.url);
const cache = new Map();

function getJSON(path) {
  if (!cache.has(path)) {
    const request = fetch(new URL(path, CONTENT_BASE)).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} while loading ${path}`);
      return res.json();
    });
    request.catch(() => cache.delete(path));
    cache.set(path, request);
  }
  return cache.get(path);
}

export const loadManifest = () => getJSON('index.json');
export const loadTopic = (slug) => getJSON(`topics/${encodeURIComponent(slug)}.json`);
export const loadSearchIndex = () => getJSON('search.json');
export const loadGlossary = () => getJSON('glossary.json');

/** Precompute lookups used across pages. */
export function deriveManifest(manifest) {
  const bySlug = Object.fromEntries(manifest.topics.map((t) => [t.slug, t]));
  const phaseById = Object.fromEntries(manifest.phases.map((p, i) => [p.id, { ...p, index: i }]));
  const incoming = {};
  const outgoing = {};
  for (const rel of manifest.relations) {
    (outgoing[rel.from] ||= []).push(rel);
    (incoming[rel.to] ||= []).push(rel);
  }
  const conceptsByTopic = {};
  for (const concept of manifest.concepts) {
    for (const hit of concept.topics) {
      (conceptsByTopic[hit.slug] ||= []).push({ concept, hit });
    }
  }
  for (const list of Object.values(conceptsByTopic)) list.sort((a, b) => b.hit.count - a.hit.count);
  const totals = manifest.topics.reduce(
    (acc, t) => {
      acc.words += t.stats.words;
      acc.codeBlocks += t.stats.codeBlocks;
      acc.sections += t.stats.sections;
      acc.interactive += t.stats.interactive;
      return acc;
    },
    { words: 0, codeBlocks: 0, sections: 0, interactive: 0 },
  );
  return { ...manifest, bySlug, phaseById, incoming, outgoing, conceptsByTopic, totals };
}

/** Find the guide section whose heading best matches a query (id or heading text). */
export function resolveSection(topic, query) {
  if (!topic || !query) return null;
  const q = String(query).toLowerCase();
  const outline = topic.outline;
  return (
    outline.find((o) => o.id === query) ||
    outline.find((o) => o.top && o.text.toLowerCase().startsWith(q)) ||
    outline.find((o) => o.top && o.text.toLowerCase().includes(q)) ||
    outline.find((o) => o.text.toLowerCase().includes(q)) ||
    null
  );
}
