import { h, useContext, useMemo } from '../lib/preact.js';
import { Icon, iconSize } from '../lib/icons.js';
import { cx, hostOf } from '../lib/util.js';
import { GenUIContext, RadioGroupContext } from './context.js';
import { MathView } from './math.js';
import { CodeBlock } from './codeblock.js';
import { ChartWidget } from './chart.js';

/*
 * Implementations of the GenUI element vocabulary used by the shared answers.
 * Numbers on spacing props are 4px units; colour/background names map to theme tokens.
 */

const UNIT = 4;
const RADII = { none: '0', '2xs': '3px', xs: '4px', sm: '6px', md: '10px', lg: '14px', xl: '18px', '2xl': '22px', '3xl': '28px', full: '9999px' };
const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' };
const JUSTIFY = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between', around: 'space-around', evenly: 'space-evenly', stretch: 'stretch' };
const TEXT_TOKENS = new Set(['default', 'primary', 'prose', 'emphasis', 'secondary', 'tertiary', 'subtle', 'success', 'danger', 'info', 'warning', 'discovery']);
const BG_TOKENS = new Set(['surface', 'surface-secondary', 'surface-tertiary', 'success', 'danger', 'info', 'warning', 'discovery', 'secondary']);

const space = (v) => {
  if (v == null || v === '') return undefined;
  if (typeof v === 'number') return `${v * UNIT}px`;
  return /^-?\d+(\.\d+)?$/.test(v) ? `${Number(v) * UNIT}px` : v;
};
const radius = (v) => (v == null ? undefined : RADII[v] ?? (typeof v === 'number' ? `${v}px` : v));
const dim = (v) => (v == null || v === '' ? undefined : typeof v === 'number' ? `${v}px` : v);
const textColor = (v) => (!v ? undefined : TEXT_TOKENS.has(v) ? `var(--g-text-${v})` : v);
const bgColor = (v) => (!v ? undefined : BG_TOKENS.has(v) ? `var(--g-bg-${v})` : v);
const borderColor = (v) => (v === true || v === 'true' || v === 'default' ? 'var(--g-border)' : v === 'subtle' ? 'var(--g-border-subtle)' : textColor(v));

function layoutStyle(p) {
  const s = {};
  if (p.padding != null) s.padding = space(p.padding);
  if (p.gap != null) s.gap = space(p.gap);
  if (p.radius != null) s.borderRadius = radius(p.radius);
  if (p.background) s.background = bgColor(p.background);
  if (p.border) s.border = typeof p.border === 'number' ? `${p.border}px solid var(--g-border)` : `1px solid ${borderColor(p.border)}`;
  if (p.align) s.alignItems = ALIGN[p.align] || p.align;
  if (p.justify) s.justifyContent = JUSTIFY[p.justify] || p.justify;
  if (p.flex != null) s.flex = /^\d+$/.test(String(p.flex)) ? `${p.flex} 1 0%` : String(p.flex);
  if (p.width != null) s.width = dim(p.width);
  if (p.height != null) s.height = dim(p.height);
  if (p.minWidth != null) s.minWidth = dim(p.minWidth);
  if (p.maxWidth != null) s.maxWidth = dim(p.maxWidth);
  if (p.minHeight != null) s.minHeight = dim(p.minHeight);
  if (p.maxHeight != null) s.maxHeight = dim(p.maxHeight);
  if (p.size != null) {
    s.width = dim(p.size);
    s.height = dim(p.size);
    s.flexShrink = 0;
  }
  if (p.clip) s.overflow = 'hidden';
  if (p.wrap) s.flexWrap = 'wrap';
  if (p.direction) s.flexDirection = p.direction === 'row' ? 'row' : 'column';
  if (p.color) s.color = textColor(p.color);
  if (p.textAlign) s.textAlign = p.textAlign;
  return s;
}

const scrollFocusable = (el) => {
  if (!el) return;
  requestAnimationFrame(() => {
    if (el.scrollWidth > el.clientWidth + 1) el.tabIndex = 0;
    else el.removeAttribute('tabindex');
  });
};

