/* ============================================================
 * 待办与项目看板（拖拽改状态 / 排序）
 * 导出：PW.register("tasks")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  const LS_PROJ = "pwb-proj";
  const LS_MODE = "pwb-taskmode";

  async function loadBoard() {
    const mode = localStorage.getItem(LS_MODE) || "kanban";
    const params = { mode };
    const q = new URLSearchParams(location.search).get("q");
    if (q) params.q = q;
    const tag = new URLSearchParams(location.search).get("tag");
    if (tag) params.tag = tag;
    return await PW.api.get("board", params);
  }

  function renderKanban(data, view) {
    view.innerHTML =
      '<div class="kanban">' +
      data.columns.map((col) =>
        '<div class="kcol" data-col="' + col.key + '">' +
        '<div class="kcol-h">' + col.label + ' <span class="kcol-h-count">' + col.items.length + '</span></div>' +
        '<div class="card-body">' +
        col.items.map((t) =>
          '<div class="kcard" draggable="true" data-id="' + t.id + '" data-col="' + col.key + '">' +
          '<b>' + t.title + '</b>' +
          '<div class="meta">' + (t.tags || []).map((x) => '<span class="tag">' + x + '</span>').join("") + '</div>' +
          '</div>'
        ).join("") +
        '</div>' +
        '</div>'
      ).join("") +
      '</div>';

    // 拖拽
    $$(".kcard", view).forEach((card) => {
      card.addEventListener("dragstart", () => card.classList.add("dragging"));
      card.addEventListener("dragend", () => card.classList.remove("dragging"));
    });
    $$(".kcol", view).forEach((col) => {
      col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drop-over"); });
      col.addEventListener("dragleave", () => col.classList.remove("drop-over"));
      col.addEventListener("drop", async (e) => {
        e.preventDefault();
        col.classList.remove("drop-over");
        const card = e.dataTransfer.getData("text/plain");
        if (!card) return;
        await PW.api.patch("tasks/" + card, { col: col.dataset.col });
        renderKanban(await loadBoard(), view);
      });
    });
  }

  function renderList(data, view) {
    view.innerHTML =
      '<table class="tlist">' +
      '<thead><tr><th>任务</th><th>状态</th><th>标签</th></tr></thead>' +
      '<tbody>' +
      data.columns.flatMap((col) => col.items.map((t) =>
        '<tr data-id="' + t.id + '" data-col="' + col.key + '">' +
        '<td class="t">' + t.title + '</td>' +
        '<td>' + col.label + '</td>' +
        '<td>' + (t.tags || []).join(", ") + '</td>' +
        '</tr>'
      )).join("") +
      '</tbody>' +
      '</table>';
    $$("tr", view).forEach((tr) => {
      tr.addEventListener("click", async () => {
        await PW.api.patch("tasks/" + tr.dataset.id, { done: !tr.dataset.done });
        renderList(await loadBoard(), view);
      });
    });
  }

  async function render(view) {
    try {
      const data = await loadBoard();
      const mode = localStorage.getItem(LS_MODE) || "kanban";
      if (mode === "list") renderList(data, view);
      else renderKanban(data, view);
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("tasks", render);
})();