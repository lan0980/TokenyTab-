<script>
"use strict";
/* ============================================================
   TokenyTab · 内置工作台（workbench）前端
   全部逻辑在一个文件内：接口层、工具、图标、提示音、番茄钟、路由、模块注册
   ============================================================ */

/* ---------------- 接口层 ---------------- */
const PW = window.PW = {};

PW.api = {
  async get(path, params) {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    const r = await fetch("/api/" + path + qs);
    if (!r.ok) throw new Error("GET " + path + " → " + r.status);
    return r.json();
  },
  async post(path, body) {
    const r = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    if (!r.ok) throw new Error("POST " + path + " → " + r.status);
    return r.json();
  },
  async patch(path, body) {
    const r = await fetch("/api/" + path, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    if (!r.ok) throw new Error("PATCH " + path + " → " + r.status);
    return r.json();
  },
  async del(path) {
    const r = await fetch("/api/" + path, { method: "DELETE" });
    if (!r.ok) throw new Error("DELETE " + path + " → " + r.status);
    return r.json();
  },
};

/* ---------------- 时间工具 ---------------- */
PW.now = () => new Date();
PW.today = () => PW.now().toISOString().slice(0, 10);
PW.addDays = (d, n) => new Date(d.getTime() + n * 86400000);
PW.ymd = (d) => d.toISOString().slice(0, 10);
PW.hm = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getHours()) + ":" + p(d.getMinutes());
};
PW.mmss = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getMinutes()) + ":" + p(d.getSeconds());
};
// 固定演示时间 ?clock=15:12 —— 让「现在该做什么」规则在演示时稳定可复现
PW.clockFix = () => {
  const m = new URLSearchParams(location.search).get("clock");
  if (!m) return null;
  const [hh, mm] = m.split(":").map(Number);
  const d = PW.now();
  d.setHours(hh, mm, 0, 0);
  return d;
};

/* 「现在该做什么」：根据当前时间给出下一步建议 */
PW.nowNext = () => {
  const d = PW.clockFix() || PW.now();
  const h = d.getHours();
  const hm = PW.hm(d);
  if (h >= 22 || h < 6) return { t: "night", label: "夜深了，该睡了", detail: hm + " · 明早见" };
  if (h >= 18) return { t: "evening", label: "晚间收尾", detail: hm + " · 复盘今天" };
  if (h >= 12) return { t: "noon", label: "午间小憩", detail: hm + " · 休息 15 分钟" };
  if (h >= 9) return { t: "morning", label: "上午专注", detail: hm + " · 番茄钟开跑" };
  return { t: "early", label: "清晨起步", detail: hm + " · 今日清单" };
};

/* ---------------- 图标（内联 SVG） ---------------- */
const ICONS = {
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/><line x1="17" y1="17" x2="22" y2="17"/></svg>',
  smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  shopping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11"/><path d="M17.5 6.5v11"/><path d="M3 9v6"/><path d="M21 9v6"/><path d="M9 12h6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
  trending: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
  zap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
};

