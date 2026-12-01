/* 随手记：快速记录（#标签）、搜索、标签筛选、置顶 */
(function () {
  "use strict";
  const { $, esc, icon } = PW;
  const S = { q: "", tag: "" };
  let D = null;

  function render(el, data) {
    D = data;
    el.innerHTML = `
      <div class="notes-top">
        <section class="card composer" style="--i:0">
          <div class="card-h"><span class="card-t">快速记录</span><span class="spacer"></span><span class="muted" style="font-size:12px">Ctrl / ⌘ + Enter 保存 · 文中写 #标签 自动归类</span></div>
          <textarea id="noteText" placeholder="想到什么写什么：灵感、会议要点、读书摘抄…"></textarea>
          <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" data-act="save">${icon("check")}记下</button></div>
        </section>
        <section class="card" style="--i:1">
          <div class="card-h"><span class="card-t">搜索</span><span class="spacer"></span><span class="badge">${data.total} 条</span></div>
          <input class="input" id="noteQ" placeholder="搜索内容或标签" value="${esc(S.q)}">
          <div class="row" style="flex-wrap:wrap;margin-top:12px">${data.tags.map(([t, n]) => `<button class="chip ${S.tag === t ? "on" : ""}" data-tag="${esc(t)}">#${esc(t)} <span class="muted">${n}</span></button>`).join("")}</div>
        </section>
      </div>
      <div class="masonry">${data.items.map((n, i) => `<article class="card note-card ${n.pinned ? "pinned" : ""}" style="--i:${Math.min(i + 2, 12)}">
          <p>${PW.tagify(n.content)}</p>
          <div class="row"><span>${n.pinned ? "📌 " : ""}${PW.ago(n.created_at)}</span><span class="grow"></span>
            <span class="acts"><button class="icon-btn sm" data-act="pin" data-id="${n.id}" title="${n.pinned ? "取消置顶" : "置顶"}">${icon("pin")}</button>
            <button class="icon-btn sm" data-act="edit" data-id="${n.id}" title="编辑">${icon("edit")}</button>
            <button class="icon-btn sm" data-act="del" data-id="${n.id}" title="删除">${icon("trash")}</button></span></div></article>`).join("")}</div>
      ${data.items.length ? "" : `<section class="card"><div class="empty">${S.q || S.tag ? "没有找到匹配的笔记" : "还没有笔记"}</div></section>`}`;

    const ta = $("#noteText", el);
    const save = async () => {
      const content = ta.value.trim();
      if (!content) return;
      try {
        await PW.api.post("notes", { content });
        ta.value = "";
        ta.blur();
        PW.toast("已记下 ✍");
        PW.reload();
      } catch (err) { PW.fail(err); }
    };
    ta.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } };
    const q = $("#noteQ", el);
    let t;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = q.value.trim(); q.blur(); PW.reload(); }, 400); };
    el.onclick = async (e) => {
      const tag = e.target.closest("[data-tag]");
      if (tag) { S.tag = S.tag === tag.dataset.tag ? "" : tag.dataset.tag; return PW.reload(); }
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const n = D.items.find((x) => x.id === +a.dataset.id);
      try {
        if (a.dataset.act === "save") return save();
        if (a.dataset.act === "pin") { await PW.api.patch("notes/" + n.id, { pinned: n.pinned ? 0 : 1 }); return PW.reload(); }
        if (a.dataset.act === "del") return PW.confirm("删除笔记", "删除后不能恢复，确定吗？", () => PW.api.del("notes/" + n.id));
        if (a.dataset.act === "edit") {
          return PW.modal({
            title: "编辑笔记",
            body: PW.fields([{ name: "content", label: "内容", type: "textarea", value: n.content, full: true },
              { name: "tags", label: "标签（逗号分隔）", value: n.tags || "", full: true }]),
            onSubmit: (v) => PW.api.patch("notes/" + n.id, v),
          });
        }
      } catch (err) { PW.fail(err); }
    };
  }

  PW.register("notes", {
    title: "随手记",
    sub: (d) => `${d.total} 条笔记 · ${d.tags.length} 个标签`,
    load: () => PW.api.get(`notes?q=${encodeURIComponent(S.q)}&tag=${encodeURIComponent(S.tag)}`),
    render,
  });
})();
