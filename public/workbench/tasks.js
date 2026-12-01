/* 待办与项目：项目列表 + 看板（拖拽改状态 / 排序）+ 列表视图 */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  const S = {
    project: localStorage.getItem("pwb-proj") || "all",
    mode: localStorage.getItem("pwb-taskmode") || "board",
    tag: "",
    q: "",
  };
  let D = null;
  const COLS = [["todo", "待办"], ["doing", "进行中"], ["done", "已完成"]];

  function dueBadge(t) {
    if (!t.due_date) return "";
    if (t.overdue) return `<span class="badge danger">逾期 ${PW.shortDate(t.due_date)}</span>`;
    return `<span class="badge">${icon("clock").replace('class="svgi"', 'class="svgi" style="width:12px;height:12px;margin-right:3px"')}${PW.shortDate(t.due_date)}</span>`;
  }
  const tagsHTML = (t) => (t.tags ? t.tags.split(",").map((x) => `<span class="tag">#${esc(x)}</span>`).join(" ") : "");

  function kcard(t) {
    const P = PW.Pomo;
    return `<div class="kcard p${t.priority} ${P.rowClass(t)}" draggable="true" data-id="${t.id}" ${P.rowAttrs(t)}>
      <div class="kc-top"><b>${esc(t.title)}</b>${t.status !== "done" ? `<span class="kc-fz">${P.taskControls(t)}</span>` : ""}</div>
      <div class="meta">${S.project === "all" && t.project_name ? `<span>${esc(t.project_icon || "")} ${esc(t.project_name)}</span>` : ""}
        ${dueBadge(t)}<span class="badge" style="color:var(--pc)">${PW.PRIO[t.priority]}</span>${PW.pomoBadge(t)}${tagsHTML(t)}</div></div>`;
  }

  function render(el, data) {
    D = data;
    const projects = data.projects;
    const all = projects.reduce((s, p) => s + p.total, 0);
    const cur = projects.find((p) => String(p.id) === String(S.project));
    const items = data.items;
    const done = items.filter((t) => t.status === "done").length;
    el.innerHTML = `<div class="tasks-layout">
      <section class="card" style="--i:0">
        <div class="card-h"><span class="card-t">项目</span><span class="spacer"></span><button class="icon-btn sm" data-act="add-project" title="新建项目">${icon("plus")}</button></div>
        <div class="card-body proj-list">
          <div class="proj ${S.project === "all" ? "on" : ""}" data-proj="all"><div class="row"><span class="grow">🗂️ 全部任务</span><span class="muted num">${all}</span></div></div>
          ${projects.map((p) => `<div class="proj ${String(S.project) === String(p.id) ? "on" : ""}" data-proj="${p.id}" style="--pcol:${p.color}">
            <div class="row"><span class="grow ellipsis">${esc(p.icon)} ${esc(p.name)}</span>${p.overdue ? `<span class="badge danger">${p.overdue}</span>` : ""}<span class="muted num" style="font-size:12px">${p.done}/${p.total}</span></div>
            ${PW.bar(p.progress, "proj" + p.id)}<small>${p.status === "done" ? "已完成" : `进度 ${p.progress}%`}${p.due_date ? ` · 截止 ${PW.shortDate(p.due_date)}` : ""}</small></div>`).join("")}
          <div class="proj ${S.project === "none" ? "on" : ""}" data-proj="none"><div class="row"><span class="grow muted">📥 未归类</span></div></div>
        </div>
      </section>
      <div style="min-width:0;display:flex;flex-direction:column">
        <div class="toolbar">
          <div class="seg"><button class="${S.mode === "board" ? "on" : ""}" data-mode="board">看板</button><button class="${S.mode === "list" ? "on" : ""}" data-mode="list">列表</button></div>
          <input class="input" id="taskQ" placeholder="搜索任务" value="${esc(S.q)}" style="width:180px;height:32px">
          ${data.tags.slice(0, 8).map(([t]) => `<button class="chip ${S.tag === t ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}
          <span class="grow"></span>
          ${cur ? `<button class="btn btn-sm" data-act="edit-project">${icon("edit")}编辑项目</button>` : ""}
          <button class="btn btn-primary" data-act="add-task">${icon("plus")}新任务</button>
        </div>
        ${cur ? `<section class="card" style="--i:1;margin-bottom:var(--gap);flex-direction:row;align-items:center;gap:18px">
            ${PW.ring({ size: 74, value: cur.progress / 100, key: "projring" + cur.id, inner: `<b class="num" style="font-size:17px">${cur.progress}%</b>` })}
            <div class="grow"><div style="font-family:var(--font-head);font-size:18px;font-weight:700">${esc(cur.icon)} ${esc(cur.name)}</div>
            <div class="muted" style="font-size:13px">${esc(cur.description || "")}</div></div>
            <div class="mini-stats" style="margin:0;min-width:300px">
              <div class="mini-stat"><b>${cur.total - cur.done - cur.doing}</b><span>待办</span></div>
              <div class="mini-stat"><b>${cur.doing}</b><span>进行中</span></div>
              <div class="mini-stat"><b>${cur.done}</b><span>已完成</span></div></div></section>` : ""}
        ${S.mode === "board" ? `<div class="kanban" id="kanban">${COLS.map(([k, label], i) => `
          <section class="card kcol" data-status="${k}" style="--i:${i + 2}">
            <div class="card-h"><span class="card-t">${label}</span><span class="kcol-h-count">${data.columns[k].length}</span><span class="spacer"></span>
            ${k !== "done" ? `<button class="icon-btn sm" data-act="add-task" data-status="${k}" title="在这一列加任务">${icon("plus")}</button>` : ""}</div>
            <div class="card-body" data-list>${data.columns[k].map(kcard).join("") || ""}</div></section>`).join("")}</div>`
        : `<section class="card" style="--i:2"><div class="card-h"><span class="card-t">全部 ${items.length} 项</span><span class="badge ok">完成 ${done}</span></div>
          <table class="tlist"><thead><tr><th style="width:36px"></th><th>任务</th><th>项目</th><th>状态</th><th>优先级</th><th>截止</th><th>标签</th><th style="width:150px">专注</th></tr></thead><tbody>
          ${items.map((t) => `<tr class="${t.status === "done" ? "done" : ""} p${t.priority} ${PW.Pomo.rowClass(t)}" data-task="${t.id}">
            <td><button class="check ${t.status === "done" ? "on" : ""}" data-act="toggle" data-id="${t.id}">${icon("check")}</button></td>
            <td class="t">${esc(t.title)}</td><td class="muted">${esc(t.project_icon || "")} ${esc(t.project_name || "—")}</td>
            <td><span class="badge ${t.status === "doing" ? "accent" : t.status === "done" ? "ok" : ""}">${PW.STATUS[t.status]}</span></td>
            <td><span class="dot" style="background:var(--pc);display:inline-block;margin-right:6px"></span>${PW.PRIO[t.priority]}</td>
            <td>${dueBadge(t)}</td><td>${tagsHTML(t)}</td>
            <td><div class="row tl-fz">${PW.pomoBadge(t)}${PW.Pomo.taskControls(t)}</div></td></tr>`).join("")}</tbody></table>
          ${items.length ? "" : `<div class="empty">没有符合条件的任务</div>`}</section>`}
      </div></div>`;
    bind(el);
  }

  function bind(el) {
    el.onclick = async (e) => {
      const proj = e.target.closest("[data-proj]");
      if (proj) { S.project = proj.dataset.proj; localStorage.setItem("pwb-proj", S.project); return PW.go("#/tasks"); }
      const mode = e.target.closest("[data-mode]");
      if (mode) { S.mode = mode.dataset.mode; localStorage.setItem("pwb-taskmode", S.mode); return PW.reload(); }
      const tag = e.target.closest("[data-tag]");
      if (tag) { S.tag = S.tag === tag.dataset.tag ? "" : tag.dataset.tag; return PW.reload(); }
      const a = e.target.closest("[data-act]");
      try {
        if (a) {
          const act = a.dataset.act;
          if (act === "toggle") {
            const t = D.items.find((x) => x.id === +a.dataset.id);
            await PW.api.post("tasks/done", { id: t.id, done: t.status !== "done" });
            return PW.reload();
          }
          if (act === "add-task") {
            const pid = /^\d+$/.test(S.project) ? +S.project : "";
            return PW.editTask(null, { project_id: pid, status: a.dataset.status || "todo" });
          }
          if (act === "add-project") return PW.editProject(null);
          if (act === "edit-project") return PW.editProject(D.projects.find((p) => String(p.id) === String(S.project)));
        }
        const card = e.target.closest("[data-id].kcard, tr[data-task]");
        if (card) return PW.editTask(D.items.find((x) => x.id === +(card.dataset.id || card.dataset.task)));
      } catch (err) { PW.fail(err); }
    };
    const q = $("#taskQ", el);
    let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value.trim(); q.blur(); PW.reload(); }, 450); };
    const kb = $("#kanban", el);
    if (kb) {
      PW.sortable(kb, {
        item: ".kcard", container: ".kcol",
        onDrop: async ({ id, box, from, ids }) => {
          if (box !== from) {
            await PW.api.post("tasks/move", { id, status: box.dataset.status, ids });
            PW.toast(`已移到「${PW.STATUS[box.dataset.status]}」`);
          } else await PW.api.post("tasks/reorder", { ids });
        },
      });
    }
  }

  /* ---------- 任务 / 项目弹窗（今日页也会用） ---------- */
  PW.editTask = async (task, defaults = {}) => {
    const projects = await PW.api.get("projects/summary");
    const t = task || { title: "", priority: 2, status: "todo", ...defaults };
    PW.modal({
      title: task ? "编辑任务" : "新任务",
      body: PW.fields([
        { name: "title", label: "任务", value: t.title, required: true, full: true, placeholder: "要做什么？" },
        { name: "project_id", label: "项目", type: "select", value: t.project_id ?? "", options: [["", "未归类"], ...projects.map((p) => [p.id, `${p.icon} ${p.name}`])] },
        { name: "status", label: "状态", type: "select", value: t.status, options: Object.entries(PW.STATUS) },
        { name: "priority", label: "优先级", type: "select", value: t.priority, options: [[1, "高"], [2, "中"], [3, "低"]] },
        { name: "estimate", label: "预计番茄", type: "number", value: t.estimate || 1, min: 1, max: 20 },
        { name: "due_date", label: "截止日", type: "date", value: t.due_date || "" },
        { name: "plan_date", label: "计划哪天做（出现在当天今日待办）", type: "date", value: t.plan_date || "" },
        { name: "tags", label: "标签（逗号分隔）", value: t.tags || "", full: true },
        { name: "note", label: "备注", type: "textarea", value: t.note || "", full: true },
      ]),
      extra: task ? [{ label: "删除", cls: "btn-danger", onClick: () => PW.api.del("tasks/" + task.id) }] : [],
      onSubmit: (v) => {
        const body = { ...v, project_id: v.project_id ? +v.project_id : null, priority: +v.priority, estimate: +v.estimate || 1,
          due_date: v.due_date || null, plan_date: v.plan_date || null };
        return task ? PW.api.patch("tasks/" + task.id, body) : PW.api.post("tasks", body);
      },
    });
  };

  PW.editProject = (p) => {
    const x = p || { name: "", icon: "📁", color: "#5b8def", status: "active" };
    PW.modal({
      title: p ? "编辑项目" : "新建项目",
      body: PW.fields([
        { name: "name", label: "项目名", value: x.name, required: true, full: true },
        { name: "icon", label: "图标（emoji）", value: x.icon },
        { name: "color", label: "颜色", type: "color", value: x.color },
        { name: "due_date", label: "截止日", type: "date", value: x.due_date || "" },
        { name: "status", label: "状态", type: "select", value: x.status, options: [["active", "进行中"], ["done", "已完成"], ["archived", "归档"]] },
        { name: "description", label: "说明", type: "textarea", value: x.description || "", full: true },
      ]),
      extra: p ? [{ label: "删除项目", cls: "btn-danger", onClick: () => { S.project = "all"; return PW.api.del("projects/" + p.id); } }] : [],
      onSubmit: (v) => {
        const body = { ...v, due_date: v.due_date || null };
        return p ? PW.api.patch("projects/" + p.id, body) : PW.api.post("projects", body);
      },
    });
  };

  PW.register("tasks", {
    title: "待办与项目",
    sub: (d) => `${d.projects.length} 个项目 · ${d.items.filter((t) => t.status !== "done").length} 项未完成 · 拖拽卡片改状态`,
    load: () => {
      const p = new URLSearchParams();
      if (S.project !== "all") p.set("project", S.project);
      if (S.tag) p.set("tag", S.tag);
      if (S.q) p.set("q", S.q);
      return PW.api.get("board?" + p.toString());
    },
    render,
  });
})();