/* ---------------- 主题 ---------------- */
PW.THEMES = [
  { id: "aurora", name: "极光", desc: "默认主题 · 蓝紫渐变",
    vars: {
      "--bg": "#0b1020", "--bg-solid": "#0d1526", "--bg-2": "#111a30",
      "--card": "rgba(255,255,255,.055)", "--card-border": "rgba(255,255,255,.11)",
      "--card-shadow": "0 10px 34px rgba(0,0,0,.42)", "--card-blur": "14px", "--card-bw": "1px",
      "--text": "#e8ecf8", "--text-2": "#aab4cf", "--muted": "#7d88a8",
      "--accent": "#6c8cff", "--accent-soft": "rgba(108,140,255,.16)", "--accent-ink": "#0b1020",
      "--ok": "#3ddc97", "--warn": "#ffb84d", "--danger": "#ff6b81",
      "--ring-track": "rgba(255,255,255,.09)", "--ring-a": "#6c8cff", "--ring-b": "#b46cf5",
      "--line": "rgba(255,255,255,.085)", "--input-bg": "rgba(255,255,255,.05)",
      "--glow": "0 0 26px rgba(108,140,255,.35)", "--num-glow": "0 0 18px rgba(108,140,255,.28)",
      "--clock-color": "#e8ecf8", "--clock-spacing": ".02em", "--w-clock": "650",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "18px", "--radius-sm": "12px", "--pill": "999px", "--gap": "18px",
    } },
  { id: "ink", name: "墨韵", desc: "宣纸 · 墨色 · 朱砂",
    vars: {
      "--bg": "#f4f0e6", "--bg-solid": "#faf7ef", "--bg-2": "#efe9d9",
      "--card": "rgba(255,253,247,.72)", "--card-border": "rgba(60,45,30,.16)",
      "--card-shadow": "0 8px 26px rgba(60,45,30,.12)", "--card-blur": "6px", "--card-bw": "1px",
      "--text": "#2b2318", "--text-2": "#5c4f3a", "--muted": "#8a7a5f",
      "--accent": "#b03a2e", "--accent-soft": "rgba(176,58,46,.12)", "--accent-ink": "#faf7ef",
      "--ok": "#3a7d44", "--warn": "#c98a2b", "--danger": "#a83232",
      "--ring-track": "rgba(60,45,30,.12)", "--ring-a": "#b03a2e", "--ring-b": "#6d4c2f",
      "--line": "rgba(60,45,30,.14)", "--input-bg": "rgba(255,253,247,.6)",
      "--glow": "none", "--num-glow": "none",
      "--clock-color": "#2b2318", "--clock-spacing": ".04em", "--w-clock": "500",
      "--font-head": "'STKaiti','KaiTi','PingFang SC',serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "14px", "--radius-sm": "10px", "--pill": "999px", "--gap": "16px",
    } },
  { id: "peach", name: "桃夭", desc: "暖粉 · 奶油",
    vars: {
      "--bg": "#fff3ec", "--bg-solid": "#fffaf5", "--bg-2": "#ffe8dc",
      "--card": "rgba(255,255,255,.66)", "--card-border": "rgba(255,120,110,.22)",
      "--card-shadow": "0 10px 30px rgba(255,120,110,.16)", "--card-blur": "10px", "--card-bw": "1px",
      "--text": "#4a2c22", "--text-2": "#7a5142", "--muted": "#a37966",
      "--accent": "#ff6b5e", "--accent-soft": "rgba(255,107,94,.14)", "--accent-ink": "#fffaf5",
      "--ok": "#3aa76d", "--warn": "#e8a33d", "--danger": "#e05a4e",
      "--ring-track": "rgba(255,120,110,.16)", "--ring-a": "#ff6b5e", "--ring-b": "#ff4f8b",
      "--line": "rgba(255,120,110,.18)", "--input-bg": "rgba(255,255,255,.55)",
      "--glow": "0 0 22px rgba(255,107,94,.28)", "--num-glow": "0 0 16px rgba(255,107,94,.22)",
      "--clock-color": "#4a2c22", "--clock-spacing": ".03em", "--w-clock": "600",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "20px", "--radius-sm": "14px", "--pill": "999px", "--gap": "18px",
    } },
  { id: "mint", name: "薄荷", desc: "清新绿 · 白",
    vars: {
      "--bg": "#eef7f0", "--bg-solid": "#f7fcf8", "--bg-2": "#e2f2e6",
      "--card": "rgba(255,255,255,.7)", "--card-border": "rgba(40,120,80,.18)",
      "--card-shadow": "0 8px 26px rgba(40,120,80,.1)", "--card-blur": "8px", "--card-bw": "1px",
      "--text": "#1f3a2c", "--text-2": "#3d5c4a", "--muted": "#6f8a78",
      "--accent": "#2f9e6e", "--accent-soft": "rgba(47,158,110,.14)", "--accent-ink": "#f7fcf8",
      "--ok": "#2f9e6e", "--warn": "#d99a2b", "--danger": "#d9534f",
      "--ring-track": "rgba(40,120,80,.14)", "--ring-a": "#2f9e6e", "--ring-b": "#57c98f",
      "--line": "rgba(40,120,80,.14)", "--input-bg": "rgba(255,255,255,.55)",
      "--glow": "none", "--num-glow": "none",
      "--clock-color": "#1f3a2c", "--clock-spacing": ".02em", "--w-clock": "600",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "16px", "--radius-sm": "11px", "--pill": "999px", "--gap": "16px",
    } },
  { id: "neon", name: "霓虹", desc: "赛博朋克 · 暗底荧光",
    vars: {
      "--bg": "#07080f", "--bg-solid": "#0b0d16", "--bg-2": "#0e1120",
      "--card": "rgba(255,255,255,.04)", "--card-border": "rgba(0,255,200,.28)",
      "--card-shadow": "0 0 34px rgba(0,255,200,.18)", "--card-blur": "12px", "--card-bw": "1px",
      "--text": "#d8f6ee", "--text-2": "#8fdcc9", "--muted": "#5f8f83",
      "--accent": "#00ffc8", "--accent-soft": "rgba(0,255,200,.14)", "--accent-ink": "#07080f",
      "--ok": "#00e676", "--warn": "#ffd166", "--danger": "#ff4d6d",
      "--ring-track": "rgba(0,255,200,.12)", "--ring-a": "#00ffc8", "--ring-b": "#7c4dff",
      "--line": "rgba(0,255,200,.18)", "--input-bg": "rgba(255,255,255,.04)",
      "--glow": "0 0 24px rgba(0,255,200,.4)", "--num-glow": "0 0 20px rgba(0,255,200,.35)",
      "--clock-color": "#d8f6ee", "--clock-spacing": ".02em", "--w-clock": "700",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "16px", "--radius-sm": "11px", "--pill": "999px", "--gap": "16px",
    } },
  { id: "sakura", name: "樱花", desc: "粉白 · 柔和",
    vars: {
      "--bg": "#fdf2f6", "--bg-solid": "#fff8fa", "--bg-2": "#fbe7ee",
      "--card": "rgba(255,255,255,.66)", "--card-border": "rgba(220,100,140,.2)",
      "--card-shadow": "0 10px 30px rgba(220,100,140,.12)", "--card-blur": "10px", "--card-bw": "1px",
      "--text": "#4a2438", "--text-2": "#7a4a5e", "--muted": "#a87a8c",
      "--accent": "#e0558a", "--accent-soft": "rgba(224,85,138,.13)", "--accent-ink": "#fff8fa",
      "--ok": "#3aa76d", "--warn": "#d99a2b", "--danger": "#d9534f",
      "--ring-track": "rgba(220,100,140,.16)", "--ring-a": "#e0558a", "--ring-b": "#f78fb3",
      "--line": "rgba(220,100,140,.16)", "--input-bg": "rgba(255,255,255,.55)",
      "--glow": "0 0 20px rgba(224,85,138,.22)", "--num-glow": "0 0 14px rgba(224,85,138,.18)",
      "--clock-color": "#4a2438", "--clock-spacing": ".03em", "--w-clock": "600",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "20px", "--radius-sm": "14px", "--pill": "999px", "--gap": "18px",
    } },
  { id: "sand", name: "沙丘", desc: "沙漠 · 大地色",
    vars: {
      "--bg": "#f2e8d5", "--bg-solid": "#faf4e8", "--bg-2": "#e8dcc4",
      "--card": "rgba(255,252,244,.7)", "--card-border": "rgba(140,100,60,.2)",
      "--card-shadow": "0 8px 26px rgba(140,100,60,.12)", "--card-blur": "8px", "--card-bw": "1px",
      "--text": "#3d2e1c", "--text-2": "#6b543a", "--muted": "#96805f",
      "--accent": "#c0762f", "--accent-soft": "rgba(192,118,47,.14)", "--accent-ink": "#faf4e8",
      "--ok": "#6a8f3a", "--warn": "#d99a2b", "--danger": "#b04a3a",
      "--ring-track": "rgba(140,100,60,.14)", "--ring-a": "#c0762f", "--ring-b": "#8a5a2b",
      "--line": "rgba(140,100,60,.14)", "--input-bg": "rgba(255,252,244,.55)",
      "--glow": "none", "--num-glow": "none",
      "--clock-color": "#3d2e1c", "--clock-spacing": ".04em", "--w-clock": "550",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "14px", "--radius-sm": "10px", "--pill": "999px", "--gap": "16px",
    } },
  { id: "ocean", name: "深海", desc: "深蓝 · 青绿",
    vars: {
      "--bg": "#06121f", "--bg-solid": "#0a1a2c", "--bg-2": "#0d2236",
      "--card": "rgba(255,255,255,.05)", "--card-border": "rgba(100,200,220,.22)",
      "--card-shadow": "0 10px 34px rgba(0,20,40,.5)", "--card-blur": "14px", "--card-bw": "1px",
      "--text": "#dceef5", "--text-2": "#9fc3d4", "--muted": "#6f93a8",
      "--accent": "#38bdf8", "--accent-soft": "rgba(56,189,248,.16)", "--accent-ink": "#06121f",
      "--ok": "#34d399", "--warn": "#fbbf24", "--danger": "#f87171",
      "--ring-track": "rgba(100,200,220,.14)", "--ring-a": "#38bdf8", "--ring-b": "#2dd4bf",
      "--line": "rgba(100,200,220,.16)", "--input-bg": "rgba(255,255,255,.05)",
      "--glow": "0 0 24px rgba(56,189,248,.3)", "--num-glow": "0 0 18px rgba(56,189,248,.24)",
      "--clock-color": "#dceef5", "--clock-spacing": ".02em", "--w-clock": "650",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "18px", "--radius-sm": "12px", "--pill": "999px", "--gap": "18px",
    } },
  { id: "forest", name: "森林", desc: "深绿 · 木色",
    vars: {
      "--bg": "#0e1f17", "--bg-solid": "#122819", "--bg-2": "#163021",
      "--card": "rgba(255,255,255,.05)", "--card-border": "rgba(120,200,140,.2)",
      "--card-shadow": "0 10px 32px rgba(0,30,15,.5)", "--card-blur": "12px", "--card-bw": "1px",
      "--text": "#dff0e2", "--text-2": "#a3c4ab", "--muted": "#6f8f78",
      "--accent": "#4ade80", "--accent-soft": "rgba(74,222,128,.14)", "--accent-ink": "#0e1f17",
      "--ok": "#4ade80", "--warn": "#fbbf24", "--danger": "#f87171",
      "--ring-track": "rgba(120,200,140,.14)", "--ring-a": "#4ade80", "--ring-b": "#a3e635",
      "--line": "rgba(120,200,140,.16)", "--input-bg": "rgba(255,255,255,.05)",
      "--glow": "0 0 22px rgba(74,222,128,.28)", "--num-glow": "0 0 16px rgba(74,222,128,.22)",
      "--clock-color": "#dff0e2", "--clock-spacing": ".02em", "--w-clock": "650",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "16px", "--radius-sm": "11px", "--pill": "999px", "--gap": "16px",
    } },
  { id: "candy", name: "糖果", desc: "多彩 · 活泼",
    vars: {
      "--bg": "#fef9f2", "--bg-solid": "#fffdf9", "--bg-2": "#fdf0e3",
      "--card": "rgba(255,255,255,.7)", "--card-border": "rgba(255,150,90,.24)",
      "--card-shadow": "0 10px 30px rgba(255,150,90,.14)", "--card-blur": "10px", "--card-bw": "1px",
      "--text": "#4a3320", "--text-2": "#7a5a3a", "--muted": "#a3856a",
      "--accent": "#ff8c42", "--accent-soft": "rgba(255,140,66,.14)", "--accent-ink": "#fffdf9",
      "--ok": "#3aa76d", "--warn": "#d99a2b", "--danger": "#e05a4e",
      "--ring-track": "rgba(255,150,90,.16)", "--ring-a": "#ff8c42", "--ring-b": "#ff5e8a",
      "--line": "rgba(255,150,90,.16)", "--input-bg": "rgba(255,255,255,.55)",
      "--glow": "0 0 20px rgba(255,140,66,.22)", "--num-glow": "0 0 14px rgba(255,140,66,.18)",
      "--clock-color": "#4a3320", "--clock-spacing": ".03em", "--w-clock": "600",
      "--font-head": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-ui": "'PingFang SC','Microsoft YaHei',sans-serif",
      "--font-num": "'JetBrains Mono','SF Mono',monospace",
      "--radius": "20px", "--radius-sm": "14px", "--pill": "999px", "--gap": "18px",
    } },
];

