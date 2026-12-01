/* ============================================================
 * 购物清单模块
 * 导出：PW.registerModule({ key: "shop" })
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const list = await PW.api.get("shopping");
      view.innerHTML =
        '<div class="shop-view">' +
        '<div class="shop-add">' +
        '<input class="input" id="shop-input" placeholder="添加购物项…">' +
        '<button class="btn" data-add>加入清单</button>' +
        '</div>' +
        '<div class="shop-list">' +
        list.map((it) =>
          '<div class="shop-item" data-id="' + it.id + '">' +
          '<input type="checkbox"' + (it.done ? " checked" : "") + ' data-toggle="' + it.id + '">' +
          '<span class="shop-name"' + (it.done ? ' class="done"' : "") + '>' + it.name + '</span>' +
          '<span class="shop-qty">' + it.qty + '</span>' +
          '<button class="icon-btn" data-del="' + it.id + '">' + ICONS.trash + '</button>' +
          '</div>'
        ).join("") +
        '</div>' +
        '</div>';

      $("[data-add]", view).addEventListener("click", async () => {
        const name = $("#shop-input", view).value.trim();
        if (!name) return;
        await PW.api.post("shopping", { name });
        render(view);
      });

      $$("[data-toggle]", view).forEach((cb) => {
        cb.addEventListener("change", async () => {
          await PW.api.patch("shopping/" + cb.dataset.toggle, { done: cb.checked });
          render(view);
        });
      });

      $$("[data-del]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.del("shopping/" + b.dataset.del);
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.registerModule({ key: "shop", render });
})();