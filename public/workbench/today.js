/* 今日焦点：时钟 + 现在该做什么 + 番茄钟 + 今日专注 + 今日待办 + 早安简报 / 晚间复盘 + 日程时间轴
   + 习惯 + 倒数日 + 本周目标 + 最近笔记；卡片显隐由场景模板 / 设置决定（settings.home_hidden） */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  const P = PW.Pomo;
  let D = null;          // 最近一次 /api/today 数据
  let lastMinute = "";
  let lastSlot = "";

  const greeting = (h) => (h >= 5 && h < 9 ? "早上好" : h < 12 && h >= 9 ? "上午好" : h >= 12 && h < 14 ? "中午好" : h >= 14 && h < 18 ? "下午好" : h >= 18 && h < 23 ? "晚上好" : "夜深了");
  PW.greeting = greeting;
  const yearPct = (d) => { const s = new Date(d.getFullYear(), 0, 1); const e = new Date(d.getFullYear() + 1, 0, 1); return Math.floor(((d - s) / (e - s)) * 100); };
  /* 早上 5–12 点显示早安简报，21 点后显示复盘 3 问 */
  const timeSlot = (h) => (h >= 5 && h < 12 ? "brief" : h >= 21 || h < 5 ? "review" : "");
  PW.hiddenCards = (settings) => new Set(String((settings && settings.home_hidden) || "").split(",").filter(Boolean));

  /* ---------- 局部渲染块 ---------- */
  function timelineHTML(now) {
    const hm = PW.hm(now);
    if (!D.events.length) return `<div class="empty">今天没有日程，跟 Tokeny 说「下午 3 点加个会」试试</div>`;
    let html = "";
    let marked = false;
    D.events.forEach((e) => {
      const end = e.end_time || e.start_time;
      const past = e.start_time && end <= hm;
      const cur = e.start_time && e.start_time <= hm && hm < end;
      if (!marked && e.start_time && e.start_time > hm) { html += `<div class="tl-now">现在 ${hm}</div>`; marked = true; }
      html += `<div class="tl-item ${past ? "past" : ""} ${cur ? "current" : ""}" data-ev="${e.id}" style="--kc:${PW.KIND_COLOR[e.kind] || "var(--accent)"}">
        <div class="tl-time">${e.start_time || "全天"}</div><div class="tl-dot"><i></i></div>
        <div class="tl-main"><b>${esc(e.title)}</b><span>${e.start_time ? `${e.start_time}-${e.end_time || ""}` : ""}${e.location ? " · " + esc(e.location) : ""}${cur ? " · 进行中" : ""}</span></div></div>`;
      if (cur) marked = true;
    });
    if (!marked) html += `<div class="tl-now">现在 ${hm}</div>`;
    return html;
  }

  /* 专注进行中 / 休息中：「现在该做什么」直接变成专注面板（和番茄钟卡片、待机同一份状态） */
  function focusPanelHTML() {
    const s = P.session;
    const inBreak = !s && P.brk;
    const t = s && s.task_id ? D.tasks.find((x) => x.id === s.task_id) : null;
    const est = s ? (s.task_estimate || (t && t.estimate) || 0) : 0;
    const used = s ? (s.task_pomos != null ? s.task_pomos : t ? t.pomos || 0 : 0) : 0;
    const elapsed = s ? Math.max(0, Math.floor((P.total - P.remain) / 60)) : 0;
    const ring = PW.ring({ size: 88, value: inBreak ? P.breakRemain() / P.brk.total : P.remain / P.total, key: "nowpomo", linear: true, cls: "pomo-ring",
      inner: `<div class="nf-ring-t">${inBreak ? "☕" : s.paused ? "⏸" : "🍅"}</div>` });
    if (inBreak) {
      return `<div class="label"><i class="pulse"></i>休息一下</div>
        <div class="now-title">${P.brk.title ? `刚专注完「${esc(P.brk.title)}」` : "刚完成一个番茄"}</div>
        <div class="now-focus">${ring}<div class="grow"><div class="nf-time" data-pomo-time>${PW.mmss(P.breakRemain())}</div>
          <div class="nf-meta">站起来走走、喝口水，到点会提醒你</div></div><div class="pomo-btns">${P.buttons()}</div></div>`;
    }
    return `<div class="label"><i class="pulse"></i>${s.paused ? "专注已暂停" : "正在专注"}</div>
      <div class="now-title">${esc(s.title)}</div>
      <div class="now-detail">已进行 ${elapsed} 分钟 · 计划 ${s.planned} 分钟${t && t.project_name ? " · " + esc(t.project_name) : ""}</div>
      <div class="now-focus">${ring}<div class="grow">
        <div class="nf-time" data-pomo-time>${PW.mmss(P.remain)}</div>
        <div class="nf-meta">${s.task_id ? `<span title="已用番茄 / 预计番茄">🍅 已用 ${used}${est ? " / 预计 " + est : ""}</span>` : "自由专注"}${t && t.due_date ? ` · 截止 ${t.due_date.slice(5)}` : ""}</div></div>
        <div class="pomo-btns">${P.buttons()}</div></div>`;
  }

  function nowHTML(now) {
    const nn = PW.nowNext(D.events, D.tasks, P.session, now, +D.settings.focus_minutes || 25, +D.settings.break_minutes || 5);
    const next = nn.next
      ? `<div class="next-box"><div class="grow"><div>NEXT · 下一件</div><div class="next-title ellipsis">${nn.next.start_time} ${esc(nn.next.title)}</div></div>
         <div class="countdown" id="cd" data-at="${nn.next.start_time}"></div></div>`
      : `<div class="next-box"><div class="grow"><div>NEXT · 下一件</div><div class="next-title">今天没有更多日程了</div></div></div>`;
    if (P.session || P.brk) return focusPanelHTML() + next;
    const d = nn.do;
    const actions = d.type === "task"
      ? `<div class="row"><button class="btn btn-primary btn-sm" data-focus="start" data-task="${d.id}" data-title="${esc(d.title)}">${icon("play")}开始专注</button>
         <button class="btn btn-sm" data-act="toggle" data-id="${d.id}">${icon("check")}已完成</button></div>` : "";
    return `<div class="label"><i class="pulse"></i>现在该做什么</div>
      <div class="now-title">${esc(d.title)}</div><div class="now-detail">${esc(d.detail)}</div>
      ${d.tip ? `<div class="now-tip">⏱ ${esc(d.tip)}</div>` : ""}${actions}${next}`;
  }

  PW.countdownWhen = (c) => (c.days === 0 ? "今天" : c.days);
  PW.countdownNote = (c) => {
    const rep = c.repeat === "yearly" ? "每年" : c.repeat === "monthly" ? "每月" : "";
    const nth = c.nth ? (c.kind === "生日" ? ` · ${c.nth} 岁` : ` · 第 ${c.nth} 年`) : "";
    return `${+c.next_date.slice(5, 7)}月${+c.next_date.slice(8)}日 ${c.weekday}${nth || (rep ? " · " + rep : "")}`;
  };
  const countdownHTML = (c) => `<div class="cd-row" data-cd="${c.id}">
      <span class="cd-ico">${esc(c.icon || "⏳")}</span>
      <div class="grow"><b class="ellipsis">${esc(c.title)}</b><span>${PW.countdownNote(c)}</span></div>
      <div class="cd-days ${c.days <= 3 ? "soon" : ""}">${c.days === 0 ? "今天" : `<b class="num">${c.days}</b><small>天</small>`}</div></div>`;

  function briefHTML() {
    const b = D.brief;
    return `<section class="card brief-card" style="--i:3">
      <div class="card-h"><span class="card-t">☀️ 早安简报</span><span class="spacer"></span><span class="muted" style="font-size:11.5px">每天 8:30 也可以让 Tokeny 发给你</span></div>
      <div class="brief-stats"><div><b class="num">${b.carried.length}</b><span>昨天没做完</span></div><div><b class="num">${b.due_today.length}</b><span>今天截止</span></div><div><b class="num">${b.events.length}</b><span>今日日程</span></div></div>
      <div class="card-body"><div class="muted" style="font-size:11.5px;margin:8px 0 4px">建议顺序（按优先级排进日程空档）</div>
        ${b.plan.slice(0, 4).map((p) => `<div class="brief-step"><span class="num">${p.start}</span><span class="grow ellipsis">${esc(p.title)}</span><span class="badge">${esc(p.reason)}</span></div>`).join("") || `<div class="empty" style="padding:8px">今天没有排进去的待办</div>`}</div>
    </section>`;
  }

  function reviewHTML() {
    const r = D.review;
    const left = D.tasks.filter((t) => t.status !== "done").length;
    if (r.answers) {
      return `<section class="card review-card" style="--i:3">
        <div class="card-h"><span class="card-t">🌙 今晚已复盘</span><span class="badge ok">✓ ${r.at ? r.at.slice(11, 16) : ""}</span><span class="spacer"></span>
          <button class="btn btn-sm" data-act="review-edit">修改</button></div>
        <div class="card-body">${r.questions.map((q, i) => `<div class="review-a"><span>${esc(q)}</span><b>${esc(r.answers[i] || "—")}</b></div>`).join("")}</div></section>`;
    }
    return `<section class="card review-card" style="--i:3">
      <div class="card-h"><span class="card-t">🌙 复盘 3 问</span><span class="spacer"></span><span class="muted" style="font-size:11.5px">写进今天的日记</span></div>
      <form id="reviewForm" class="review-form" autocomplete="off">
        ${r.questions.map((q, i) => `<input class="input" name="a${i}" placeholder="${esc(q)}" aria-label="${esc(q)}">`).join("")}
        <div class="row"><label class="row muted" style="font-size:12px;gap:6px"><input type="checkbox" name="rollover" ${left ? "checked" : "disabled"}> 把没做完的 ${left} 件顺延到明天</label>
          <span class="grow"></span><button class="btn btn-primary btn-sm">${icon("check")}写入日记</button></div>
      </form></section>`;
  }

  function onboardHTML() {
    if (localStorage.getItem("pwb-onboard-closed")) return "";
    return `<section class="card onboard" style="--i:0">
      <img src="tokeny.png" alt="Tokeny" width="40" height="40">
      <div class="grow"><b>这个工作台由 Tokeny 驱动</b>：对 Tokeny 说「下午 3 点加个会」，这里就会更新。还没装？
        <a href="${PW.link("onboarding")}" target="_blank" rel="noopener">免费下载 →</a></div>
      ${D.settings.template ? "" : `<button class="btn btn-sm" data-act="scene">${icon("sparkle")}选择身份场景</button>`}
      <button class="icon-btn sm" data-act="close-onboard" title="不再显示">${icon("x")}</button></section>`;
  }

  function gridAreas(H, left, side) {
    const extras = [!H.has("pomo") && "pomo", !H.has("stats") && "stats"].filter(Boolean);
    const row1 = [...Array(4 - extras.length).fill("hero"), ...extras];
    const row2 = left && side ? ["main", "main", "left", "side"] : left ? ["main", "main", "left", "left"]
      : side ? ["main", "main", "main", "side"] : ["main", "main", "main", "main"];
    return `"${row1.join(" ")}" "${row2.join(" ")}"`;
  }

  function render(el, data) {
    D = data;
    PW.applyServerTheme(data.settings.theme);
    const now = PW.now();
    lastMinute = PW.hm(now);
    lastSlot = timeSlot(now.getHours());
    P.sync(data.focus);
    const H = PW.hiddenCards(data.settings);
    const show = (k) => !H.has(k);
    const open = data.tasks.filter((t) => t.status !== "done");
    const goal = data.focus_goal || 180;
    const fm = data.focus_minutes;
    const habDone = data.habits.filter((h) => h.done).length;
    const [, mo, da] = data.date.split("-").map(Number);
    const len = P.defMin();
    const inBreak = !P.session && P.brk;
    const slot = show("brief") ? lastSlot : "";
    const leftCards = [slot === "brief" ? briefHTML() : slot === "review" ? reviewHTML() : "",
      show("timeline") ? `<section class="card tl-card" style="--i:4">
          <div class="card-h"><span class="card-t">今日日程</span><span class="badge">${data.events.length}</span><span class="spacer"></span>
            <button class="icon-btn sm" data-act="add-event" title="添加日程">${icon("plus")}</button></div>
          <div class="card-body timeline" id="timeline">${timelineHTML(now)}</div></section>` : ""].filter(Boolean);
    const sideCards = [show("habits") ? `<section class="card" style="--i:5">
          <div class="card-h"><span class="card-t">习惯打卡</span><span class="badge accent">${habDone}/${data.habits.length}</span><span class="spacer"></span><a href="#/habits" class="muted" style="font-size:12px">热力图 →</a></div>
          <div class="card-body">${data.habits.map((h) => `<div class="habit-row ${h.done ? "on" : ""}" data-act="habit" data-id="${h.id}" style="--hc:${h.color || "var(--accent)"}">
            <span class="habit-ico">${esc(h.icon)}</span><span class="habit-name">${esc(h.name)}</span>
            <span class="streak">${h.streak ? "🔥" + h.streak : ""}</span><span class="check ${h.done ? "on" : ""}">${icon("check")}</span></div>`).join("") || `<div class="empty">还没有习惯</div>`}</div>
        </section>` : "",
      show("countdown") ? `<section class="card cd-card" style="--i:6">
          <div class="card-h"><span class="card-t">倒数日</span><span class="spacer"></span>
            <button class="icon-btn sm" data-act="cd-all" title="全部倒数日">${icon("list")}</button>
            <button class="icon-btn sm" data-act="cd-add" title="添加倒数日">${icon("plus")}</button></div>
          <div class="card-body">${data.countdowns.map(countdownHTML).join("") || `<div class="empty">考试、纪念日、发薪日…加一个吧</div>`}</div>
        </section>` : ""].filter(Boolean);
    const bottomCards = [show("goals") ? `<section class="card" style="--i:8">
          <div class="card-h"><span class="card-t">本周目标</span><span class="badge">${data.week.slice(5)}</span><span class="spacer"></span><a href="#/goals" class="muted" style="font-size:12px">拆解 →</a></div>
          <div class="card-body">${data.week_goals.map((g) => `<div class="goal-item"><div class="row"><span class="grow ellipsis">${esc(g.title)}</span><b>${g.computed}%</b></div>${PW.bar(g.computed, "wg" + g.id)}</div>`).join("") || `<div class="empty">本周还没有目标</div>`}</div>
        </section>` : "",
      show("notes") ? `<section class="card" style="--i:9">
          <div class="card-h"><span class="card-t">最近随手记</span><span class="spacer"></span><a href="#/notes" class="muted" style="font-size:12px">全部 →</a></div>
          <div class="card-body">${data.notes.map((n) => `<div class="note-mini"><p>${PW.tagify(n.content)}</p><time>${PW.ago(n.created_at)}</time></div>`).join("") || `<div class="empty">右上角随手记一笔</div>`}</div>
        </section>` : "",
      ...PW.homeModules().filter((k) => (data.modules || {})[k]).map((k, i) => {
        const hc = PW.homeCards[k];
        const mod = PW.modules.find((m) => m.key === k);
        const md = data.modules[k];
        return `<section class="card home-mod" data-mod="${k}" style="--i:${10 + i}">
          <div class="card-h"><span class="card-t">${icon(hc.icon || (mod && mod.icon) || "star")} ${esc(hc.title)}</span><span class="spacer"></span>
            ${hc.actions ? hc.actions(md, data) : ""}<a href="#/${k}" class="muted" style="font-size:12px">全部 →</a></div>
          <div class="card-body">${hc.render(md, data)}</div></section>`;
      })].filter(Boolean);

    const ob = onboardHTML();
    el.innerHTML = `<div class="today-wrap ${ob ? "has-ob" : ""}">${ob}
    <div class="today-grid" style='--areas:${gridAreas(H, leftCards.length, sideCards.length)}'>
      <section class="card hero" style="--i:0">
        <div class="hero-left">
          <div class="greet"><span id="greet">${greeting(now.getHours())}</span>${data.user_name ? `，<b>${esc(data.user_name)}</b>` : ""}</div>
          <div class="clock-big" id="clk"></div>
          <div class="date-line"><span>${mo} 月 ${da} 日 ${data.weekday}</span><span>第 ${+data.week.slice(6)} 周</span><span>今年已过 ${yearPct(now)}%</span></div>
          <div class="week-strip">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const dd = PW.addDays(data.date, i - ((new Date(data.date + "T00:00:00").getDay() + 6) % 7));
            return `<span class="${dd === data.date ? "on" : dd < data.date ? "past" : ""}"><i>${"一二三四五六日"[i]}</i><b>${+dd.slice(8)}</b></span>`;
          }).join("")}</div>
          <div class="quote" data-act="quote" title="点击修改今日一句话">💬<span>${esc(data.quote.text)}</span></div>
        </div>
        <div class="now-panel" id="nowPanel">${nowHTML(now)}</div>
      </section>

      ${show("pomo") ? `<section class="card pomo pomo-card ${P.session ? "running" : ""} ${inBreak ? "pomo-break" : ""}" style="--i:1" id="pomoCard">
        <div class="card-h"><span class="card-t">番茄钟</span><span class="spacer"></span>
          ${P.session ? `<span class="badge accent">${P.session.paused ? "已暂停" : "专注中"}</span>` : inBreak ? `<span class="badge ok">休息中</span>`
            : `<div class="len-chips">${[25, 45, 15].map((n) => `<button class="chip ${n === len ? "on" : ""}" data-focus="len" data-n="${n}">${n}′</button>`).join("")}</div>`}</div>
        ${PW.ring({ size: 140, value: inBreak ? P.breakRemain() / P.brk.total : P.remain / P.total, key: "pomo", linear: true, cls: "pomo-ring",
          inner: `<div class="pomo-time" data-pomo-time>${PW.mmss(inBreak ? P.breakRemain() : P.remain)}</div><div class="pomo-state">${P.session ? (P.session.paused ? "PAUSED" : "FOCUS") : inBreak ? "BREAK" : "READY"}</div>` })}
        ${P.session
          ? `<div class="pomo-task ellipsis">🍅 ${esc(P.session.title)}</div><div class="pomo-btns">${P.buttons()}</div>`
          : inBreak ? `<div class="pomo-task ellipsis">☕ 休息一下，到点提醒你</div><div class="pomo-btns">${P.buttons()}</div>`
          : `<div class="pomo-row"><select class="input" id="pomoTask" aria-label="专注内容"><option value="">自由专注</option>${open.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join("")}</select>${P.buttons()}</div>`}
        <div class="pomo-dots" title="今日已完成 ${data.focus_sessions} 个番茄">${Array.from({ length: Math.min(12, Math.max(data.focus_sessions, Math.ceil(goal / (+data.settings.focus_minutes || 25)))) }, (_, i) => `<i class="${i < data.focus_sessions ? "on" : ""}"></i>`).join("")}</div>
      </section>` : ""}

      ${show("stats") ? `<section class="card stats" style="--i:2">
        <div class="card-h"><span class="card-t">今日专注</span><span class="spacer"></span><span class="badge accent">目标 ${PW.fmtMin(goal)}</span></div>
        <div class="stats-main">
          ${PW.ring({ size: 116, value: fm / goal, key: "focusday", inner: `<div class="stat-big">${PW.count(fm, "fm")}</div><div class="muted" style="font-size:11.5px">分钟</div>` })}
          <div class="grow">
            <div class="stat-big">${PW.count(Math.min(999, Math.round((fm / goal) * 100)), "fpct")}<small>%</small></div>
            <div class="muted" style="font-size:12.5px;margin-top:6px">${fm >= goal ? "🎉 今日目标达成" : `再专注 ${goal - fm} 分`}</div>
          </div>
        </div>
        <div class="mini-stats">
          <div class="mini-stat"><b>${PW.count(data.tasks_done, "td")}<span class="muted" style="font-size:12px">/${data.tasks_total}</span></b><span>待办</span></div>
          <div class="mini-stat"><b>${PW.count(data.focus_sessions, "fs")}</b><span>番茄</span></div>
          <div class="mini-stat"><b>${PW.count(habDone, "hd")}<span class="muted" style="font-size:12px">/${data.habits.length}</span></b><span>习惯</span></div>
        </div>
      </section>` : ""}

      <div class="stack col-main">
        <section class="card todos" style="--i:3">
          <div class="card-h"><span class="card-t">今日待办</span><span class="badge accent">${data.tasks_done}/${data.tasks_total}</span><span class="spacer"></span>
            <a href="#/tasks" class="muted" style="font-size:12px">项目看板 →</a></div>
          <div class="todo-progress">${PW.bar(data.tasks_total ? (data.tasks_done / data.tasks_total) * 100 : 0, "todo")}<span class="muted num" style="font-size:12px">${data.tasks_total ? Math.round((data.tasks_done / data.tasks_total) * 100) : 0}%</span></div>
          <ul class="todo-list card-body" id="todoList" data-list>${data.tasks.map(todoHTML).join("") || `<li class="empty">今天还没有待办，下面加一条</li>`}</ul>
          <form class="add-row" id="addTodo" autocomplete="off"><input class="input" name="title" placeholder="加一条今日待办，回车保存">
            <select class="input" name="priority" style="width:84px"><option value="1">高</option><option value="2" selected>中</option><option value="3">低</option></select>
            <button class="btn btn-primary">${icon("plus")}添加</button></form>
        </section>
      </div>
      ${leftCards.length ? `<div class="stack col-left">${leftCards.join("")}</div>` : ""}
      ${sideCards.length ? `<div class="stack col-side">${sideCards.join("")}</div>` : ""}
    </div>
    ${bottomCards.length ? `<div class="today-more">${bottomCards.join("")}</div>` : ""}</div>`;
    tick(now, true);
    const tl = $("#timeline");
    const mark = tl && tl.querySelector(".tl-now, .tl-item.current");
    if (mark && mark.previousElementSibling) {
      const prev = mark.previousElementSibling;
      setTimeout(() => { tl.scrollTop = prev.offsetTop - 2; }, 60); // .timeline 是定位容器；offsetTop 不受入场动画的 transform 影响
    }
    bind(el);
    $$(".home-mod", el).forEach((card) => {
      const k = card.dataset.mod;
      const hc = PW.homeCards[k];
      if (hc && hc.bind && (data.modules || {})[k]) hc.bind(card, data.modules[k], data);
    });
  }

  function todoHTML(t) {
    const done = t.status === "done";
    const dueToday = t.due_date === D.date && !done;
    return `<li class="todo p${t.priority} ${done ? "done" : ""} ${P.rowClass(t)}" data-id="${t.id}" draggable="${!done}" ${P.rowAttrs(t)}>
      <span class="grip">${icon("grip")}</span>
      <button class="check ${done ? "on" : ""}" data-act="toggle" data-id="${t.id}" aria-label="完成">${icon("check")}</button>
      <span class="todo-title" data-act="edit-task" data-id="${t.id}">${esc(t.title)}</span>
      ${t.overdue ? `<span class="badge danger">逾期</span>` : dueToday ? `<span class="badge">今天截止</span>` : ""}
      ${t.project_name ? `<span class="todo-proj ellipsis">${esc(t.project_icon || "")} ${esc(t.project_name)}</span>` : ""}
      ${PW.pomoBadge(t)}
      ${done ? "" : `<button class="prio" data-act="prio" data-id="${t.id}" data-p="${t.priority}" title="优先级：${PW.PRIO[t.priority]}（点击切换）"></button>
      ${P.taskControls(t)}`}</li>`;
  }

  /* ---------- 每秒刷新 ---------- */
  function tick(now, force) {
    if (!D || !$("#clk")) return;
    $("#clk").innerHTML = `${PW.pad(now.getHours())}<span class="colon">:</span>${PW.pad(now.getMinutes())}<small>${PW.pad(now.getSeconds())}</small>`;
    const hm = PW.hm(now);
    if (hm !== lastMinute && !force) {
      lastMinute = hm;
      if (timeSlot(now.getHours()) !== lastSlot) return PW.reload(); // 到点切换早安简报 / 复盘卡
      $("#nowPanel").innerHTML = nowHTML(now);
      if ($("#timeline")) $("#timeline").innerHTML = timelineHTML(now);
      $("#greet").textContent = greeting(now.getHours());
    }
    const cd = $("#cd");
    if (cd) {
      const [h, m] = cd.dataset.at.split(":").map(Number);
      const target = new Date(now);
      target.setHours(h, m, 0, 0);
      const s = Math.max(0, Math.round((target - now) / 1000));
      cd.textContent = `${PW.pad(Math.floor(s / 3600))}:${PW.pad(Math.floor((s % 3600) / 60))}:${PW.pad(s % 60)}`;
    }
  }

  /* ---------- 交互 ---------- */
  function bind(el) {
    const sel = $("#pomoTask", el);
    if (sel) {
      sel.onchange = () => {
        const b = sel.parentElement.querySelector('[data-focus="start"]');
        if (!b) return;
        b.dataset.task = sel.value;
        b.dataset.title = sel.value ? sel.selectedOptions[0].textContent : "";
      };
    }
    el.onclick = async (e) => {
      const cdRow = e.target.closest("[data-cd]");
      if (cdRow) return PW.editCountdown(D.countdowns.find((c) => c.id === +cdRow.dataset.cd));
      const a = e.target.closest("[data-act]");
      if (!a) {
        const ev = e.target.closest("[data-ev]");
        if (ev) PW.editEvent(D.events.find((x) => x.id === +ev.dataset.ev));
        return;
      }
      const id = +a.dataset.id;
      try {
        switch (a.dataset.act) {
          case "toggle": {
            const t = D.tasks.find((x) => x.id === id);
            const done = !(t && t.status === "done");
            a.classList.toggle("on", done);
            await PW.api.post("tasks/done", { id, done });
            if (done) PW.toast("✅ 完成：" + (t ? t.title : ""));
            return PW.reload();
          }
          case "prio":
            await PW.api.patch("tasks/" + id, { priority: (+a.dataset.p % 3) + 1 });
            return PW.reload();
          case "edit-task": return PW.editTask(D.tasks.find((x) => x.id === id));
          case "habit": {
            const r = await PW.api.post("habits/toggle", { id, date: D.date });
            PW.toast(r.done ? `🔥 ${r.habit} 打卡成功，连续 ${r.streak} 天` : `已取消 ${r.habit} 的打卡`);
            return PW.reload();
          }
          case "add-event": return PW.editEvent(null);
          case "cd-add": return PW.editCountdown(null);
          case "cd-all": return PW.listCountdowns();
          case "scene": return PW.openScenes();
          case "close-onboard":
            localStorage.setItem("pwb-onboard-closed", "1");
            return PW.reload();
          case "review-edit":
            D.review = { ...D.review, answers: null };
            return render(el, D);
          case "quote":
            return PW.modal({
              title: "今日一句话", body: PW.fields([{ name: "text", label: "写给今天的自己", value: D.quote.custom ? D.quote.text : "", placeholder: D.quote.text, full: true }]),
              onSubmit: (v) => PW.api.post("quote", { text: v.text.trim(), date: D.date }),
            });
        }
      } catch (err) { PW.fail(err); }
    };
    $("#addTodo", el).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const title = f.title.value.trim();
      if (!title) return;
      try {
        await PW.api.post("tasks", { title, plan_date: D.date, priority: +f.priority.value });
        f.title.value = "";
        f.title.blur();
        PW.reload();
      } catch (err) { PW.fail(err); }
    };
    const rf = $("#reviewForm", el);
    if (rf) {
      const prev = D.review.at ? null : JSON.parse(sessionStorage.getItem("pwb-review-draft") || "null");
      if (prev) prev.forEach((v, i) => (rf["a" + i].value = v));
      rf.oninput = () => sessionStorage.setItem("pwb-review-draft", JSON.stringify([0, 1, 2].map((i) => rf["a" + i].value)));
      rf.onsubmit = async (e) => {
        e.preventDefault();
        const answers = [0, 1, 2].map((i) => rf["a" + i].value.trim());
        if (!answers.some(Boolean)) return PW.toast("至少写一句吧", true);
        try {
          const r = await PW.api.post("review", { date: D.date, answers, rollover: rf.rollover.checked });
          sessionStorage.removeItem("pwb-review-draft");
          document.activeElement.blur();
          PW.toast(r.rolled.length ? `已写入日记，${r.rolled.length} 件顺延到明天` : "已写入今天的日记 🌙");
          PW.reload();
        } catch (err) { PW.fail(err); }
      };
    }
    PW.sortable($("#todoList", el), {
      item: ".todo[draggable=true]", container: "#todoList",
      onDrop: ({ ids }) => PW.api.post("tasks/reorder", { ids }),
    });
  }

  /* 日程弹窗（今日页与其他页面共用） */
  PW.editEvent = (ev, defaults = {}) => {
    const e = ev || { date: defaults.date || PW.today(), start_time: "", end_time: "", kind: "工作" };
    PW.modal({
      title: ev ? "编辑日程" : "添加日程",
      body: PW.fields([
        { name: "title", label: "标题", value: e.title, required: true, full: true, placeholder: "例如：产品评审会" },
        { name: "date", label: "日期", type: "date", value: e.date },
        { name: "kind", label: "类型", type: "select", value: e.kind, options: ["工作", "学习", "生活", "运动", "其他"].map((x) => [x, x]) },
        { name: "start_time", label: "开始", type: "time", value: e.start_time || "" },
        { name: "end_time", label: "结束", type: "time", value: e.end_time || "" },
        { name: "location", label: "地点", value: e.location || "", full: true },
      ]),
      extra: ev ? [{ label: "删除", cls: "btn-danger", onClick: () => PW.api.del("events/" + ev.id) }] : [],
      onSubmit: (v) => {
        const body = { ...v, start_time: v.start_time || null, end_time: v.end_time || null };
        return ev ? PW.api.patch("events/" + ev.id, body) : PW.api.post("events", body);
      },
    });
  };

  /* 倒数日弹窗 */
  PW.editCountdown = (c) => {
    const x = c || { title: "", date: PW.addDays(PW.today(), 30), kind: "其他", repeat: "none", icon: "⏳" };
    PW.modal({
      title: c ? "编辑倒数日" : "添加倒数日",
      body: PW.fields([
        { name: "title", label: "名称", value: x.title, required: true, full: true, placeholder: "考研初试 / 妈妈生日 / 发薪日" },
        { name: "date", label: "日期（生日、纪念日填最初那天）", type: "date", value: x.date },
        { name: "repeat", label: "重复", type: "select", value: x.repeat, options: [["none", "不重复"], ["yearly", "每年"], ["monthly", "每月"]] },
        { name: "kind", label: "类型", type: "select", value: x.kind, options: ["考试", "纪念日", "生日", "假期", "发薪日", "其他"].map((k) => [k, k]) },
        { name: "icon", label: "图标（emoji）", value: x.icon },
      ]),
      extra: c ? [{ label: "删除", cls: "btn-danger", onClick: () => PW.api.del("countdowns/" + c.id) }] : [],
      onSubmit: (v) => (c ? PW.api.patch("countdowns/" + c.id, v) : PW.api.post("countdowns", v)),
    });
  };
  PW.listCountdowns = async () => {
    const { items } = await PW.api.get("countdowns/upcoming?date=" + PW.today());
    const m = PW.modal({
      title: `全部倒数日（${items.length}）`,
      body: `<div class="cd-list">${items.map(countdownHTML).join("") || `<div class="empty">还没有倒数日</div>`}</div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">也可以对 Tokeny 说「加个倒数日：考研 12 月 19 日」。</p>`,
      extra: [{ label: "添加", cls: "btn-primary", onClick: () => { setTimeout(() => PW.editCountdown(null), 0); return true; } }],
    });
    m.form.querySelector(".cd-list").onclick = (e) => {
      const row = e.target.closest("[data-cd]");
      if (row) { m.close(); PW.editCountdown(items.find((c) => c.id === +row.dataset.cd)); }
    };
  };

  PW.register("today", {
    title: "今日焦点",
    sub: (d) => `${d.date.replace(/-/g, ".")} ${d.weekday} · 数据保存在本机`,
    load: () => {
      const q = new URLSearchParams(location.search).get("clock");
      return PW.api.get("today?date=" + PW.today() + (q ? "&at=" + encodeURIComponent(PW.hm(PW.now())) : ""));
    },
    render,
    tick: (now) => tick(now, false),
    leave: () => { document.title = "个人工作台"; },
  });
})();