PW.setTheme = (id) => {
  const t = PW.THEMES.find((x) => x.id === id);
  if (!t) return;
  document.documentElement.setAttribute("data-theme", t.id);
  localStorage.setItem("pwb-theme", t.id);
};
PW.applyServerTheme = (id) => PW.setTheme(id);

/* ---------------- 提示音（WebAudio，无外部文件） ---------------- */
PW.chime = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    [880, 1108.73, 1318.51].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.16, t + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.5);
      o.connect(g); g.connect(ctx.destination);
      o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.55);
    });
  } catch (e) { /* 无音频环境时静默 */ }
};

/* ---------------- 番茄钟引擎 ---------------- */
PW.Pomo = {
  focusMin: 25, breakMin: 5, longBreakMin: 15, longEvery: 4,
  state: "idle", // idle | focus | break
  remain: 0, total: 0, cycle: 0, taskId: null,
  el: null, ringEl: null, ringC: 0,
  get active() { return this.state !== "idle"; },
  start(taskId) {
    this.stop();
    this.taskId = taskId || null;
    this.state = "focus"; this.cycle = 0;
    this.total = this.focusMin * 60; this.remain = this.total;
    this._save();
    this.render();
  },
  pause() { if (this.state === "idle") return; this._save(); this.render(); },
  resume() {
    if (this.state === "idle") return;
    this.state = this.state === "break" ? "break" : "focus";
    this._save(); this.render();
  },
  stop() {
    this.state = "idle"; this.remain = 0; this.total = 0;
    this.taskId = null; localStorage.removeItem("pwb-break");
    this.render();
  },
  step() {
    if (this.state === "idle") return;
    this.remain--;
    if (this.remain <= 0) this._finish();
    else this.render();
  },
  _finish() {
    const wasBreak = this.state === "break";
    this.state = wasBreak ? "idle" : "break";
    if (!wasBreak) {
      this.cycle++;
      this.total = (this.cycle % this.longEvery === 0) ? this.longBreakMin * 60 : this.breakMin * 60;
      this.remain = this.total;
      this._save();
      PW.chime();
    } else {
      this.remain = 0; this.total = 0;
      this.render();
    }
    this.render();
  },
  _save() {
    if (this.state === "break") {
      localStorage.setItem("pwb-break", JSON.stringify({ remain: this.remain, total: this.total, cycle: this.cycle }));
    }
  },
  _restore() {
    try {
      const b = JSON.parse(localStorage.getItem("pwb-break") || "null");
      if (b && b.remain > 0) {
        this.state = "break"; this.remain = b.remain; this.total = b.total; this.cycle = b.cycle || 0;
      }
    } catch (e) {}
  },
  render() {
    if (!this.el) return;
    const mm = Math.floor(this.remain / 60), ss = this.remain % 60;
    const t = String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
    this.el.querySelector(".pomo-time").textContent = t;
    const pct = this.total ? (this.total - this.remain) / this.total : 0;
    if (this.ringEl) {
      const C = this.ringC || (this.ringC = 2 * Math.PI * 42);
      this.ringEl.style.strokeDasharray = C;
      this.ringEl.style.strokeDashoffset = C * (1 - pct);
    }
    this.el.querySelector(".pomo-state").textContent =
      this.state === "idle" ? "未开始" : this.state === "focus" ? "专注中 · " + (this.taskId || "无任务") : "休息中";
    this.el.querySelector(".pomo-state").className = "pomo-state" + (this.state === "break" ? " pomo-break" : "");
  },
};

