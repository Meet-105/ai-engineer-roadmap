import { html, useEffect, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { SceneCard } from '../viz/kit.js';

export function VisualTab({ meta }) {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    import(`../viz/topics/${meta.slug}.js`)
      .then((mod) => alive && setState({ status: 'ready', scenes: mod.default }))
      .catch((error) => {
        console.error(error);
        if (alive) setState({ status: 'error', error });
      });
    return () => {
      alive = false;
    };
  }, [meta.slug]);

  if (state.status === 'loading') return html`<div class="state-msg"><div class="spinner"></div>Loading visual explainers…</div>`;
  if (state.status === 'error') return html`<div class="state-msg">Could not load the visual explainers for this topic.</div>`;

  const jump = (id) => document.getElementById(`scene-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return html`<div class="topic-body visual">
    <div class="viz-intro">
      <${Icon} name="sparkles" size=${18} />
      <p>
        Interactive explainers for <strong>${meta.title}</strong>: play with each mechanism to see how it works. They
        add to the study guide (numbers are illustrative) and link back to the relevant sections.
      </p>
    </div>
    <nav class="scene-nav" aria-label="Visual explainers">
      ${state.scenes.map((s, i) => html`<button key=${s.id} type="button" onClick=${() => jump(s.id)}>${i + 1}. ${s.title}</button>`)}
    </nav>
    ${state.scenes.map((scene, i) => html`<${SceneCard} key=${scene.id} scene=${scene} meta=${meta} index=${i} />`)}
  </div>`;
}
