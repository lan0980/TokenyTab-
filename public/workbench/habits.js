/* 习惯打卡：今日打卡 + 总体日历热力图 + 每个习惯的连续天数与小热力图 */
(function () {
  "use strict";
  const { esc, icon } = PW;
  let D = null;

  /* 日历热力图（周一为一行之首，按列为周） */
  PW.heatmap = ({ values, end, weeks = 26, cell = 13, gap = 3, color = "var(--accent)", labels = true }) => {
    const endD = new Date(end + "T00:00:00");
    const lastMonday = new Date(endD);
    lastMonday.setDate(endD.getDate() - ((endD.getDay() + 6) % 7));
    const start = new Date(lastMonday);
    start.setDate(start.getDate() - (weeks - 1) * 7);
    const left = labels ? 22 : 0;
    const top = labels ? 16 : 0;
    const W = left + weeks * (cell + gap);
    const H = top + 7 * (cell + gap);
    let out = "";
    let lastMonth = -1;
    let lastLabelW = -9;
    for (let w = 0; w < weeks; w++) {
      for (let d = 0; d < 7; d++) {
        const day = new Date(start);
        day.setDate(start.getDate() + w * 7 + d);
        if (day > endD) continue;
        const key = PW.ymd(day);
        const v = values[key] || 0;
        const lvl = v <= 0 ? 0 : v < 0.34 ? 1 : v < 0.6 ? 2 : v < 0.99 ? 3 : 4;
        const fill = lvl ? `color-mix(in srgb, ${color} ${[0, 30, 55, 78, 100][lvl]}%, var(--heat-0))` : "var(--heat-0)";
        const isToday = key === end;
        out += `<rect x="${left + w * (cell + gap)}" y="${top + d * (cell + gap)}" width="${cell}" height="${cell}" rx="3" style="fill:${fill}${isToday ? ";stroke:var(--text);stroke-width:1.5" : ""}"><title>${key}${v ? " · " + Math.round(v * 100) + "%" : " · 未打卡"}</title></rect>`;
        if (labels && d === 0 && day.getMonth() !== lastMonth) {
          lastMonth = day.getMonth();
          if (w < weeks - 1 && w - lastLabelW >= 3) { out += `<text x="${left + w * (cell + gap)}" y="11">${day.getMonth() + 1}月</text>`; lastLabelW = w; }
        }
      }
    }
    if (labels) ["一", "三", "五"].forEach((t, i) => (out += `<text x="0" y="${top + (i * 2) * (cell + gap) + cell - 2}">${t}</text>`));
    return `<svg class="heat chart" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" preserveAspectRatio="xMinYMin meet">${out}</svg>`;
  };
  const legend = (color = "var(--accent)") => `<div class="heat-legend">少 ${[0, 30, 55, 78, 100].map((p) => `<i style="background:${p ? `color-mix(in srgb, ${color} ${p}%, var(--heat-0))` : "var(--heat-0)"}"></i>`).join("")} 多</div>`;

  function render(el, data) {
    D = data;
    const today = data.end;
    const hs = data.habits;
    const doneToday = hs.filter((h) => h.done).length;
    const best = hs.reduce((m, h) => Math.max(m, h.streak), 0);
    el.innerHTML = `
      <div class="toolbar"><span class="card-t" style="font-size:15px">今日打卡 · ${+today.slice(5, 7)} 月 ${+today.slice(8)} 日 ${PW.wd(today)}</span><span class="badge accent">${doneToday}/${hs.length}</span>
        <span class="grow"></span><button class="btn btn-primary" data-act="add">${icon("plus")}新习惯</button></div>
      <div class="habit-tiles">${hs.map((h, i) => `<section class="card htile ${h.done ? "on" : ""}" style="--i:${i};--hc:${h.color || "var(--accent)"}" data-act="toggle" data-id="${h.id}">
          <div class="row" style="width:100%"><span class="big-ico">${esc(h.icon)}</span><span class="grow"></span><span class="check ${h.done ? "on" : ""}">${icon("check")}</span></div>
          <b style="font-size:15px">${esc(h.name)}</b>
          <div class="row" style="width:100%"><span class="streak">🔥 ${PW.count(h.streak, "hs" + h.id)} 天</span><span class="grow"></span><span class="muted" style="font-size:12px">本周 ${h.week_count}/${h.target_per_week}</span></div>
        </section>`).join("") || `<section class="card"><div class="empty">还没有习惯，点右上角新建一个</div></section>`}</div>
      <section class="card" style="--i:${hs.length}">
        <div class="card-h"><span class="card-t">打卡日历 · 近一年</span><span class="spacer"></span>
          <span class="muted" style="font-size:12.5px;margin-right:12px">最长连续进行中 <b class="num" style="color:var(--warn)">${best}</b> 天</span>${legend()}</div>
        ${PW.heatmap({ values: data.daily, end: today, weeks: 52, cell: 15, gap: 4 })}
      </section>
      <section class="card" style="--i:${hs.length + 1};margin-top:var(--gap)">
        <div class="card-h"><span class="card-t">每个习惯</span></div>
        ${hs.map((h) => `<div class="hrow">
            <div class="row" data-act="edit" data-id="${h.id}" style="cursor:pointer"><span class="habit-ico" style="background:color-mix(in srgb, ${h.color || "var(--accent)"} 18%, transparent)">${esc(h.icon)}</span>
              <div class="grow"><b>${esc(h.name)}</b><div class="muted" style="font-size:11.5px">每周目标 ${h.target_per_week} 次</div></div></div>
            ${PW.heatmap({ values: Object.fromEntries(h.dates.map((x) => [x, 1])), end: today, weeks: 40, cell: 10, gap: 3, color: h.color || "var(--accent)", labels: false })}
            <div class="hstats"><div><b style="color:var(--warn)">${h.streak}</b><span>连续</span></div><div><b>${h.best}</b><span>最长</span></div>
              <div><b>${h.rate30}%</b><span>近30天</span></div><div><b>${h.total}</b><span>累计</span></div></div></div>`).join("")}
      </section>`;

    el.onclick = async (e) => {
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const id = +a.dataset.id;
      try {
        if (a.dataset.act === "toggle") {
          const r = await PW.api.post("habits/toggle", { id, date: today });
          PW.toast(r.done ? `🔥 ${r.habit} 打卡成功，连续 ${r.streak} 天` : `已取消 ${r.habit} 的打卡`);
          return PW.reload();
        }
        if (a.dataset.act === "add") return editHabit(null);
        if (a.dataset.act === "edit") return editHabit(D.habits.find((h) => h.id === id));
      } catch (err) { PW.fail(err); }
    };
  }

  function editHabit(h) {
    const x = h || { name: "", icon: "✅", color: "#22b07d", target_per_week: 7 };
    PW.modal({
      title: h ? "编辑习惯" : "新习惯",
      body: PW.fields([
        { name: "name", label: "习惯", value: x.name, required: true, full: true, placeholder: "例如：睡前不看手机" },
        { name: "icon", label: "图标（emoji）", value: x.icon },
        { name: "color", label: "颜色", type: "color", value: x.color || "#22b07d" },
        { name: "target_per_week", label: "每周目标次数", type: "number", value: x.target_per_week, min: 1, max: 7 },
      ]),
      extra: h ? [{ label: "归档（不再显示）", cls: "btn-danger", onClick: () => PW.api.patch("habits/" + h.id, { archived: 1 }) }] : [],
      onSubmit: (v) => {
          const body = { ...v, target_per_week: +v.target_per_week || 7 };
          return h ? PW.api.patch("habits/" + h.id, body) : PW.api.post("habits", body);
        },
    });
  }

  PW.register("habits", {
    title: "习惯打卡",
    sub: (d) => `${d.habits.length} 个习惯 · 点卡片即可打卡 / 取消`,
    load: () => PW.api.get("habits/overview?days=371&date=" + PW.today()),
    render,
  });
})();