/* ---------------- 模块注册 ---------------- */
PW.modules = {};
PW.register = (name, fn) => { PW.modules[name] = fn; };
PW.registerModule = (mod) => { PW.modules[mod.key] = mod; };

/* ---------------- 导航（侧栏） ---------------- */
PW.NAV = [
  { group: "效率", items: [
    { key: "today", label: "今日焦点", icon: "clock" },
    { key: "tasks", label: "任务看板", icon: "list" },
    { key: "goals", label: "目标拆解", icon: "target" },
    { key: "habits", label: "习惯打卡", icon: "heart" },
    { key: "notes", label: "随手记", icon: "book" },
    { key: "report", label: "每日简报", icon: "trending" },
    { key: "settings", label: "设置", icon: "gear" },
  ] },
  { group: "生活", items: [
    { key: "shop", label: "购物清单", icon: "shopping" },
    { key: "bookmarks", label: "收藏夹", icon: "folder" },
    { key: "media", label: "读书影视", icon: "film" },
    { key: "mood", label: "心情日记", icon: "smile" },
    { key: "money", label: "记账", icon: "wallet" },
    { key: "fitness", label: "健身", icon: "dumbbell" },
  ] },
  { group: "回顾", items: [
    { key: "inbox", label: "收件箱", icon: "mail" },
    { key: "standby", label: "副屏待机", icon: "moon" },
  ] },
];

