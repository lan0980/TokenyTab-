/* ============================================================
 * 随手记：#标签、搜索、置顶
 * 导出：PW.register("notes")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    const q = new URLSearchParams(location.search).get("q") || "";
    const tag = new URLSearchParams(location.search).get("tag") || "";
    try {
      const notes = await PW.api.get("notes", { q, tag });
      view.innerHTML =
        '<div class="notes-top">' +
        '<div class="composer">' +
        '<textarea class="input" placeholder="随手记一条… 支持 #标签"></textarea>' +
        '<div class="composer-acts">' +
        '<button class="btn" data-save>保存</button>' +
        '</div>' +
        '</div>' +
        '<div class="masonry">' +
        notes.map((n) =>
          '<div class="note-card' + (n.pinned ? " pinned" : "") + '" data-id="' + n.id + '">' +
          '<p>' + n.text + '</p>' +
          '<div class="row">' +
          '<span>' + n.date + '</span>' +
          (n.tags || []).map((t) => '<span class="tag">' + t + '</span>').join("") +
          '</div>' +
          '<div class="acts">' +
          '<button class="icon-btn" data-pin="' + n.id + '">' + ICONS.pin + '</button>' +
          '<button class="icon-btn" data-del="' + n.id + '">' + ICONS.trash + '</button>' +
          '</div>' +
          '</div>'
        ).join("") +
        '</div>' +
        '</div>';

      $("[data-save]", view).addEventListener("click", async () => {
        const ta = $("textarea", view);
        const text = ta.value.trim();
        if (!text) return;
        const tags = (text.match(/#[^\s#]+/g) || []).map((t) => t.slice(1));
        await PW.api.post("notes", { text, tags });
        PW.toast("已保存");
        render(view);
      });

      $$("[data-pin]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.patch("notes/" + b.dataset.pin, { pinned: true });
          render(view);
        });
      });

      $$("[data-del]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.del("notes/" + b.dataset.del);
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("notes", render);
})();