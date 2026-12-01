/* ============================================================
 * 副屏待机：时钟 + 待办 + 天气占位 + 标语
 * 导出：PW.register("standby")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const todos = await PW.api.get("tasks/standby");
      view.innerHTML =
        '<div class="standby-clock">' +
        '<div class="sc-time" id="sc-time">' + PW.hm(PW.now()) + '</div>' +
        '<div class="sc-date">' + PW.today() + '</div>' +
        '</div>' +
        '<div class="standby-todos">' +
        '<div class="st-title">接下来的任务</div>' +
        todos.map((t) =>
          '<div class="st-item"><span class="st-dot"></span>' + t.title + '</div>'
        ).join("") +
        '</div>' +
        '<div class="standby-slogan" id="sc-slogan">专注当下，从容前行</div>';

      const slogans = [
        "专注当下，从容前行",
        "今日事，今日毕",
        "保持节奏，持续输出",
        "小步快跑，积少成多",
        "早睡早起，精力充沛",
      ];
      const slog = slogans[Math.floor(PW.now().getHours() / 5) % slogans.length];
      $("#sc-slogan", view).textContent = slog;

      setInterval(() => {
        const el = $("#sc-time", view);
        if (el) el.textContent = PW.hm(PW.now());
      }, 1000);
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("standby", render);
})();