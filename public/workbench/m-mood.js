/* ============================================================
 * 情绪模块：心情记录 + 7 天趋势
 * 导出：PW.registerModule({ key: "mood" })
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const data = await PW.api.get("mood");
      const today = PW.today();
      const todayRec = data[today] || { score: 0, note: "" };

      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        days.push({ label: key.slice(5), score: (data[key] || {}).score || 0 });
      }

      const chart = PW.Charts.line(days, { height: 120, xLabel: "日期", yLabel: "心情" });

      view.innerHTML =
        '<div class="mood-view">' +
        '<div class="mood-card">' +
        '<div class="mood-head"><h3>今天的心情</h3><span class="mood-score">' + todayRec.score + ' / 5</span></div>' +
        '<div class="mood-scale">' +
        [1, 2, 3, 4, 5].map((n) =>
          '<button class="mood-btn" data-score="' + n + '"' + (todayRec.score === n ? ' class="on"' : "") + '>' + n + '</button>'
        ).join("") +
        '</div>' +
        '<input class="input" id="mood-note" placeholder="一句话记录">' +
        '<button class="btn" data-save>保存</button>' +
        '</div>' +
        '<div class="mood-card">' +
        '<div class="mood-head"><h3>近 7 天趋势</h3></div>' +
        '<div class="mood-chart">' + chart + '</div>' +
        '</div>' +
        '</div>';

      $$("[data-score]", view).forEach((b) => {
        b.addEventListener("click", () => {
          $$("[data-score]", view).forEach((x) => x.classList.remove("on"));
          b.classList.add("on");
        });
      });

      $("[data-save]", view).addEventListener("click", async () => {
        const score = Number($("[data-score].on", view).dataset.score || 0);
        const note = $("#mood-note", view).value.trim();
        if (!score) return;
        await PW.api.post("mood", { date: today, score, note });
        PW.toast("已记录");
        render(view);
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.registerModule({ key: "mood", render });
})();