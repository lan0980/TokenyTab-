/* 个人工作台 · 核心：接口、路由、自动刷新、主题、弹窗、圆环、计数动画、拖拽、提示音 */
(function () {
  "use strict";
  const PW = (window.PW = {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  Object.assign(PW, { $, $$, esc });
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  PW.reduceMotion = reduceMotion;

  /* ---------------- 接口 ---------------- */
  async function api(path, method = "GET", body) {
    let res;
    try {
      res = await fetch("/api/" + path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error("连不上工作台服务：对 Tokeny 说「打开个人工作台」，再刷新页面");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || "操作没有成功，请稍后再试");
    return data;
  }
  PW.api = {
    get: (p) => api(p),
    post: (p, b) => api(p, "POST", b || {}),
    patch: (p, b) => api(p, "PATCH", b || {}),
    del: (p) => api(p, "DELETE"),
  };

  /* ---------------- 时间（支持 ?clock=15:12 固定演示时间，秒针照走） ---------------- */
  let clockOffset = 0;
  const qs = new URLSearchParams(location.search);
  if (/^\d{1,2}:\d{2}$/.test(qs.get("clock") || "")) {
    const [h, m] = qs.get("clock").split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    clockOffset = d.getTime() - Date.now();
  }
  PW.now = () => new Date(Date.now() + clockOffset);
  const pad = (n) => String(n).padStart(2, "0");
  PW.pad = pad;
  PW.ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  PW.hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  PW.today = () => PW.ymd(PW.now());
  PW.addDays = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return PW.ymd(d); };
  PW.WEEK = "日一二三四五六";
  PW.wd = (s) => "周" + PW.WEEK[new Date(s + "T00:00:00").getDay()];
  PW.mins = (hm) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  PW.fmtMin = (n) => { n = Math.round(n || 0); return n < 60 ? `${n} 分钟` : `${Math.floor(n / 60)} 小时${n % 60 ? " " + (n % 60) + " 分" : ""}`; };
  PW.shortDate = (s) => { if (!s) return ""; const t = PW.today(); if (s === t) return "今天"; if (s === PW.addDays(t, 1)) return "明天"; if (s === PW.addDays(t, -1)) return "昨天"; return s.slice(5).replace("-", "/"); };
  PW.ago = (ts) => {
    if (!ts) return "";
    const d = new Date(ts.replace(" ", "T"));
    const diff = (Date.now() - d.getTime()) / 60000;
    if (diff < 1) return "刚刚";
    if (diff < 60) return Math.floor(diff) + " 分钟前";
    if (ts.slice(0, 10) === PW.ymd(new Date())) return "今天 " + ts.slice(11, 16);
    return PW.shortDate(ts.slice(0, 10)) + " " + ts.slice(11, 16);
  };
  PW.tagify = (text) => esc(text).replace(/#([^\s#，,。]+)/g, '<span class="tag">#$1</span>');
  PW.PRIO = { 1: "高", 2: "中", 3: "低" };
  PW.STATUS = { todo: "待办", doing: "进行中", done: "已完成" };
  PW.KIND_COLOR = { 工作: "var(--accent)", 学习: "#8e6cf0", 生活: "#e0a43a", 运动: "#22b07d", 其他: "var(--muted)" };

  /* 「现在该做什么」：与 api.now_next 同一套规则，前端每分钟按本地时钟重算 */
  PW.nowNext = (events, tasks, focus, now, flen = 25, blen = 5) => {
    const hm = PW.hm(now);
    const add60 = (t) => { const m = PW.mins(t) + 60; return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; };
    const timed = events.filter((e) => e.start_time);
    const current = timed.find((e) => e.start_time <= hm && hm < (e.end_time || add60(e.start_time)));
    const upcoming = timed.find((e) => e.start_time > hm);
    const open = tasks.filter((t) => t.status !== "done");
    let doIt;
    if (focus) {
      const nextTask = tasks.find((t) => t.status !== "done" && t.id !== focus.task_id);
      doIt = { type: "focus", title: "🍅 " + focus.title, detail: `番茄${focus.paused ? "已暂停" : "进行中"} · 共 ${focus.planned} 分钟，结束时会响提示音`,
        tip: nextTask ? `这个番茄结束后：${nextTask.title}` : "" };
    }
    else if (current) {
      const left = PW.mins(current.end_time || add60(current.start_time)) - PW.mins(hm);
      doIt = { type: "event", title: current.title, detail: `进行中 · ${current.start_time}-${current.end_time || ""}，还剩 ${left} 分钟` };
    } else if (open.length) {
      const t = open[0];
      doIt = { type: "task", title: t.title, id: t.id,
        detail: (t.overdue ? "已逾期 · " : "") + `优先级${PW.PRIO[t.priority] || "中"}` + (t.project_name ? ` · ${t.project_name}` : "") };
    } else doIt = { type: "free", title: "今天的待办都清空了", detail: "休息一下，或者从项目里挑一件明天的事" };
    let next = null;
    if (upcoming) {
      const mins = PW.mins(upcoming.start_time) - PW.mins(hm);
      next = { title: upcoming.title, start_time: upcoming.start_time, minutes: mins, location: upcoming.location };
      if (doIt.type === "task") {
        const p = Math.floor(mins / (flen + blen));
        doIt.tip = p ? `距离「${upcoming.title}」还有 ${mins} 分钟，够做 ${p} 个番茄` : `${mins} 分钟后是「${upcoming.title}」，先做点小事`;
      }
    }
    return { do: doIt, next, current };
  };

  /* ---------------- 图标（内联 SVG，无外部依赖） ---------------- */
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    kanban: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    flame: '<path d="M12 22c4 0 7-2.7 7-6.6 0-3.4-2.2-5.6-4-7.4-.4 2-1.4 3-2.6 3.4C13 8 12 5 9.6 2.5 9.4 6 5 8.7 5 14.6 5 19 8 22 12 22z"/>',
    note: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.6-1.3-.6-2.1 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    pin: '<path d="M9 4h6l-1 6 4 3v1H6v-1l4-3z"/><path d="M12 14v6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    wallet: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7z"/><path d="M4 7l11-3v3"/><circle cx="16" cy="13.5" r="1.3"/>',
    dumbbell: '<path d="M6 8v8M3.5 10v4M18 8v8M20.5 10v4M6 12h12"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.4 12h11.2L21 7H6.2"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  };
  PW.icon = (n) => `<svg class="svgi" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

  /* ---------------- 主题 ---------------- */
  PW.THEMES = [
    { id: "space", name: "深空玻璃", tag: "深色 · 男生向", a: "#5ee7ff", b: "#7b5cff", desc: "磨砂玻璃卡片、冷蓝青发光、超细大号时钟、发光圆环" },
    { id: "mecha", name: "机甲工业", tag: "深色 · 男生向", a: "#ff7a1a", b: "#2a2c31", desc: "炭黑 + 警示橙、切角直角卡片、等宽数字、网格线、刻度圆环" },
    { id: "cyber", name: "赛博霓虹", tag: "深色 · 男生向", a: "#ff2e97", b: "#00f0ff", desc: "深紫黑底、霓虹粉青双色辉光、全屏扫描线" },
    { id: "business", name: "极简商务", tag: "浅色 · 男生向", a: "#18181b", b: "#2563eb", desc: "黑白灰 + 单一蓝、6px 小圆角、无阴影、紧凑高密度" },
    { id: "sakura", name: "奶油樱花", tag: "浅色 · 女生向", a: "#ffb4c6", b: "#ffd6c4", desc: "奶油白 + 樱花粉、26px 大圆角、粉色柔光阴影、花瓣点缀" },
    { id: "mint", name: "薄荷清新", tag: "浅色 · 女生向", a: "#2fae80", b: "#e9f5ee", desc: "米白点阵纸 + 薄荷绿、Obsidian 式竖条标题" },
    { id: "morandi", name: "莫兰迪紫雾", tag: "浅色 · 女生向", a: "#8a769a", b: "#c3a88b", desc: "雾紫灰 + 燕麦色、颗粒纸感、衬线标题、点线圆环" },
    { id: "peach", name: "蜜桃落日", tag: "浅色 · 女生向", a: "#ff8a3d", b: "#e98bd6", desc: "橘粉紫落日渐变、白玻璃卡片、渐变字时钟" },
    { id: "forest", name: "森林墨绿", tag: "深色 · 中性", a: "#1d3b30", b: "#d9b76c", desc: "墨绿 + 黄铜金、衬线数字与标题、沉稳耐看" },
    { id: "journal", name: "纸质手账", tag: "浅色 · 中性", a: "#f2e8d5", b: "#d2574e", desc: "横线纸、和纸胶带、手写体数字、硬投影" },
  ];
  let themeChangedAt = 0;
  PW.theme = () => document.documentElement.dataset.theme || "space";
  PW.setTheme = (id, { persist = true, flash = false } = {}) => {
    const t = PW.THEMES.find((x) => x.id === id);
    if (!t) return;
    document.documentElement.dataset.theme = id;
    try { localStorage.setItem("pwb-theme", id); } catch (e) { /* 隐私模式 */ }
    $$(".theme-dot").forEach((d) => d.classList.toggle("on", d.dataset.theme === id));
    if (persist) {
      themeChangedAt = Date.now();
      PW.api.post("settings", { theme: id }).then(() => PW.syncRev()).catch(() => {});
    }
    if (flash) {
      const el = $("#themeFlash");
      el.textContent = t.name;
      el.classList.add("show");
      clearTimeout(PW._flashT);
      PW._flashT = setTimeout(() => el.classList.remove("show"), 900);
    }
    if (PW.current && PW.views[PW.current].onTheme) PW.views[PW.current].onTheme();
  };
  PW.applyServerTheme = (id) => {
    if (id && id !== PW.theme() && Date.now() - themeChangedAt > 3000) PW.setTheme(id, { persist: false });
  };

  /* ---------------- 圆环 / 计数 / 进度条 ---------------- */
  const ringPrev = new Map();
  const countPrev = new Map();
  let uid = 0;
  const clamp01 = (v) => Math.max(0, Math.min(1, v || 0));
  PW.ring = ({ size = 120, value = 0, key = "", inner = "", cls = "", linear = false }) => {
    const r = size / 2 - 9;
    const C = 2 * Math.PI * r;
    const off = C * (1 - clamp01(value));
    const start = key && ringPrev.has(key) ? ringPrev.get(key) : C;
    const gid = "rg" + ++uid;
    const tr = size / 2 + 2;
    const tC = 2 * Math.PI * tr;
    return `<div class="ring ${cls}" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
        <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--ring-a)"/><stop offset="1" style="stop-color:var(--ring-b)"/></linearGradient></defs>
        <circle class="ring-ticks" cx="${size / 2}" cy="${size / 2}" r="${tr}" stroke-dasharray="1.2 ${(tC / 60 - 1.2).toFixed(3)}"/>
        <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}"/>
        <circle class="ring-bar${linear ? " linear" : ""}" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="url(#${gid})"
          stroke-dasharray="${C.toFixed(2)}" style="stroke-dashoffset:${start.toFixed(2)}" data-off="${off.toFixed(2)}" data-key="${esc(key)}"/>
      </svg><div class="ring-inner">${inner}</div></div>`;
  };
  PW.setRing = (el, value) => {
    const bar = el.querySelector(".ring-bar");
    if (!bar) return;
    const C = parseFloat(bar.getAttribute("stroke-dasharray"));
    const off = C * (1 - clamp01(value));
    bar.style.strokeDashoffset = off.toFixed(2);
    if (bar.dataset.key) ringPrev.set(bar.dataset.key, off);
  };
  PW.count = (value, key, fmt = "") => `<span class="num" data-count="${value}" data-key="${esc(key)}" data-fmt="${fmt}">${countPrev.has(key) ? fmtCount(countPrev.get(key), fmt) : 0}</span>`;
  const fmtCount = (v, fmt) => (fmt === "1" ? v.toFixed(1) : Math.round(v).toLocaleString("zh-CN"));
  PW.bar = (pct, key) => `<div class="bar"><i data-w="${Math.max(0, Math.min(100, pct))}" data-key="${esc(key || "")}" style="width:${key && ringPrev.has("bar:" + key) ? ringPrev.get("bar:" + key) : 0}%"></i></div>`;

  PW.animate = (root) => {
    const instant = reduceMotion();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$(".ring-bar[data-off]", root).forEach((b) => {
        b.style.strokeDashoffset = b.dataset.off;
        if (b.dataset.key) ringPrev.set(b.dataset.key, parseFloat(b.dataset.off));
      });
      $$(".bar > i[data-w]", root).forEach((i) => {
        i.style.width = i.dataset.w + "%";
        if (i.dataset.key) ringPrev.set("bar:" + i.dataset.key, parseFloat(i.dataset.w));
      });
    }));
    $$("[data-count]", root).forEach((el) => {
      const to = parseFloat(el.dataset.count) || 0;
      const key = el.dataset.key;
      const from = countPrev.has(key) ? countPrev.get(key) : 0;
      countPrev.set(key, to);
      if (instant || from === to) { el.textContent = fmtCount(to, el.dataset.fmt); return; }
      const t0 = performance.now();
      const dur = 900;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        const e = 1 - Math.pow(1 - p, 3);
        el.textContent = fmtCount(from + (to - from) * e, el.dataset.fmt);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };

  /* ---------------- 提示 / 弹窗 / 表单 ---------------- */
  PW.toast = (msg, err = false) => {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (err ? " err" : "");
    clearTimeout(PW._toastT);
    PW._toastT = setTimeout(() => (t.className = "toast"), 2400);
  };
  PW.fail = (e) => PW.toast(e.message || String(e), true);

  PW.fields = (list) => `<div class="form-grid">${list.map((f) => {
    const v = f.value ?? "";
    const id = "f_" + f.name;
    let input;
    if (f.type === "select") {
      input = `<select id="${id}" name="${f.name}">${f.options.map(([val, label]) => `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
    } else if (f.type === "textarea") {
      input = `<textarea id="${id}" name="${f.name}" placeholder="${esc(f.placeholder || "")}">${esc(v)}</textarea>`;
    } else {
      input = `<input id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(v)}" placeholder="${esc(f.placeholder || "")}"
        ${f.required ? "required" : ""} ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} ${f.step ? `step="${f.step}"` : ""}>`;
    }
    return `<div class="field ${f.full ? "full" : ""}"><label for="${id}">${esc(f.label)}${f.type === "range" ? ` <b data-range-out="${f.name}">${esc(v)}</b>` : ""}</label>${input}</div>`;
  }).join("")}</div>`;

  PW.modal = ({ title, body, submit = "保存", onSubmit, extra = [], cls = "", cancelLabel = "取消", onClose }) => {
    const m = $("#modal");
    m.innerHTML = `<form class="card ${cls}" autocomplete="off"><div class="card-h"><span class="card-t">${esc(title)}</span><span class="spacer"></span>
      <button type="button" class="icon-btn" data-close>${PW.icon("x")}</button></div>${body}
      <div class="modal-foot">${extra.map((x, i) => `<button type="button" class="btn ${x.cls || ""} ${i === 0 ? "left" : ""}" data-extra="${i}">${esc(x.label)}</button>`).join("")}
      <button type="button" class="btn" data-close>${esc(cancelLabel)}</button>${onSubmit ? `<button class="btn btn-primary" type="submit">${esc(submit)}</button>` : ""}</div></form>`;
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    const form = m.querySelector("form");
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      m.classList.remove("open"); m.setAttribute("aria-hidden", "true"); m.innerHTML = "";
      if (onClose) onClose();
      PW.flushPending();
    };
    m.onclick = (e) => { if (e.target === m || e.target.closest("[data-close]")) close(); };
    form.addEventListener("input", (e) => {
      const out = form.querySelector(`[data-range-out="${e.target.name}"]`);
      if (out) out.textContent = e.target.value;
    });
    let busy = false; // 防止连点：一次只跑一个动作
    const run = async (fn) => {
      if (busy) return;
      busy = true;
      $$("button", form).forEach((b) => (b.disabled = true));
      try { if ((await fn()) !== false) { close(); PW.reload(); } }
      catch (err) { PW.fail(err); }
      finally { busy = false; $$("button", form).forEach((b) => (b.disabled = false)); }
    };
    $$("[data-extra]", form).forEach((b) => (b.onclick = () => run(() => extra[+b.dataset.extra].onClick())));
    form.onsubmit = (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      run(async () => { await onSubmit(values); });
    };
    setTimeout(() => { const f = form.querySelector("input:not([type=hidden]),textarea"); if (f) f.focus(); }, 30);
    return { close, form };
  };
  PW.confirm = (title, text, onOk) => PW.modal({ title, body: `<p>${esc(text)}</p>`, submit: "确定", onSubmit: onOk });

  /* ---------------- 拖拽排序（列表与看板通用） ---------------- */
  PW.sortable = (root, { item, container, onDrop }) => {
    let drag = null;
    let from = null;
    root.addEventListener("dragstart", (e) => {
      const it = e.target.closest && e.target.closest(item);
      if (!it) return;
      drag = it;
      from = it.closest(container);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", it.dataset.id);
      setTimeout(() => it.classList.add("dragging"), 0);
    });
    root.addEventListener("dragover", (e) => {
      if (!drag) return;
      const box = e.target.closest(container);
      if (!box) return;
      e.preventDefault();
      const list = box.querySelector("[data-list]") || box;
      const after = $$(item, list).filter((x) => x !== drag).find((el) => {
        const r = el.getBoundingClientRect();
        return e.clientY < r.top + r.height / 2;
      });
      if (after) { if (after.previousElementSibling !== drag) list.insertBefore(drag, after); } else if (list.lastElementChild !== drag) list.appendChild(drag);
      $$(".drop-over", root).forEach((x) => x !== box && x.classList.remove("drop-over"));
      box.classList.add("drop-over");
    });
    root.addEventListener("drop", (e) => { if (drag) e.preventDefault(); });
    root.addEventListener("dragend", async () => {
      if (!drag) return;
      const el = drag;
      drag = null;
      el.classList.remove("dragging");
      $$(".drop-over", root).forEach((x) => x.classList.remove("drop-over"));
      const box = el.closest(container);
      const ids = $$(item, box).map((x) => +x.dataset.id);
      try { await onDrop({ id: +el.dataset.id, box, from, ids }); } catch (err) { PW.fail(err); }
      PW.reload();
    });
  };

  /* ---------------- 提示音（WebAudio 合成，无音频文件） ---------------- */
  PW.unlockAudio = () => {
    try {
      if (!PW.audio) PW.audio = new (window.AudioContext || window.webkitAudioContext)();
      if (PW.audio.state === "suspended") PW.audio.resume();
    } catch (e) { /* 不支持就静音 */ }
  };
  PW.chime = () => {
    PW.unlockAudio();
    const ctx = PW.audio;
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.02;
    [[659.25, 0], [880, 0.16], [1318.5, 0.32]].forEach(([f, d]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.1);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + d);
      o.stop(t0 + d + 1.2);
    });
  };

  /* ---------------- Tokeny 链接（统一带来源参数） ---------------- */
  PW.link = (pos) => `https://tokeny-ai.com/?utm_source=workbench&utm_medium=skill&utm_campaign=pwb-${pos}`;
  PW.mmss = (s) => { s = Math.max(0, Math.round(s)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

  /* ---------------- 番茄钟引擎（首页 / 待办列表 / 看板 / 待机共用；计时状态在服务端） ----------------
     页面上的标记由全局每秒刷新：
       [data-pomo-time]      剩余 mm:ss（专注中显示专注剩余，休息中显示休息剩余）
       .pomo-ring            圆环（剩余比例）
       [data-pomo-progress]  style --fp = 已进行比例（任务行左侧进度条）
     按钮统一写 data-focus="start|pause|resume|stop|cancel|len|skip-break"（start 带 data-task），全局处理。 */
  const BREAK_KEY = "pwb-break";
  PW.Pomo = {
    session: null, endAt: 0, remain: 1500, total: 1500, len: null, finishing: false, brk: null,
    defMin() { return this.len || +(PW.settings && PW.settings.focus_minutes) || 25; },
    sync(focus) {
      const same = this.session && focus && this.session.id === focus.id;
      if (this.finishing && !focus) return; // 正在弹「完成了吗」，别被轮询打断
      this.session = focus || null;
      if (!same) this.finishing = false;
      if (focus) {
        this.total = focus.planned * 60;
        this.remain = focus.remaining_secs;
        this.endAt = Date.now() + focus.remaining_secs * 1000;
        this.clearBreak();
      } else {
        this.total = this.defMin() * 60;
        this.remain = this.total;
      }
    },
    isTask(id) { return !!(this.session && id && this.session.task_id === +id); },
    elapsedFrac() { return this.session ? Math.max(0, Math.min(1, 1 - this.remain / this.total)) : 0; },
    /* 休息：只在浏览器里计时（存 localStorage，刷新不丢） */
    loadBreak() {
      try { this.brk = JSON.parse(localStorage.getItem(BREAK_KEY) || "null"); } catch (e) { this.brk = null; }
      if (this.brk && this.brk.endAt < Date.now() - 60000) this.clearBreak();
    },
    startBreak(min, taskId, title) {
      this.brk = { endAt: Date.now() + min * 60000, total: min * 60, taskId: taskId || null, title: title || "" };
      localStorage.setItem(BREAK_KEY, JSON.stringify(this.brk));
      PW.toast(`☕ 休息 ${min} 分钟，到点会提醒你`);
      PW.reload();
    },
    clearBreak() { this.brk = null; localStorage.removeItem(BREAK_KEY); },
    breakRemain() { return this.brk ? Math.max(0, (this.brk.endAt - Date.now()) / 1000) : 0; },
    /* 全局每秒调用 */
    step() {
      if (this.session && !this.session.paused && !this.finishing) {
        this.remain = (this.endAt - Date.now()) / 1000;
        document.title = `${PW.mmss(this.remain)} 专注中 · 个人工作台`;
        if (this.remain <= 0) this.finish();
      } else if (this.brk && !this.session) {
        document.title = `${PW.mmss(this.breakRemain())} 休息中 · 个人工作台`;
        if (this.breakRemain() <= 0 && !this.brk.done) this.breakEnd();
      } else if (!this.session) document.title = "个人工作台";
      const inBreak = !this.session && this.brk;
      const r = inBreak ? this.breakRemain() : this.remain;
      const frac = inBreak ? r / this.brk.total : this.remain / this.total;
      $$("[data-pomo-time]").forEach((el) => (el.textContent = PW.mmss(r)));
      if (this.session && !this.session.paused || inBreak) $$(".pomo-ring").forEach((el) => PW.setRing(el, frac));
      $$("[data-pomo-progress]").forEach((el) => el.style.setProperty("--fp", (this.elapsedFrac() * 100).toFixed(2) + "%"));
    },
    /* 番茄自然结束：记录，并问「这件事完成了吗」 */
    async finish() {
      this.finishing = true;
      const s = this.session;
      PW.chime();
      try { await PW.api.post("focus/stop", { session_id: s.id }); } catch (e) { /* 服务端可能已自动记完 */ }
      $$(".pomo-card").forEach((c) => c.classList.add("done-flash"));
      document.title = "个人工作台";
      const brk = +(PW.settings && PW.settings.break_minutes) || 5;
      const used = (s.task_pomos || 0) + 1;
      PW.modal({
        title: "🍅 完成一个番茄！", cls: "modal-choice",
        body: `<p class="pomo-done-q">${s.task_id ? `「${esc(s.title)}」完成了吗？` : `刚才专注了 ${s.planned} 分钟，接下来？`}</p>
          ${s.task_id ? `<p class="muted" style="font-size:12.5px;margin:0">这件事已经用了 🍅 ${used}${s.task_estimate ? " / 预计 " + s.task_estimate : ""}</p>` : ""}`,
        submit: s.task_id ? "完成 ✓" : "再来一个",
        cancelLabel: "稍后再说",
        extra: [
          ...(s.task_id ? [{ label: "再来一个", cls: "", onClick: () => PW.Pomo.begin(s.task_id) }] : []),
          { label: `休息 ${brk} 分钟`, cls: "", onClick: () => { PW.Pomo.startBreak(brk, s.task_id, s.title); return true; } },
        ],
        onSubmit: async () => {
          if (s.task_id) { await PW.api.post("tasks/done", { id: s.task_id, done: true }); PW.toast("✅ 已完成：" + s.title); }
          else await PW.Pomo.begin(null);
        },
        onClose: () => { this.finishing = false; PW.reload(); },
      });
    },
    breakEnd() {
      const b = this.brk;
      b.done = true;
      PW.chime();
      this.clearBreak();
      PW.modal({
        title: "☕ 休息结束", cls: "modal-choice",
        body: `<p class="pomo-done-q">${b.taskId ? `继续专注「${esc(b.title)}」？` : "开始下一个番茄？"}</p>`,
        submit: "开始专注",
        cancelLabel: "稍后",
        onSubmit: () => PW.Pomo.begin(b.taskId),
      });
    },
    /* 直接开始（当前没有在专注时） */
    async begin(taskId) {
      PW.unlockAudio();
      this.clearBreak();
      await PW.api.post("focus/start", { task_id: taskId || null, minutes: this.len || undefined });
    },
    /* 点某件事的 ▶：没在专注就开始；正在专注别的事就先确认怎么切换 */
    async start(taskId, title) {
      taskId = taskId ? +taskId : null;
      if (this.session && !this.isTask(taskId)) return this.confirmSwitch(taskId, title);
      if (this.session) return; // 已经在专注这件事
      await this.begin(taskId);
      PW.toast(`🍅 开始专注${title ? "「" + title + "」" : ""}`);
      PW.reload();
    },
    confirmSwitch(taskId, title) {
      const s = this.session;
      const mins = Math.floor((this.total - this.remain) / 60);
      const go = (mode) => async () => {
        PW.unlockAudio();
        const r = await PW.api.post("focus/switch", { task_id: taskId, mode, minutes: this.len || undefined });
        const st = r.stopped;
        PW.toast(st && st.status === "done" ? `已记录「${st.title}」${st.minutes} 分钟，开始专注「${r.focus.title}」`
          : mode === "cancel" ? `已放弃「${st ? st.title : ""}」，开始专注「${r.focus.title}」`
          : `「${st ? st.title : ""}」不足 1 分钟没有记录，开始专注「${r.focus.title}」`);
      };
      const short = (x) => { x = x || "自由专注"; return x.length > 9 ? x.slice(0, 9) + "…" : x; };
      PW.modal({
        title: "切换专注", cls: "modal-choice",
        body: `<p class="pomo-done-q">正在专注「${esc(s.title)}」，已进行 ${mins} 分钟。<br>切换到「${esc(title || "自由专注")}」？</p>
          ${mins < 1 ? `<p class="muted" style="font-size:12.5px;margin:0">不足 1 分钟的专注不会记录。</p>` : ""}`,
        submit: `结束「${short(s.title)}」并记录，开始「${short(title)}」`,
        extra: [{ label: `放弃「${short(s.title)}」，开始「${short(title)}」`, cls: "btn-danger", onClick: go("cancel") }],
        onSubmit: go("finish"),
      });
    },
    async act(action, btn) {
      PW.unlockAudio();
      if (action === "len") { this.len = +btn.dataset.n; return PW.reload(); }
      if (action === "start") return this.start(btn.dataset.task || null, btn.dataset.title || "");
      if (action === "skip-break") { this.clearBreak(); return PW.reload(); }
      if (action === "pause") await PW.api.post("focus/pause");
      if (action === "resume") await PW.api.post("focus/resume");
      if (action === "stop") {
        const r = await PW.api.post("focus/stop", {});
        PW.toast(r.session.status === "done" ? `✅ 已记录专注 ${r.session.minutes} 分钟` : "不足 1 分钟，这次没有记录");
      }
      if (action === "cancel") { await PW.api.post("focus/stop", { cancel: true }); PW.toast("已放弃这次专注"); }
      return PW.reload();
    },
    /* 大按钮组（番茄钟卡片 / 现在该做什么 / 待机） */
    buttons(startTask) {
      if (!this.session && this.brk) return `<button class="btn" data-focus="skip-break">${PW.icon("x")}跳过休息</button>`;
      if (!this.session) return `<button class="btn btn-primary" data-focus="start" ${startTask ? `data-task="${startTask}"` : ""}>${PW.icon("play")}开始</button>`;
      return `${this.session.paused ? `<button class="btn btn-primary" data-focus="resume">${PW.icon("play")}继续</button>` : `<button class="btn" data-focus="pause">${PW.icon("pause")}暂停</button>`}
        <button class="btn" data-focus="stop" title="结束并记录">${PW.icon("stop")}结束</button>
        <button class="icon-btn" data-focus="cancel" title="放弃，不记录">${PW.icon("x")}</button>`;
    },
    /* 任务行内的专注控件（今日待办 / 看板 / 列表） */
    taskControls(t) {
      if (t.status === "done") return "";
      if (this.isTask(t.id)) {
        const p = this.session.paused;
        return `<span class="fz-live ${p ? "paused" : ""}"><i></i><b class="num" data-pomo-time>${PW.mmss(this.remain)}</b></span>
          <button class="icon-btn sm fz-btn" data-focus="${p ? "resume" : "pause"}" title="${p ? "继续" : "暂停"}">${PW.icon(p ? "play" : "pause")}</button>
          <button class="icon-btn sm fz-btn" data-focus="stop" title="结束并记录">${PW.icon("stop")}</button>`;
      }
      return `<button class="icon-btn sm fz-btn" data-focus="start" data-task="${t.id}" data-title="${esc(t.title)}" title="为这件事开始专注">${PW.icon("play")}</button>`;
    },
    rowAttrs(t) { return this.isTask(t.id) ? `data-pomo-progress style="--fp:${(this.elapsedFrac() * 100).toFixed(1)}%"` : ""; },
    rowClass(t) { return this.isTask(t.id) ? "focusing" + (this.session.paused ? " paused" : "") : ""; },
  };
  /* 🍅 已用 / 预计 */
  PW.pomoBadge = (t) => (t.pomos || (t.estimate && t.estimate > 1) ? `<span class="pomo-count" title="已用番茄 / 预计番茄">🍅 ${t.pomos || 0}/${t.estimate || 1}</span>` : "");

  PW.setInboxBadge = (n) => {
    const b = $("#inboxCount");
    if (!b) return;
    b.textContent = n || "";
    b.hidden = !n;
  };

  /* ---------------- 路由与刷新 ---------------- */
  PW.views = {};
  PW.register = (name, view) => (PW.views[name] = view);
  PW.settings = {};
  /* 侧栏分组；生活模块用 PW.registerModule 自己加进来 */
  PW.NAV = [
    { id: "eff", title: "效率", items: [["today", "今日焦点", "sun"], ["tasks", "待办与项目", "kanban"], ["goals", "目标拆解", "target"],
      ["habits", "习惯打卡", "flame"], ["notes", "随手记", "note"]] },
    { id: "life", title: "生活", items: [] },
    { id: "review", title: "回顾", items: [["report", "简报复盘", "chart"]] },
  ];
  PW.modules = [];            // [{key, name, icon, group}]
  PW.homeCards = {};          // key -> {title, render(data, today) -> html, bind?(cardEl, data)}
  PW.shareBlocks = {};        // key -> {label, load(kind), height(data, kind), draw(kit, y, h, data, kind)}
  PW.registerModule = (m) => {
    PW.modules.push(m);
    const g = PW.NAV.find((x) => x.id === (m.group || "life"));
    g.items.push([m.key, m.name, m.icon, true]);
  };
  PW.serverModules = null;    // 服务端实际加载的模块；前端有脚本但服务端没有的模块不显示
  PW.moduleHidden = (key) => (PW.serverModules && !PW.serverModules.includes(key)) || String(PW.settings.modules_hidden || "").split(",").includes(key);
  PW.homeModules = () => String(PW.settings.home_modules || "").split(",").filter((k) => k && !PW.moduleHidden(k) && PW.homeCards[k]);
  PW.rev = null;
  PW.pending = false;
  let loading = false;
  let queued = false;

  const parseHash = () => {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const name = PW.views[parts[0]] ? parts[0] : "today";
    return { name, params: parts.slice(1).map(decodeURIComponent) };
  };

  PW.busy = () => {
    if ($("#modal").classList.contains("open")) return true;
    const a = document.activeElement;
    return !!(a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && a.type !== "checkbox" && a.type !== "range")) && a.value.trim());
  };
  PW.flushPending = () => { if (PW.pending && !PW.busy()) { PW.pending = false; PW.reload(); } };

  // 页面自己写入后同步版本号；如果期间还有别处（CLI / Agent）的写入，就顺便刷新
  PW.syncRev = async () => {
    try {
      const before = PW.rev;
      const r = await PW.api.get("rev");
      if (before !== null && r.rev - before > 1) PW.reload(); else PW.rev = r.rev;
    } catch (e) { /* 离线时忽略 */ }
  };

  /* /api/rev 带回版本号、进行中的专注、收件箱数、设置：同步到全局 */
  function applyRev(r) {
    PW.rev = r.rev;
    PW.setInboxBadge(r.inbox);
    if (r.settings) {
      const navChanged = r.settings.modules_hidden !== PW.settings.modules_hidden;
      PW.settings = r.settings;
      if (navChanged) renderNav();
    }
    PW.Pomo.sync(r.focus);
  }

  /* ---------------- 侧栏：分组、可折叠、可收成图标栏 ---------------- */
  const navCollapsed = () => new Set(JSON.parse(localStorage.getItem("pwb-nav-collapsed") || "[]"));
  function renderNav() {
    const closed = navCollapsed();
    const item = ([n, label, ic]) => `<a href="#/${n}" data-name="${n}" title="${label}" class="${n === PW.current ? "active" : ""}">${PW.icon(ic)}<span>${label}</span></a>`;
    $("#nav").innerHTML = PW.NAV.map((g) => {
      const items = g.items.filter(([n, , , isMod]) => !(isMod && PW.moduleHidden(n)));
      if (!items.length) return "";
      return `<div class="nav-group ${closed.has(g.id) ? "closed" : ""}" data-group="${g.id}">
        <button type="button" class="nav-gt" data-toggle-group="${g.id}"><span>${g.title}</span>${PW.icon("down")}</button>
        <div class="nav-items">${items.map(item).join("")}</div></div>`;
    }).join("") + `<div class="nav-group nav-bottom">${item(["settings", "主题与设置", "palette"])}</div>`;
  }
  PW.renderNav = renderNav;

  async function show(first) {
    const { name, params } = parseHash();
    const view = PW.views[name];
    const el = $("#view");
    if (loading) { queued = queued === "first" || first ? "first" : "soft"; return; }
    loading = true;
    try {
      const switching = PW.current !== name;
      if (switching && PW.current && PW.views[PW.current].leave) PW.views[PW.current].leave();
      PW.current = name;
      document.body.classList.toggle("standby-mode", name === "standby");
      $$("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.name === name));
      $("#pageTitle").textContent = view.title;
      const [data, rev] = await Promise.all([view.load(params), PW.api.get("rev").catch(() => null)]);
      if (rev) applyRev(rev);
      const keep = switching ? null : { top: el.scrollTop, inner: $$(".card-body", el).map((b) => b.scrollTop) };
      el.classList.remove("enter");
      view.render(el, data, params);
      if (first || switching) { void el.offsetWidth; el.classList.add("enter"); el.scrollTop = 0; }
      if (keep) { el.scrollTop = keep.top; $$(".card-body", el).forEach((b, i) => (b.scrollTop = keep.inner[i] || 0)); }
      $("#pageSub").textContent = view.sub ? view.sub(data) : "";
      PW.animate(el);
      $("#syncState").textContent = "本地数据 · " + PW.hm(new Date()) + " 已更新";
    } catch (e) {
      el.innerHTML = `<div class="card"><div class="empty">加载失败：${esc(e.message)}<br>工作台服务好像没在运行：对 Tokeny 说「打开个人工作台」，再刷新这个页面。</div></div>`;
      $("#syncState").textContent = "服务未连接";
    } finally {
      loading = false;
      if (queued) { const f = queued === "first"; queued = false; show(f); }
    }
  }
  PW.reload = () => {
    if (PW.busy()) { PW.pending = true; return; }
    return show(false);
  };
  PW.go = (hash) => { if (location.hash === hash) show(true); else location.hash = hash; };

  async function poll() {
    if (document.hidden) return;
    try {
      const r = await PW.api.get("rev");
      $("#syncState").textContent = "本地数据 · " + PW.hm(new Date()) + " 已同步";
      const changed = PW.rev !== null && r.rev !== PW.rev;
      applyRev(r);
      if (changed) PW.reload();
    } catch (e) {
      $("#syncState").textContent = "服务未连接";
    }
  }

  PW.start = () => {
    // 刷新页面时浏览器会恢复上次的滚动位置；工作台每次都从顶部开始
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("load", () => { $("#view").scrollTop = 0; });
    PW.Pomo.loadBreak();
    renderNav();
    PW.api.get("modules").then((r) => { PW.serverModules = r.items.map((m) => m.key); renderNav(); }).catch(() => {});
    $("#nav").addEventListener("click", (e) => {
      const g = e.target.closest("[data-toggle-group]");
      if (!g) return;
      const set = navCollapsed();
      const id = g.dataset.toggleGroup;
      set.has(id) ? set.delete(id) : set.add(id);
      localStorage.setItem("pwb-nav-collapsed", JSON.stringify([...set]));
      g.parentElement.classList.toggle("closed", set.has(id));
    });
    const applyMini = (on) => { document.body.classList.toggle("side-mini", on); localStorage.setItem("pwb-side-mini", on ? "1" : ""); };
    applyMini(localStorage.getItem("pwb-side-mini") === "1");
    $("#sideToggle").innerHTML = PW.icon("sidebar");
    $("#sideToggle").onclick = () => applyMini(!document.body.classList.contains("side-mini"));
    // 所有 data-focus 按钮（▶ 开始 / 暂停 / 继续 / 结束 / 放弃）统一在这里处理，视图自己的点击不会再收到
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-focus]");
      if (!b || b.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      PW.Pomo.act(b.dataset.focus, b).catch(PW.fail);
    }, true);
    $("#themeDots").innerHTML = PW.THEMES.map((t) => `<button class="theme-dot ${t.id === PW.theme() ? "on" : ""}" data-theme="${t.id}"
      style="--a:${t.a};--b:${t.b}" title="${t.name}"></button>`).join("");
    $("#themeDots").onclick = (e) => { const b = e.target.closest(".theme-dot"); if (b) PW.setTheme(b.dataset.theme, { flash: true }); };
    $("#themeNext").innerHTML = PW.icon("palette");
    $("#themeNext").onclick = () => {
      const i = PW.THEMES.findIndex((t) => t.id === PW.theme());
      PW.setTheme(PW.THEMES[(i + 1) % PW.THEMES.length].id, { flash: true });
    };
    $("#refreshBtn").innerHTML = PW.icon("refresh");
    $("#refreshBtn").onclick = () => show(false);
    $("#shareBtn").innerHTML = PW.icon("share");
    $("#shareBtn").onclick = () => PW.openShare("day");
    $("#standbyBtn").innerHTML = PW.icon("monitor");
    $("#standbyBtn").onclick = () => PW.go("#/standby");
    $("#inboxBtn").insertAdjacentHTML("afterbegin", PW.icon("inbox"));
    $("#inboxBtn").onclick = () => PW.openInbox();
    $("#byTokeny").href = PW.link("footer");
    $("#capture").onsubmit = async (e) => {
      e.preventDefault();
      const input = $("#captureInput");
      const text = input.value.trim();
      if (!text) return;
      try {
        if ($("#captureKind").value === "task") {
          await PW.api.post("tasks", { title: text, plan_date: PW.today() });
          PW.toast("已加入今日待办");
        } else {
          await PW.api.post("notes", { content: text });
          PW.toast("已记下 ✍");
        }
        input.value = "";
        input.blur();
        PW.reload();
      } catch (err) { PW.fail(err); }
    };
    $("#captureKind").onchange = (e) => ($("#captureInput").placeholder = e.target.value === "task" ? "加一条今日待办，回车保存" : "随手记一笔，回车保存（#标签）");
    document.addEventListener("focusout", () => setTimeout(PW.flushPending, 50));
    window.addEventListener("hashchange", () => show(true));
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
    setInterval(poll, 30000);
    setInterval(() => {
      PW.Pomo.step();
      const v = PW.views[PW.current];
      if (v && v.tick) v.tick(PW.now());
    }, 1000);
    document.addEventListener("pointerdown", PW.unlockAudio, { once: true });
    show(true);
  };
})();
