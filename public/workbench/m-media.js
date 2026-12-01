/* 生活模块 · 读书影视：想看 / 在看 / 看完 分栏、类型筛选、进度 +1、评分短评、今年完成统计 */
(function () {
  "use strict";
  const { $, esc, icon } = PW;
  const KINDS = ["书", "电影", "剧集", "动漫", "播客", "游戏"];
  const STATUSES = ["想看", "在看", "看完", "弃了"];
  const EMOJI = { 书: "📖", 电影: "🎬", 剧集: "📺", 动漫: "🌸", 播客: "🎧", 游戏: "🎮" };
  const S = { kind: localStorage.getItem("pwb-media-kind") || "", doneTab: "看完" };
  let D = null;

  const hash = (s) => Array.from(String(s || "")).reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 11);
  /* 离线封面：类型 emoji + 渐变色块（颜色按名字哈希，跳过灰色） */
  const COLORS = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10];
  const cover = (r, cls = "md-cover") => {
    const h = hash(r.title);
    const a = h % COLORS.length, b = (a + 1 + ((h >> 5) % (COLORS.length - 1))) % COLORS.length;
    return `<span class="${cls}" style="--c1:${PW.palette(COLORS[a])};--c2:${PW.palette(COLORS[b])}">${r.emoji || EMOJI[r.kind] || "📖"}</span>`;
  };
  const stars = (v) => (v ? `<span class="md-stars" title="${v} 星"><i>★★★★★</i><i style="width:${(v / 5) * 100}%">★★★★★</i></span><b class="md-rate num">${v}</b>` : "");
  const progText = (r) => (r.unit === "%" ? `${r.progress || 0}%` : r.total ? `${r.progress || 0} / ${r.total} ${r.unit}` : `${r.progress || 0} ${r.unit}`);
  const step = (r) => (r.unit === "%" ? 10 : 1);
  const stepLabel = (r) => (r.unit === "%" ? "+10%" : `+1 ${r.unit}`);

  function itemHTML(r) {
    const meta = [r.kind, r.creator, ...r.tag_list.slice(0, 2).map((t) => "#" + t)].filter(Boolean).map(esc).join(" · ");
    let body = "";
    if (r.status === "在看") {
      body = `<div class="md-prog">${PW.bar(r.pct || 0, "md" + r.id)}<span class="num">${progText(r)}${r.pct != null && r.unit !== "%" ? ` · ${r.pct}%` : ""}</span></div>
        <div class="md-row2"><button class="btn btn-sm md-inc" data-act="inc" title="进度 ${stepLabel(r)}">${stepLabel(r)}</button>
        <button class="btn btn-sm" data-act="progress">记进度</button>${r.start_date ? `<span class="muted">${PW.shortDate(r.start_date)} 开始</span>` : ""}</div>`;
    } else if (r.status === "看完") {
      body = `<div class="md-row2">${stars(r.rating) || `<button class="btn btn-sm" data-act="rate">${icon("star")}打分</button>`}<span class="grow"></span><span class="muted num">${r.finish_date ? r.finish_date.slice(5).replace("-", "/") : ""}</span></div>
        ${r.review ? `<p class="md-review">“${esc(r.review)}”</p>` : ""}`;
    } else if (r.status === "弃了") {
      body = `<div class="md-row2 muted">${r.progress ? `停在 ${progText(r)}` : "没开始"}</div>${r.review ? `<p class="md-review">“${esc(r.review)}”</p>` : ""}`;
    } else {
      body = `<div class="md-row2"><button class="btn btn-sm" data-act="start">${icon("play")}开始${r.kind === "书" ? "读" : r.kind === "游戏" ? "玩" : r.kind === "播客" ? "听" : "看"}</button>${r.total ? `<span class="muted">${r.total} ${r.unit}</span>` : ""}</div>`;
    }
    return `<div class="md-item st-${r.status}" data-id="${r.id}">${cover(r)}
      <div class="md-info"><div class="md-t"><b class="ellipsis" title="${esc(r.title)}">${esc(r.title)}</b>
        <span class="md-acts"><select class="md-st" data-act="status" title="切换状态">${STATUSES.map((s) => `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}</select>
        <button class="icon-btn sm" data-act="edit" title="编辑">${icon("edit")}</button><button class="icon-btn sm" data-act="del" title="删除">${icon("trash")}</button></span></div>
        <span class="md-meta ellipsis">${meta}</span>${body}</div></div>`;
  }

  function render(el, data) {
    D = data;
    const items = data.items.filter((r) => !S.kind || r.kind === S.kind);
    const by = (s) => items.filter((r) => r.status === s);
    const y = data.year;
    const col = (title, st, i, extra = "") => {
      const list = by(st);
      return `<section class="card md-col" style="--i:${i}" data-col="${st}">
        <div class="card-h">${extra || `<span class="card-t">${title}</span><span class="badge ${st === "在看" ? "accent" : ""}">${list.length}</span>`}<span class="spacer"></span>
          ${st !== "看完" ? `<button class="icon-btn sm" data-act="add" data-status="${st}" title="添加到「${st}」">${icon("plus")}</button>` : ""}</div>
        <div class="card-body md-list">${list.map(itemHTML).join("") || `<div class="empty">${st === "在看" ? "想看清单里挑一个开始吧" : st === "想看" ? "把想看的书、电影加进来" : st === "弃了" ? "没有弃坑的，很有毅力" : "今年还没看完的"}</div>`}</div></section>`;
    };
    const doneSeg = `<div class="seg md-seg">${["看完", "弃了"].map((s) => `<button type="button" data-tab="${s}" class="${S.doneTab === s ? "on" : ""}">${s} <span class="num">${by(s).length}</span></button>`).join("")}</div>`;
    const kindCounts = Object.fromEntries(data.kinds);
    el.innerHTML = `<div class="md-wrap">
      <div class="kpi-row">
        <div class="card kpi" style="--i:0"><span>${y.year} 年已看完</span><div class="stat-big">${PW.count(y.done, "md-done")}<small> 部</small></div><div class="sub">${y.by_kind.map((k) => `${k.emoji}${k.count}`).join("  ") || "还没有"}</div></div>
        <div class="card kpi" style="--i:1"><span>在看</span><div class="stat-big">${PW.count(data.counts["在看"], "md-doing")}</div><div class="sub">${by("在看").length ? esc(by("在看")[0].title) + " 进行中" : "—"}</div></div>
        <div class="card kpi" style="--i:2"><span>想看清单</span><div class="stat-big">${PW.count(data.counts["想看"], "md-want")}</div><div class="sub">书影音游戏都能放</div></div>
        <div class="card kpi" style="--i:3"><span>今年平均评分</span><div class="stat-big">${y.avg_rating ? `<span class="num">${y.avg_rating}</span><small> 星</small>` : "—"}</div><div class="sub">${y.avg_rating ? stars(y.avg_rating) : "看完记得打分"}</div></div>
      </div>
      <section class="card md-bar" style="--i:4"><div class="md-kinds">
        <button class="chip ${S.kind ? "" : "on"}" data-kind="">全部 <span class="muted">${data.items.length}</span></button>
        ${KINDS.map((k) => `<button class="chip ${S.kind === k ? "on" : ""}" data-kind="${k}">${EMOJI[k]} ${k} <span class="muted">${kindCounts[k] || 0}</span></button>`).join("")}</div>
        <span class="grow"></span><button class="btn btn-sm btn-primary" data-act="add" data-status="想看">${icon("plus")}添加</button></section>
      <div class="md-board">${col("想看", "想看", 5)}${col("在看", "在看", 6)}${col("", S.doneTab, 7, doneSeg)}</div>
      <div class="mod-grid md-stats">
        <section class="card c8" style="--i:8"><div class="card-h"><span class="card-t">${y.year} 年每月看完</span><span class="spacer"></span><span class="badge accent">共 ${y.done} 部</span></div>
          ${PW.bars({ items: y.months.map((v, i) => ({ label: i + 1 + "月", value: v, title: `${i + 1} 月看完`, color: i === new Date().getMonth() ? "var(--accent-2)" : undefined })), height: 180, unit: "", valueLabels: true })}</section>
        <section class="card c4" style="--i:9"><div class="card-h"><span class="card-t">按类型</span></div>
          ${y.by_kind.length ? `<div class="md-donut">${PW.donut({ items: y.by_kind.map((k) => ({ label: `${k.emoji} ${k.kind}`, value: k.count })), size: 140, thickness: 18, center: `<div><b class="num md-dc">${y.done}</b><br><span class="muted">部</span></div>` })}
            ${PW.legend(y.by_kind.map((k) => ({ label: `${k.emoji} ${k.kind}`, value: k.count })), { total: y.done })}</div>` : `<div class="empty">今年还没有看完的</div>`}</section>
      </div></div>`;

    el.onclick = async (e) => {
      const k = e.target.closest("[data-kind]");
      if (k) { S.kind = k.dataset.kind; localStorage.setItem("pwb-media-kind", S.kind); return render(el, D), PW.animate(el); }
      const tb = e.target.closest("[data-tab]");
      if (tb) { S.doneTab = tb.dataset.tab; return render(el, D), PW.animate(el); }
      const a = e.target.closest("[data-act]");
      if (!a || a.tagName === "SELECT") return;
      const id = +((a.closest("[data-id]") || {}).dataset || {}).id;
      const r = D.items.find((x) => x.id === id);
      try {
        if (a.dataset.act === "add") return openEdit(null, a.dataset.status);
        if (a.dataset.act === "edit") return openEdit(r);
        if (a.dataset.act === "inc") return inc(r);
        if (a.dataset.act === "progress") return openProgress(r);
        if (a.dataset.act === "rate") return openDone(r);
        if (a.dataset.act === "start") {
          await PW.api.post(`m/media/${id}/status`, { status: "在看" });
          PW.toast(`▶ 开始了《${r.title}》`);
          return PW.reload();
        }
        if (a.dataset.act === "del") return PW.confirm("删除记录", `删除《${r.title}》？删除后不能恢复。`, () => PW.api.del("m/media/" + id));
      } catch (err) { PW.fail(err); }
    };
    el.onchange = async (e) => {
      const sel = e.target.closest("select[data-act=status]");
      if (!sel) return;
      const id = +sel.closest("[data-id]").dataset.id;
      const r = D.items.find((x) => x.id === id);
      sel.blur();
      if (sel.value === "看完") return openDone(r);
      try {
        await PW.api.post(`m/media/${id}/status`, { status: sel.value });
        PW.toast(`《${r.title}》→ ${sel.value}`);
        PW.reload();
      } catch (err) { PW.fail(err); PW.reload(); }
    };
  }

  async function inc(r) {
    const res = await PW.api.post(`m/media/${r.id}/progress`, { delta: step(r) });
    PW.toast(res.item.finished_now ? `🎉 看完了《${r.title}》，记得打个分` : `📌《${r.title}》${progText(res.item)}`);
    PW.reload();
    if (res.item.finished_now) setTimeout(() => openDone(res.item), 400);
  }
  PW.mediaInc = inc;

  function openProgress(r) {
    PW.modal({
      title: `记进度 · 《${r.title}》`,
      body: PW.fields([
        { name: "value", label: r.unit === "%" ? "进度（%）" : `看到第几${r.unit}`, type: "number", min: 0, max: r.total || (r.unit === "%" ? 100 : undefined), value: r.progress || 0, required: true },
        ...(r.unit !== "%" ? [{ name: "total", label: `总${r.unit}数`, type: "number", min: 0, value: r.total || "" }] : []),
      ]),
      onSubmit: async (v) => {
        if (v.total !== undefined && String(v.total) !== String(r.total || "")) await PW.api.patch("m/media/" + r.id, { total: v.total });
        const res = await PW.api.post(`m/media/${r.id}/progress`, { value: v.value });
        PW.toast(res.item.finished_now ? `🎉 看完了《${r.title}》` : `📌 ${progText(res.item)}`);
      },
    });
  }

  function openDone(r) {
    PW.modal({
      title: `看完了《${r.title}》🎉`,
      body: PW.fields([
        { name: "rating", label: "评分（0 = 不打分）", type: "range", min: 0, max: 5, step: 0.5, value: r.rating || 4, full: true },
        { name: "review", label: "一句话短评（可选）", type: "textarea", value: r.review || "", placeholder: "最打动你的是什么？", full: true },
        { name: "date", label: "完成日期", type: "date", value: r.finish_date || PW.today() },
      ]),
      submit: "记下",
      onSubmit: async (v) => {
        await PW.api.post(`m/media/${r.id}/done`, { rating: +v.rating ? v.rating : null, review: v.review, date: v.date });
        PW.toast(`✅ 已记下《${r.title}》` + (+v.rating ? ` · ${v.rating} 星` : ""));
      },
      onClose: () => PW.reload(),
    });
  }

  function openEdit(r, status) {
    const v = r || { kind: S.kind || "书", status: status || "想看" };
    PW.modal({
      title: r ? `编辑《${r.title}》` : "添加到清单",
      body: PW.fields([
        { name: "kind", label: "类型", type: "select", value: v.kind, options: KINDS.map((k) => [k, `${EMOJI[k]} ${k}`]) },
        { name: "status", label: "状态", type: "select", value: v.status, options: STATUSES.map((s) => [s, s]) },
        { name: "title", label: "名字", value: v.title || "", placeholder: "书名 / 片名，不用加书名号", required: true, full: true },
        { name: "creator", label: "作者 / 导演（可选）", value: v.creator || "" },
        { name: "tags", label: "标签（逗号分隔）", value: v.tags || "" },
        { name: "progress", label: "进度（页 / 集 / %）", type: "number", min: 0, value: v.progress || 0 },
        { name: "total", label: "总页数 / 总集数", type: "number", min: 0, value: v.total || "" },
        ...(r ? [
          { name: "rating", label: "评分（0 = 不打分）", type: "range", min: 0, max: 5, step: 0.5, value: v.rating || 0 },
          { name: "start_date", label: "开始日期", type: "date", value: v.start_date || "" },
          { name: "finish_date", label: "完成日期", type: "date", value: v.finish_date || "" },
          { name: "review", label: "短评", type: "textarea", value: v.review || "", full: true },
        ] : []),
      ]),
      onSubmit: async (f) => {
        if ("rating" in f) f.rating = +f.rating ? f.rating : "";
        if (r) { await PW.api.patch("m/media/" + r.id, f); PW.toast("✅ 已保存"); return; }
        const res = await PW.api.post("m/media", f);
        PW.toast(res.existed ? `《${res.item.title}》已在清单里，已更新` : `✅ 已添加《${res.item.title}》`);
      },
    });
  }

  PW.registerModule({ key: "media", name: "读书影视", icon: "book", group: "life" });
  PW.register("media", {
    title: "读书影视",
    sub: (d) => `在看 ${d.counts["在看"]} · 想看 ${d.counts["想看"]} · ${d.year.year} 年已看完 ${d.year.done} 部`,
    load: () => PW.api.get("m/media/list"),
    render,
  });

  /* 首页：在看的进度 + 今年已完成 */
  PW.homeCards.media = {
    title: "在看",
    icon: "book",
    actions: (md) => `<span class="badge accent">${md.year} 已看完 ${md.year_done}</span>`,
    render: (md) => (md.doing.length ? `<div class="md-home">${md.doing.map((r) => `<div class="md-hrow" data-id="${r.id}">${cover(r, "md-cover sm")}
        <div class="grow"><div class="row"><b class="ellipsis">${esc(r.title)}</b><span class="grow"></span><span class="muted num">${progText(r)}</span></div>${PW.bar(r.pct || 0, "mdh" + r.id)}</div>
        <button class="btn btn-sm md-inc" data-media-inc="${r.id}" title="进度 ${stepLabel(r)}">${stepLabel(r)}</button></div>`).join("")}
        ${md.doing_count > md.doing.length ? `<a class="md-more muted" href="#/media">还有 ${md.doing_count - md.doing.length} 部在看 →</a>` : ""}</div>`
      : `<div class="empty">还没有在看的书或剧<br>对 Tokeny 说「开始看《三体》」</div>`),
    bind: (cardEl, md) => {
      cardEl.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-media-inc]");
        if (!b) return;
        const r = md.doing.find((x) => x.id === +b.dataset.mediaInc);
        try { await inc(r); } catch (err) { PW.fail(err); }
      });
    },
  };

  /* 分享卡片区块 */
  PW.shareBlocks.media = {
    label: "读书影视",
    /* 和分享卡片主体同一个周期：周一分享周报时看上周 */
    load: (kind) => PW.api.get(`m/media/share?kind=${kind}&date=${kind === "week" && new Date(PW.today() + "T00:00:00").getDay() === 1 ? PW.addDays(PW.today(), -7) : PW.today()}`)
      .then((d) => (d.doing.length || d.finished_count || d.year_done ? d : null)),
    height: (d) => 120 + d.doing.length * 78 + (d.finished.length ? 70 : 0),
    draw: (K, y, h, d, kind) => {
      const { ctx, t, PAD, inner } = K;
      K.card(y, h);
      K.title("📚 读书影视", y);
      K.font(600, 24); ctx.fillStyle = t.muted; ctx.textAlign = "right";
      ctx.fillText(`${d.year} 年已看完`, PAD + inner - 130, y + 56);
      ctx.textAlign = "left";
      K.bigNum(String(d.year_done), PAD + inner - 40, y + 60, 44, "right", t.accent);
      d.doing.forEach((r, i) => {
        const gy = y + 118 + i * 78;
        K.font(500, 28); ctx.fillStyle = t.text;
        ctx.fillText(K.ellipsis(`${r.emoji} ${r.title}`, inner - 300), PAD + 40, gy + 6);
        K.font(600, 24, t.fontNum); ctx.fillStyle = t.text2; ctx.textAlign = "right";
        ctx.fillText(r.unit === "%" ? `${r.progress || 0}%` : `${r.progress || 0}/${r.total || "?"} ${r.unit}`, PAD + inner - 40, gy + 6);
        ctx.textAlign = "left";
        K.bar(PAD + 40, gy + 22, inner - 80, 12, r.pct || 0);
      });
      if (d.finished.length) {
        const fy = y + 118 + d.doing.length * 78 + 20;
        K.font(500, 25); ctx.fillStyle = t.text2;
        const txt = `${kind === "week" ? "本周" : "今天"}看完：` + d.finished.map((f) => `${f.emoji}《${f.title}》${f.rating ? " " + f.rating + "★" : ""}`).join("  ");
        ctx.fillText(K.ellipsis(txt, inner - 80), PAD + 40, fy + 10);
      }
    },
  };
})();
