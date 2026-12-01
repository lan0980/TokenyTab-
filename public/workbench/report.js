/* 每日简报 / 每周复盘：按数据自动生成，可复制文字版、可打印 */
(function () {
  "use strict";
  const { esc, icon } = PW;
  let D = null;

  const defaultWeekDay = () => {
    const t = PW.today();
    return new Date(t + "T00:00:00").getDay() === 1 ? PW.addDays(t, -7) : t; // 周一默认复盘上周
  };
  const parse = (params) => {
    const kind = params[0] === "week" ? "week" : "day";
    const date = params[1] || (kind === "week" ? defaultWeekDay() : PW.today());
    return { kind, date };
  };

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    PW.toast("文字版已复制，可以直接粘贴发出");
  }

  function barChart(days) {
    const W = 560, H = 210, top = 26, bottom = 30, left = 8;
    const max = Math.max(60, ...days.map((d) => d.minutes));
    const bw = 42;
    const step = (W - left * 2) / days.length;
    let s = `<defs><linearGradient id="gradBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ring-a)"/><stop offset="1" style="stop-color:var(--ring-b)"/></linearGradient></defs>`;
    [0.5, 1].forEach((p) => { const y = top + (H - top - bottom) * (1 - p); s += `<line class="grid-l" x1="0" x2="${W}" y1="${y}" y2="${y}" stroke-dasharray="3 4"/>`; });
    days.forEach((d, i) => {
      const h = ((H - top - bottom) * d.minutes) / max;
      const x = left + i * step + (step - bw) / 2;
      const y = H - bottom - h;
      s += `<rect class="bar-r" x="${x}" y="${y}" width="${bw}" height="${Math.max(h, 2)}" rx="6"><title>${d.label} ${d.minutes} 分钟</title></rect>`;
      s += `<text class="val" x="${x + bw / 2}" y="${y - 7}" text-anchor="middle">${d.minutes ? d.minutes + "′" : ""}</text>`;
      s += `<text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle">${d.label}${d.done ? ` · ${d.done} 件` : ""}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
  }

  const kpi = (i, label, value, key, unit, extra = "") =>
    `<section class="card kpi" style="--i:${i}"><span>${label}</span><div class="stat-big">${PW.count(value, key)}<small>${unit}</small></div>${extra}</section>`;
  const li = (items, fn, empty = "暂无") => `<ul class="rlist">${items.map(fn).join("") || `<li class="muted">${empty}</li>`}</ul>`;

  function renderDay(r) {
    const hd = r.habits.filter((h) => h.done).length;
    return `<div class="report-grid">
      ${kpi(0, "完成的事", r.done.length, "rd-done", "件")}
      ${kpi(1, "专注时长", r.focus_minutes, "rd-focus", "分钟", PW.bar((r.focus_minutes / r.focus_goal) * 100, "rd-fbar"))}
      ${kpi(2, "习惯打卡", hd, "rd-hab", "/" + r.habits.length)}
      ${kpi(3, "日程", r.events.length, "rd-ev", "个")}
      <section class="card span2" style="--i:4"><div class="card-h"><span class="card-t">✅ 完成了什么</span></div>
        ${li(r.done, (t) => `<li><span class="grow">${esc(t.title)}</span><span class="muted" style="font-size:12px">${esc(t.project_name || "")} ${t.done_at.slice(11, 16)}</span></li>`)}</section>
      <section class="card span2" style="--i:5"><div class="card-h"><span class="card-t">🍅 专注记录</span></div>
        ${li(r.sessions, (s) => `<li><span class="num muted">${s.start_at.slice(11, 16)}</span><span class="grow">${esc(s.title)}</span><b class="num">${s.minutes}′</b></li>`, "今天还没有专注记录")}</section>
      <section class="card span2" style="--i:6"><div class="card-h"><span class="card-t">🔥 习惯</span></div>
        <div class="row" style="flex-wrap:wrap">${r.habits.map((h) => `<span class="chip ${h.done ? "on" : ""}">${esc(h.icon)} ${esc(h.name)}${h.streak ? " · " + h.streak + "天" : ""}</span>`).join("")}</div></section>
      <section class="card span2" style="--i:7"><div class="card-h"><span class="card-t">➡ 明天 & 顺延</span></div>
        ${li([...r.tomorrow_events.map((e) => `${e.start_time || "全天"} ${e.title}`), ...r.tomorrow_tasks.map((t) => "☐ " + t.title)], (x) => `<li>${esc(x)}</li>`, "明天暂无安排")}
        ${r.left.length ? `<div class="muted" style="font-size:12.5px;margin-top:8px">今天没做完：${r.left.map((t) => esc(t.title)).join("、")}</div>` : ""}</section>
      ${textCard(r.text, 8)}</div>`;
  }

  function renderWeek(r) {
    const n = r.next;
    return `<div class="report-grid">
      ${kpi(0, "完成的事", r.done.length, "rw-done", "件")}
      ${kpi(1, "专注时长", Math.round((r.focus_minutes / 60) * 10) / 10, "rw-focus", "小时").replace('data-fmt=""', 'data-fmt="1"')}
      ${kpi(2, "番茄", r.focus_sessions, "rw-pomo", "个")}
      ${kpi(3, "习惯完成度", r.habit_rate, "rw-hab", "%", PW.bar(r.habit_rate, "rw-hbar"))}
      <section class="card span2" style="--i:4"><div class="card-h"><span class="card-t">每日专注（分钟）· 完成数</span></div>${barChart(r.per_day)}</section>
      <section class="card span2" style="--i:5"><div class="card-h"><span class="card-t">📌 本周亮点</span></div>
        ${li(r.highlights, (h) => `<li>${esc(h)}</li>`)}
        ${r.goals.length ? `<div style="margin-top:10px">${r.goals.map((g) => `<div class="goal-item"><div class="row"><span class="grow ellipsis">🎯 ${esc(g.title)}</span><b>${g.computed}%</b></div>${PW.bar(g.computed, "rwg" + g.title)}</div>`).join("")}</div>` : ""}</section>
      <section class="card span2" style="--i:6"><div class="card-h"><span class="card-t">✅ 完成了什么</span></div>
        ${li(Object.entries(r.done_by_project), ([p, items]) => `<li style="display:block"><b>${esc(p)}</b><div class="muted" style="font-size:12.5px">${items.map(esc).join("、")}</div></li>`)}</section>
      <section class="card span2" style="--i:7"><div class="card-h"><span class="card-t">🔥 习惯</span></div>
        ${r.habits.map((h) => `<div class="goal-item"><div class="row"><span class="grow">${esc(h.icon)} ${esc(h.name)}</span><b>${h.count}/${h.target}</b></div>${PW.bar(h.rate, "rwh" + h.name)}</div>`).join("")}</section>
      <section class="card span4" style="--i:8"><div class="card-h"><span class="card-t">➡ 下周计划 · ${n.start.slice(5)} ~ ${n.end.slice(5)}</span></div>
        <div class="report-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <div><div class="muted" style="font-size:12px;margin-bottom:4px">日程</div>${li(n.events.slice(0, 10), (e) => `<li><span class="num muted">${e.date.slice(5)} ${e.start_time || ""}</span><span>${esc(e.title)}</span></li>`)}</div>
          <div><div class="muted" style="font-size:12px;margin-bottom:4px">要做的事</div>${li(n.tasks.slice(0, 10), (t) => `<li><span class="num muted">${(t.plan_date || t.due_date).slice(5)}</span><span>${esc(t.title)}</span></li>`)}</div>
          <div><div class="muted" style="font-size:12px;margin-bottom:4px">顺延 & 目标</div>${li([...n.carry.slice(0, 6).map((t) => "⏳ " + t.title), ...n.goals.map((g) => "🎯 " + g.title)], (x) => `<li>${esc(x)}</li>`)}</div>
        </div></section>
      ${textCard(r.text, 9)}</div>`;
  }

  const textCard = (text, i) => `<section class="card span4 no-print" style="--i:${i}"><div class="card-h"><span class="card-t">文字版</span><span class="spacer"></span>
      <span class="muted" style="font-size:12px">Tokeny 定时任务也能每天、每周自动发给你</span></div><pre class="report-text">${esc(text)}</pre></section>`;

  function render(el, data, params) {
    const { kind, date } = parse(params);
    D = { kind, date, r: data };
    const label = kind === "day" ? `${date} ${PW.wd(date)}` : `${data.week} · ${data.start.slice(5)} ~ ${data.end.slice(5)}`;
    el.innerHTML = `<div class="toolbar no-print">
        <div class="seg"><button class="${kind === "day" ? "on" : ""}" data-go="#/report/day">每日简报</button><button class="${kind === "week" ? "on" : ""}" data-go="#/report/week">每周复盘</button></div>
        <button class="icon-btn" data-shift="-1" title="上一个">${icon("left")}</button><b class="num">${label}</b><button class="icon-btn" data-shift="1" title="下一个">${icon("right")}</button>
        ${kind === "week" && !params[1] && defaultWeekDay() !== PW.today() ? `<span class="badge">周一默认复盘上周</span>` : ""}
        <span class="grow"></span>
        <button class="btn" data-act="share">${icon("share")}分享卡片</button>
        <button class="btn" data-act="copy">${icon("copy")}复制文字版</button><button class="btn btn-primary" data-act="print">${icon("print")}打印</button></div>
      <h2 style="display:none" class="print-title">${kind === "day" ? "每日简报" : "每周复盘"} ${label}</h2>
      ${kind === "day" ? renderDay(data) : renderWeek(data)}`;
    el.onclick = (e) => {
      const go = e.target.closest("[data-go]");
      if (go) return PW.go(go.dataset.go);
      const sh = e.target.closest("[data-shift]");
      if (sh) return PW.go(`#/report/${kind}/${PW.addDays(date, (kind === "day" ? 1 : 7) * +sh.dataset.shift)}`);
      const a = e.target.closest("[data-act]");
      if (!a) return;
      if (a.dataset.act === "copy") copy(data.text);
      if (a.dataset.act === "share") PW.openShare(kind);
      if (a.dataset.act === "print") window.print();
    };
  }

  PW.register("report", {
    title: "简报复盘",
    sub: () => "根据你的待办、专注、习惯、日程自动生成",
    load: (params) => { const { kind, date } = parse(params); return PW.api.get(`report/${kind}?date=${date}`); },
    render,
  });
})();
