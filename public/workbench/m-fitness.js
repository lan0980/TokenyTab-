/* ============================================================
 * 健身模块：训练记录 + 体重曲线 + 目标
 * 导出：PW.registerModule({ key: "fitness" })
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const data = await PW.api.get("fitness");
      const body = data.body || {};
      const goals = data.goals || [];
      const logs = data.logs || [];

      const goalRows = goals.map((g) =>
        '<div class="f-goal" data-id="' + g.id + '">' +
        '<div class="f-goal-head"><b>' + g.name + '</b><span>' + Math.round(g.progress * 100) + '%</span></div>' +
        '<div class="pbar"><div class="pbar-in" style="width:' + Math.round(g.progress * 100) + '%"></div></div>' +
        '<div class="f-goal-foot">' +
        '<button class="btn-sm" data-gadd="' + g.id + '">+1</button>' +
        '<button class="btn-sm" data-gdel="' + g.id + '">删除</button>' +
        '</div>' +
        '</div>'
      ).join("");

      const logRows = logs.slice(-10).reverse().map((l) =>
        '<tr><td>' + l.date + '</td><td>' + l.type + '</td><td>' + l.detail + '</td></tr>'
      ).join("");

      view.innerHTML =
        '<div class="fitness-view">' +
        '<div class="f-card">' +
        '<div class="f-card-head"><h3>训练记录</h3></div>' +
        '<div class="f-card-body">' +
        '<div class="f-add">' +
        '<input class="input" id="f-type" placeholder="类型（跑步 / 力量 / 瑜伽…）">' +
        '<input class="input" id="f-detail" placeholder="时长或组数">' +
        '<button class="btn" data-log>记录</button>' +
        '</div>' +
        '<div class="f-stats">' +
        '<div class="f-stat"><b>' + (logs.length) + '</b><span>总记录</span></div>' +
        '<div class="f-stat"><b>' + (logs.filter((l) => l.type !== "休息").length) + '</b><span>有效训练</span></div>' +
        '<div class="f-stat"><b>' + (body.lastWeight || "--") + '</b><span>最新体重(kg)</span></div>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="f-card">' +
        '<div class="f-card-head"><h3>体重曲线</h3></div>' +
        '<div class="f-card-body">' +
        '<div class="f-chart" id="f-chart"></div>' +
        '<div class="f-add">' +
        '<input class="input" id="f-weight" type="number" step="0.1" placeholder="今天体重(kg)">' +
        '<button class="btn" data-weight>记录体重</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="f-card">' +
        '<div class="f-card-head"><h3>目标</h3></div>' +
        '<div class="f-card-body">' +
        '<div class="f-add">' +
        '<input class="input" id="f-goal" placeholder="目标名称（如：每周跑步 3 次）">' +
        '<button class="btn" data-gadd-new>新建目标</button>' +
        '</div>' +
        '<div class="f-goals">' + goalRows + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="f-card">' +
        '<div class="f-card-head"><h3>最近记录</h3></div>' +
        '<div class="f-card-body">' +
        '<table class="tlist"><thead><tr><th>日期</th><th>类型</th><th>内容</th></tr></thead><tbody>' + logRows + '</tbody></table>' +
        '</div>' +
        '</div>' +
        '</div>';

      $("[data-log]", view).addEventListener("click", async () => {
        const type = $("#f-type", view).value.trim();
        const detail = $("#f-detail", view).value.trim();
        if (!type) return;
        await PW.api.post("fitness/log", { type, detail });
        render(view);
      });

      $("[data-weight]", view).addEventListener("click", async () => {
        const w = parseFloat($("#f-weight", view).value);
        if (!w) return;
        await PW.api.post("fitness/weight", { weight: w });
        render(view);
      });

      $$("[data-gadd]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.patch("fitness/goals/" + b.dataset.gadd, { progress: 1 });
          render(view);
        });
      });

      $$("[data-gdel]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.del("fitness/goals/" + b.dataset.gdel);
          render(view);
        });
      });

      $("[data-gadd-new]", view).addEventListener("click", async () => {
        const name = $("#f-goal", view).value.trim();
        if (!name) return;
        await PW.api.post("fitness/goals", { name });
        render(view);
      });

      const chartEl = $("#f-chart", view);
      if (chartEl && logs.length) {
        chartEl.innerHTML = PW.Charts.line(
          logs.slice(-14).map((l) => ({ label: l.date.slice(5), value: l.weight || null })),
          { height: 120 }
        );
      }
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.registerModule({ key: "fitness", render });
})();