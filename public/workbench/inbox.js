/* ============================================================
 * 收件箱：链接 / 图片 / 文件统一收件
 * 导出：PW.register("inbox")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const items = await PW.api.get("inbox");
      view.innerHTML =
        '<div class="inbox-view">' +
        '<div class="inbox-drop" id="inbox-drop">' +
        ICONS.upload +
        '<div>拖入文件 / 图片 / 链接</div>' +
        '</div>' +
        '<div class="inbox-list">' +
        items.map((it) =>
          '<div class="inbox-item" data-id="' + it.id + '">' +
          '<div class="ii-icon">' + (it.type === "link" ? ICONS.link : it.type === "image" ? ICONS.image : ICONS.file) + '</div>' +
          '<div class="ii-main"><b>' + it.name + '</b><span>' + it.type + ' · ' + it.date + '</span></div>' +
          '<button class="icon-btn" data-del="' + it.id + '">' + ICONS.trash + '</button>' +
          '</div>'
        ).join("") +
        '</div>' +
        '</div>';

      const drop = $("#inbox-drop", view);
      drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", async (e) => {
        e.preventDefault();
        drop.classList.remove("over");
        const files = Array.from(e.dataTransfer.files);
        for (const f of files) {
          await PW.api.post("inbox/upload", { name: f.name, type: f.type, size: f.size });
        }
        PW.toast("已添加 " + files.length + " 项");
        render(view);
      });

      $$("[data-del]", view).forEach((b) => {
        b.addEventListener("click", async () => {
          await PW.api.del("inbox/" + b.dataset.del);
          render(view);
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("inbox", render);
})();