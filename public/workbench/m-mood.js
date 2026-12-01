/* 生活模块：心情日记 —— 点表情即记、月历热力、近 30 天折线、标签与心情关联、列表 */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  PW.registerModule({ key: "mood", name: "心情日记", icon: "smile", group: "life" });

  const MOODS = [[1, "😫", "很糟"], [2, "😕", "低落"], [3, "😐", "一般"], [4, "🙂", "不错"], [5, "😄", "超棒"]];
  const EMO = (s) => (s ? MOODS[Math.min(4, Math.max(0, Math.round(s) - 1))][1] : "");
  const S = { month: null, tags: new Set(), energy: "" };
  let D = null;
  const f1 = (v) => (v == null ? "—" : (Math.round(v * 10) / 10).toFixed(1));
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const heat = (avg) => Math.round(12 + ((avg - 1) / 4) * 50);

  function render(el, data) {
    D = data;
    const t = data.today;
    const mv = data.month;
    el.innerHTML = `
      <div class="kpi-row">
        <section class="card kpi" style="--i:0"><span>今天</span><div class="stat-big">${t.avg ? `${t.emoji} ${f1(t.avg)}` : "—"}<small>${t.avg ? "分" : ""}</small></div>
          <div class="sub">${t.entries.length ? `记了 ${t.entries.length} 条` : "还没记，下面点一下表情"}</div></section>
        <section class="card kpi" style="--i:1"><span>近 30 天平均</span><div class="stat-big">${data.avg30 ? `${EMO(data.avg30)} ${f1(data.avg30)}` : "—"}<small>${data.avg30 ? "分" : ""}</small></div>
          <div class="sub">1 很糟 · 3 一般 · 5 超棒</div></section>
        <section class="card kpi" style="--i:2"><span>连续记录</span><div class="stat-big">${PW.count(data.streak, "mood-st")}<small>天</small></div>
          <div class="sub">一天一笔就够</div></section>
        <section class="card kpi" style="--i:3"><span>${esc(mv.label.replace(/^\d+ 年 /, ""))}记录</span><div class="stat-big">${PW.count(mv.logged_days, "mood-md")}<small>天</small></div>
          <div class="sub">${mv.entries} 条${mv.avg ? ` · 平均 ${f1(mv.avg)} 分` : ""}</div></section>
      </div>
      <div class="mod-grid mood-grid">
        <section class="card c5 mood-now" style="--i:4">
          <div class="card-h"><span class="card-t">今天感觉怎么样？</span><span class="spacer"></span><span class="muted" style="font-size:12px">点表情就记下</span></div>
          <div class="mood-pick">${MOODS.map(([s, e, n]) => `<button type="button" class="mood-btn" data-score="${s}" title="${n}（${s} 分）"><b>${e}</b><span>${n}</span></button>`).join("")}</div>
          <div class="mood-opts">
            <div class="row mood-energy"><span class="muted">能量</span><div class="seg">${["", 1, 2, 3, 4, 5].map((v) => `<button type="button" data-energy="${v}" class="${String(S.energy) === String(v) ? "on" : ""}">${v || "不填"}</button>`).join("")}</div></div>
            <div class="mood-tags">${data.common_tags.map((tg) => `<button type="button" class="chip ${S.tags.has(tg) ? "on" : ""}" data-tag="${esc(tg)}">#${esc(tg)}</button>`).join("")}</div>
            <input class="input" id="moodNote" maxlength="200" placeholder="一句话（可选）：比如 跑完步很舒服">
          </div>
          <div class="mood-today">${t.entries.length ? t.entries.map((e) => `<span class="mood-tchip" title="${esc(e.note || "")}"><b>${e.emoji}</b>${esc(e.time || "")}${e.note ? ` · ${esc(e.note)}` : ""}</span>`).join("") : ""}</div>
          <div class="mood-w7"><span class="muted">最近 7 天</span><div class="mood-hweek">${data.week.map((d) => `<span class="${d.avg ? "on" : ""} ${d.today ? "today" : ""}" ${d.avg ? `style="--p:${heat(d.avg)}%"` : ""} title="${md(d.date)}${d.avg ? " · " + f1(d.avg) + " 分" : ""}"><b>${d.emoji || ""}</b><em>${d.wd}</em></span>`).join("")}</div></div>
        </section>
        <section class="card c7 mood-cal" style="--i:5">
          <div class="card-h"><button class="icon-btn sm" data-month="${mv.prev}" title="上个月">${icon("left")}</button>
            <span class="card-t">${esc(mv.label)}</span>
            <button class="icon-btn sm" data-month="${mv.next || ""}" ${mv.next ? "" : "disabled"} title="下个月">${icon("right")}</button>
            <span class="spacer"></span>${mv.avg ? `<span class="badge accent">平均 ${f1(mv.avg)} ${mv.emoji}</span>` : ""}</div>
          <div class="mood-grid7">${"一二三四五六日".split("").map((w) => `<span class="mood-wd">${w}</span>`).join("")}
            ${"<i></i>".repeat(mv.first_weekday)}
            ${mv.days.map((d) => `<div class="mood-cell ${d.count ? "on" : ""} ${d.avg >= 3.5 ? "hi" : ""} ${d.date === data.date ? "today" : ""} ${d.future ? "future" : ""}"
              ${d.count ? `style="--p:${heat(d.avg)}%"` : ""} title="${md(d.date)}${d.count ? ` · 平均 ${f1(d.avg)} 分 · ${d.count} 条` : ""}"><span>${d.day}</span><b>${d.emoji}</b></div>`).join("")}</div>
          <div class="mood-dist">${mv.distribution.map((x) => `<span title="${x.label}">${x.emoji}<b class="num">${x.count}</b></span>`).join("")}
            <span class="spacer"></span><span class="mood-legend">低<i style="--p:12%"></i><i style="--p:37%"></i><i style="--p:62%"></i>高</span></div>
        </section>
        <section class="card c7" style="--i:6">
          <div class="card-h"><span class="card-t">近 30 天</span><span class="spacer"></span>
            <span class="mood-key"><i style="background:var(--accent)"></i>心情</span><span class="mood-key"><i style="background:var(--accent-2)"></i>能量</span></div>
          ${trendChart(data.trend)}
        </section>
        <section class="card c5" style="--i:7">
          <div class="card-h"><span class="card-t">标签与心情</span><span class="spacer"></span><span class="muted" style="font-size:12px">近 30 天 · 和平均比</span></div>
          <div class="card-body mood-corr">${corrHTML(data.tags30)}</div>
        </section>
        <section class="card c12" style="--i:8">
          <div class="card-h"><span class="card-t">心情记录</span><span class="badge">${data.total} 条</span></div>
          <div class="card-body mood-list">${listHTML(data.list)}</div>
        </section>
      </div>`;
    el.onclick = onClick;
  }

  /* 近 30 天：固定 1–5 分刻度（纵轴用表情），心情实线、能量虚线，缺的日子断开 */
  function trendChart(trend) {
    if (!trend.some((x) => x.avg != null)) return `<div class="empty">还没有数据</div>`;
    const W = 640, H = 210, L = 34, R = 10, T = 12, B = 26;
    const X = (i) => L + ((W - L - R) * i) / (trend.length - 1);
    const Y = (v) => T + ((H - T - B) * (5 - v)) / 4;
    let s = "";
    MOODS.forEach(([v, e]) => {
      s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)" stroke-dasharray="3 4"/>
        <text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end" font-size="14">${e}</text>`;
    });
    const path = (key) => {
      let d = "", pen = false;
      trend.forEach((x, i) => {
        if (x[key] == null) { pen = false; return; }
        d += `${pen ? "L" : "M"}${X(i).toFixed(1)} ${Y(x[key]).toFixed(1)} `;
        pen = true;
      });
      return d;
    };
    s += `<path d="${path("energy")}" fill="none" style="stroke:var(--accent-2)" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round" opacity=".85"/>`;
    s += `<path d="${path("avg")}" fill="none" style="stroke:var(--accent)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
    trend.forEach((x, i) => {
      if (x.avg != null) s += `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.avg).toFixed(1)}" r="${i === trend.length - 1 ? 4.5 : 3}" style="fill:var(--accent)"><title>${x.label} 心情 ${f1(x.avg)}${x.energy ? " · 能量 " + f1(x.energy) : ""}</title></circle>`;
      if ((i % 5 === 0 && i < trend.length - 2) || i === trend.length - 1) s += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle" class="ch-lab">${i === trend.length - 1 ? "今天" : x.label}</text>`;
    });
    return `<svg class="chart mood-trend" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">${s}</svg>`;
  }

  function corrHTML(items) {
    if (!items.length) return `<div class="empty">给心情加上标签（工作、运动、家人…），这里会告诉你什么时候更开心</div>`;
    const max = Math.max(0.5, ...items.map((x) => Math.abs(x.diff)));
    return items.map((x) => `<div class="mood-crow"><b class="ellipsis">#${esc(x.tag)}</b>
      <div class="mood-cbar"><i class="${x.diff >= 0 ? "pos" : "neg"}" style="width:${((Math.abs(x.diff) / max) * 50).toFixed(1)}%"></i></div>
      <span class="num">${EMO(x.avg)} ${f1(x.avg)}</span><em class="${x.diff >= 0 ? "pos" : "neg"}">${x.diff >= 0 ? "+" : ""}${f1(x.diff)}</em><span class="muted">${x.count} 次</span></div>`).join("");
  }

  function listHTML(items) {
    if (!items.length) return `<div class="empty">还没有心情记录。说一句「今天心情不错，4 分」就能记上</div>`;
    let html = "";
    let day = "";
    items.forEach((e) => {
      if (e.date !== day) {
        day = e.date;
        const same = items.filter((x) => x.date === day);
        const avg = same.reduce((s, x) => s + x.score, 0) / same.length;
        html += `<div class="list-day"><span>${PW.shortDate(day)} · ${PW.wd(day)}</span><b>${EMO(avg)} ${f1(avg)}</b></div>`;
      }
      html += `<div class="row-item mood-item"><span class="ico">${e.emoji}</span>
        <div class="grow"><b>${esc(e.label)} · ${e.score} 分${e.energy ? ` <span class="badge">能量 ${e.energy}</span>` : ""}</b>
          <span>${[e.time || "", e.tag_list.map((x) => "#" + x).join(" "), e.note || ""].filter(Boolean).map(esc).join(" · ")}</span></div>
        <span class="mood-acts"><button class="icon-btn sm" data-act="edit" data-id="${e.id}" title="编辑">${icon("edit")}</button>
          <button class="icon-btn sm" data-act="del" data-id="${e.id}" title="删除">${icon("trash")}</button></span></div>`;
    });
    return html;
  }

  async function quick(score, extra = {}) {
    const r = await PW.api.post("m/mood/entries", { score, ...extra });
    PW.toast(`✅ 记下了：${r.entry.emoji} ${r.entry.label}`);
    return r;
  }

  async function onClick(e) {
    const el = e.currentTarget;
    const mb = e.target.closest("[data-score]");
    try {
      if (mb) {
        const note = $("#moodNote", el);
        const body = { energy: S.energy, tags: [...S.tags].join(","), note: note.value.trim() };
        note.value = ""; note.blur();
        await quick(+mb.dataset.score, body);
        S.tags.clear(); S.energy = "";
        return PW.reload();
      }
      const tg = e.target.closest("[data-tag]");
      if (tg) { S.tags.has(tg.dataset.tag) ? S.tags.delete(tg.dataset.tag) : S.tags.add(tg.dataset.tag); tg.classList.toggle("on"); return; }
      const en = e.target.closest("[data-energy]");
      if (en) { S.energy = en.dataset.energy; $$("[data-energy]", el).forEach((b) => b.classList.toggle("on", b === en)); return; }
      const mo = e.target.closest("[data-month]");
      if (mo && mo.dataset.month) { S.month = mo.dataset.month; return PW.reload(); }
      const a = e.target.closest("[data-act]");
      if (!a) return;
      const x = D.list.find((y) => y.id === +a.dataset.id);
      if (a.dataset.act === "del") {
        return PW.confirm("删除心情记录", `删除 ${x.date} ${x.time || ""} 的「${x.emoji} ${x.note || x.label}」？`, async () => {
          await PW.api.del("m/mood/entries/" + x.id);
          PW.toast("✅ 已删除");
        });
      }
      if (a.dataset.act === "edit") {
        return PW.modal({
          title: "编辑心情",
          body: PW.fields([
            { name: "score", label: "心情", type: "select", options: MOODS.map(([s, em, n]) => [s, `${em} ${s} ${n}`]), value: x.score },
            { name: "energy", label: "能量", type: "select", options: [["", "不填"], ...[1, 2, 3, 4, 5].map((v) => [v, String(v)])], value: x.energy || "" },
            { name: "date", label: "日期", type: "date", value: x.date },
            { name: "time", label: "时间", type: "time", value: x.time || "" },
            { name: "tags", label: "标签（逗号分隔）", value: x.tags || "", full: true },
            { name: "note", label: "一句话", value: x.note || "", full: true },
          ]),
          onSubmit: async (v) => { await PW.api.patch("m/mood/entries/" + x.id, v); PW.toast("✅ 已更新"); },
        });
      }
    } catch (err) { PW.fail(err); }
  }

  PW.register("mood", {
    title: "心情日记",
    sub: (d) => `${d.today.entries.length ? `今天 ${d.today.emoji} ${f1(d.today.avg)} 分` : "今天还没记"} · 连续 ${d.streak} 天 · 共 ${d.total} 条`,
    load: () => PW.api.get(`m/mood/overview?date=${PW.today()}${S.month ? "&month=" + S.month : ""}`),
    render,
  });

  /* ---------------- 首页卡片 ---------------- */
  PW.homeCards.mood = {
    title: "今天心情",
    icon: "smile",
    render: (m) => `<div class="mood-home">
        <div class="mood-hnow"><span class="mood-hbig">${m.emoji || "🫥"}</span><div class="grow">
          <b>${m.count ? `今天 ${m.count} 条 · 平均 ${f1(m.avg)} 分` : "今天还没记心情"}</b>
          <span class="ellipsis">${m.last && m.last.note ? esc(m.last.note) : "点下面的表情，一下就记上"}</span></div></div>
        <div class="mood-hpick">${MOODS.map(([s, e, n]) => `<button type="button" data-mood-q="${s}" title="${n}（${s} 分）">${e}</button>`).join("")}</div>
        <div class="mood-hweek">${m.week.map((d) => `<span class="${d.avg ? "on" : ""} ${d.today ? "today" : ""}" ${d.avg ? `style="--p:${heat(d.avg)}%"` : ""} title="${md(d.date)}${d.avg ? " · " + f1(d.avg) + " 分" : ""}"><b>${d.emoji || ""}</b><em>${d.wd}</em></span>`).join("")}</div>
      </div>`,
    bind: (card) => {
      $$("[data-mood-q]", card).forEach((b) => (b.onclick = async () => {
        try { await quick(+b.dataset.moodQ); PW.reload(); } catch (err) { PW.fail(err); }
      }));
    },
  };

  /* ---------------- 分享卡片区块 ---------------- */
  PW.shareBlocks.mood = {
    label: "😊 心情",
    load: async (kind) => {
      // 与分享卡片一致：周一生成「我的本周」时画的是上周
      const day = kind === "week" && new Date(PW.today() + "T00:00:00").getDay() === 1 ? PW.addDays(PW.today(), -7) : PW.today();
      const d = await PW.api.get(`m/mood/share?kind=${kind}&date=${day}`);
      return d.empty ? null : d;
    },
    height: (d, kind) => (kind === "week" ? 300 : 250),
    draw: (K, y, h, d, kind) => {
      const { ctx, t, PAD, inner } = K;
      const x0 = PAD + 40, x1 = PAD + inner - 40;
      K.card(y, h);
      if (kind === "week") {
        K.title(`😊 一周心情 · 平均 ${f1(d.avg)} 分${d.top_tag ? ` · 最常见 #${d.top_tag}` : ""}`, y);
        const cw = (x1 - x0) / 7;
        d.days.forEach((day, i) => {
          const cx = x0 + i * cw + cw / 2;
          ctx.textAlign = "center";
          if (day.avg) {
            K.rr(cx - 50, y + 100, 100, 112, 22);
            ctx.fillStyle = t.accent; ctx.globalAlpha = 0.1 + ((day.avg - 1) / 4) * 0.35; ctx.fill(); ctx.globalAlpha = 1;
            K.font(400, 56); ctx.fillStyle = t.text; ctx.fillText(day.emoji, cx, y + 178);
          } else { K.font(500, 40); ctx.fillStyle = t.muted; ctx.fillText("·", cx, y + 170); }
          K.font(600, 22); ctx.fillStyle = t.muted; ctx.fillText("周" + day.wd, cx, y + 252);
          if (day.avg) { K.font(600, 20, t.fontNum); ctx.fillStyle = t.text2; ctx.fillText(f1(day.avg), cx, y + 278); }
          ctx.textAlign = "left";
        });
        return;
      }
      K.title("😊 今天的心情", y);
      K.font(400, 104); ctx.fillStyle = t.text; ctx.fillText(d.emoji, x0, y + 196);
      const tx = x0 + 150;
      K.font(700, 38, t.fontHead); ctx.fillStyle = t.text; ctx.fillText(`${d.label} · ${f1(d.avg)} 分`, tx, y + 132);
      K.font(500, 26); ctx.fillStyle = t.text2;
      if (d.note) K.wrap(`“${d.note}”`, x1 - tx, 1).forEach((ln) => ctx.fillText(ln, tx, y + 176));
      let cx = tx;
      K.font(500, 22);
      d.tags.forEach((tg) => {
        const label = "#" + tg, w = ctx.measureText(label).width + 28;
        if (cx + w > x1) return;
        K.rr(cx, y + 194, w, 38, 19); ctx.fillStyle = t.track; ctx.fill();
        ctx.fillStyle = t.muted; ctx.fillText(label, cx + 14, y + 221);
        cx += w + 10;
      });
      const em = d.entries.map((e) => e.emoji).join(" ");
      if (d.entries.length > 1) { K.font(400, 30); ctx.textAlign = "right"; ctx.fillStyle = t.text; ctx.fillText(em, x1, y + 58); ctx.textAlign = "left"; }
    },
  };
})();
