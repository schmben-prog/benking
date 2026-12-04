/* benking – dependency-free SVG charts (offline). */
(function (root) {
  'use strict';
  const ACCENT = '#4D9FFF';
  const EXPENSE = '#1E40AF';

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // Grouped bar chart: data = [{label, income, expense}]
  function barChart(data, opts) {
    opts = opts || {};
    const w = opts.width || 320, h = opts.height || 160;
    const padL = 8, padR = 8, padT = 12, padB = 22;
    const max = Math.max(1, ...data.map(d => Math.max(d.income, d.expense)));
    const bw = (w - padL - padR) / data.length;
    const barW = Math.min(18, (bw - 6) / 2);
    let bars = '';
    data.forEach((d, i) => {
      const x0 = padL + i * bw + (bw - barW * 2 - 4) / 2;
      const ih = (h - padT - padB) * (d.income / max);
      const eh = (h - padT - padB) * (d.expense / max);
      bars += `<rect x="${x0.toFixed(1)}" y="${(h - padB - ih).toFixed(1)}" width="${barW}" height="${Math.max(ih, 0.5).toFixed(1)}" rx="3" fill="${ACCENT}"/>`;
      bars += `<rect x="${(x0 + barW + 4).toFixed(1)}" y="${(h - padB - eh).toFixed(1)}" width="${barW}" height="${Math.max(eh, 0.5).toFixed(1)}" rx="3" fill="${EXPENSE}"/>`;
      if (data.length <= 14) {
        bars += `<text x="${(padL + i * bw + bw / 2).toFixed(1)}" y="${h - 6}" font-size="9" fill="#64748B" text-anchor="middle">${esc(d.label)}</text>`;
      }
    });
    return `<svg viewBox="0 0 ${w} ${h}" role="img">${bars}</svg>`;
  }

  function shade(hex, f) { // f in [0,1]: 0 -> #1E40AF-ish dark, 1 -> accent; interpolate accent->expense
    const a = parseInt(hex.slice(1), 16);
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const b = parseInt(EXPENSE.slice(1), 16);
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    const r = Math.round(ar + (br - ar) * f), g = Math.round(ag + (bg - ag) * f), bl = Math.round(ab + (bb - ab) * f);
    return `rgb(${r},${g},${bl})`;
  }

  // Donut chart: data = [{label, value}]
  function donut(data, opts) {
    opts = opts || {};
    const size = opts.size || 150, stroke = 22;
    const r = (size - stroke) / 2, cx = size / 2, cy = size / 2;
    const total = data.reduce((a, d) => a + d.value, 0) || 1;
    let angle = -Math.PI / 2, paths = '';
    data.forEach((d, i) => {
      const frac = d.value / total;
      const a2 = angle + frac * Math.PI * 2;
      const large = frac > 0.5 ? 1 : 0;
      const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
      const color = shade(ACCENT, data.length > 1 ? i / (data.length - 1) : 0);
      paths += `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`;
      angle = a2;
    });
    return {
      svg: `<svg viewBox="0 0 ${size} ${size}">${paths}<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="13" font-weight="800" fill="#0F172A">${esc(opts.center || '')}</text><text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="9" fill="#64748B">${esc(opts.centerSub || '')}</text></svg>`,
      total,
      colors: data.map((d, i) => shade(ACCENT, data.length > 1 ? i / (data.length - 1) : 0))
    };
  }

  root.BenkingCharts = { barChart, donut, ACCENT, EXPENSE };
})(typeof self !== 'undefined' ? self : globalThis);
