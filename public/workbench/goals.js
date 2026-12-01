/* 目标拆解：年度 → 季度 → 月 → 周，进度自下而上汇总；默认收起 */
(function () {
  "use strict";
  const { esc, icon } = PW;
  const LV = { year: "年度", quarter: "季度", month: "月", week: "周" };
  const NEXT = { year: "quarter", quarter: "month", month: "week" };
  const open = new Set(JSON.parse(localStorage.getItem("pwb-goal-open") || "[]"));
  let D = null;

  PW.isoWeek = (d) => {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y = t.getUTCFullYear();
    const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
    return `${y}-W${PW.pad(w)}`;
  };
  const period = (lv) => {
    const d = PW.now();
    return { year: String(d.getFullYear()), quarter: `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`,
      month: `${d.getFullYear()}-${PW.pad(d.getMonth() + 1)}`, week: PW.isoWeek(d) }[lv];
  };

  function nodes(g, depth) {
    return g.children.map((c) => `<div class="gnode ${c.status === "done" ? "done" : ""}" style="--d:${depth}">
        <span class="badge lv">${LV[c.level]}</span><span class="grow ellipsis">${esc(c.title)} <span class="muted" style="font-size:11.5px">${esc(c.period || "")}</span></span>
        ${c.task_total ? `<span class="muted" style="font-size:11.5px">任务 ${c.task_done}/${c.task_total}</span>` : ""}
        ${PW.bar(c.computed, "g" + c.id)}<b class="num" style="width:38px;text-align:right;font-size:12.5px">${c.computed}%</b>
        ${NEXT[c.level] ? `<button class="icon-btn sm" data-act="add" data-id="${c.id}" title="拆解下一级">${icon("plus")}</button>` : ""}
        <button class="icon-btn sm" data-act="edit" data-id="${c.id}" title="编辑">${icon("edit")}</button></div>${nodes(c, depth + 1)}`).join("");
  }
  const count = (g) => g.children.reduce((s, c) => s + 1 + count(c), 0);

  function render(el, data) {
    D = data;
    const wk = period("week");
    const byId = Object.fromEntries(data.flat.map((g) => [g.id, g]));
    const weekGoals = data.flat.filter((g) => g.level === "week" && g.period === wk);
    const years = data.roots;
    el.innerHTML = `
      <div class="toolbar"><span class="card-t" style="font-size:15px">本周目标 · ${wk}</span><span class="grow"></span>
        <button class="btn" data-act="add-week">${icon("plus")}本周目标</button><button class="btn btn-primary" data-act="add-year">${icon("plus")}年度目标</button></div>
      <div class="goal-week">${weekGoals.map((g, i) => `<section class="card" style="--i:${i};flex-direction:row;gap:14px;align-items:center;cursor:pointer" data-act="edit" data-id="${g.id}">
          ${PW.ring({ size: 70, value: g.computed / 100, key: "wkg" + g.id, inner: `<b class="num" style="font-size:15px">${g.computed}%</b>` })}
          <div class="grow" style="min-width:0"><b style="display:block;font-size:14.5px">${esc(g.title)}</b>
          <span class="muted" style="font-size:12px">${g.parent_id && byId[g.parent_id] ? "↑ " + esc(byId[g.parent_id].title) : "独立目标"}${g.task_total ? ` · 任务 ${g.task_done}/${g.task_total}` : ""}</span></div></section>`).join("")
        || `<section class="card"><div class="empty">本周还没有目标。从下面的年度目标逐级拆解，或直接加一个本周目标。</div></section>`}</div>
      <div class="toolbar"><span class="card-t" style="font-size:15px">年度目标</span><span class="muted" style="font-size:12.5px">进度 = 子目标平均；最底层按关联任务完成率或手动进度</span></div>
      <div class="goal-years">${years.map((g, i) => `<section class="card" style="--i:${i + weekGoals.length}">
          <div class="gy-head">${PW.ring({ size: 86, value: g.computed / 100, key: "gy" + g.id, inner: `<b class="num" style="font-size:19px">${g.computed}%</b>` })}
            <div class="grow" style="min-width:0"><span class="badge accent">${LV[g.level]} · ${esc(g.period || "")}</span>
            <div class="gy-title" style="margin-top:6px">${esc(g.title)}</div>
            <div class="muted" style="font-size:12.5px">${count(g)} 个子目标${g.status === "done" ? " · 已完成" : ""}</div></div>
            <button class="icon-btn sm" data-act="edit" data-id="${g.id}">${icon("edit")}</button></div>
          <div class="gtree ${open.has(g.id) ? "open" : ""}" id="gt${g.id}">${nodes(g, 0) || `<div class="empty">还没有拆解</div>`}
            ${NEXT[g.level] ? `<button class="btn btn-sm" style="margin-top:10px" data-act="add" data-id="${g.id}">${icon("plus")}拆解${LV[NEXT[g.level]]}目标</button>` : ""}</div>
          <button class="btn btn-sm toggle-tree" data-act="toggle" data-id="${g.id}">${open.has(g.id) ? "收起" : "展开拆解"} ${icon("down")}</button>
        </section>`).join("") || `<section class="card"><div class="empty">还没有年度目标</div></section>`}</div>`;

    el.onclick = (e) => {
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const id = +a.dataset.id;
      const g = byId[id];
      switch (a.dataset.act) {
        case "toggle":
          open.has(id) ? open.delete(id) : open.add(id);
          localStorage.setItem("pwb-goal-open", JSON.stringify([...open]));
          document.getElementById("gt" + id).classList.toggle("open");
          a.innerHTML = `${open.has(id) ? "收起" : "展开拆解"} ${icon("down")}`;
          return;
        case "edit": return editGoal(g);
        case "add": return editGoal(null, { parent_id: id, level: NEXT[g.level], period: period(NEXT[g.level]) });
        case "add-year": return editGoal(null, { level: "year", period: period("year") });
        case "add-week": return editGoal(null, { level: "week", period: period("week") });
      }
    };
  }

  function editGoal(g, defaults = {}) {
    const x = g || { title: "", progress: 0, status: "active", ...defaults };
    const leaf = !g || (!g.children.length && !g.task_total);
    PW.modal({
      title: g ? "编辑目标" : `新的${LV[x.level]}目标`,
      body: PW.fields([
        { name: "title", label: "目标", value: x.title, required: true, full: true, placeholder: "可衡量的结果，例如：11 月跑量 60 公里" },
        { name: "level", label: "层级", type: "select", value: x.level, options: Object.entries(LV) },
        { name: "period", label: "周期", value: x.period || "", placeholder: "2026 / 2026-Q4 / 2026-11 / 2026-W47" },
        ...(leaf ? [{ name: "progress", label: "手动进度 %", type: "range", value: x.progress || 0, min: 0, max: 100, step: 5, full: true }] : []),
        { name: "status", label: "状态", type: "select", value: x.status, options: [["active", "进行中"], ["done", "已完成"], ["dropped", "放弃"]] },
        { name: "note", label: "备注", value: x.note || "" },
      ]) + (leaf ? "" : `<p class="muted" style="font-size:12px;margin:10px 0 0">这个目标有子目标或关联任务，进度自动汇总。</p>`),
      extra: g ? [{ label: "删除", cls: "btn-danger", onClick: () => PW.api.del("goals/" + g.id) }] : [],
      onSubmit: (v) => {
        const body = { ...v, parent_id: x.parent_id || null };
        if (body.progress !== undefined) body.progress = +body.progress;
        return g ? PW.api.patch("goals/" + g.id, body) : PW.api.post("goals", body);
      },
    });
  }

  PW.register("goals", {
    title: "目标拆解",
    sub: (d) => `${d.roots.length} 个年度目标 · 年 → 季 → 月 → 周`,
    load: () => PW.api.get("goals/tree"),
    render,
  });
})();
