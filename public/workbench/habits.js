/* ============================================================
 * 习惯打卡 + 热力图
 * 导出：PW.register("habits"), PW.heatmap
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const h = await PW.api.get("habits/overview", { days: 371, date: PW.today() });
      view.innerHTML =
        '<div class="habit-tiles">' +
        h.habits.map((x) =>
          '<div class="htile" data-id="' + x.id + '">' +
          '<div class="big-ico">' + x.icon + '</div>' +
          '<div class="habit-name">' + x.name + '</div>' +
          '<div class="streak">' + x.streak + ' 天</div>' +
          '</div>'
        ).join("") +
        '</div>' +
        '<div class="heat-card">' +
        '<div class="heat-title">打卡热力图</div>' +
        PW.heatmap(h.matrix) +
        '</div>';

      $$(".htile", view).forEach((t) => {
        t.addEventListener("click", async () => {
          await PW.api.post("habits/checkin", { id: t.dataset.id, date: PW.today() });
          PW.toast("已打卡");
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  /* 热力图：371 天 = 53 周 × 7 天 */
  function heatmap(matrix) {
    const weeks = 53, days = 7;
    let cells = "";
    for (let w = 0; w < weeks; w++) {
      for (let d = 0; d < days; d++) {
        const idx = w * days + d;
        const v = matrix[idx] || 0;
        cells += '<rect x="' + (w * 13) + '" y="' + (d * 13) + '" width="11" height="11" rx="2.5" fill="' + heatColor(v) + '"/>';
      }
    }
    return '<svg class="heat" viewBox="0 0 ' + (weeks * 13) + ' ' + (days * 13) + '">' + cells + '</svg>';
  }

  function heatColor(v) {
    const op = Math.min(1, v / 5);
    return 'color-mix(in srgb, var(--accent) ' + Math.round(op * 100) + '%, transparent)';
  }

  PW.heatmap = heatmap;
  PW.register("habits", render);
})();