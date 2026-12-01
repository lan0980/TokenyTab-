/* ============================================================
 * 今日焦点：时钟 + 现在该做什么 + 番茄钟 + 今日待办
 * + 早安简报 / 晚间复盘 + 日程时间轴 + 习惯 + 倒数日 + 本周目标 + 最近笔记
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  /* ---------- 场景（决定卡片显隐） ---------- */
  const SCENES = {
    morning: { cards: ["clock", "now", "pomo", "todo", "report", "habits", "goals", "notes"] },
    work: { cards: ["clock", "now", "pomo", "todo", "report", "goals"] },
    relax: { cards: ["clock", "now", "pomo", "todo", "habits", "media", "mood", "notes"] },
    default: { cards: ["clock", "now", "pomo", "todo", "report", "habits", "goals", "notes"] },
  };

  /* ---------- 卡片渲染 ---------- */
  const CARDS = {};
  CARDS.clock = (root) => {
    const now = PW.clockFix() || PW.now();
    const d = now;
    const days = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    root.innerHTML =
      '<div class="hero">' +
      '<div class="hero-clock">' +
      '<div class="clock-big">' + PW.hm(d).replace(":", '<span class="colon">:</span>') + '</div>' +
      '<div class="hero-date">' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' + days[d.getDay()] + '</div>' +
      '</div>' +
      '<div class="hero-now">' +
      '<div class="now-panel">' +
      '<div class="now-title">现在该做什么</div>' +
      '<div class="now-body">' +
      '<div class="now-label">' + PW.nowNext().label + '</div>' +
      '<div class="now-detail">' + PW.nowNext().detail + '</div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>';
  };

  CARDS.now = (root) => {
    const nn = PW.nowNext();
    root.innerHTML =
      '<div class="now-card">' +
      '<div class="now-label">' + nn.label + '</div>' +
      '<div class="now-detail">' + nn.detail + '</div>' +
      '</div>';
  };

  CARDS.pomo = (root) => {
    root.innerHTML =
      '<div class="pomo-card">' +
      '<div class="pomo-time">25:00</div>' +
      '<div class="pomo-state">未开始</div>' +
      '<div class="pomo-btns">' +
      '<button class="btn" data-pomo="start">开始专注</button>' +
      '<button class="btn ghost" data-pomo="stop">停止</button>' +
      '</div>' +
      '</div>';
    PW.Pomo.el = root.querySelector(".pomo-card");
    PW.Pomo.ringEl = root.querySelector(".pomo-ring");
    PW.Pomo.render();
  };

  CARDS.todo = async (root) => {
    try {
      const todos = await PW.api.get("tasks", { date: PW.today() });
      root.innerHTML =
        '<div class="todo-list">' +
        todos.map((t) =>
          '<div class="todo' + (t.done ? " done" : "") + '" data-id="' + t.id + '">' +
          '<input type="checkbox"' + (t.done ? " checked" : "") + ' data-toggle="' + t.id + '">' +
          '<span class="todo-title">' + t.title + '</span>' +
          '</div>'
        ).join("") +
        '</div>';
      $$("[data-toggle]", root).forEach((cb) => {
        cb.addEventListener("change", async () => {
          await PW.api.patch("tasks/" + cb.dataset.toggle, { done: cb.checked });
          cb.closest(".todo").classList.toggle("done", cb.checked);
        });
      });
    } catch (e) {
      root.innerHTML = '<div class="todo-list"><div class="todo-empty">加载失败</div></div>';
    }
  };

  CARDS.report = async (root) => {
    const kind = PW.now().getHours() < 18 ? "morning" : "evening";
    try {
      const r = await PW.api.get("report/" + kind, { date: PW.today() });
      root.innerHTML =
        '<div class="report-card">' +
        '<div class="report-title">' + (kind === "morning" ? "早安简报" : "晚间复盘") + '</div>' +
        '<div class="report-body">' + r.text + '</div>' +
        '</div>';
    } catch (e) {
      root.innerHTML = '<div class="report-card"><div class="report-title">简报</div><div class="report-body">加载失败</div></div>';
    }
  };

  CARDS.habits = async (root) => {
    try {
      const h = await PW.api.get("habits/overview", { days: 371, date: PW.today() });
      root.innerHTML =
        '<div class="habit-card">' +
        h.habits.map((x) =>
          '<div class="habit-row" data-id="' + x.id + '">' +
          '<span class="habit-name">' + x.name + '</span>' +
          '<span class="habit-streak">' + x.streak + ' 天</span>' +
          '<button class="btn-sm" data-habit="' + x.id + '">打卡</button>' +
          '</div>'
        ).join("") +
        '</div>';
      $$("[data-habit]", root).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.post("habits/checkin", { id: b.dataset.habit, date: PW.today() });
          PW.toast("已打卡");
        });
      });
    } catch (e) {
      root.innerHTML = '<div class="habit-card"><div class="habit-empty">加载失败</div></div>';
    }
  };

  CARDS.goals = async (root) => {
    try {
      const g = await PW.api.get("goals/tree");
      root.innerHTML =
        '<div class="goal-card">' +
        '<div class="goal-title">本周目标</div>' +
        '<div class="goal-list">' +
        g.week.map((x) =>
          '<div class="goal-item">' +
          '<span class="goal-name">' + x.name + '</span>' +
          '<span class="goal-progress">' + x.progress + '%</span>' +
          '</div>'
        ).join("") +
        '</div>' +
        '</div>';
    } catch (e) {
      root.innerHTML = '<div class="goal-card"><div class="goal-empty">加载失败</div></div>';
    }
  };

  CARDS.notes = async (root) => {
    try {
      const n = await PW.api.get("notes");
      root.innerHTML =
        '<div class="note-card-list">' +
        n.slice(0, 5).map((x) =>
          '<div class="note-item">' +
          '<span class="note-text">' + x.text + '</span>' +
          '<span class="note-date">' + x.date + '</span>' +
          '</div>'
        ).join("") +
        '</div>';
    } catch (e) {
      root.innerHTML = '<div class="note-card-list"><div class="note-empty">加载失败</div></div>';
    }
  };

  /* ---------- 渲染入口 ---------- */
  function render(view) {
    const scene = localStorage.getItem("pwb-scene") || "default";
    const allowed = SCENES[scene] ? SCENES[scene].cards : SCENES.default.cards;
    const grid = document.createElement("div");
    grid.className = "today-grid";
    for (const key of allowed) {
      const card = document.createElement("div");
      card.className = "today-card";
      card.dataset.card = key;
      const fn = CARDS[key];
      if (fn) {
        const inner = document.createElement("div");
        card.appendChild(inner);
        fn(inner);
      }
      grid.appendChild(card);
    }
    view.appendChild(grid);
  }

  PW.register("today", render);
})();