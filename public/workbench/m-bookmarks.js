/* 生活模块 · 收藏夹：网格卡片、搜索、标签 / 分组筛选、稍后读、常用网站、导入浏览器书签、抓取标题 */
(function () {
  "use strict";
  const { $, esc, icon } = PW;
  const S = { q: "", tag: "", group: "", view: "all" };
  let D = null;
  let lastParam = null;

  /* 图标块：emoji 或标题首字母；颜色按域名哈希取色板（跳过灰色） */
  const hash = (s) => Array.from(String(s || "")).reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
  const COLORS = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10];
  const color = (b) => PW.palette(COLORS[hash(b.domain || b.url) % COLORS.length]);
  const letter = (b) => {
    const t = String(b.title || b.domain || "?").replace(/^[\s\p{P}\p{S}]+/u, "") || b.domain || "?";
    return Array.from(t)[0].toUpperCase();
  };
  PW.bmIcon = (b, cls = "bm-ico") => `<span class="${cls}${b.icon ? " emo" : ""}" style="--c:${color(b)}">${esc(b.icon || letter(b))}</span>`;
  const daysAgo = (ts) => Math.max(0, Math.round((new Date(PW.today() + "T00:00:00") - new Date(ts.slice(0, 10) + "T00:00:00")) / 864e5));
  const link = (b, inner, cls = "") => `<a class="${cls}" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer" title="${esc(b.url)}">${inner}</a>`;

  function visible() {
    const q = S.q.toLowerCase();
    const list = D.items.filter((b) => (!S.tag || b.tag_list.includes(S.tag))
      && (!S.group || b.group_name === S.group || String(b.group_name || "").startsWith(S.group + "/"))
      && (S.view !== "later" || !b.is_read) && (S.view !== "pinned" || b.pinned)
      && (!q || [b.title, b.url, b.note, b.tags].join(" ").toLowerCase().includes(q)));
    return S.view === "later" ? list.slice().reverse() : list; // 稍后读按加入时间：先进先读
  }

  function cardHTML(b, i) {
    return `<article class="card bm-card ${b.is_read ? "" : "unread"} ${b.pinned ? "pinned" : ""}" style="--i:${Math.min(i + 2, 14)}" data-id="${b.id}">
      <div class="bm-head">${link(b, PW.bmIcon(b), "bm-ico-a")}
        <div class="bm-tt">${link(b, esc(b.title || b.domain), "bm-title")}<span class="bm-dom">${esc(b.domain)}</span></div></div>
      ${b.note ? `<p class="bm-note">${esc(b.note)}</p>` : ""}
      <div class="bm-tags">${b.tag_list.map((t) => `<button class="bm-tag ${S.tag === t ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)}</button>`).join("")}
        ${b.group_name ? `<button class="bm-grp" data-group="${esc(b.group_name)}">${esc(b.group_name)}</button>` : ""}</div>
      <div class="bm-foot">${b.is_read ? `<span class="muted">${PW.ago(b.created_at)}</span>` : `<span class="badge accent">稍后读 · ${daysAgo(b.created_at) ? daysAgo(b.created_at) + " 天前" : "今天"}加入</span>`}
        <span class="grow"></span><span class="bm-acts">
        ${b.is_read ? `<button class="icon-btn sm" data-act="later" title="加入稍后读">${icon("clock")}</button>`
          : `<button class="icon-btn sm bm-done" data-act="read" title="标记已读">${icon("check")}</button>`}
        <button class="icon-btn sm bm-pin ${b.pinned ? "on" : ""}" data-act="pin" title="${b.pinned ? "取消常用" : "设为常用（首页快捷格）"}">${icon("star")}</button>
        <button class="icon-btn sm" data-act="edit" title="编辑">${icon("edit")}</button>
        <button class="icon-btn sm" data-act="del" title="删除">${icon("trash")}</button></span></div></article>`;
  }

  function gridHTML() {
    const list = visible();
    if (!list.length) {
      const msg = D.total ? (S.view === "later" ? "稍后读清空了 🎉" : "没有找到匹配的收藏") : "还没有收藏：点右上角「收藏网址」，或者导入浏览器书签";
      return `<section class="card bm-empty"><div class="empty">${msg}</div></section>`;
    }
    return list.map(cardHTML).join("");
  }

  function tagsHTML() {
    const filt = S.tag || S.group ? `<button class="chip on" data-clear>${esc(S.group ? "分组：" + S.group : "")}${S.group && S.tag ? " · " : ""}${S.tag ? "#" + esc(S.tag) : ""} ${icon("x")}</button>` : "";
    return filt + D.tags.slice(0, 18).map(([t, n]) => `<button class="chip ${S.tag === t ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)} <span class="muted">${n}</span></button>`).join("");
  }

  function groupsHTML() {
    if (!D.groups.length) return `<div class="empty">导入书签或编辑收藏时填「分组」</div>`;
    /* 「父/子」路径补出父节点，数量含子分组 */
    const count = {};
    D.groups.forEach(([g, n]) => g.split("/").forEach((_, i, parts) => { const k = parts.slice(0, i + 1).join("/"); count[k] = (count[k] || 0) + n; }));
    return `<button class="bm-g ${S.group ? "" : "on"}" data-group="">全部<b class="num">${D.total}</b></button>` + Object.keys(count).sort().map((g) => {
      const depth = g.split("/").length - 1;
      return `<button class="bm-g ${S.group === g ? "on" : ""}" data-group="${esc(g)}" style="--d:${depth}"><span class="ellipsis">${esc(g.split("/").pop())}</span><b class="num">${count[g]}</b></button>`;
    }).join("");
  }

  function laterHTML() {
    if (!D.later.length) return `<div class="empty">没有待读的文章 🎉<br>收藏时选「加入稍后读」</div>`;
    return D.later.map((b) => `<div class="row-item bm-li">${PW.bmIcon(b, "ico bm-ico")}
      <div class="grow">${link(b, `<b class="ellipsis">${esc(b.title)}</b>`, "bm-li-a")}<span>${esc(b.domain)} · ${daysAgo(b.created_at) ? daysAgo(b.created_at) + " 天前" : "今天"}加入</span></div>
      <button class="icon-btn sm bm-done" data-act="read" data-id="${b.id}" title="读完了">${icon("check")}</button></div>`).join("");
  }

  function refreshList(el) {
    $("#bmGrid", el).innerHTML = gridHTML();
    $("#bmTags", el).innerHTML = tagsHTML();
    $("#bmGroups", el).innerHTML = groupsHTML();
    el.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === S.view));
  }

  function render(el, data) {
    D = data;
    el.innerHTML = `<div class="mod-grid bm-wrap">
      <div class="c8 bm-main">
        <section class="card bm-bar" style="--i:0">
          <div class="bm-bar-top">
            <label class="bm-search">${icon("search")}<input class="input" id="bmQ" placeholder="搜索标题、网址、备注、标签" value="${esc(S.q)}"></label>
            <div class="seg">${[["all", "全部", data.total], ["later", "稍后读", data.unread], ["pinned", "常用", data.pinned.length]].map(([v, l, n]) =>
              `<button type="button" data-view="${v}" class="${S.view === v ? "on" : ""}">${l} <span class="num">${n}</span></button>`).join("")}</div>
            <span class="grow"></span>
            <button class="btn btn-sm" data-act="import">${icon("upload")}导入书签</button>
            <button class="btn btn-sm btn-primary" data-act="add">${icon("plus")}收藏网址</button>
          </div>
          <div class="bm-chips" id="bmTags">${tagsHTML()}</div>
        </section>
        <div class="bm-grid" id="bmGrid">${gridHTML()}</div>
      </div>
      <div class="c4 bm-side">
        <section class="card bm-later" style="--i:1">
          <div class="card-h"><span class="card-t">📖 稍后读</span><span class="spacer"></span><span class="badge accent">${data.unread} 篇</span></div>
          <div class="card-body">${laterHTML()}</div>
          ${data.read_week ? `<div class="bm-week muted">近 7 天读完 <b class="num">${data.read_week}</b> 篇</div>` : ""}
        </section>
        <section class="card" style="--i:2">
          <div class="card-h"><span class="card-t">分组</span><span class="spacer"></span><span class="badge">${data.groups.length}</span></div>
          <div class="bm-groups" id="bmGroups">${groupsHTML()}</div>
        </section>
      </div></div>`;

    const q = $("#bmQ", el);
    q.oninput = () => { S.q = q.value.trim(); $("#bmGrid", el).innerHTML = gridHTML(); };
    el.onclick = async (e) => {
      const v = e.target.closest("[data-view]");
      if (v) { S.view = v.dataset.view; return refreshList(el); }
      if (e.target.closest("[data-clear]")) { S.tag = ""; S.group = ""; return refreshList(el); }
      const tg = e.target.closest("[data-tag]");
      if (tg) { S.tag = S.tag === tg.dataset.tag ? "" : tg.dataset.tag; return refreshList(el); }
      const gr = e.target.closest("[data-group]");
      if (gr) { S.group = S.group === gr.dataset.group ? "" : gr.dataset.group; return refreshList(el); }
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const id = +(a.dataset.id || (a.closest("[data-id]") || {}).dataset?.id || 0);
      const b = D.items.find((x) => x.id === id) || D.later.find((x) => x.id === id);
      try {
        if (a.dataset.act === "add") return openEdit(null);
        if (a.dataset.act === "import") return openImport();
        if (a.dataset.act === "edit") return openEdit(b);
        if (a.dataset.act === "read") {
          await PW.api.post(`m/bookmarks/${id}/read`, { read: true });
          PW.toast("✅ 读完了：" + b.title);
          return PW.reload();
        }
        if (a.dataset.act === "later") {
          await PW.api.post(`m/bookmarks/${id}/read`, { read: false });
          PW.toast("📖 已加入稍后读");
          return PW.reload();
        }
        if (a.dataset.act === "pin") {
          await PW.api.post(`m/bookmarks/${id}/pin`, { pinned: !b.pinned });
          PW.toast(b.pinned ? "已取消常用" : "⭐ 已设为常用，首页会显示");
          return PW.reload();
        }
        if (a.dataset.act === "del") {
          return PW.confirm("删除收藏", `删除「${b.title}」？删除后不能恢复。`, async () => { await PW.api.del("m/bookmarks/" + id); PW.toast("已删除"); });
        }
      } catch (err) { PW.fail(err); }
    };
  }

  /* 新增 / 编辑；「抓取标题」只在点按钮时联网 */
  function openEdit(b) {
    const groups = D.groups.map(([g]) => g);
    const fields = [
      { name: "url", label: "网址", value: b ? b.url : "", placeholder: "https://…（不写协议会自动补 https://）", required: true, full: true },
      { name: "title", label: "标题", value: b ? b.title : "", placeholder: "留空用域名；可以点下面「抓取标题」", full: true },
      { name: "tags", label: "标签（逗号分隔）", value: b ? b.tags || "" : "", placeholder: "设计,灵感" },
      { name: "group_name", label: "分组", value: b ? b.group_name || "" : "", placeholder: "如 设计 或 设计/素材" },
      { name: "icon", label: "图标（可选，一个 emoji）", value: b ? b.icon || "" : "", placeholder: "留空显示首字母" },
      b ? { name: "is_read", label: "状态", type: "select", value: b.is_read ? "1" : "0", options: [["1", "已读 / 普通收藏"], ["0", "稍后读"]] }
        : { name: "later", label: "加入稍后读", type: "select", value: S.view === "later" ? "1" : "0", options: [["0", "否，普通收藏"], ["1", "是，稍后读"]] },
      { name: "pinned", label: "常用网站（首页快捷格）", type: "select", value: b && b.pinned ? "1" : "0", options: [["0", "否"], ["1", "是"]] },
      { name: "note", label: "备注", type: "textarea", value: b ? b.note || "" : "", full: true },
    ];
    const m = PW.modal({
      title: b ? "编辑收藏" : "收藏网址",
      body: PW.fields(fields) + `<datalist id="bmGroupList">${groups.map((g) => `<option value="${esc(g)}">`).join("")}</datalist>`,
      extra: [{ label: "抓取标题", onClick: async () => {
        const f = m.form;
        const url = f.url.value.trim();
        if (!url) throw new Error("先填网址");
        PW.toast("正在打开网页读取标题…");
        const r = await PW.api.post("m/bookmarks/fetch-title", { url });
        f.title.value = r.title;
        f.url.value = r.url;
        PW.toast("✅ 已抓到标题");
        return false;
      } }],
      onSubmit: async (v) => {
        if (b) {
          await PW.api.patch("m/bookmarks/" + b.id, v);
          PW.toast("✅ 已保存");
        } else {
          const r = await PW.api.post("m/bookmarks", v);
          PW.toast(r.existed ? "这个网址已经收藏过了，标签已合并" : "✅ 已收藏" + (v.later === "1" ? "，加入稍后读" : ""));
        }
      },
    });
    m.form.group_name.setAttribute("list", "bmGroupList");
  }

  /* 导入浏览器书签：选文件 → 预览（数量 / 分组 / 重复）→ 确认导入 */
  function openImport() {
    let html = "", mode = "leaf", pv = null;
    const m = PW.modal({
      title: "导入浏览器书签",
      cls: "bm-imp-modal",
      submit: "导入",
      body: `<div class="bm-imp">
        <label class="bm-drop" for="bmFile">${icon("upload")}<b id="bmFileName">选择浏览器导出的书签文件（.html）</b>
          <span>Chrome / Edge：书签管理器 → ⋮ → 导出书签 · Firefox：管理书签 → 导入和备份 → 导出为 HTML · Safari：文件 → 导出书签</span></label>
        <input type="file" id="bmFile" accept=".html,.htm,text/html" hidden>
        <div class="row bm-mode"><span class="muted">分组用</span><div class="seg">
          <button type="button" data-mode="leaf" class="on">最近一级文件夹</button><button type="button" data-mode="path">父/子 路径</button></div>
          <span class="muted sm-tip">按网址去重，已收藏的不会重复导入</span></div>
        <div id="bmPreview"></div></div>`,
      onSubmit: async () => {
        if (!pv) throw new Error("先选择一个书签文件");
        if (!pv.new) throw new Error("没有新的书签可以导入（都已经收藏过了）");
        const r = await PW.api.post("m/bookmarks/import", { html, mode });
        PW.toast(`✅ 导入了 ${r.added} 条书签` + (r.duplicate ? `，跳过重复 ${r.duplicate} 条` : ""));
      },
    });
    const f = m.form;
    const preview = async () => {
      if (!html) return;
      try {
        pv = await PW.api.post("m/bookmarks/import/preview", { html, mode });
        $("#bmPreview", f).innerHTML = previewHTML(pv);
        f.querySelector("[type=submit]").textContent = pv.new ? `导入 ${pv.new} 条` : "导入";
      } catch (err) { pv = null; $("#bmPreview", f).innerHTML = ""; PW.fail(err); }
    };
    $("#bmFile", f).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      $("#bmFileName", f).textContent = file.name;
      html = await file.text();
      preview();
    };
    f.querySelectorAll("[data-mode]").forEach((bt) => (bt.onclick = () => {
      mode = bt.dataset.mode;
      f.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("on", x === bt));
      preview();
    }));
  }

  function previewHTML(p) {
    const fmt = (s) => (s ? s.slice(0, 10) : "");
    return `<div class="bm-pv">
      <div class="bm-pv-kpi"><div><b class="num">${p.total}</b><span>文件里的网页书签</span></div><div class="ok"><b class="num">${p.new}</b><span>新的，将导入</span></div>
        <div class="dup"><b class="num">${p.duplicate}</b><span>重复，跳过</span></div>${p.skipped ? `<div><b class="num">${p.skipped}</b><span>非网页链接，跳过</span></div>` : ""}</div>
      ${p.groups.length ? `<div class="bm-pv-sec">将建立的分组</div><div class="bm-chips">${p.groups.map(([g, n]) => `<span class="chip">${esc(g)} <span class="muted">${n}</span></span>`).join("")}</div>` : ""}
      ${p.items.length ? `<div class="bm-pv-sec">新书签（前 ${Math.min(8, p.items.length)} 条）</div><div class="bm-pv-list">${p.items.slice(0, 8).map((b) => {
        const x = { ...b, domain: (b.url.match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i) || [])[1] || "" };
        return `<div class="row-item">${PW.bmIcon(x, "ico bm-ico")}<div class="grow"><b class="ellipsis">${esc(b.title)}</b><span class="ellipsis">${esc(x.domain)}${b.group_name ? " · " + esc(b.group_name) : ""}</span></div><span class="muted num">${fmt(b.created_at)}</span></div>`;
      }).join("")}</div>` : ""}
      ${p.duplicates.length ? `<div class="bm-pv-sec">重复项</div><div class="bm-pv-dup">${p.duplicates.slice(0, 6).map((d) => `<div><span class="badge">${esc(d.reason)}</span> <span class="ellipsis">${esc(d.title)}</span></div>`).join("")}${p.duplicates.length > 6 ? `<div class="muted">…还有 ${p.duplicates.length - 6} 条</div>` : ""}</div>` : ""}
    </div>`;
  }

  PW.registerModule({ key: "bookmarks", name: "收藏夹", icon: "bookmark", group: "life" });
  PW.register("bookmarks", {
    title: "收藏夹",
    sub: (d) => `${d.total} 个网址 · 稍后读 ${d.unread} 篇 · 常用 ${d.pinned.length} 个`,
    load: (params) => {
      const p = params && params[0];
      if (p !== lastParam) { lastParam = p; if (["later", "pinned", "all"].includes(p)) S.view = p; }
      return PW.api.get("m/bookmarks/list");
    },
    render,
  });

  /* 首页：常用网站快捷格 + 稍后读 */
  PW.homeCards.bookmarks = {
    title: "常用网站",
    icon: "bookmark",
    actions: (md) => (md.unread ? `<a class="badge accent" href="#/bookmarks/later">稍后读 ${md.unread}</a>` : ""),
    render: (md) => {
      if (!md.pinned.length && !md.unread) return `<div class="empty">在收藏夹里点 ☆ 把常去的网站放到这里</div>`;
      const tiles = md.pinned.slice(0, 8).map((b) => link(b, `${PW.bmIcon(b, "bm-ico")}<span class="ellipsis">${esc(b.title)}</span>`, "bm-qt")).join("");
      const later = md.later.length ? `<a class="bm-hl" href="#/bookmarks/later">📖 稍后读 <b class="num">${md.unread}</b> 篇<span class="ellipsis muted"> · 最早：${esc(md.later[0].title)}</span></a>` : "";
      return (tiles ? `<div class="bm-quick">${tiles}</div>` : `<div class="empty">在收藏夹里点 ☆ 设为常用</div>`) + later;
    },
  };

  /* 分享卡片区块 */
  PW.shareBlocks.bookmarks = {
    label: "收藏夹",
    /* 和分享卡片主体同一个周期：周一分享周报时看上周 */
    load: (kind) => PW.api.get(`m/bookmarks/share?kind=${kind}&date=${kind === "week" && new Date(PW.today() + "T00:00:00").getDay() === 1 ? PW.addDays(PW.today(), -7) : PW.today()}`)
      .then((d) => (d.total ? d : null)),
    height: (d) => {
      const n = Math.min(2, (d.read_titles.length ? d.read_titles : d.added_titles).length);
      return 240 + (n ? 26 + n * 54 : 0);
    },
    draw: (K, y, h, d, kind) => {
      const { ctx, t, PAD, inner } = K;
      K.card(y, h);
      K.title(kind === "week" ? "🔖 本周收藏夹" : "🔖 今天的收藏夹", y);
      const cols = [["新收藏", d.added], ["读完", d.read], ["稍后读", d.unread]];
      const cw = (inner - 80) / 3;
      cols.forEach(([label, v], i) => {
        const x = PAD + 40 + i * cw;
        K.bigNum(String(v), x, y + 170, 64, "left", i === 1 ? t.accent : t.text);
        K.font(500, 24); ctx.fillStyle = t.muted; ctx.fillText(label, x, y + 210);
      });
      const read = d.read_titles.length;
      const list = (read ? d.read_titles : d.added_titles).slice(0, 2);
      list.forEach((title, i) => {
        const ly = y + 280 + i * 54;
        ctx.fillStyle = read ? t.accent : t.track; K.rr(PAD + 40, ly - 24, 30, 30, 8); ctx.fill();
        K.font(700, 20); ctx.fillStyle = read ? t.ink : t.text2; ctx.textAlign = "center"; ctx.fillText(read ? "✓" : "+", PAD + 55, ly - 2); ctx.textAlign = "left";
        K.font(500, 27); ctx.fillStyle = t.text; ctx.fillText(K.ellipsis(title, inner - 150), PAD + 88, ly);
      });
    },
  };
})();
