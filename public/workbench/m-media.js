/* ============================================================
 * 媒体模块：音乐 / 视频 / 播客播放列表
 * 导出：PW.registerModule({ key: "media" })
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const data = await PW.api.get("media");
      const items = (data.items || []).map((it) =>
        '<div class="med-item" data-id="' + it.id + '">' +
        '<div class="med-ico">' + ICONS.music + '</div>' +
        '<div class="med-main"><b>' + it.title + '</b><span>' + it.source + '</span></div>' +
        '<button class="icon-btn" data-del="' + it.id + '">' + ICONS.trash + '</button>' +
        '</div>'
      ).join("");

      view.innerHTML =
        '<div class="med-view">' +
        '<div class="med-add">' +
        '<input class="input" id="med-title" placeholder="标题">' +
        '<input class="input" id="med-source" placeholder="来源 / 链接">' +
        '<button class="btn" data-add>添加</button>' +
        '</div>' +
        '<div class="med-list">' + items + '</div>' +
        '</div>';

      $("[data-add]", view).addEventListener("click", async () => {
        const title = $("#med-title", view).value.trim();
        const source = $("#med-source", view).value.trim();
        if (!title) return;
        await PW.api.post("media", { title, source });
        render(view);
      });

      $$("[data-del]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.del("media/" + b.dataset.del);
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.registerModule({ key: "media", render });
})();