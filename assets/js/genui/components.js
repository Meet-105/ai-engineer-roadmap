import { html, useContext, useState } from '../lib/preact.js';
import { Icon } from '../lib/icons.js';
import { cx, hostOf } from '../lib/util.js';
import { openOverlay } from '../lib/overlay.js';
import { EditorialContext, GenUIContext, ImageScopeContext } from './context.js';

function useResult(resolutionId) {
  const { components } = useContext(GenUIContext);
  return components?.[resolutionId]?.state || null;
}

const external = { target: '_blank', rel: 'noopener noreferrer' };

export function Link({ url, title, __resolutionId, children }) {
  const state = useResult(__resolutionId);
  const target = state?.url || url;
  const hasChildren = children != null && !(Array.isArray(children) && children.length === 0);
  const label = hasChildren ? children : title || state?.title || hostOf(target) || target;
  if (!target) return html`<span>${label}</span>`;
  return html`<a class="g-link" href=${target} ...${external}>${label}</a>`;
}

export function Cite({ __resolutionId }) {
  const state = useResult(__resolutionId);
  const items = state?.items || [];
  if (!items.length) return null;
  const first = items[0];
  const label = first.source_label || hostOf(first.url);
  return html`<span class="g-cite">
    <a class="g-cite__pill" href=${first.url} ...${external}>
      ${label}${items.length > 1 && html`<span class="g-cite__more">+${items.length - 1}</span>`}
    </a>
    <span class="g-cite__card" role="tooltip">
      <span class="g-cite__heading">${state.sources_title || `${items.length} Sources`}</span>
      ${items.map(
        (item) => html`<a class="g-cite__item" href=${item.url} ...${external} key=${item.url}>
          <span class="g-cite__source">${item.source_label || hostOf(item.url)}</span>
          <span class="g-cite__title">${item.title}</span>
        </a>`,
      )}
    </span>
  </span>`;
}

export function Entity({ value, category, disambig, __resolutionId }) {
  const state = useResult(__resolutionId);
  const text = state?.value || value;
  const description = disambig || state?.action_payload?.extraParams?.disambiguation;
  return html`<span class="g-entity" tabindex="0">
    ${text}
    <span class="g-entity__card" role="tooltip">
      ${category && html`<span class="g-entity__category">${category}</span>`}
      <strong>${text}</strong>
      ${description && html`<span>${description}</span>`}
    </span>
  </span>`;
}

export function MemoryCite() {
  // ChatGPT interface detail: hidden in the clean reading view
  if (useContext(EditorialContext)?.mode === 'clean') return null;
  return html`<span class="g-memory" title="Referenced from the author's ChatGPT memory"><${Icon} name="brain" size=${12} /> Memory</span>`;
}

function openImage(image) {
  openOverlay({
    label: image.title || 'Image',
    wide: true,
    body: html`<figure class="lightbox">
      <img src=${image.content_url || image.thumbnail_url} alt=${image.title || ''} referrerpolicy="no-referrer" />
      <figcaption>
        <span>${image.title}</span>
        ${image.url && html`<a href=${image.url} ...${external}>${hostOf(image.url)} <${Icon} name="external-link" size=${13} /></a>`}
      </figcaption>
    </figure>`,
  });
}

function ratio(value) {
  if (!value) return undefined;
  const [w, h] = String(value).split(':').map(Number);
  return w && h ? `${w} / ${h}` : undefined;
}

function ImageFrame({ image, aspect, fit, style, compact }) {
  const [failed, setFailed] = useState(false);
  const crop = image.thumbnail_crop_info;
  const position = crop ? `${(crop.center_x_percent * 100).toFixed(1)}% ${(crop.center_y_percent * 100).toFixed(1)}%` : undefined;
  if (failed) {
    // web images can disappear; keep what it was and where it came from
    return html`<figure class=${cx('g-image', 'g-image--failed', compact && 'g-image--compact')} style=${style}>
      <div class="g-image__fallback" style=${{ aspectRatio: compact ? undefined : aspect }}>
        <${Icon} name="image" size=${20} />
        <span>${image.title || 'Image unavailable'}</span>
        ${image.url && html`<a href=${image.url} ...${external}>${hostOf(image.url)}</a>`}
      </div>
    </figure>`;
  }
  return html`<figure class=${cx('g-image', compact && 'g-image--compact')} style=${style}>
    <button type="button" class="g-image__frame" style=${{ aspectRatio: aspect }} onClick=${() => openImage(image)} aria-label=${`Enlarge image: ${image.title || ''}`}>
      <img src=${image.thumbnail_url || image.content_url} alt=${image.title || ''} loading="lazy" decoding="async" referrerpolicy="no-referrer"
        style=${{ objectFit: fit || 'cover', objectPosition: fit === 'contain' ? undefined : position }} onError=${() => setFailed(true)} />
    </button>
    ${!compact &&
    image.show_url !== false &&
    image.url &&
    html`<figcaption class="g-image__caption">
      <a href=${image.url} ...${external}><span>${image.title || hostOf(image.url)}</span><span class="g-image__host">${hostOf(image.url)}</span></a>
    </figcaption>`}
  </figure>`;
}

export function AsyncImage({ aspectRatio, width, maxWidth, fit, query, __resolutionId }) {
  const state = useResult(__resolutionId);
  const scope = useContext(ImageScopeContext);
  if (scope.drop?.has(__resolutionId) || (scope.hidden && !scope.keep?.has(__resolutionId))) return null;
  const image = state?.images?.[0];
  if (!image) {
    return html`<div class="g-image g-image--missing"><${Icon} name="image" size=${18} /> ${query}</div>`;
  }
  const small = maxWidth && parseFloat(maxWidth) <= 160;
  return html`<${ImageFrame}
    image=${image}
    aspect=${ratio(aspectRatio || state.frame_aspect_ratio)}
    fit=${fit || state.image_fit}
    compact=${small}
    style=${{ width: width || state.frame_width, maxWidth: maxWidth || state.frame_max_width }}
  />`;
}

export function AsyncImageGroup({ aspectRatio, __resolutionId }) {
  const state = useResult(__resolutionId);
  const scope = useContext(ImageScopeContext);
  if (scope.drop?.has(__resolutionId) || (scope.hidden && !scope.keep?.has(__resolutionId))) return null;
  const images = state?.images || [];
  if (!images.length) return null;
  return html`<div class="g-image-group" role="list">
    ${images.map(
      (image, i) => html`<div role="listitem" key=${i} class="g-image-group__item" style=${{ width: state.item_width || '180px' }}>
        <${ImageFrame} image=${image} aspect=${ratio(aspectRatio || state.aspect_ratio)} />
      </div>`,
    )}
  </div>`;
}
