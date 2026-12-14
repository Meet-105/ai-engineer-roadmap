import { h } from './preact.js';

/**
 * Children for a quoted glossary definition: the verbatim sentences in curly quotes, with a list
 * the guide introduces ("Hybrid Search combines: …") shown as a list. block: a real <ul> for
 * block containers; otherwise list-styled spans, so it can sit inside running text.
 */
export function definitionNodes(term, block = false) {
  const parts = term.parts || [term.definition];
  const out = ['“'];
  parts.forEach((part, i) => {
    if (Array.isArray(part)) {
      out.push(
        block
          ? h('ul', { key: `l${i}`, class: 'def-list' }, part.map((item, j) => h('li', { key: j }, item)))
          : h('span', { key: `l${i}`, class: 'def-list', role: 'list' }, part.map((item, j) => h('span', { key: j, role: 'listitem' }, item))),
      );
    } else {
      out.push(`${i > 0 && !Array.isArray(parts[i - 1]) ? ' ' : ''}${part}`);
    }
  });
  out.push(`${term.truncated ? ' …' : ''}”`);
  return out;
}
