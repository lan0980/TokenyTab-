/* 分享卡片：用 Canvas 画「我的今天 / 我的本周」，配色、字体、圆角、卡片质感跟随主题；
   3:4（1080×1440，小红书）和 9:16（1080×1920）；下载 PNG / 复制到剪贴板；可选附带下载二维码（默认关）。 */
(function () {
  "use strict";
  const { esc, icon } = PW;
  const W = 1080;
  const PAD = 72;
  const GAP = 26;

  /* 背景与装饰（Canvas 画不了 CSS 渐变串，按主题单独描述） */
  const BG = {
    space: { base: "#070b1a", blobs: [[0.1, 0.0, "#1d2f7a", 0.75], [0.95, 0.05, "#0b5263", 0.6], [0.7, 1.02, "#3b1d70", 0.7]], deco: "stars", glow: true },
    mecha: { lin: ["#17181a", "#0e0f10"], deco: "grid", grid: "rgba(255,255,255,0.045)", shape: "cut" },
    cyber: { base: "#0a0514", blobs: [[0.9, 0.0, "rgba(255,46,151,0.45)", 0.6], [0.0, 1.0, "rgba(0,240,255,0.32)", 0.6]], deco: "grid", grid: "rgba(255,46,151,0.08)", scan: true, glow: true },
    business: { base: "#f4f4f5" },
    sakura: { base: "#fff7f2", blobs: [[0.05, 0.0, "#ffdbe4", 0.55], [1.0, 1.0, "#ffe6d6", 0.55]], deco: "petals" },
    mint: { base: "#f6f4ec", deco: "dots" },
    morandi: { lin: ["#e7e1ea", "#e6dfd9", "#ded4c7"], deco: "noise" },
    peach: { lin: ["#ffe0c7", "#ffbfae", "#fba8c0", "#d3b1f4"] },
    forest: { base: "#0f1e18", blobs: [[0.0, 0.0, "#1f4334", 0.7], [1.0, 1.0, "#173a2e", 0.6]] },
    journal: { base: "#f2e8d5", deco: "lines", shape: "tape" },
  };

  /* 从主题读设计令牌（把 var()/color-mix 统一解析成 rgb） */
  function themeTokens(theme) {
    const host = document.createElement("div");
    host.dataset.theme = theme;
    host.style.cssText = "position:absolute;left:-9999px;top:0;width:10px;height:10px";
    const probe = document.createElement("span");
    host.appendChild(probe);
    document.body.appendChild(host);
    const cs = getComputedStyle(host);
    const v = (n) => cs.getPropertyValue(n).trim();
    const color = (n) => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
    const t = {
      text: color("--text"), text2: color("--text-2"), muted: color("--muted"), accent: color("--accent"), accent2: color("--accent-2"),
      ink: color("--accent-ink"), ringA: color("--ring-a"), ringB: color("--ring-b"), track: color("--ring-track"),
      card: color("--card"), border: color("--card-border"), clock: color("--clock-color"), warn: color("--warn"), ok: color("--ok"),
      fontNum: v("--font-num"), fontHead: v("--font-head"), fontUi: v("--font-ui"),
      radius: parseFloat(v("--radius")) || 0, ringW: parseFloat(v("--ring-w")) || 10, cap: v("--ring-cap") || "round",
      wClock: v("--w-clock") || "300", wHead: v("--w-head") || "650", dash: v("--ring-track-dash"), ticks: v("--ring-ticks") === "block",
    };
    host.remove();
    return t;
  }

  /* ---------- 画图工具 ---------- */
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function cardShape(ctx, S, x, y, w, h) {
    if (S.bg.shape === "cut") {
      const c = 26;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.closePath();
    } else rr(ctx, x, y, w, h, S.t.radius * 1.6);
  }
  function drawCard(ctx, S, x, y, w, h, i = 0) {
    const { t, bg } = S;
    ctx.save();
    if (bg.shape === "tape") { ctx.fillStyle = "rgba(120,90,50,0.16)"; cardShape(ctx, S, x + 6, y + 8, w, h); ctx.fill(); }
    else if (!bg.glow && t.radius > 8) { ctx.shadowColor = "rgba(0,0,0,0.10)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; }
    cardShape(ctx, S, x, y, w, h);
    ctx.fillStyle = t.card;
    ctx.fill();
    ctx.restore();
    ctx.save();
    cardShape(ctx, S, x, y, w, h);
    ctx.lineWidth = bg.shape === "tape" ? 3 : 2;
    ctx.strokeStyle = t.border;
    if (bg.scan) { ctx.shadowColor = t.accent; ctx.shadowBlur = 18; }
    ctx.stroke();
    ctx.restore();
    if (S.theme === "mecha") { // 警示斜纹条
      ctx.save(); cardShape(ctx, S, x, y, w, h); ctx.clip();
      for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? "#1a1b1e" : "#ff7a1a"; ctx.beginPath(); ctx.moveTo(x + k * 14, y); ctx.lineTo(x + k * 14 + 14, y); ctx.lineTo(x + k * 14 + 8, y + 7); ctx.lineTo(x + k * 14 - 6, y + 7); ctx.fill(); }
      ctx.restore();
    }
    if (S.theme === "space") { // 顶部冷光
      const g = ctx.createLinearGradient(x + w * 0.25, 0, x + w * 0.75, 0);
      g.addColorStop(0, "rgba(94,231,255,0)"); g.addColorStop(0.5, "rgba(94,231,255,0.8)"); g.addColorStop(1, "rgba(94,231,255,0)");
      ctx.fillStyle = g; ctx.fillRect(x + w * 0.25, y, w * 0.5, 2);
    }
    if (bg.shape === "tape") { // 和纸胶带
      const colors = [["rgba(222,160,140,0.6)", "rgba(240,200,170,0.6)"], ["rgba(140,180,210,0.6)", "rgba(190,215,230,0.6)"], ["rgba(170,200,140,0.65)", "rgba(205,225,175,0.65)"]][i % 3];
      ctx.save(); ctx.translate(x + w / 2, y + 2); ctx.rotate((i % 2 ? 2 : -3) * Math.PI / 180);
      ctx.beginPath(); ctx.rect(-75, -17, 150, 34); ctx.clip();
      for (let k = -10; k < 20; k++) { ctx.fillStyle = colors[k & 1]; ctx.beginPath(); ctx.moveTo(-75 + k * 12, -17); ctx.lineTo(-63 + k * 12, -17); ctx.lineTo(-75 + k * 12 + 12 - 34, 17); ctx.lineTo(-75 + k * 12 - 34, 17); ctx.fill(); }
      ctx.restore();
    }
  }
  function font(ctx, weight, size, family) { ctx.font = `${weight} ${size}px ${family}`; }
  function wrap(ctx, text, maxW, maxLines) {
    const lines = [];
    let cur = "";
    for (const ch of Array.from(text)) {
      if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (ctx.measureText(last + "…").width > maxW && last) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
    return lines;
  }
  function ellipsis(ctx, text, maxW) { return wrap(ctx, text, maxW, 1)[0] || ""; }

  /* 同一颜色的全透明版本（#rrggbb 或 rgba()），径向渐变淡出时不混入黑色 */
  function clear(c) {
    if (c[0] === "#") return `rgba(${parseInt(c.slice(1, 3), 16)},${parseInt(c.slice(3, 5), 16)},${parseInt(c.slice(5, 7), 16)},0)`;
    return c.replace(/rgba?\(([^,]+),([^,]+),([^,)]+)(,[^)]*)?\)/, "rgba($1,$2,$3,0)");
  }

  function background(ctx, S, H) {
    const { bg, t } = S;
    if (bg.lin) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      bg.lin.forEach((c, i) => g.addColorStop(i / (bg.lin.length - 1), c));
      ctx.fillStyle = g;
    } else ctx.fillStyle = bg.base;
    ctx.fillRect(0, 0, W, H);
    (bg.blobs || []).forEach(([fx, fy, c, r]) => {
      const g = ctx.createRadialGradient(fx * W, fy * H, 0, fx * W, fy * H, r * Math.max(W, H));
      g.addColorStop(0, c); g.addColorStop(1, clear(c)); // 渐变到同色透明，避免浅色主题发灰
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    if (bg.deco === "stars") for (let i = 0; i < 160; i++) { ctx.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, rnd() * 1.8 + 0.4, 0, 7); ctx.fill(); }
    if (bg.deco === "grid") { ctx.strokeStyle = bg.grid; ctx.lineWidth = 1.5; for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); } for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } }
    if (bg.deco === "dots") { ctx.fillStyle = "rgba(63,182,139,0.22)"; for (let y = 15; y < H; y += 30) for (let x = 15; x < W; x += 30) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); } }
    if (bg.deco === "lines") { ctx.strokeStyle = "rgba(91,132,196,0.16)"; ctx.lineWidth = 2; for (let y = 44; y < H; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } ctx.strokeStyle = "rgba(210,87,78,0.25)"; ctx.beginPath(); ctx.moveTo(52, 0); ctx.lineTo(52, H); ctx.stroke(); }
    if (bg.deco === "noise") for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(90,76,100,${rnd() * 0.08})`; ctx.fillRect(rnd() * W, rnd() * H, 2, 2); }
    if (bg.deco === "petals") for (let i = 0; i < 26; i++) {
      const x = rnd() * W, y = rnd() * H, s = 6 + rnd() * 10;
      ctx.fillStyle = `rgba(255,${170 + Math.floor(rnd() * 40)},${190 + Math.floor(rnd() * 20)},${0.35 + rnd() * 0.3})`;
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + rnd(); ctx.beginPath(); ctx.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.7, 0, 7); ctx.fill(); }
    }
    if (bg.scan) { ctx.fillStyle = "rgba(255,255,255,0.035)"; for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5); }
    void t;
  }

  function ring(ctx, S, cx, cy, r, value) {
    const { t, bg } = S;
    const lw = t.ringW * 2.6;
    ctx.save();
    ctx.lineWidth = lw;
    ctx.strokeStyle = t.track;
    if (t.dash && t.dash !== "none") ctx.setLineDash(t.dash.split(/\s+/).map((n) => parseFloat(n) * 2.6));
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    if (t.ticks) { ctx.lineWidth = 4; ctx.strokeStyle = t.muted; for (let k = 0; k < 60; k++) { const a = (k / 60) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r + lw / 2 + 8), cy + Math.sin(a) * (r + lw / 2 + 8)); ctx.lineTo(cx + Math.cos(a) * (r + lw / 2 + (k % 5 ? 14 : 22)), cy + Math.sin(a) * (r + lw / 2 + (k % 5 ? 14 : 22))); ctx.stroke(); } }
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, t.ringA); g.addColorStop(1, t.ringB);
    ctx.strokeStyle = g;
    ctx.lineWidth = lw;
    ctx.lineCap = t.cap === "butt" ? "butt" : "round";
    if (bg.glow) { ctx.shadowColor = t.accent; ctx.shadowBlur = 26; }
    const v = Math.max(0.002, Math.min(1, value));
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  function bar(ctx, S, x, y, w, h, pct) {
    ctx.fillStyle = S.t.track; rr(ctx, x, y, w, h, h / 2); ctx.fill();
    if (pct <= 0) return;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, S.t.ringA); g.addColorStop(1, S.t.ringB);
    ctx.fillStyle = g; rr(ctx, x, y, Math.max(h, (w * Math.min(100, pct)) / 100), h, h / 2); ctx.fill();
  }
  function bigNum(ctx, S, text, x, y, size, align = "left", color) {
    ctx.save();
    font(ctx, S.t.wClock >= 500 ? 700 : 600, size, S.t.fontNum);
    ctx.textAlign = align;
    ctx.fillStyle = color || S.t.text;
    if (S.bg.glow) { ctx.shadowColor = S.t.accent; ctx.shadowBlur = 24; }
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /* ---------- 数据 ---------- */
  async function loadData(kind) {
    const today = await PW.api.get("today?date=" + PW.today());
    const best = today.habits.reduce((m, h) => (h.streak > (m ? m.streak : 0) ? h : m), null);
    if (kind === "day") {
      return {
        kind, label: "MY DAY · 我的今天", title: `${+today.date.slice(5, 7)} 月 ${+today.date.slice(8)} 日 · ${today.weekday}`,
        user: today.user_name, focus: today.focus_minutes, focusGoal: today.focus_goal, sessions: today.focus_sessions,
        done: today.tasks_done, doneTitles: today.tasks.filter((t) => t.status === "done").map((t) => t.title),
        habitsDone: today.habits.filter((h) => h.done).length, habitsTotal: today.habits.length, best,
        goals: today.week_goals.slice(0, 3).map((g) => ({ title: g.title, pct: g.computed })), quote: today.quote.text,
        habits: today.habits,
      };
    }
    const lastWeek = new Date(PW.today() + "T00:00:00").getDay() === 1;
    const w = await PW.api.get("report/week?date=" + (lastWeek ? PW.addDays(PW.today(), -7) : PW.today()));
    return {
      kind, label: lastWeek ? "LAST WEEK · 我的上周" : "MY WEEK · 我的本周", title: `${w.week.replace("-W", " 年第 ")} 周 · ${w.start.slice(5).replace("-", ".")}–${w.end.slice(5).replace("-", ".")}`,
      user: today.user_name, focus: w.focus_minutes, focusGoal: (today.focus_goal || 180) * 7, sessions: w.focus_sessions,
      done: w.done.length, perDay: w.per_day, habitRate: w.habit_rate, best, habitsWeek: w.habits,
      goals: w.goals.slice(0, 3).map((g) => ({ title: g.title, pct: g.computed })), quote: today.quote.text,
      doneTitles: w.done.map((t) => t.title),
    };
  }

  let iconImg = null;
  async function tokenyIcon() {
    if (iconImg) return iconImg;
    iconImg = new Image();
    iconImg.src = "tokeny.png";
    await iconImg.decode().catch(() => {});
    return iconImg;
  }

  /* ---------- 画卡片 ---------- */
  async function render({ kind = "day", ratio = "3:4", qr = false, theme = PW.theme(), data = null, mods = [] } = {}) {
    const H = ratio === "9:16" ? 1920 : 1440;
    const D = data || (await loadData(kind));
    // 生活模块区块（记账 / 健身 …）：在弹窗里勾选后才画；拿不到数据的模块跳过
    const modBlocks = [];
    for (const key of mods) {
      const b = PW.shareBlocks[key];
      if (!b || PW.moduleHidden(key)) continue;
      try {
        const md = await b.load(kind);
        if (md) modBlocks.push({ b, md });
      } catch (e) { /* 模块数据失败不影响整张卡 */ }
    }
    const S = { theme, t: themeTokens(theme), bg: BG[theme] || BG.space };
    const { t } = S;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.textBaseline = "alphabetic";
    background(ctx, S, H);
    const inner = W - PAD * 2;
    let y = PAD;
    let ci = 0;

    // 1) 标题
    font(ctx, 800, 26, t.fontUi); ctx.fillStyle = t.accent;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "4px";
    ctx.fillText(D.label, PAD, y + 26);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    font(ctx, t.wHead >= 650 ? 800 : 700, 66, t.fontHead); ctx.fillStyle = t.text;
    ctx.fillText(D.title, PAD, y + 112);
    font(ctx, 500, 28, t.fontUi); ctx.fillStyle = t.muted;
    ctx.fillText(`${D.user ? D.user + " 的" : "我的"}个人工作台`, PAD, y + 158);
    y += 196;

    // 2) 主卡：专注圆环 + 三项数据
    const mainH = 400;
    drawCard(ctx, S, PAD, y, inner, mainH, ci++);
    const r = 128;
    const cx = PAD + 56 + r + 14, cy = y + mainH / 2;
    ring(ctx, S, cx, cy, r, D.focus / D.focusGoal);
    const focusText = kind === "day" ? String(D.focus) : (D.focus / 60).toFixed(1);
    bigNum(ctx, S, focusText, cx, cy + 22, focusText.length > 3 ? 72 : 88, "center", t.clock);
    font(ctx, 500, 26, t.fontUi); ctx.fillStyle = t.muted; ctx.textAlign = "center";
    ctx.fillText(kind === "day" ? "分钟专注" : "小时专注", cx, cy + 66);
    ctx.textAlign = "left";
    const sx = cx + r + 76;
    const rowsData = kind === "day"
      ? [["✅", "完成任务", `${D.done}`, "件"], ["🍅", "番茄钟", `${D.sessions}`, "个"], ["🔥", D.best ? `连续打卡 · ${D.best.name}` : "连续打卡", `${D.best ? D.best.streak : 0}`, "天"]]
      : [["✅", "完成任务", `${D.done}`, "件"], ["🍅", "番茄钟", `${D.sessions}`, "个"], ["📈", "习惯完成度", `${D.habitRate}`, "%"]];
    rowsData.forEach(([emo, label, val, unit], i) => {
      const ry = y + 70 + i * 112;
      font(ctx, 400, 34, t.fontUi); ctx.fillStyle = t.text; ctx.fillText(emo, sx, ry + 40);
      font(ctx, 500, 24, t.fontUi); ctx.fillStyle = t.muted; ctx.fillText(ellipsis(ctx, label, PAD + inner - sx - 70), sx + 56, ry + 12);
      bigNum(ctx, S, val, sx + 56, ry + 66, 54);
      font(ctx, 600, 46, t.fontNum);
      const vw = ctx.measureText(val).width;
      font(ctx, 500, 24, t.fontUi); ctx.fillStyle = t.muted; ctx.fillText(unit, sx + 56 + vw + 10, ry + 64);
    });
    y += mainH + GAP;

    // 中段：按优先级挑能放下的区块，最后一句话；剩余空间平均分进间距，避免底部留白
    const footH = qr ? 236 : 84;
    const limit = H - PAD - footH - GAP;
    const quoteH = 168;
    const cands = [];
    if (kind === "week") cands.push({ h: 300, draw: drawWeekBars });
    // 勾选的模块区块优先于目标 / 完成列表
    modBlocks.forEach(({ b, md }) => cands.push({ h: b.height(md, kind), draw: (yy, hh) => b.draw(kit(), yy, hh, md, kind) }));
    if (D.goals.length) cands.push({ h: 96 + D.goals.length * 76, draw: drawGoals });
    if (kind === "day" && D.doneTitles.length) cands.push({ h: 96 + Math.min(5, D.doneTitles.length) * 58, draw: drawDone });
    if (kind === "week" && D.habitsWeek && D.habitsWeek.length) cands.push({ h: 96 + Math.min(5, D.habitsWeek.length) * 62, draw: drawHabitsWeek });
    if (kind === "day" && D.habits && D.habits.length) cands.push({ h: 170, draw: drawHabitChips });
    const chosen = [];
    let used = y;
    cands.forEach((b) => { if (used + b.h + GAP + quoteH <= limit) { chosen.push(b); used += b.h + GAP; } });
    chosen.push({ h: quoteH, draw: drawQuote });
    used += quoteH;
    const extra = Math.max(0, Math.min(60, (limit - used) / (chosen.length + 1)));
    y += extra;
    chosen.forEach((b) => { b.draw(y, b.h); y += b.h + GAP + extra; });

    function drawQuote(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      font(ctx, 700, 92, "Georgia, serif"); ctx.fillStyle = t.accent; ctx.globalAlpha = 0.5; ctx.fillText("“", PAD + 34, yy + 96); ctx.globalAlpha = 1;
      font(ctx, t.wHead >= 650 ? 700 : 600, 38, t.fontHead); ctx.fillStyle = t.text;
      wrap(ctx, D.quote, inner - 150, 2).forEach((ln, i, arr) => ctx.fillText(ln, PAD + 108, yy + h / 2 + 14 - (arr.length - 1) * 24 + i * 50));
    }
    // 3) 底部固定：by Tokeny（默认不放二维码和网址）
    const img = await tokenyIcon();
    const fy = H - PAD - (qr ? 200 : 46);
    if (qr) {
      const qs = 200;
      const qx = PAD + inner - qs;
      ctx.save(); rr(ctx, qx - 10, fy - 10, qs + 20, qs + 20, 18); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore();
      PW.QR.draw(ctx, PW.link("share"), qx, fy, qs, { dark: "#111111", light: "#ffffff" });
      font(ctx, 700, 30, t.fontHead); ctx.fillStyle = t.text; ctx.fillText("扫码下载 Tokeny", PAD, fy + 64);
      font(ctx, 500, 24, t.fontUi); ctx.fillStyle = t.muted; ctx.fillText("在 Tokeny 里说一句话，工作台就会更新", PAD, fy + 108);
    }
    const by = H - PAD;
    if (img && img.naturalWidth) { ctx.save(); rr(ctx, PAD, by - 44, 44, 44, 11); ctx.clip(); ctx.drawImage(img, PAD, by - 44, 44, 44); ctx.restore(); }
    font(ctx, 600, 26, t.fontUi); ctx.fillStyle = t.muted;
    ctx.fillText("by Tokeny · 电脑搜索 Tokeny 免费获取同款工作台", PAD + 60, by - 13);
    return cv;

    /* 给模块区块用的画图工具（坐标都是 1080 宽的画布像素） */
    function kit() {
      return {
        ctx, t, S, W, H, PAD, inner, kind,
        card: (yy, h) => drawCard(ctx, S, PAD, yy, inner, h, ci++),
        title: (text, yy) => blockTitle(text, yy),
        font: (w, size, fam) => font(ctx, w, size, fam || t.fontUi),
        ellipsis: (text, maxW) => ellipsis(ctx, text, maxW),
        wrap: (text, maxW, lines) => wrap(ctx, text, maxW, lines),
        rr: (x, yy, w, h, r) => rr(ctx, x, yy, w, h, r),
        bar: (x, yy, w, h, pct) => bar(ctx, S, x, yy, w, h, pct),
        bigNum: (text, x, yy, size, align, color) => bigNum(ctx, S, text, x, yy, size, align, color),
        ring: (cx, cy, r, value) => ring(ctx, S, cx, cy, r, value),
      };
    }
    /* --- 区块 --- */
    function blockTitle(text, yy) { font(ctx, 700, 28, t.fontHead); ctx.fillStyle = t.text2; ctx.fillText(text, PAD + 40, yy + 58); }
    function drawGoals(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      blockTitle("🎯 本周目标", yy);
      D.goals.forEach((g, i) => {
        const gy = yy + 100 + i * 76;
        font(ctx, 500, 28, t.fontUi); ctx.fillStyle = t.text; ctx.fillText(ellipsis(ctx, g.title, inner - 200), PAD + 40, gy + 6);
        bigNum(ctx, S, `${g.pct}%`, PAD + inner - 40, gy + 8, 30, "right", t.accent);
        bar(ctx, S, PAD + 40, gy + 22, inner - 80, 12, g.pct);
      });
    }
    function drawDone(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      blockTitle(`✅ 今天完成了 ${D.done} 件`, yy);
      D.doneTitles.slice(0, 5).forEach((title, i) => {
        const ly = yy + 104 + i * 58;
        ctx.fillStyle = t.accent; rr(ctx, PAD + 40, ly - 22, 28, 28, 8); ctx.fill();
        ctx.strokeStyle = t.ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(PAD + 46, ly - 8); ctx.lineTo(PAD + 52, ly - 1); ctx.lineTo(PAD + 63, ly - 15); ctx.stroke();
        font(ctx, 500, 28, t.fontUi); ctx.fillStyle = t.text; ctx.fillText(ellipsis(ctx, title, inner - 140), PAD + 86, ly);
      });
    }
    function drawHabitChips(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      blockTitle(`🔥 习惯打卡 ${D.habitsDone}/${D.habitsTotal}`, yy);
      let x = PAD + 40;
      D.habits.forEach((hb) => {
        font(ctx, 500, 24, t.fontUi);
        const label = `${hb.icon} ${hb.name}${hb.streak ? " · " + hb.streak + "天" : ""}`;
        const w = ctx.measureText(label).width + 36;
        if (x + w > PAD + inner - 30) return;
        ctx.fillStyle = hb.done ? t.accent : t.track; rr(ctx, x, yy + 88, w, 50, 25); ctx.fill();
        ctx.fillStyle = hb.done ? t.ink : t.muted; ctx.fillText(label, x + 18, yy + 121);
        x += w + 14;
      });
    }
    function drawWeekBars(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      blockTitle("每日专注（分钟）", yy);
      const max = Math.max(60, ...D.perDay.map((d) => d.minutes));
      const bw = 62, step = (inner - 80) / 7, base = yy + h - 56, top = yy + 96;
      D.perDay.forEach((d, i) => {
        const bh = Math.max(6, ((base - top - 30) * d.minutes) / max);
        const x = PAD + 40 + i * step + (step - bw) / 2;
        const g = ctx.createLinearGradient(0, base - bh, 0, base);
        g.addColorStop(0, t.ringA); g.addColorStop(1, t.ringB);
        ctx.fillStyle = g; rr(ctx, x, base - bh, bw, bh, Math.min(14, t.radius)); ctx.fill();
        font(ctx, 600, 22, t.fontNum); ctx.fillStyle = t.text2; ctx.textAlign = "center";
        if (d.minutes) ctx.fillText(String(d.minutes), x + bw / 2, base - bh - 10);
        font(ctx, 500, 22, t.fontUi); ctx.fillStyle = t.muted; ctx.fillText(d.label, x + bw / 2, base + 34);
        ctx.textAlign = "left";
      });
    }
    function drawHabitsWeek(yy, h) {
      drawCard(ctx, S, PAD, yy, inner, h, ci++);
      blockTitle("🔥 本周习惯", yy);
      D.habitsWeek.slice(0, 5).forEach((hb, i) => {
        const gy = yy + 100 + i * 62;
        font(ctx, 500, 26, t.fontUi); ctx.fillStyle = t.text; ctx.fillText(ellipsis(ctx, `${hb.icon} ${hb.name}`, 330), PAD + 40, gy + 6);
        bar(ctx, S, PAD + 400, gy - 12, inner - 560, 14, hb.rate);
        bigNum(ctx, S, `${hb.count}/${hb.target}`, PAD + inner - 40, gy + 6, 28, "right", t.text2);
      });
    }
  }

  /* ---------- 弹窗 ---------- */
  PW.renderShareCard = render;
  PW.openShare = (kind = "day") => {
    const avail = PW.modules.filter((m) => PW.shareBlocks[m.key] && !PW.moduleHidden(m.key));
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem("pwb-share-mods") || "[]"); } catch (e) { saved = []; }
    const st = { kind, ratio: localStorage.getItem("pwb-share-ratio") || "3:4", qr: localStorage.getItem("pwb-share-qr") === "1",
      mods: saved.filter((k) => avail.some((m) => m.key === k)) };
    const theme = PW.THEMES.find((x) => x.id === PW.theme());
    const m = PW.modal({
      title: "生成分享卡片", cls: "modal-wide",
      body: `<div class="share-wrap">
        <div class="share-preview" id="sharePreview"><div class="empty">正在绘制…</div></div>
        <div class="share-opts">
          <div class="field"><label>内容</label><div class="seg" data-opt="kind"><button type="button" data-v="day">我的今天</button><button type="button" data-v="week">我的本周</button></div></div>
          <div class="field"><label>尺寸</label><div class="seg" data-opt="ratio"><button type="button" data-v="3:4">3:4 小红书</button><button type="button" data-v="9:16">9:16 竖屏</button></div>
            <span class="muted" style="font-size:12px" id="shareSize"></span></div>
          ${avail.length ? `<div class="field"><label>加上生活数据</label><div class="row share-mods" style="flex-wrap:wrap;gap:6px">${avail.map((m) =>
            `<button type="button" class="chip" data-mod="${m.key}">${esc(PW.shareBlocks[m.key].label || m.name)}</button>`).join("")}</div></div>` : ""}
          <label class="switch-row"><input type="checkbox" id="shareQr"> 附带下载二维码</label>
          <p class="muted" style="font-size:12px;margin:-4px 0 0">默认不放二维码和网址：小红书对外链会限流；发公众号 / 朋友圈时可以打开。</p>
          <p class="muted" style="font-size:12px">配色跟随当前主题「${esc(theme ? theme.name : "")}」，左下角换主题后重新打开即可。</p>
          <div class="row" style="flex-wrap:wrap"><button type="button" class="btn btn-primary" id="shareDl">${icon("download")}下载 PNG</button>
            <button type="button" class="btn" id="shareCopy">${icon("copy")}复制到剪贴板</button></div>
        </div></div>`,
    });
    const f = m.form;
    let canvas = null;
    let ticket = 0;
    const sync = () => {
      f.querySelectorAll("[data-opt]").forEach((seg) => seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === st[seg.dataset.opt])));
      f.querySelector("#shareQr").checked = st.qr;
      f.querySelectorAll("[data-mod]").forEach((b) => b.classList.toggle("on", st.mods.includes(b.dataset.mod)));
      f.querySelector("#shareSize").textContent = st.ratio === "9:16" ? "1080 × 1920" : "1080 × 1440";
    };
    const draw = async () => {
      sync();
      const my = ++ticket;
      try {
        const cv = await render(st);
        if (my !== ticket) return;
        canvas = cv;
        cv.className = "share-canvas";
        const box = f.querySelector("#sharePreview");
        box.innerHTML = "";
        box.appendChild(cv);
      } catch (e) { PW.fail(e); }
    };
    f.querySelectorAll("[data-opt]").forEach((seg) => (seg.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      st[seg.dataset.opt] = b.dataset.v;
      if (seg.dataset.opt === "ratio") localStorage.setItem("pwb-share-ratio", st.ratio);
      draw();
    }));
    f.querySelector("#shareQr").onchange = (e) => { st.qr = e.target.checked; localStorage.setItem("pwb-share-qr", st.qr ? "1" : "0"); draw(); };
    f.querySelectorAll("[data-mod]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.mod;
      st.mods = st.mods.includes(k) ? st.mods.filter((x) => x !== k) : [...st.mods, k];
      localStorage.setItem("pwb-share-mods", JSON.stringify(st.mods));
      draw();
    }));
    f.querySelector("#shareDl").onclick = () => {
      if (!canvas) return;
      const a = document.createElement("a");
      a.download = `我的${st.kind === "day" ? "今天" : "本周"}-${PW.today()}-${PW.theme()}-${st.ratio.replace(":", "x")}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
      PW.toast("已下载 PNG");
    };
    f.querySelector("#shareCopy").onclick = async () => {
      if (!canvas) return;
      try {
        const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        PW.toast("图片已复制，可以直接粘贴");
      } catch (e) {
        PW.toast("浏览器不允许直接复制图片，请用「下载 PNG」", true);
        }
    };
    draw();
  };
})();
