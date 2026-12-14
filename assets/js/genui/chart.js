import { html } from '../lib/preact.js';

const PALETTE = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];

function niceTicks(lo, hi, count = 5) {
  const span = hi - lo || 1;
  const step = 10 ** Math.floor(Math.log10(span / count));
  const err = (count * step) / span;
  const mult = err <= 0.15 ? 10 : err <= 0.35 ? 5 : err <= 0.75 ? 2 : 1;
  const s = step * mult;
  const ticks = [];
  for (let v = Math.floor(lo / s) * s; v <= hi + s * 1e-9; v += s) ticks.push(+v.toFixed(10));
  return ticks;
}

function seriesValue(series, value) {
  return `${series.valuePrefix || ''}${value}${series.valueSuffix || ''}`;
}

function XYChart({ spec }) {
  const W = 640;
  const H = 300;
  const m = { t: 18, r: 18, b: 40, l: 70 };
  const data = spec.data || [];
  const formatted = spec.formattedData || data;
  const series = spec.series || [];
  const isLine = spec.chartType === 'line' || spec.chartType === 'area';
  const values = data.flatMap((d) => series.map((s) => Number(d[s.dataKey]) || 0));
  const axis = (spec.axes || []).find((a) => a.dimension === 'y');
  const y0 = axis?.domain?.[0] ?? spec.yAxisMin ?? Math.min(0, ...values);
  const y1 = axis?.domain?.[1] ?? spec.yAxisMax ?? Math.max(...values) * 1.1;
  const ticks = axis?.ticks ?? niceTicks(y0, y1).map((v) => ({ value: v, label: String(v) }));
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const band = iw / Math.max(1, data.length);
  const y = (v) => m.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
  const xc = (i) => m.l + band * (i + 0.5);
  const groupW = Math.min(band * 0.62, 120);
  const barW = groupW / Math.max(1, series.length);

  return html`<svg class="g-chart__svg" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${spec.meta?.title || spec.meta?.description || 'Chart'}>
    ${ticks.map(
      (t) => html`<g key=${`t${t.value}`}>
        <line x1=${m.l} x2=${W - m.r} y1=${y(t.value)} y2=${y(t.value)} class="g-chart__grid" />
        <text x=${m.l - 10} y=${y(t.value)} class="g-chart__tick" text-anchor="end" dominant-baseline="middle">${t.label}</text>
      </g>`,
    )}
    ${data.map(
      (d, i) => html`<text key=${`x${i}`} x=${xc(i)} y=${H - m.b + 22} class="g-chart__tick" text-anchor="middle">${String(d[spec.xKey])}</text>`,
    )}
    ${series.map((s, si) => {
      const color = PALETTE[si % PALETTE.length];
      if (isLine) {
        const pts = data.map((d, i) => [xc(i), y(Number(d[s.dataKey]))]);
        return html`<g key=${s.dataKey}>
          <path d=${pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')} fill="none" stroke=${color} stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
          ${pts.map(
            (p, i) => html`<g key=${i}>
              <circle cx=${p[0]} cy=${p[1]} r="5" fill=${color} class="g-chart__dot"><title>${`${data[i][spec.xKey]}: ${formatted[i]?.[s.dataKey] ?? seriesValue(s, data[i][s.dataKey])}`}</title></circle>
              <text x=${p[0]} y=${p[1] - 12} class="g-chart__value" text-anchor="middle">${formatted[i]?.[s.dataKey] ?? ''}</text>
            </g>`,
          )}
        </g>`;
      }
      return html`<g key=${s.dataKey}>
        ${data.map((d, i) => {
          const v = Number(d[s.dataKey]) || 0;
          const top = y(Math.max(v, y0));
          const base = y(Math.max(0, y0));
          const x = xc(i) - groupW / 2 + si * barW;
          return html`<g key=${i}>
            <rect x=${x + 2} y=${Math.min(top, base)} width=${Math.max(2, barW - 4)} height=${Math.abs(base - top)} rx="5" fill=${color} class="g-chart__bar">
              <title>${`${d[spec.xKey]}: ${formatted[i]?.[s.dataKey] ?? seriesValue(s, v)}`}</title>
            </rect>
            <text x=${x + barW / 2} y=${Math.min(top, base) - 8} class="g-chart__value" text-anchor="middle">${formatted[i]?.[s.dataKey] ?? ''}</text>
          </g>`;
        })}
      </g>`;
    })}
  </svg>`;
}

function PieChart({ spec }) {
  const data = spec.data || [];
  const formatted = spec.formattedData || data;
  const key = spec.valueKey || spec.series?.[0]?.dataKey;
  const nameKey = spec.nameKey;
  const total = data.reduce((acc, d) => acc + (Number(d[key]) || 0), 0) || 1;
  const cx = 150;
  const cy = 150;
  const r = 118;
  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const frac = (Number(d[key]) || 0) / total;
    const a0 = angle;
    const a1 = angle + frac * Math.PI * 2;
    angle = a1;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p0 = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
    const p1 = [cx + r * Math.cos(a1), cy + r * Math.sin(a1)];
    const path = frac >= 0.9999
      ? `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`
      : `M${cx},${cy} L${p0[0]},${p0[1]} A${r},${r} 0 ${large} 1 ${p1[0]},${p1[1]} Z`;
    return { d, i, frac, path, color: PALETTE[i % PALETTE.length] };
  });
  return html`<div class="g-chart__pie">
    <svg class="g-chart__svg g-chart__svg--pie" viewBox="0 0 300 300" role="img" aria-label="Pie chart">
      ${slices.map(
        (s) => html`<path key=${s.i} d=${s.path} fill=${s.color} class="g-chart__slice">
          <title>${`${s.d[nameKey]}: ${formatted[s.i]?.[key] ?? s.d[key]} (${(s.frac * 100).toFixed(0)}%)`}</title>
        </path>`,
      )}
    </svg>
    <ul class="g-chart__legend">
      ${slices.map(
        (s) => html`<li key=${s.i}>
          <span class="g-chart__swatch" style=${{ background: s.color }}></span>
          <span class="g-chart__legend-name">${s.d[nameKey]}</span>
          <span class="g-chart__legend-value">${formatted[s.i]?.[key] ?? s.d[key]}</span>
          <span class="g-chart__legend-pct">${(s.frac * 100).toFixed(0)}%</span>
        </li>`,
      )}
    </ul>
  </div>`;
}

export function ChartWidget({ spec }) {
  const meta = spec.meta || {};
  return html`<figure class="g-chart">
    ${meta.title && html`<figcaption class="g-chart__title">${meta.title}</figcaption>`}
    ${spec.chartType === 'pie' ? html`<${PieChart} spec=${spec} />` : html`<${XYChart} spec=${spec} />`}
    ${(spec.series || []).length > 0 &&
    spec.chartType !== 'pie' &&
    html`<div class="g-chart__series">
      ${spec.series.map(
        (s, i) => html`<span key=${s.dataKey}><span class="g-chart__swatch" style=${{ background: PALETTE[i % PALETTE.length] }}></span>${s.label || s.dataKey}</span>`,
      )}
    </div>`}
    ${meta.description && html`<p class="g-chart__desc">${meta.description}</p>`}
  </figure>`;
}
