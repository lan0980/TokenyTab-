/* ============================================================
 * 目标拆解：年 → 季 → 月 → 周，自下而上汇总
 * 导出：PW.register("goals")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));
  const LS_OPEN = "pwb-goal-open";

  async function render(view) {
    try {
      const tree = await PW.api.get("goals/tree");
      view.innerHTML =
        '<div class="goal-years">' +
        tree.years.map((y) =>
          '<div class="gy">' +
          '<div class="gy-head">' +
          '<div class="gy-title">' + y.name + '</div>' +
          '<div class="gy-progress">' + y.progress + '%</div>' +
          '</div>' +
          '<div class="gtree' + (localStorage.getItem(LS_OPEN) === y.id ? " open" : "") + '" data-tree="' + y.id + '">' +
          y.quarters.map((q) =>
            '<div class="gnode" style="--d:0">' +
            '<span class="lv">Q' + (q.index + 1) + '</span>' +
            '<span class="grow">' + q.name + '</span>' +
            '<div class="bar">' + progressBar(q.progress) + '</div>' +
            '</div>'
          ).join("") +
          '</div>' +
          '</div>'
        ).join("") +
        '</div>';

      $$("[data-tree]", view).forEach((t) => {
        t.addEventListener("click", () => {
          t.classList.toggle("open");
          localStorage.setItem(LS_OPEN, t.dataset.tree);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  function progressBar(pct) {
    return '<div class="pbar"><div class="pbar-in" style="width:' + pct + '%"></div></div>';
  }

  PW.register("goals", render);
})();