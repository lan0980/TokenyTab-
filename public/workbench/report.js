/* ============================================================
 * 每日简报 / 晚间复盘
 * 导出：PW.register("report")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    const kind = PW.now().getHours() < 18 ? "morning" : "evening";
    try {
      const r = await PW.api.get("report/" + kind, { date: PW.today() });
      view.innerHTML =
        '<div class="report-view">' +
        '<div class="report-head">' +
        '<div class="report-title">' + (kind === "morning" ? "早安简报" : "晚间复盘") + '</div>' +
        '<div class="report-date">' + PW.today() + '</div>' +
        '</div>' +
        '<div class="report-body">' + r.text + '</div>' +
        '<div class="report-actions">' +
        '<button class="btn" data-share>分享简报</button>' +
        '</div>' +
        '</div>';

      $("[data-share]", view).addEventListener("click", () => {
        const text = r.text;
        navigator.clipboard && navigator.clipboard.writeText(text).then(() => PW.toast("已复制简报"));
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("report", render);
})();