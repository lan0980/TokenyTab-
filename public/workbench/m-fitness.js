/* 生活模块：健身 —— 本周训练日历、训练记录（力量可加动作×组）、个人纪录、体重折线与目标 */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  PW.registerModule({ key: "fitness", name: "健身", icon: "dumbbell", group: "life" });

  const LS = (k, d) => localStorage.getItem("pwb-fitness-" + k) || d;
  const S = { chart: LS("chart", "months"), body: LS("body", "weight"), type: "" };
  const TYPES = [["run", "跑步", "🏃", 1], ["strength", "力量", "🏋️", 0], ["cycle", "骑行", "🚴", 1], ["swim", "游泳", "🏊", 1],
    ["yoga", "瑜伽", "🧘", 0], ["rope", "跳绳", "🪢", 0], ["other", "其他", "⚡", 1]];
  const T = Object.fromEntries(TYPES.map(([k, n, e, d]) => [k, { name: n, emoji: e, dist: !!d }]));
  const BODY = { weight: ["体重", "kg"], fat: ["体脂", "%"], waist: ["腰围", "cm"] };
  const FEEL = [["", "不填"], ["5", "😄 5 很爽"], ["4", "🙂 4 不错"], ["3", "😐 3 一般"], ["2", "😕 2 吃力"], ["1", "😫 1 很累"]];
  let D = null;

  const n1 = (v, d = 1) => (v == null || v === "" ? "—" : String(Math.round(v * 10 ** d) / 10 ** d));
  const md = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}`;
  const delta = (v, unit) => (v == null ? "" : v === 0 ? "持平" : `${v > 0 ? "↑" : "↓"}${n1(Math.abs(v), 2)}${unit}`);

  /* ---------------- 主视图 ---------------- */
  function render(el, data) {
    D = data;
    const k = data.kpi;
    const w = k.weight;
    const wk = data.week;
    el.innerHTML = `
      <div class="kpi-row fit-kpis">
        <section class="card kpi" style="--i:0"><span>本周训练</span><div class="stat-big">${PW.count(k.week_count, "fit-wc")}<small>次</small></div>
          <div class="sub">${PW.fmtMin(k.week_minutes)} · 跑量 ${n1(k.week_run_km)} 公里</div></section>
        <section class="card kpi" style="--i:1"><span>本月训练量</span><div class="stat-big">${PW.count(Math.round(k.month_minutes / 6) / 10, "fit-mm", "1")}<small>小时</small></div>
          <div class="sub">${k.month_count} 次 · 跑量 ${n1(k.month_run_km)} 公里 · 力量 ${n1(k.month_volume / 1000)} 吨</div></section>
        <section class="card kpi" style="--i:2"><span>连续训练</span><div class="stat-big">${PW.count(k.streak, "fit-st")}<small>天</small></div>
          <div class="sub">${k.streak ? "保持住，今天也动一动" : "今天动一动就开始连续"}</div></section>
        <section class="card kpi" style="--i:3"><span>最近体重</span><div class="stat-big">${w.value != null ? PW.count(w.value, "fit-w", "1") : "—"}<small>kg</small></div>
          <div class="sub">${w.value != null ? `${w.date === data.date ? "今天" : md(w.date)}${w.delta != null ? ` · 近 30 天 <b class="fit-delta ${w.delta <= 0 ? "down" : "up"}">${delta(w.delta, "kg")}</b>` : ""}${w.goal ? ` · 目标 ${n1(w.goal)}` : ""}` : "还没有记录体重"}</div></section>
      </div>
      <div class="mod-grid fit-grid">
        <section class="card c7 fit-weekcard" style="--i:4">
          <div class="card-h"><span class="card-t">本周训练</span><span class="badge accent">${md(wk.start)}–${md(wk.end)}</span><span class="spacer"></span>
            <button class="btn btn-primary btn-sm" data-act="add">${icon("plus")}记一次训练</button></div>
          <div class="fit-week">${wk.days.map((d) => `<div class="fit-day ${d.count ? "on" : ""} ${d.today ? "today" : ""} ${d.future ? "future" : ""}" title="${esc(d.date)}">
              <span class="fit-wd">周${d.wd}</span><b class="num">${+d.date.slice(8)}</b>
              <div class="fit-emo">${d.emojis.join("") || (d.future ? "" : "·")}</div>
              <span class="fit-min num">${d.minutes ? d.minutes + "′" : ""}</span></div>`).join("")}</div>
          <div class="fit-weeksum muted">本周 ${wk.count} 次 · 练了 ${wk.active_days} 天 · ${PW.fmtMin(wk.minutes)} · 跑量 ${n1(wk.run_km)} 公里 · 约 ${wk.calories} 千卡</div>
        </section>
        <section class="card c5 fit-bodycard" style="--i:5">
          <div class="card-h"><span class="card-t">身体数据</span>
            <div class="seg" data-seg="body">${Object.entries(BODY).map(([key, [n]]) => `<button type="button" data-v="${key}" class="${S.body === key ? "on" : ""}">${n}</button>`).join("")}</div>
            <span class="spacer"></span>
            <button class="btn btn-sm" data-act="goal" title="设目标体重">${icon("target")}目标</button>
            <button class="btn btn-sm" data-act="body">${icon("plus")}记录</button></div>
          ${bodyChart()}
        </section>
        <section class="card c7 fit-listcard" style="--i:6">
          <div class="card-h"><span class="card-t">训练记录</span><span class="badge">${data.total_workouts} 次</span><span class="spacer"></span>
            <div class="row fit-filter">${[["", "全部", ""]].concat(TYPES.filter(([key]) => data.workouts.some((x) => x.type === key)))
              .map(([key, n, e]) => `<button type="button" class="chip ${S.type === key ? "on" : ""}" data-type="${key}">${e ? e + " " : ""}${n}</button>`).join("")}</div></div>
          <div class="card-body fit-list">${listHTML()}</div>
        </section>
        <div class="c5 fit-side">
          <section class="card fit-prcard" style="--i:7">
            <div class="card-h"><span class="card-t">力量 PR 榜</span><span class="spacer"></span>
              <button class="btn btn-sm" data-act="lib">${icon("list")}动作库</button></div>
            <div class="card-body fit-prs">${prHTML()}</div>
          </section>
          <section class="card fit-volcard" style="--i:8">
            <div class="card-h"><span class="card-t">训练量</span><span class="spacer"></span>
              <div class="seg" data-seg="chart"><button type="button" data-v="months" class="${S.chart === "months" ? "on" : ""}">近 6 个月</button>
                <button type="button" data-v="days" class="${S.chart === "days" ? "on" : ""}">本月每天</button></div></div>
            ${volChart()}
          </section>
        </div>
      </div>`;
    el.onclick = onClick;
  }

  function bodyChart() {
    const pts = D.body[S.body] || [];
    const [name, unit] = BODY[S.body];
    if (!pts.length) return `<div class="empty">还没有${name}记录：点右上角「记录」，或对 Agent 说「早上称了 62.5」</div>`;
    const goal = S.body === "weight" && D.body.goal_weight ? { value: D.body.goal_weight, label: "目标" } : null;
    const last = pts[pts.length - 1];
    const first = pts[0];
    const left = goal ? Math.round((last.value - goal.value) * 10) / 10 : null;
    const every = Math.max(1, Math.ceil(pts.length / 8));  // 与 PW.line 的抽样一致；离最后一个太近的标签留空，避免叠字
    const labels = pts.map((p, i) => (i !== pts.length - 1 && pts.length - 1 - i < every * 0.7 ? "" : md(p.date)));
    return `${PW.line({ labels, series: [{ name, values: pts.map((p) => p.value), color: "var(--accent)" }], target: goal, unit: "", height: 180 })}
      <div class="fit-bodysum"><span>最近 <b class="num">${n1(last.value)}</b> ${unit}</span>
        <span>${md(first.date)} 起 <b class="fit-delta ${last.value - first.value <= 0 ? "down" : "up"}">${delta(Math.round((last.value - first.value) * 100) / 100, unit)}</b></span>
        ${left != null ? `<span>${left > 0 ? `离目标还差 <b class="num">${n1(left)}</b> kg` : "🎉 已达到目标"}</span>` : ""}</div>`;
  }

  function volChart() {
    if (S.chart === "days") {
      const items = D.month_days.map((d) => ({ label: d.label, value: d.minutes, title: d.date, color: d.date === D.date ? "var(--accent-2)" : "var(--accent)" }));
      return PW.bars({ items, height: 150, valueLabels: false, labelEvery: 5, unit: "" });
    }
    return PW.bars({ items: D.months.map((m) => ({ label: m.label, value: Math.round(m.minutes / 6) / 10, title: `${m.month} · ${m.count} 次 · 跑量 ${m.run_km} 公里 ·` })), height: 150, unit: "小时 " });
  }

  function listHTML() {
    const items = D.workouts.filter((x) => !S.type || x.type === S.type);
    if (!items.length) return `<div class="empty">还没有训练记录。说一句「今天跑了 5 公里 28 分钟」就能记上</div>`;
    let html = "";
    let day = "";
    items.forEach((x) => {
      if (x.date !== day) {
        day = x.date;
        const mins = items.filter((y) => y.date === day).reduce((s, y) => s + (y.minutes || 0), 0);
        html += `<div class="list-day"><span>${PW.shortDate(day)} · ${PW.wd(day)}</span><b>${mins ? PW.fmtMin(mins) : ""}</b></div>`;
      }
      const t = T[x.type] || T.other;
      const head = [t.name, x.distance ? `${n1(x.distance, 2)} 公里` : "", x.minutes ? PW.fmtMin(x.minutes) : ""].filter(Boolean).join(" · ");
      const meta = [x.pace ? (x.type === "run" || x.type === "swim" ? "配速 " : "均速 ") + x.pace : "", x.calories ? `约 ${x.calories} 千卡` : "",
        x.feel ? "感受 " + "★".repeat(x.feel) : "", x.note || ""].filter(Boolean);
      html += `<div class="row-item fit-item" data-id="${x.id}"><span class="ico">${t.emoji}</span>
        <div class="grow"><b>${esc(head)}</b>
          ${x.groups.length ? `<div class="fit-groups">${x.groups.map((g) => `<span><i>${esc(g.exercise)}</i> ${esc(g.summary)}</span>`).join("")}</div>` : ""}
          ${meta.length ? `<span>${esc(meta.join(" · "))}</span>` : ""}</div>
        <span class="fit-acts"><button class="icon-btn sm" data-act="edit" data-id="${x.id}" title="编辑">${icon("edit")}</button>
          <button class="icon-btn sm" data-act="del" data-id="${x.id}" title="删除">${icon("trash")}</button></span></div>`;
    });
    return html;
  }

  function prHTML() {
    if (!D.prs.length) return `<div class="empty">记一次力量训练，这里会出现每个动作的最好成绩</div>`;
    const recent = PW.addDays(D.date, -2);  // 近 3 天刷新的纪录（第一次练的动作不算）标「新」
    return `<table class="fit-prt"><thead><tr><th>动作</th><th>最好成绩</th><th>估算 1RM</th><th>日期</th></tr></thead><tbody>${D.prs.map((p) =>
      `<tr><td><b>${esc(p.exercise)}</b>${p.date && p.date >= recent && p.date > p.first_date ? ` <span class="badge accent">新</span>` : ""}</td><td class="num">${esc(p.record)}</td>
        <td class="num">${p.best_1rm ? n1(p.best_1rm) + "kg" : "—"}</td><td class="muted num">${p.date ? md(p.date) : ""}</td></tr>`).join("")}</tbody></table>`;
  }

  async function onClick(e) {
    const seg = e.target.closest("[data-seg] [data-v]");
    if (seg) {
      const key = seg.parentElement.dataset.seg;
      S[key] = seg.dataset.v;
      localStorage.setItem("pwb-fitness-" + key, S[key]);
      return PW.reload();
    }
    const tp = e.target.closest("[data-type]");
    if (tp && tp.closest(".fit-filter")) { S.type = tp.dataset.type; return PW.reload(); }
    const a = e.target.closest("[data-act]");
    if (!a) return;
    const act = a.dataset.act;
    try {
      if (act === "add") return openWorkout();
      if (act === "edit") return openWorkout(D.workouts.find((x) => x.id === +a.dataset.id));
      if (act === "del") {
        const x = D.workouts.find((y) => y.id === +a.dataset.id);
        return PW.confirm("删除训练", `删除 ${x.date} 的「${x.summary}」？删除后不能恢复。`, async () => {
          await PW.api.del("m/fitness/workouts/" + x.id);
          PW.toast("✅ 已删除");
        });
      }
      if (act === "body") return openBody();
      if (act === "goal") return openGoal(D.body.goal_weight);
      if (act === "lib") return openLibrary();
    } catch (err) { PW.fail(err); }
  }

  /* ---------------- 记一次训练（力量可动态加动作 / 组） ---------------- */
  const setRow = (s = {}) => `<div class="fit-set"><span class="fit-sn"></span>
    <input class="input fit-w" type="number" step="0.5" min="0" value="${s.weight ?? ""}" placeholder="0=自重"><span class="muted">kg ×</span>
    <input class="input fit-r" type="number" step="1" min="1" value="${s.reps ?? ""}" placeholder="次数"><span class="muted">次</span>
    <button type="button" class="icon-btn sm" data-x="rm-set" title="删掉这组">${icon("x")}</button></div>`;
  const exBlock = (g = { exercise: "", sets: [{}] }) => `<div class="fit-exb">
    <div class="row"><input class="input fit-exn" list="fitExList" value="${esc(g.exercise)}" placeholder="动作，如 卧推">
      <button type="button" class="icon-btn sm" data-x="rm-ex" title="删掉这个动作">${icon("trash")}</button></div>
    <div class="fit-sets">${g.sets.map(setRow).join("")}</div>
    <button type="button" class="btn btn-sm" data-x="add-set">${icon("plus")}加一组</button></div>`;

  async function openWorkout(w) {
    let exList = D && D.exercises;
    if (!exList) exList = (await PW.api.get("m/fitness/exercises")).items;
    const type = w ? w.type : LS("last-type", "run");
    const groups = w && w.groups.length ? w.groups : [{ exercise: "", sets: [{}] }];
    const m = PW.modal({
      title: w ? "编辑训练" : "记一次训练",
      cls: "fit-modal",
      body: `<input type="hidden" name="type" value="${type}">
        <div class="seg fit-types">${TYPES.map(([key, n, e]) => `<button type="button" data-t="${key}" class="${key === type ? "on" : ""}">${e} ${n}</button>`).join("")}</div>
        ${PW.fields([
          { name: "date", label: "日期", type: "date", value: w ? w.date : PW.today() },
          { name: "minutes", label: "时长（分钟，也可写 1:20:00）", value: w && w.minutes ? n1(w.minutes, 2) : "", placeholder: "如 28" },
          { name: "distance", label: "距离（公里）", value: w && w.distance ? n1(w.distance, 3) : "", placeholder: "如 5 或 800m" },
          { name: "calories", label: "消耗（千卡，空着自动估算）", value: w && w.calories ? w.calories : "", placeholder: "自动估算" },
          { name: "feel", label: "感受", type: "select", options: FEEL, value: w && w.feel ? String(w.feel) : "" },
          { name: "note", label: "备注", value: w && w.note ? w.note : "", placeholder: "如 河边慢跑" },
        ])}
        <div class="fit-exwrap"><div class="fit-exh"><b>动作 × 组</b><span class="muted">重量填 0 表示自重；每组可以不一样</span></div>
          <div class="fit-exs">${groups.map(exBlock).join("")}</div>
          <button type="button" class="btn btn-sm" data-x="add-ex">${icon("plus")}加一个动作</button></div>
        <datalist id="fitExList">${exList.map((x) => `<option value="${esc(x.name)}">`).join("")}</datalist>`,
      onSubmit: async (v) => {
        const body = { ...v };
        if (body.type === "strength") {
          body.sets = [];
          $$(".fit-exb", m.form).forEach((b) => {
            const name = $(".fit-exn", b).value.trim();
            if (!name) return;
            $$(".fit-set", b).forEach((r) => {
              const reps = $(".fit-r", r).value;
              if (reps) body.sets.push({ exercise: name, weight: $(".fit-w", r).value || 0, reps });
            });
          });
        } else if (w && w.groups.length) body.sets = [];
        if (!T[body.type].dist) delete body.distance;
        localStorage.setItem("pwb-fitness-last-type", body.type);
        const res = w ? await PW.api.patch("m/fitness/workouts/" + w.id, body) : await PW.api.post("m/fitness/workouts", body);
        announce(res, w ? "已更新" : "已记录");
      },
    });
    const f = m.form;
    const sync = () => {
      const t = f.elements.type.value;
      f.querySelector(".fit-exwrap").style.display = t === "strength" ? "" : "none";
      f.querySelector("#f_distance").closest(".field").style.display = T[t].dist ? "" : "none";
      $$(".fit-types button", f).forEach((b) => b.classList.toggle("on", b.dataset.t === t));
      $$(".fit-exb", f).forEach((b) => $$(".fit-sn", b).forEach((s, i) => (s.textContent = `第 ${i + 1} 组`)));
    };
    f.addEventListener("click", (e) => {
      const tb = e.target.closest("[data-t]");
      if (tb) { f.elements.type.value = tb.dataset.t; return sync(); }
      const x = e.target.closest("[data-x]");
      if (!x) return;
      const blk = x.closest(".fit-exb");
      if (x.dataset.x === "add-set") {
        const rows = $$(".fit-set", blk);
        const last = rows[rows.length - 1];
        $(".fit-sets", blk).insertAdjacentHTML("beforeend", setRow(last ? { weight: $(".fit-w", last).value, reps: $(".fit-r", last).value } : {}));
      }
      if (x.dataset.x === "rm-set") { const rows = $$(".fit-set", blk); if (rows.length > 1) x.closest(".fit-set").remove(); }
      if (x.dataset.x === "add-ex") { $(".fit-exs", f).insertAdjacentHTML("beforeend", exBlock()); $$(".fit-exn", f).pop().focus(); }
      if (x.dataset.x === "rm-ex") { if ($$(".fit-exb", f).length > 1) blk.remove(); else { $(".fit-exn", blk).value = ""; } }
      sync();
    });
    sync();
  }

  function announce(res, verb) {
    const extra = res.habits_synced && res.habits_synced.length ? `；已同步打卡：${res.habits_synced.join("、")}` : "";
    if (res.prs && res.prs.length) {
      PW.toast(`🎉 新纪录：${res.prs.map((p) => p.text).join("；")}${extra}`);
      PW.chime && PW.chime();
    } else PW.toast(`✅ ${verb}：${res.workout.type_name}${extra}`);
  }

  function openBody() {
    const last = (k) => { const p = (D && D.body[k]) || []; return p.length ? p[p.length - 1].value : ""; };
    PW.modal({
      title: "记身体数据",
      body: PW.fields([
        { name: "date", label: "日期", type: "date", value: PW.today() },
        { name: "weight", label: `体重 kg（上次 ${last("weight") || "—"}）`, type: "number", step: "0.1", placeholder: "如 62.5" },
        { name: "fat", label: `体脂 %（上次 ${last("fat") || "—"}）`, type: "number", step: "0.1", placeholder: "如 22.1" },
        { name: "waist", label: `腰围 cm（上次 ${last("waist") || "—"}）`, type: "number", step: "0.1", placeholder: "如 72" },
      ]) + `<p class="muted" style="font-size:12px;margin:10px 0 0">填哪项记哪项；同一天同一项只保留最后一次。</p>`,
      onSubmit: async (v) => { const r = await PW.api.post("m/fitness/body", v); PW.toast("✅ " + r.items.map((x) => `${x.label} ${x.value}${x.unit}`).join(" · ")); },
    });
  }

  function openGoal(cur) {
    PW.modal({
      title: "目标体重",
      body: PW.fields([{ name: "value", label: "目标体重 kg（清空表示不设）", type: "number", step: "0.1", value: cur || "", full: true }]),
      onSubmit: async (v) => { const r = await PW.api.post("m/fitness/goal", { kind: "weight", value: v.value }); PW.toast("✅ " + r.msg); },
    });
  }

  function openLibrary() {
    const chips = () => D.exercises.map((x) => `<span class="chip ${x.builtin ? "" : "on"}">${esc(x.name)}${x.unit === "秒" ? "（秒）" : x.bodyweight ? "（自重）" : ""}
      ${x.used ? `<span class="muted">${x.used}</span>` : ""}${x.builtin ? "" : `<button type="button" class="fit-chipx" data-rm="${esc(x.name)}" title="删除">×</button>`}</span>`).join("");
    const m = PW.modal({
      title: "动作库",
      submit: "加入动作库",
      body: `<div class="fit-lib">${chips()}</div>
        ${PW.fields([{ name: "name", label: "新动作名", placeholder: "如 保加利亚分腿蹲", full: true }])}
        <div class="row" style="margin-top:10px;gap:16px"><label class="switch-row"><input type="checkbox" name="bodyweight" value="1"> 自重动作</label>
          <label class="switch-row"><input type="checkbox" name="seconds" value="1"> 按秒计（如平板支撑）</label></div>
        <p class="muted" style="font-size:12px">高亮的是你自己加的动作；记训练时输入新动作名也会自动加进来。数字是练过的次数。</p>`,
      onSubmit: async (v) => {
        if (!v.name.trim()) throw new Error("动作名不能为空");
        const r = await PW.api.post("m/fitness/exercises", { name: v.name, bodyweight: !!v.bodyweight, seconds: !!v.seconds });
        PW.toast("✅ " + r.msg);
      },
    });
    m.form.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-rm]");
      if (!b) return;
      try {
        const r = await PW.api.del("m/fitness/exercises/" + encodeURIComponent(b.dataset.rm));
        D.exercises = D.exercises.filter((x) => x.name !== b.dataset.rm);
        $(".fit-lib", m.form).innerHTML = chips();
        PW.toast("✅ " + r.msg);
        PW.pending = true;
      } catch (err) { PW.fail(err); }
    });
  }

  PW.register("fitness", {
    title: "健身",
    sub: (d) => `本周 ${d.kpi.week_count} 次 · ${PW.fmtMin(d.kpi.week_minutes)}${d.kpi.weight.value != null ? ` · 体重 ${n1(d.kpi.weight.value)} kg` : ""}`,
    load: () => PW.api.get("m/fitness/overview?date=" + PW.today()),
    render,
  });

  /* ---------------- 首页卡片 ---------------- */
  const spark = (vals) => {
    if (vals.length < 2) return "";
    const W = 120, H = 34, lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
    const pts = vals.map((v, i) => `${((W - 6) * i) / (vals.length - 1) + 3},${(H - 4 - ((H - 8) * (v - lo)) / sp).toFixed(1)}`);
    return `<svg class="fit-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts.join(" ")}" fill="none" style="stroke:var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${pts[pts.length - 1].split(",")[0]}" cy="${pts[pts.length - 1].split(",")[1]}" r="3" style="fill:var(--accent)"/></svg>`;
  };
  PW.homeCards.fitness = {
    title: "本周健身",
    icon: "dumbbell",
    actions: () => `<button class="icon-btn sm" data-fit-add title="记一次训练">${icon("plus")}</button>`,
    render: (m) => `<div class="fit-hweek">${m.days.map((d) => `<div class="fit-hday ${d.count ? "on" : ""} ${d.today ? "today" : ""}" title="${esc(d.date)}">
        <span>${d.wd}</span><b>${d.emojis[0] || (d.future ? "" : "·")}</b></div>`).join("")}</div>
      <div class="fit-hstats"><div><em><b class="num">${m.count}</b><small>次</small></em><span>本周训练</span></div>
        <div><em><b class="num">${m.minutes >= 60 ? n1(m.minutes / 60) : m.minutes}</b><small>${m.minutes >= 60 ? "小时" : "分钟"}</small></em><span>本周时长</span></div>
        <div class="fit-hw">${m.weight.value != null ? `<div><em><b class="num">${n1(m.weight.value)}</b><small>kg</small></em>
          <span>${m.weight.delta != null ? `近 30 天 ${delta(m.weight.delta, "")}` : "最近体重"}</span></div>${spark(m.weights)}` : `<span class="muted">还没记体重</span>`}</div></div>`,
    bind: (card) => {
      const b = card.querySelector("[data-fit-add]");
      if (b) b.onclick = () => openWorkout().catch(PW.fail);
    },
  };

  /* ---------------- 分享卡片区块 ---------------- */
  PW.shareBlocks.fitness = {
    label: "💪 健身",
    load: async (kind) => {
      // 与分享卡片一致：周一生成「我的本周」时画的是上周
      const day = kind === "week" && new Date(PW.today() + "T00:00:00").getDay() === 1 ? PW.addDays(PW.today(), -7) : PW.today();
      const d = await PW.api.get(`m/fitness/share?kind=${kind}&date=${day}`);
      return d.empty ? null : d;
    },
    height: (d, kind) => (kind === "week" ? 350 : 110 + d.items.length * 92),
    draw: (K, y, h, d, kind) => {
      const { ctx, t, PAD, inner } = K;
      const x0 = PAD + 40, x1 = PAD + inner - 40;
      K.card(y, h);
      if (kind === "week") {
        K.title("💪 一周训练", y);
        const stats = [[String(d.count), "次训练"], [d.minutes >= 60 ? n1(d.minutes / 60) : String(d.minutes), d.minutes >= 60 ? "小时" : "分钟"], [n1(d.run_km), "公里跑量"]];
        const cw = (x1 - x0) / 3;
        stats.forEach(([v, l], i) => {
          K.bigNum(v, x0 + i * cw, y + 156, 60);
          K.font(500, 24); ctx.fillStyle = t.muted; ctx.fillText(l, x0 + i * cw, y + 194);
        });
        const gap = 12, cwid = (x1 - x0 - gap * 6) / 7, top = y + 226, ch = 92;
        d.days.forEach((day, i) => {
          const cx = x0 + i * (cwid + gap);
          K.rr(cx, top, cwid, ch, 16);
          ctx.fillStyle = day.emojis.length ? t.accent : t.track;
          ctx.globalAlpha = day.emojis.length ? 0.22 : 1; ctx.fill(); ctx.globalAlpha = 1;
          if (day.today) { ctx.strokeStyle = t.accent; ctx.lineWidth = 3; ctx.stroke(); }
          ctx.textAlign = "center";
          K.font(600, 20); ctx.fillStyle = t.muted; ctx.fillText("周" + day.wd, cx + cwid / 2, top + 28);
          K.font(400, 32); ctx.fillStyle = t.text; ctx.fillText(day.emojis.slice(0, 2).join("") || "·", cx + cwid / 2, top + 72);
          ctx.textAlign = "left";
        });
        return;
      }
      K.title(`💪 今天的训练 · ${PW.fmtMin(d.minutes)}`, y);
      d.items.forEach((it, i) => {
        const ry = y + 96 + i * 92;
        K.font(400, 44); ctx.fillStyle = t.text; ctx.fillText(it.emoji, x0, ry + 50);
        const head = [it.type_name, it.distance ? `${n1(it.distance, 2)} 公里` : ""].filter(Boolean).join(" ");
        K.font(700, 32, t.fontHead); ctx.fillStyle = t.text; ctx.fillText(K.ellipsis(head, 360), x0 + 70, ry + 34);
        const sub = [it.pace ? "配速 " + it.pace : "", it.detail].filter(Boolean).join(" · ");
        K.font(500, 23); ctx.fillStyle = t.muted; ctx.fillText(K.ellipsis(sub || " ", x1 - x0 - 300), x0 + 70, ry + 72);
        if (it.minutes) K.bigNum(`${Math.round(it.minutes)}′`, x1, ry + 56, 50, "right", t.accent);
      });
    },
  };
})();