/* ---------------- 首页卡片机制 ---------------- */
PW.homeCards = {};
PW.homeCards.register = (key, fn) => { PW.homeCards[key] = fn; };

/* ---------------- 分享区块机制 ---------------- */
PW.shareBlocks = {};
PW.shareBlocks.register = (key, fn) => { PW.shareBlocks[key] = fn; };

/* ---------------- 路由 ---------------- */
function route() {
  const h = location.hash.replace(/^#\/?/, "") || "today";
  const view = document.querySelector(".view");
  if (!view) return;
  view.innerHTML = "";
  const fn = PW.modules[h];
  if (fn) fn(view);
  else PW.modules.today(view);
  document.querySelectorAll(".sidebar a").forEach((a) => {
    a.classList.toggle("on", a.dataset.key === h);
  });
}
window.addEventListener("hashchange", route);

/* ---------------- 通用 UI ---------------- */
PW.toast = (msg, isErr) => {
  let t = document.querySelector(".toast");
  if (!t) {
    t = document.createElement("div");
    t.className = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = "toast" + (isErr ? " err" : "");
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove("show"), 2400);
};

PW.modal = (html) => {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = '<div class="card">' + html + '</div>';
  m.addEventListener("click", (e) => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  return m;
};

PW.fields = (fields) => {
  return fields.map((f) => {
    const lbl = f.label ? '<label>' + f.label + '</label>' : '';
    if (f.type === "select") {
      const opts = f.options.map((o) => '<option value="' + o.value + '"' + (o.value === f.value ? ' selected' : '') + '>' + o.label + '</option>').join('');
      return '<div class="field">' + lbl + '<select class="input">' + opts + '</select></div>';
    }
    if (f.type === "textarea") {
      return '<div class="field">' + lbl + '<textarea class="input">' + (f.value || '') + '</textarea></div>';
    }
    return '<div class="field">' + lbl + '<input class="input" type="' + (f.type || 'text') + '" value="' + (f.value || '') + '"></div>';
  }).join('');
};

/* ---------------- 拖拽排序（通用） ---------------- */
PW.sortable = (el, opts) => {
  let drag = null;
  el.addEventListener("dragstart", (e) => {
    drag = e.target.closest("[draggable]");
    if (drag) { drag.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; }
  });
  el.addEventListener("dragover", (e) => {
    e.preventDefault();
    const over = e.target.closest("[draggable]");
    if (over && over !== drag) over.classList.add("drop-over");
  });
  el.addEventListener("dragleave", (e) => {
    const over = e.target.closest("[draggable]");
    if (over) over.classList.remove("drop-over");
  });
  el.addEventListener("drop", (e) => {
    e.preventDefault();
    const over = e.target.closest("[draggable]");
    if (over && over !== drag) {
      const rect = over.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      el.insertBefore(drag, after ? over.nextSibling : over);
    }
    if (drag) drag.classList.remove("dragging");
    over && over.classList.remove("drop-over");
    drag = null;
    opts && opts.onChange && opts.onChange(el);
  });
};

/* ---------------- 启动 ---------------- */
(async function init() {
  PW.Pomo._restore();
  PW.Pomo.render();
  const saved = localStorage.getItem("pwb-theme");
  if (saved) PW.setTheme(saved);
  route();
  setInterval(PW.Pomo.step, 1000);
  setInterval(poll, 30000);
})();

async function poll() {
  try {
    const d = await PW.api.get("status");
    if (d && d.theme) PW.applyServerTheme(d.theme);
  } catch (e) {}
}
</script>