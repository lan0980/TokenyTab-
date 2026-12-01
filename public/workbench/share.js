/* ============================================================
 * 分享：导出 / 导入 JSON + 生成分享二维码
 * 导出：PW.register("share")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const d = await PW.api.get("export");
      view.innerHTML =
        '<div class="share-view">' +
        '<div class="card">' +
        '<div class="card-head"><h3>导出数据</h3></div>' +
        '<div class="card-body">' +
        '<pre class="data-pre">' + JSON.stringify(d, null, 2) + '</pre>' +
        '<div class="acts">' +
        '<button class="btn" data-download>' + ICONS.download + ' 下载 JSON</button>' +
        '<button class="btn ghost" data-copy>' + ICONS.copy + ' 复制</button>' +
        '</div>' +
        '</div>' +
        '</div>' +
        '<div class="card">' +
        '<div class="card-head"><h3>分享二维码</h3></div>' +
        '<div class="card-body">' +
        '<div class="qr-box" id="qr-box"></div>' +
        '<input class="input" id="qr-text" placeholder="输入要分享的链接或文本">' +
        '<button class="btn" data-qr>生成二维码</button>' +
        '</div>' +
        '</div>' +
        '<div class="card">' +
        '<div class="card-head"><h3>导入数据</h3></div>' +
        '<div class="card-body">' +
        '<input type="file" accept=".json" id="import-file">' +
        '<button class="btn" data-import>导入</button>' +
        '</div>' +
        '</div>' +
        '</div>';

      $("[data-download]", view).addEventListener("click", () => {
        const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "tokenytab-export.json";
        a.click();
      });

      $("[data-copy]", view).addEventListener("click", () => {
        navigator.clipboard && navigator.clipboard.writeText(JSON.stringify(d, null, 2)).then(() => PW.toast("已复制"));
      });

      $("[data-qr]", view).addEventListener("click", () => {
        const text = $("#qr-text", view).value || location.href;
        $("#qr-box", view).innerHTML = PW.QR.svg(PW.QR.encode(text).matrix);
      });

      $("[data-import]", view).addEventListener("click", () => {
        const f = $("#import-file", view).files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            await PW.api.post("import", JSON.parse(reader.result));
            PW.toast("导入成功");
          } catch (e) { PW.toast("导入失败", true); }
        };
        reader.readAsText(f);
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("share", render);
})();