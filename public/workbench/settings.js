/* 主题与设置：主题画廊（每个主题一张实时预览卡）、个人设置、数据目录与备份 */
(function () {
  "use strict";
  const { esc, icon } = PW;

  const preview = (t) => `<button class="tp ${PW.theme() === t.id ? "on" : ""}" data-pick="${t.id}" title="切换到「${t.name}」">
      <div data-theme="${t.id}">
        <div class="tp-bg">
          <div class="tp-card"><div style="font-size:10px;color:var(--muted)">下午好</div><div class="tp-clock">15:12</div>
            <div class="tp-line"><i style="width:62%"></i></div><div class="tp-line"><i style="width:38%"></i></div></div>
          <div class="tp-card" style="display:grid;place-items:center">${PW.ring({ size: 62, value: 0.68, inner: `<b class="num" style="font-size:12px;color:var(--text)">68%</b>` })}</div>
        </div>
        <div class="tp-meta"><b>${t.name}${PW.theme() === t.id ? " ✓" : ""}</b><span>${t.tag} · ${t.desc}</span></div>
      </div></button>`;

  const themeName = (id) => (PW.THEMES.find((t) => t.id === id) || {}).name || id;
  const modName = (k) => (PW.modules.find((m) => m.key === k) || {}).name || k;
  const mods = () => PW.modules.filter((m) => !PW.serverModules || PW.serverModules.includes(m.key));

  function render(el, [s, h, tpl]) {
    PW.applyServerTheme(s.theme);
    const hidden = PW.hiddenCards(s);
    const homeOn = new Set(String(s.home_modules || "").split(",").filter(Boolean));
    el.innerHTML = `
      <section class="card" style="--i:0">
        <div class="card-h"><span class="card-t">主题画廊</span><span class="badge accent">${PW.THEMES.length} 套</span><span class="spacer"></span>
          <span class="muted" style="font-size:12.5px">点一下立即生效并记住；也可以跟 Tokeny 说「换成樱花主题」</span></div>
        <div class="gallery" id="gallery">${PW.THEMES.map(preview).join("")}</div>
      </section>
      <div class="settings-grid">
        <section class="card" style="--i:1">
          <div class="card-h"><span class="card-t">场景模板</span>${tpl.current ? `<span class="badge accent">当前：${esc(tpl.items.find((t) => t.id === tpl.current).name)}</span>` : ""}<span class="spacer"></span>
            <button class="btn btn-sm" data-act="scene">${icon("sparkle")}切换场景</button></div>
          <div class="scene-grid">${tpl.items.map((t) => `<button type="button" class="scene ${t.id === tpl.current ? "on" : ""}" data-scene="${t.id}">
            <span class="scene-ico">${t.icon}</span><b>${esc(t.name)}</b><span>${esc(t.desc)}</span>
            <em>主题 ${esc(themeName(t.theme))}${t.hidden.length ? " · 隐藏 " + t.hidden.map((k) => tpl.cards[k]).join("、") : ""}${t.modules && t.modules.length ? " · 模块 " + t.modules.map(modName).join("、") : ""}</em></button>`).join("")}</div>
          <p class="muted" style="font-size:12px;margin:10px 0 0">切换时可选「合并模板内容」或「只换布局」，都不会删除你的数据。</p>
        </section>
        <section class="card" style="--i:2">
          <div class="card-h"><span class="card-t">首页卡片</span><span class="spacer"></span><span class="muted" style="font-size:12px">时钟主卡和今日待办始终显示</span></div>
          <form id="cardsForm" class="cards-form">${Object.entries(tpl.cards).map(([k, label]) => `<label class="switch-row"><input type="checkbox" name="${k}" ${hidden.has(k) ? "" : "checked"}> ${esc(label)}</label>`).join("")}
            <div class="row" style="justify-content:flex-end;grid-column:1/-1"><button class="btn btn-primary btn-sm">${icon("check")}保存首页布局</button></div></form>
        </section>
        ${mods().length ? `<section class="card" style="--i:2">
          <div class="card-h"><span class="card-t">生活模块</span><span class="spacer"></span><span class="muted" style="font-size:12px">不用的模块可以从侧栏隐藏，数据会保留</span></div>
          <form id="modsForm" class="mods-form">
            <div class="mods-row mods-head"><span></span><span>侧栏显示</span><span>首页卡片</span></div>
            ${mods().map((m) => `<div class="mods-row"><span>${icon(m.icon)} ${esc(m.name)}</span>
              <label class="switch-row"><input type="checkbox" name="show_${m.key}" ${PW.moduleHidden(m.key) ? "" : "checked"}></label>
              <label class="switch-row">${PW.homeCards[m.key] ? `<input type="checkbox" name="home_${m.key}" ${homeOn.has(m.key) ? "checked" : ""}>` : `<span class="muted">—</span>`}</label></div>`).join("")}
            <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn btn-primary btn-sm">${icon("check")}保存模块设置</button></div></form></section>` : ""}
        <section class="card" style="--i:1">
          <div class="card-h"><span class="card-t">个人设置</span></div>
          <form id="prefs" autocomplete="off">${PW.fields([
            { name: "user_name", label: "怎么称呼你", value: s.user_name || "" },
            { name: "focus_goal", label: "每日专注目标（分钟）", type: "number", value: s.focus_goal || 180, min: 15, max: 960 },
            { name: "focus_minutes", label: "番茄时长（分钟）", type: "number", value: s.focus_minutes || 25, min: 5, max: 120 },
            { name: "break_minutes", label: "休息时长（分钟）", type: "number", value: s.break_minutes || 5, min: 1, max: 60 },
          ])}<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn btn-primary">${icon("check")}保存</button></div></form>
        </section>
        <section class="card" style="--i:2">
          <div class="card-h"><span class="card-t">数据在本机</span></div>
          <div class="muted" style="font-size:12.5px;margin-bottom:6px">数据库文件（${esc(h.source)}）</div>
          <code class="path">${esc(h.db)}</code>
          <div class="row" style="margin:12px 0;flex-wrap:wrap">
            <button class="btn" data-act="backup">${icon("download")}立即备份</button>
            <a class="btn" href="/api/export" download>${icon("download")}导出 JSON</a>
            <a class="btn" href="#/report/week">${icon("chart")}看本周复盘</a></div>
          <div style="font-size:13px;line-height:1.75">
            <b>多台电脑同步</b>：把数据目录放进坚果云 / OneDrive / iCloud 等网盘文件夹，在每台电脑上执行一次<br>
            <code class="path" style="margin:6px 0">python scripts/cli.py config data-dir "网盘里的文件夹" --move</code>
            <span class="muted">同一时间只在一台电脑上打开工作台；换电脑前等网盘同步完成。</span></div>
        </section>
        <section class="card about" style="--i:5">
          <div class="card-h"><span class="card-t">关于</span></div>
          <div class="about-body">
            <div class="grow">
              <div class="row" style="gap:12px;margin-bottom:10px"><img src="tokeny.png" alt="Tokeny" width="48" height="48" style="border-radius:12px">
                <div><b style="font-size:17px">个人工作台 · by Tokeny</b><div class="muted" style="font-size:12.5px">本地优先 · 数据在你的电脑上</div></div></div>
              <p style="font-size:13.5px;line-height:1.75;margin:0 0 12px">Tokeny 是一个桌面 AI Agent：能读写本地文件、跑定时任务、生成 PPT / Excel。装好以后对它说一句「下午 3 点加个会」「今天跑步打卡」，这个工作台就会更新；每天早上的简报、晚上的复盘也可以交给它定时发给你。</p>
              <a class="btn btn-primary" href="${PW.link("about")}" target="_blank" rel="noopener">${icon("download")}免费下载 Tokeny</a>
            </div>
            <figure class="about-qr">${PW.QR.svg(PW.link("share"))}<figcaption>扫码下载 Tokeny</figcaption></figure>
          </div>
        </section>
      </div>`;

    el.onclick = async (e) => {
      const pick = e.target.closest("[data-pick]");
      if (pick) {
        PW.setTheme(pick.dataset.pick, { flash: true });
        el.querySelectorAll(".tp").forEach((b) => {
          const on = b.dataset.pick === pick.dataset.pick;
          b.classList.toggle("on", on);
          const name = b.querySelector(".tp-meta b");
          name.textContent = PW.THEMES.find((t) => t.id === b.dataset.pick).name + (on ? " ✓" : "");
        });
        return;
      }
      const sc = e.target.closest("[data-scene]");
      if (sc) return PW.openScenes(sc.dataset.scene);
      const a = e.target.closest("[data-act]");
      if (a && a.dataset.act === "scene") return PW.openScenes();
      if (a && a.dataset.act === "backup") {
        try { const r = await PW.api.post("backup"); PW.toast("已备份：" + r.file.split(/[\\/]/).pop()); } catch (err) { PW.fail(err); }
      }
    };
    el.querySelector("#prefs").onsubmit = async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.target).entries());
      try { await PW.api.post("settings", v); PW.toast("设置已保存"); document.activeElement.blur(); PW.reload(); } catch (err) { PW.fail(err); }
    };
    el.querySelector("#cardsForm").onsubmit = async (e) => {
      e.preventDefault();
      const off = Object.keys(tpl.cards).filter((k) => !e.target[k].checked);
      try { await PW.api.post("settings", { home_hidden: off.join(",") }); PW.toast("首页布局已保存"); PW.go("#/today"); } catch (err) { PW.fail(err); }
    };
    const mf = el.querySelector("#modsForm");
    if (mf) {
      mf.onsubmit = async (e) => {
        e.preventDefault();
        const hiddenMods = mods().filter((m) => !mf["show_" + m.key].checked).map((m) => m.key);
        const home = mods().filter((m) => mf["home_" + m.key] && mf["home_" + m.key].checked).map((m) => m.key);
        try {
          await PW.api.post("settings", { modules_hidden: hiddenMods.join(","), home_modules: home.join(",") });
          PW.toast("模块设置已保存");
          PW.reload();
        } catch (err) { PW.fail(err); }
      };
    }
  }

  PW.register("settings", {
    title: "主题与设置",
    sub: () => `${PW.THEMES.length} 套主题 · 数据只存在你的电脑上`,
    load: () => Promise.all([PW.api.get("settings"), PW.api.get("health"), PW.api.get("templates")]),
    render,
  });

  /* 选择身份场景：先选模板，再选「合并 / 只换布局」，永不清空数据 */
  PW.openScenes = async (pre) => {
    const tpl = await PW.api.get("templates");
    let pick = pre || tpl.current || "";
    const m = PW.modal({
      title: "选择你的身份场景", cls: "modal-wide",
      body: `<div class="scene-grid big">${tpl.items.map((t) => `<button type="button" class="scene ${t.id === pick ? "on" : ""}" data-scene="${t.id}">
          <span class="scene-ico">${t.icon}</span><b>${esc(t.name)}</b><span>${esc(t.desc)}</span>
          <em>项目：${t.projects.map(esc).join("、")}<br>习惯：${t.habits.map(esc).join("、")}<br>倒数日：${t.countdowns.map(esc).join("、")}<br>主题 ${esc(themeName(t.theme))}${t.hidden.length ? " · 隐藏 " + t.hidden.map((k) => tpl.cards[k]).join("、") : ""}</em></button>`).join("")}</div>
        <div class="scene-mode">
          <label class="switch-row"><input type="radio" name="mode" value="merge" checked> <span><b>保留现有数据，合并模板内容</b>：补上模板里还没有的项目、习惯、本周目标、倒数日和几条示例待办（同名的跳过）</span></label>
          <label class="switch-row"><input type="radio" name="mode" value="layout"> <span><b>只换布局</b>：只切换推荐主题和首页卡片显隐，不改动任何数据</span></label>
          <p class="muted" style="font-size:12px;margin:4px 0 0">两种方式都不会删除数据；想从空白开始，可以让 Tokeny 先备份再清空工作台。</p>
        </div>`,
      submit: "应用场景",
      onSubmit: async (v) => {
        if (!pick) throw new Error("先选一个场景");
        const r = await PW.api.post("templates/apply", { name: pick, merge: v.mode === "merge" });
        const n = Object.values(r.added).reduce((s, x) => s + x.length, 0);
        PW.setTheme(r.theme, { persist: false, flash: true });
        PW.toast(`已切换到「${r.name}」` + (r.mode === "merge" ? `，新增 ${n} 项内容` : "，只换了布局"));
        setTimeout(() => PW.go("#/today"), 0);
      },
    });
    m.form.querySelector(".scene-grid").onclick = (e) => {
      const b = e.target.closest("[data-scene]");
      if (!b) return;
      pick = b.dataset.scene;
      m.form.querySelectorAll(".scene").forEach((x) => x.classList.toggle("on", x === b));
    };
  };
})();
