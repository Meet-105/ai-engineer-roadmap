import { h } from './preact.js';
import { ICONS } from '../../vendor/lucide/icons.js';
import { cx } from './util.js';

const SIZES = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, '2xl': 28, '3xl': 32 };
const FALLBACK = '<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" />';

export function iconSize(size, fallback = 16) {
  if (size == null) return fallback;
  if (typeof size === 'number') return size;
  if (SIZES[size]) return SIZES[size];
  const px = parseFloat(size);
  return Number.isFinite(px) ? px : fallback;
}

export function Icon({ name, size, class: className, title, strokeWidth = 2, style }) {
  const px = iconSize(size);
  const filled = /-filled$/.test(name || '');
  const body = ICONS[name] || FALLBACK;
  return h('svg', {
    class: cx('icon', filled && 'icon--filled', className),
    width: px,
    height: px,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': strokeWidth,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    role: title ? 'img' : undefined,
    'aria-label': title || undefined,
    'aria-hidden': title ? undefined : 'true',
    focusable: 'false',
    style,
    dangerouslySetInnerHTML: { __html: body },
  });
}
