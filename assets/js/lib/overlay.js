import { html, useEffect, useRef, useState } from './preact.js';
import { Icon } from './icons.js';
import { cx } from './util.js';

let setOverlayState = null;
let pushToastState = null;

/** Show a modal dialog. `body` is a vnode; `label` names the dialog for screen readers. */
export function openOverlay({ body, label = 'Dialog', wide = false }) {
  setOverlayState?.({ body, label, wide });
}
export const closeOverlay = () => setOverlayState?.(null);
export const toast = (message) => pushToastState?.(message);

export function OverlayHost() {
  const [overlay, setOverlay] = useState(null);
  const [toasts, setToasts] = useState([]);
  const closeRef = useRef(null);
  const returnFocus = useRef(null);

  useEffect(() => {
    setOverlayState = (next) => {
      if (next) returnFocus.current = document.activeElement;
      setOverlay(next);
    };
    pushToastState = (message) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((list) => [...list, { id, message }]);
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 2600);
    };
    return () => {
      setOverlayState = null;
      pushToastState = null;
    };
  }, []);

  useEffect(() => {
    if (!overlay) {
      returnFocus.current?.focus?.();
      return undefined;
    }
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && setOverlay(null);
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('no-scroll');
    };
  }, [overlay]);

  return html`
    ${overlay &&
    html`<div class="overlay" onClick=${(e) => e.target === e.currentTarget && setOverlay(null)}>
      <div class=${cx('overlay__panel', overlay.wide && 'overlay__panel--wide')} role="dialog" aria-modal="true" aria-label=${overlay.label}>
        <button ref=${closeRef} class="icon-btn overlay__close" aria-label="Close dialog" onClick=${() => setOverlay(null)}>
          <${Icon} name="x" size=${18} />
        </button>
        ${overlay.body}
      </div>
    </div>`}
    <div class="toasts" role="status" aria-live="polite">
      ${toasts.map((t) => html`<div key=${t.id} class="toast"><${Icon} name="check" size=${14} /> ${t.message}</div>`)}
    </div>
  `;
}
