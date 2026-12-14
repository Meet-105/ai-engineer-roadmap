import { h, useEffect, useMemo, useState } from '../lib/preact.js';
import { cx, loadScript, loadStyle } from '../lib/util.js';

const KATEX_JS = new URL('../../vendor/katex/katex.min.js', import.meta.url).href;
const KATEX_CSS = new URL('../../vendor/katex/katex.min.css', import.meta.url).href;
let katexPromise = null;

export function ensureKatex() {
  if (!katexPromise) {
    loadStyle(KATEX_CSS);
    katexPromise = loadScript(KATEX_JS).then(() => window.katex);
    katexPromise.catch(() => {
      katexPromise = null;
    });
  }
  return katexPromise;
}

export function MathView({ value, block }) {
  const [katex, setKatex] = useState(() => window.katex || null);
  useEffect(() => {
    if (katex) return undefined;
    let alive = true;
    ensureKatex()
      .then((k) => alive && setKatex(() => k))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [katex]);

  const tex = String(value ?? '');
  const markup = useMemo(() => {
    if (!katex) return null;
    try {
      return katex.renderToString(tex, { displayMode: !!block, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore' });
    } catch {
      return null;
    }
  }, [katex, tex, block]);

  const tag = block ? 'div' : 'span';
  const className = cx('g-math', block && 'g-math--block');
  if (!markup) return h(tag, { class: cx(className, 'g-math--raw') }, tex);
  return h(tag, { class: className, dangerouslySetInnerHTML: { __html: markup } });
}