const textAlign = (v) => (v === 'end' ? 'right' : v === 'start' ? 'left' : v);

const TITLE_TAG = { '5xl': 'h2', '4xl': 'h2', '3xl': 'h2', '2xl': 'h2', xl: 'h2', lg: 'h3', md: 'h4', sm: 'h5', xs: 'h6' };

const SVG_ATTRS = {
  strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray', strokeDashoffset: 'stroke-dashoffset', strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity', fillRule: 'fill-rule', clipRule: 'clip-rule', fontSize: 'font-size',
  fontWeight: 'font-weight', textAnchor: 'text-anchor', dominantBaseline: 'dominant-baseline', stopColor: 'stop-color',
};
function svgProps(props) {
  const out = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'children') continue;
    out[SVG_ATTRS[k] || k] = v;
  }
  return out;
}
const svgElement = (tag) => (props) => h(tag, svgProps(props), props.children);

function RadioGroup({ value, onChange, disabled, direction = 'col', children }) {
  const name = useMemo(() => `rg-${Math.random().toString(36).slice(2, 9)}`, []);
  return h(
    RadioGroupContext.Provider,
    { value: { value, onChange, disabled, name } },
    h('div', { role: 'radiogroup', class: cx('g-radio-group', direction === 'row' ? 'g-radio-group--row' : 'g-radio-group--col') }, children),
  );
}

function Radio({ value, children }) {
  const group = useContext(RadioGroupContext) || {};
  const checked = group.value != null && String(group.value) === String(value);
  return h(
    'label',
    { class: cx('g-radio', checked && 'is-checked', group.disabled && 'is-disabled') },
    h('input', {
      type: 'radio',
      name: group.name,
      value,
      checked,
      disabled: !!group.disabled,
      onChange: () => group.onChange?.(String(value)),
    }),
    h('span', { class: 'g-radio__label' }, children),
  );
}

function ClientWidget({ invocationId }) {
  const { widgets } = useContext(GenUIContext);
  const widget = widgets?.[invocationId];
  if (!widget) return h('div', { class: 'g-widget-missing' }, 'Widget unavailable');
  if (widget.type === 'code_block') return h(CodeBlock, { language: widget.language, content: widget.content });
  if (widget.type === 'chart') return h(ChartWidget, { spec: widget.spec });
  return h('pre', { class: 'g-widget-raw' }, JSON.stringify(widget.data, null, 2));
}

function activate(handler) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: () => handler?.(),
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler?.();
      }
    },
  };
}

