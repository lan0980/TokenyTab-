/* ============================================================
 * 书签模块：常用链接收藏
 * 导出：PW.registerModule({ key: "bookmarks" })
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const list = await PW.api.get("bookmarks");
      view.innerHTML =
        '<div class="bm-view">' +
        '<div class="bm-add">' +
        '<input class="input" id="bm-url" placeholder="https://…">' +
        '<input class="input" id="bm-title" placeholder="名称">' +
        '<button class="btn" data-add>收藏</button>' +
        '</div>' +
        '<div class="bm-grid">' +
        list.map((b) =>
          '<a class="bm-item" href="' + b.url + '" target="_blank" rel="noopener" data-id="' + b.id + '">' +
          '<div class="bm-title">' + b.title + '</div>' +
          '<div class="bm-url">' + b.url + '</div>' +
          '</a>'
        ).join("") +
        '</div>' +
        '</div>';

      $("[data-add]", view).addEventListener("click", async () => {
        const url = $("#bm-url", view).value.trim();
        const title = $("#bm-title", view).value.trim();
        if (!url) return;
        await PW.api.post("bookmarks", { url, title });
        render(view);
      });

      $$(".bm-item", view).forEach((a) => {
        a.addEventListener("contextmenu", async (e) => {
          e.preventDefault();
          await PW.api.del("bookmarks/" + a.dataset.id);
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.registerModule({ key: "bookmarks", render });
})();