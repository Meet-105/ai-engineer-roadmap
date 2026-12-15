import { html, useEffect, useRef, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { copyText } from '../lib/util.js';
import { toast } from '../lib/overlay.js';

let hljsPromise = null;
function ensureHighlighter() {
  if (!hljsPromise) {
    hljsPromise = Promise.all([
      import('../../vendor/highlight/highlight.min.js'),
      import('../../vendor/highlight/languages/dockerfile.min.js'),
      import('../../vendor/highlight/languages/http.min.js'),
    ]).then(([core, dockerfile, http]) => {
      const hljs = core.default;
      hljs.registerLanguage('dockerfile', dockerfile.default);
      hljs.registerLanguage('http', http.default);
      return hljs;
    });
  }
  return hljsPromise;
}

const LABELS = { text: 'text', python: 'Python', bash: 'Bash', json: 'JSON', sql: 'SQL', yaml: 'YAML', http: 'HTTP', dockerfile: 'Dockerfile' };

export function CodeBlock({ language, content }) {
  // highlighted markup, remembered with the content it belongs to: the reading views swap content
  const [highlighted, setHighlighted] = useState(null);
  const markup = highlighted && highlighted.content === content ? highlighted.html : null;
  const preRef = useRef(null);
  const lang = (language || 'text').toLowerCase();

  useEffect(() => {
    const pre = preRef.current;
    if (pre && pre.scrollWidth > pre.clientWidth + 1) pre.tabIndex = 0;
  }, [markup]);

  useEffect(() => {
    if (lang === 'text' || lang === 'plaintext') return undefined;
    let alive = true;
    ensureHighlighter()
      .then((hljs) => {
        if (!alive || !hljs.getLanguage(lang)) return;
        setHighlighted({ content, html: hljs.highlight(content, { language: lang, ignoreIllegals: true }).value });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang, content]);

  const onCopy = async () => {
    if (await copyText(content)) toast('Code copied');
  };

  return html`<div class="g-codeblock">
    <div class="g-codeblock__bar">
      <span class="g-codeblock__lang">${LABELS[lang] || lang}</span>
      <button class="g-codeblock__copy" type="button" onClick=${onCopy} aria-label="Copy code">
        <${Icon} name="copy" size=${14} /> Copy
      </button>
    </div>
    <pre class="g-codeblock__pre" ref=${preRef} aria-label=${`${LABELS[lang] || lang} code`}><code class=${`hljs language-${lang}`} dangerouslySetInnerHTML=${markup ? { __html: markup } : undefined}>${markup ? undefined : content}</code></pre>
  </div>`;
}
