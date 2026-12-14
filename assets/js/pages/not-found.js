import { html } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';

export function NotFound() {
  return html`<div class="page"><div class="state-msg">
    <${Icon} name="compass" size=${32} />
    <h1 style=${{ margin: 0 }}>Page not found</h1>
    <p>That link doesn't match any topic or view.</p>
    <a class="btn btn--primary" href="#/">Back to the roadmap</a>
  </div></div>`;
}
