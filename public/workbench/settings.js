/* ============================================================
 * 设置：主题、情绪、番茄钟参数
 * 导出：PW.register("settings")
 * ============================================================ */
(function () {
  "use strict";

  const $ = (s, p) => (p || document).querySelector(s);
  const $$ = (s, p) => Array.from((p || document).querySelectorAll(s));

  async function render(view) {
    try {
      const cfg = await PW.api.get("config");
      const themes = PW.THEMES.map((t) =>
        '<div class="theme-item" data-theme-id="' + t.id + '"' +
        (cfg.theme === t.id ? ' class="on"' : "") + '>' +
        '<div class="theme-swatch" style="--c:' + t.vars["--accent"] + '"></div>' +
        '<div class="theme-meta"><b>' + t.name + '</b><span>' + t.desc + '</span></div>' +
        '</div>'
      ).join("");
      view.innerHTML =
        '<div class="settings-section">' +
        '<div class="sec-title">主题</div>' +
        '<div class="theme-grid">' + themes + '</div>' +
        '</div>' +
        '<div class="settings-section">' +
        '<div class="sec-title">番茄钟</div>' +
        '<div class="cfg-row"><label>专注（分钟）</label><input class="input" type="number" data-cfg="focusMin" value="' + (cfg.pomoFocusMin || 25) + '"></div>' +
        '<div class="cfg-row"><label>休息（分钟）</label><input class="input" type="number" data-cfg="breakMin" value="' + (cfg.pomoBreakMin || 5) + '"></div>' +
        '</div>';

      $$("[data-theme-id]", view).forEach((t) => {
        t.addEventListener("click", () => {
          PW.api.post("config", { theme: t.dataset.themeId });
          PW.setTheme(t.dataset.themeId);
          PW.toast("主题已切换");
        });
      });

      $$("[data-cfg]", view).forEach((i) => {
        i.addEventListener("change", () => {
          PW.api.post("config", { [i.dataset.cfg]: Number(i.value) });
          PW.Pomo[i.dataset.cfg === "focusMin" ? "focusMin" : "breakMin"] = Number(i.value);
          PW.toast("已保存");
        });
      });
    } catch (e) {
      view.innerHTML = '<div class="card"><div class="card-body">加载失败：' + e.message + '</div></div>';
    }
  }

  PW.register("settings", render);
})();