/* ============================================================
 * 无依赖 SVG 图表工具（环形 / 柱状 / 折线）
 * 导出：PW.palette、PW.money、PW.donut、PW.bars、PW.line
 * ============================================================ */
(function () {
  "use strict";

  /* ---------- 调色板 ---------- */
  const PALETTE = [
    "#6c8cff", "#b46cf5", "#3ddc97", "#ffb84d",
    "#ff6b81", "#38bdf8", "#f78fb3", "#a3e635",
    "#fbbf24", "#f87171", "#2dd4bf", "#c084fc",
  ];
  const palette = (i) => PALETTE[i % PALETTE.length];

  /* ---------- 金额格式化（¥ 千分位） ---------- */
  const money = (n) => "¥" + Number(n || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* ---------- 环形图 ---------- */
  function donut(data, opts) {
    opts = opts || {};
    const total = data.reduce((s, d) => s + d.value, 0) || 1;
    const r = opts.r || 52, cx = opts.cx || 60, cy = opts.cy || 60;
    const C = 2 * Math.PI * r;
    let acc = 0;
    const segs = data.map((d, i) => {
      const frac = d.value / total;
      const dash = frac * C;
      const seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + palette(i) +
        '" stroke-width="' + (opts.sw || 10) + '" stroke-dasharray="' + dash + ' ' + (C - dash) +
        '" stroke-dashoffset="' + (-acc * C) + '" stroke-linecap="butt"/>';
      acc += frac;
      return seg;
    }).join("");
    const center = opts.center !== false
      ? '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor">' + (opts.centerText || "") + '</text>'
      : "";
    return '<svg viewBox="0 0 ' + (cx * 2) + ' ' + (cy * 2) + '" class="chart">' + segs + center + '</svg>';
  }

  /* ---------- 柱状图 ---------- */
  function bars(data, opts) {
    opts = opts || {};
    const w = opts.w || 320, h = opts.h || 140, pad = opts.pad || 22;
    const max = Math.max(...data.map((d) => d.value), 1);
    const bw = (w - pad * 2) / data.length;
    const items = data.map((d, i) => {
      const bh = (d.value / max) * (h - pad * 2);
      const x = pad + i * bw + bw * 0.18;
      const y = h - pad - bh;
      return '<rect x="' + x + '" y="' + y + '" width="' + (bw * 0.64) + '" height="' + bh + '" rx="3" fill="' + palette(i) + '"/>' +
        '<text x="' + (x + bw * 0.32) + '" y="' + (y - 5) + '" text-anchor="middle" font-size="10" fill="currentColor">' + d.label + '</text>';
    }).join("");
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart">' +
      '<line x1="' + pad + '" y1="' + (h - pad) + '" x2="' + (w - pad) + '" y2="' + (h - pad) + '" stroke="var(--line)"/>' +
      items + '</svg>';
  }

  /* ---------- 折线图 ---------- */
  function line(data, opts) {
    opts = opts || {};
    const w = opts.w || 320, h = opts.h || 140, pad = opts.pad || 24;
    const max = Math.max(...data.map((d) => d.value), 1);
    const min = Math.min(...data.map((d) => d.value), 0);
    const span = max - min || 1;
    const pts = data.map((d, i) => {
      const x = pad + (i / Math.max(data.length - 1, 1)) * (w - pad * 2);
      const y = h - pad - ((d.value - min) / span) * (h - pad * 2);
      return [x, y];
    });
    const path = pts.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const area = path + " L" + pts[pts.length - 1][0].toFixed(1) + " " + (h - pad) + " L" + pts[0][0].toFixed(1) + " " + (h - pad) + " Z";
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="chart">' +
      '<path d="' + area + '" fill="' + palette(0) + '" opacity=".12"/>' +
      '<path d="' + path + '" fill="none" stroke="' + palette(0) + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      pts.map((p) => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" fill="' + palette(0) + '"/>').join("") +
      '</svg>';
  }

  window.PW = window.PW || {};
  window.PW.palette = palette;
  window.PW.money = money;
  window.PW.donut = donut;
  window.PW.bars = bars;
  window.PW.line = line;
})();