export const ELEMENTS = {
  text: ({ size, color, weight, inline, underline, textAlign: ta, tabularNums, italic, children }) =>
    h(
      inline ? 'span' : 'p',
      {
        class: cx('g-text', size && `g-text--${size}`, weight && `g-w-${weight}`, underline && `g-underline g-underline--${underline}`, tabularNums && 'g-tabular', italic && 'g-italic'),
        style: color || ta ? { color: textColor(color), textAlign: textAlign(ta) } : undefined,
      },
      children,
    ),
  title: ({ size = 'md', color, textAlign: ta, tabularNums, children }) =>
    h(
      TITLE_TAG[size] || 'h4',
      { class: cx('g-title', `g-title--${size}`, tabularNums && 'g-tabular'), style: color || ta ? { color: textColor(color), textAlign: textAlign(ta) } : undefined },
      children,
    ),
  caption: ({ color, textAlign: ta, size, children }) =>
    h('p', { class: cx('g-caption', size && `g-text--${size}`), style: { color: textColor(color), textAlign: textAlign(ta) } }, children),
  bold: ({ children }) => h('strong', null, children),
  italic: ({ children }) => h('em', null, children),
  code: ({ children }) => h('code', { class: 'g-code' }, children),
  badge: ({ color = 'secondary', children }) => h('span', { class: cx('g-badge', `g-badge--${color}`) }, children),
  divider: ({ color }) => h('hr', { class: 'g-divider', style: color ? { borderColor: borderColor(color) } : undefined }),
  spacer: () => h('div', { class: 'g-spacer', 'aria-hidden': 'true' }),
  icon: ({ name, size, color }) => h(Icon, { name, size: iconSize(size, 16), class: 'g-icon', style: color ? { color: textColor(color) } : undefined }),
  blockquote: ({ children }) => h('blockquote', { class: 'g-quote' }, children),
  list: ({ marker = 'bullet', gap, connector, children }) =>
    h(
      marker === 'number' ? 'ol' : 'ul',
      { class: cx('g-list', `g-list--${marker}`, connector && 'g-list--connector'), style: gap != null ? { gap: space(gap) } : undefined },
      children,
    ),
  'list-item': ({ children }) => h('li', { class: 'g-list-item' }, h('div', { class: 'g-list-item__body' }, children)),
  table: ({ children }) => h('div', { class: 'g-table-wrap', ref: scrollFocusable }, h('table', { class: 'g-table' }, h('tbody', null, children))),
  'table-row': ({ children }) => h('tr', null, children),
  'table-cell': ({ header, align, children }) =>
    h(header ? 'th' : 'td', { scope: header ? 'col' : undefined, style: align ? { textAlign: textAlign(align) } : undefined }, children),
  box: (p) => h('div', { class: 'g-box', style: layoutStyle(p) }, p.children),
  col: (p) => h('div', { class: 'g-box', style: layoutStyle(p) }, p.children),
  row: (p) => h('div', { class: 'g-row', style: layoutStyle(p) }, p.children),
  grid: ({ columns = 2, children, ...rest }) =>
    h('div', { class: 'g-grid', 'data-cols': columns, style: { ...layoutStyle(rest), '--cols': columns } }, children),
  'grid-item': (p) => h('div', { class: 'g-grid-item', style: layoutStyle(p) }, p.children),
  button: ({ onClick, block, variant = 'solid', color, disabled, size, children }) =>
    h(
      'button',
      {
        type: 'button',
        class: cx('g-btn', `g-btn--${variant}`, color && `g-btn--${color}`, block && 'g-btn--block', size && `g-btn--${size}`),
        disabled: !!disabled,
        onClick: () => !disabled && onClick?.(),
      },
      children,
    ),
  pressable: ({ onClick, inline, children }) =>
    h(inline ? 'span' : 'div', { class: cx('g-pressable', inline && 'g-pressable--inline'), ...activate(onClick) }, children),
  'radio-group': RadioGroup,
  radio: Radio,
  checkbox: ({ checked, onChange, disabled, children }) =>
    h(
      'label',
      { class: cx('g-checkbox', checked && 'is-checked', disabled && 'is-disabled') },
      h('input', { type: 'checkbox', checked: !!checked, disabled: !!disabled, onChange: (e) => onChange?.(e.currentTarget.checked) }),
      h('span', { class: 'g-checkbox__label' }, children),
    ),
  favicon: ({ url, size }) => {
    const host = hostOf(url);
    const px = iconSize(size, 16);
    return host
      ? h('img', { class: 'g-favicon', src: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`, width: px, height: px, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
      : null;
  },
  math: ({ value, block }) => h(MathView, { value, block }),
  __chatgptClientDefinedWidget: ClientWidget,
  svg: (p) => h('svg', { ...svgProps(p), class: 'g-svg' }, p.children),
  circle: svgElement('circle'),
  rect: svgElement('rect'),
  ellipse: svgElement('ellipse'),
  line: svgElement('line'),
  path: svgElement('path'),
  polyline: svgElement('polyline'),
  polygon: svgElement('polygon'),
  g: svgElement('g'),
};

const unknownCache = new Map();
export function unknownElement(type) {
  if (!unknownCache.has(type)) {
    const Unknown = ({ children }) => h('span', { class: 'g-unknown', 'data-element': type }, children);
    unknownCache.set(type, Unknown);
  }
  return unknownCache.get(type);
}
