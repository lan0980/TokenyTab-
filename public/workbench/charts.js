/* 通用 SVG 图表（无依赖）：环形图、柱状图、折线图、色板。颜色用 style 写 CSS 变量，随主题变化。 */
(function () {
  "use strict";
  const { esc } = PW;
  const PALETTE = ["var(--accent)", "var(--accent-2)", "#f5a524", "#22b07d", "#e86ea0", "#8e6cf0", "#3ba7f5", "#e0665a", "#94a3b8", "#c3a88b", "#14b8a6", "#a3a3a3"];
  PW.palette = (i) => PALETTE[i % PALETTE.length];
  const fmt = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("zh-CN") : String(Math.round(v * 10) / 10));

  /* 环形图：items [{label, value, color?}]，center 为中间的 HTML */
  PW.donut = ({ items, size = 168, thickness = 22, center = "", gap = 1.2 }) => {
    const total = items.reduce((s, x) => s + Math.max(0, x.value), 0);
    const r = size / 2 - thickness / 2 - 2;
    const C = 2 * Math.PI * r;
    let acc = 0;
    const arcs = total ? items.map((x, i) => {
      const len = (Math.max(0, x.value) / total) * C;
      const seg = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:${x.color || PW.palette(i)}"
        stroke-width="${thickness}" stroke-dasharray="${Math.max(0, len - gap).toFixed(2)} ${(C - Math.max(0, len - gap)).toFixed(2)}"
        stroke-dashoffset="${(-acc).toFixed(2)}"><title>${esc(x.label)} ${fmt(x.value)}（${Math.round((x.value / total) * 100)}%）</title></circle>`;
      acc += len;
      return seg;
    }).join("") : "";
    return `<div class="donut" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="transform:rotate(-90deg)">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--ring-track)" stroke-width="${thickness}"/>${arcs}</svg>
      <div class="donut-c">${center}</div></div>`;
  };

  /* 图例：items 同上；total 可传入以显示百分比 */
  PW.legend = (items, { total, unit = "" } = {}) => `<div class="chart-legend">${items.map((x, i) =>
    `<div class="lg-row"><i style="background:${x.color || PW.palette(i)}"></i><span class="grow ellipsis">${esc(x.label)}</span>
      <b class="num">${unit}${fmt(x.value)}</b>${total ? `<em>${Math.round((x.value / total) * 100)}%</em>` : ""}</div>`).join("")}</div>`;

  /* 柱状图：items [{label, value, color?, title?}]；target 画一条虚线；valueLabels 是否在柱顶写数值 */
  PW.bars = ({ items, height = 170, unit = "", target = null, valueLabels = true, labelEvery = 1 }) => {
    const W = 640, top = 22, bottom = 26;
    const max = Math.max(1, target || 0, ...items.map((x) => x.value)) * 1.08;
    const step = W / Math.max(1, items.length);
    const bw = Math.min(46, step * 0.62);
    const ih = height - top - bottom;
    let s = "";
    [0.5, 1].forEach((p) => { const y = top + ih * (1 - p); s += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" style="stroke:var(--line)" stroke-dasharray="3 4"/>`; });
    items.forEach((x, i) => {
      const h = (ih * Math.max(0, x.value)) / max;
      const bx = i * step + (step - bw) / 2;
      const by = top + ih - h;
      s += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(h, x.value ? 2 : 0).toFixed(1)}" rx="${Math.min(6, bw / 3)}"
        style="fill:${x.color || "var(--accent)"}"><title>${esc(x.title || x.label)} ${unit}${fmt(x.value)}</title></rect>`;
      if (valueLabels && x.value) s += `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 6).toFixed(1)}" text-anchor="middle" class="ch-val">${fmt(x.value)}</text>`;
      if (i % labelEvery === 0) s += `<text x="${(bx + bw / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" class="ch-lab">${esc(x.label)}</text>`;
    });
    if (target) {
      const ty = top + ih * (1 - target / max);
      s += `<line x1="0" x2="${W}" y1="${ty}" y2="${ty}" style="stroke:var(--warn)" stroke-width="1.5" stroke-dasharray="6 5"/>`;
    }
    return `<svg class="chart chart-bars" viewBox="0 0 ${W} ${height}" width="100%" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
  };

  /* 折线图：labels [...], series [{name, values:[number|null], color?}], target {value, label} */
  PW.line = ({ labels, series, height = 190, target = null, unit = "", pad = 0.08 }) => {
    const W = 640, top = 18, bottom = 26, left = 40, right = 12;
    const vals = series.flatMap((s) => s.values.filter((v) => v != null)).concat(target ? [target.value] : []);
    if (!vals.length) return `<div class="empty">还没有数据</div>`;
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = hi - lo || 1;
    lo -= span * pad; hi += span * pad;
    const ih = height - top - bottom, iw = W - left - right;
    const X = (i) => left + (labels.length > 1 ? (iw * i) / (labels.length - 1) : iw / 2);
    const Y = (v) => top + ih * (1 - (v - lo) / (hi - lo));
    let s = "";
    [lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75].forEach((v) => {
      s += `<line x1="${left}" x2="${W - right}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)" stroke-dasharray="3 4"/>
        <text x="${left - 6}" y="${Y(v) + 4}" text-anchor="end" class="ch-lab">${fmt(v)}</text>`;
    });
    if (target) {
      s += `<line x1="${left}" x2="${W - right}" y1="${Y(target.value)}" y2="${Y(target.value)}" style="stroke:var(--warn)" stroke-width="1.5" stroke-dasharray="6 5"/>
        <text x="${W - right}" y="${Y(target.value) - 6}" text-anchor="end" class="ch-val" style="fill:var(--warn)">${esc(target.label || "目标")} ${fmt(target.value)}${unit}</text>`;
    }
    series.forEach((se, k) => {
      const color = se.color || PW.palette(k);
      const pts = se.values.map((v, i) => (v == null ? null : [X(i), Y(v)])).filter(Boolean);
      if (!pts.length) return;
      const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
      s += `<path d="${d} L${pts[pts.length - 1][0].toFixed(1)} ${top + ih} L${pts[0][0].toFixed(1)} ${top + ih}Z" style="fill:${color};opacity:.12"/>
        <path d="${d}" fill="none" style="stroke:${color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p, i) => { if (i === pts.length - 1 || pts.length < 16) s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" style="fill:${color}"/>`; });
      const last = pts[pts.length - 1];
      const lv = se.values.filter((v) => v != null).slice(-1)[0];
      s += `<text x="${last[0] - 8}" y="${last[1] - 10}" text-anchor="end" class="ch-val">${fmt(lv)}${unit}</text>`;
    });
    const every = Math.max(1, Math.ceil(labels.length / 8));
    labels.forEach((l, i) => { if (i % every === 0 || i === labels.length - 1) s += `<text x="${X(i)}" y="${height - 8}" text-anchor="middle" class="ch-lab">${esc(l)}</text>`; });
    return `<svg class="chart chart-line" viewBox="0 0 ${W} ${height}" width="100%" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
  };

  /* 金额格式：¥1,234.5 */
  PW.money = (v, { sign = false } = {}) => {
    const n = Math.round((+v || 0) * 100) / 100;
    const s = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
    return (n < 0 ? "-" : sign && n > 0 ? "+" : "") + "¥" + s;
  };
})();
