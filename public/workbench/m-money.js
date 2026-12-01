/* 生活 · 记账：月度概览（KPI / 分类环形图 / 每日柱状 / 上月对比 / 分类预算）、按日明细、记一笔、账单导入导出 */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  const S = { month: "", kind: "" };   // 当前查看的月份（空 = 本月）、明细筛选
  let D = null;
  let CATS = null;                      // {expense: [...], income: [...]}
  const ACCOUNTS = ["微信", "支付宝", "银行卡", "现金"];
  const KIND = { expense: "支出", income: "收入" };
  const money = (v) => PW.money(v);

  PW.registerModule({ key: "money", name: "记账", icon: "wallet", group: "life" });

  async function cats(force) {
    if (!CATS || force) CATS = await PW.api.get("m/money/categories");
    return CATS;
  }
  const emojiOf = (kind, name) => ((CATS && CATS[kind]) || []).find((c) => c.name === name)?.emoji || "🏷️";
  const ymLabel = (m) => `${m.slice(0, 4)} 年 ${+m.slice(5)} 月`;
  const dayLabel = (d) => `${+d.slice(5, 7)}月${+d.slice(8)}日 ${PW.wd(d)}${d === PW.today() ? " · 今天" : d === PW.addDays(PW.today(), -1) ? " · 昨天" : ""}`;

  /* ---------- 记一笔 / 编辑 ---------- */
  async function openTx(tx, preset = {}) {
    let C;
    try { C = await cats(); } catch (e) { return PW.fail(e); }
    let kind = tx ? tx.kind : preset.kind || "expense";
    const v = tx || { amount: "", category: "", account: localStorage.getItem("pwb-money-account") || "微信", date: PW.today(), note: "" };
    const chips = (k, sel) => {
      const list = C[k];
      const pick = list.some((c) => c.name === sel) ? sel : list[0].name;
      return list.map((c) => `<label class="mn-cat"><input type="radio" name="category" value="${esc(c.name)}" ${c.name === pick ? "checked" : ""}>
        <span>${esc(c.emoji)} ${esc(c.name)}</span></label>`).join("");
    };
    const m = PW.modal({
      title: tx ? "编辑这笔账" : "记一笔",
      submit: tx ? "保存" : "记下",
      body: `<div class="mn-form">
        <div class="row"><div class="seg mn-kind"><button type="button" data-k="expense">支出</button><button type="button" data-k="income">收入</button></div>
          <span class="grow"></span><span class="muted" style="font-size:12px">${tx ? "编号 " + tx.id : "回车直接记下"}</span></div>
        <input type="hidden" name="kind" value="${kind}">
        <div class="mn-amt"><span>¥</span><input name="amount" type="number" step="0.01" min="0.01" inputmode="decimal" placeholder="0.00" value="${esc(v.amount)}" required></div>
        <div class="mn-cats" id="mnCats">${chips(kind, v.category)}</div>
        ${PW.fields([
          { name: "account", label: "账户", type: "select", value: v.account || "微信", options: ACCOUNTS.map((a) => [a, a]) },
          { name: "date", label: "日期", type: "date", value: v.date },
          { name: "note", label: "备注", value: v.note || "", full: true, placeholder: "午饭、打车、房租…" },
        ])}</div>`,
      onSubmit: async (val) => {
        const body = { kind: val.kind, amount: val.amount, category: val.category, account: val.account, date: val.date, note: val.note };
        const r = tx ? await PW.api.patch("m/money/tx/" + tx.id, body) : await PW.api.post("m/money/tx", body);
        localStorage.setItem("pwb-money-account", val.account);
        PW.toast(`✅ ${tx ? "已保存" : "记下了"}：${KIND[r.kind]} ${money(r.amount)} · ${r.emoji} ${r.category}`);
      },
    });
    const f = m.form;
    const sync = () => {
      $$(".mn-kind button", f).forEach((b) => b.classList.toggle("on", b.dataset.k === kind));
      f.elements.kind.value = kind;
    };
    $(".mn-kind", f).onclick = (e) => {
      const b = e.target.closest("button[data-k]");
      if (!b || b.dataset.k === kind) return;
      const sel = (f.querySelector("input[name=category]:checked") || {}).value;
      kind = b.dataset.k;
      $("#mnCats", f).innerHTML = chips(kind, sel);
      sync();
    };
    sync();
  }

  /* ---------- 账单导入 ---------- */
  function openImport() {
    let P = null;
    const m = PW.modal({
      title: "导入微信 / 支付宝账单", cls: "modal-wide", submit: "导入",
      body: `<div class="mn-imp">
        <label class="mn-drop" id="mnDrop"><input type="file" id="mnFile" accept=".csv,.txt,text/csv">
          ${icon("upload")}<b>选择账单文件（.csv）</b><span>微信账单、支付宝账单，或这里导出的记账 CSV；GBK 编码也能认</span></label>
        <details class="mn-howto"><summary>怎么拿到账单文件？</summary>
          <p><b>微信</b>：我 → 服务 → 钱包 → 账单 → 右上角「…」→ 下载账单 → 用于个人对账，邮件里的压缩包解压后就是 CSV。<br>
          <b>支付宝</b>：我的 → 账单 → 右上角「…」→ 开具交易流水证明 → 用于个人对账，发到邮箱后解压。<br>
          导入前会先预览，不计收支、退款、已经记过的默认不勾选。</p></details>
        <div id="mnPrev"></div></div>`,
      onSubmit: async () => {
        if (!P) throw new Error("先选择账单文件");
        const rows = P.rows.filter((r) => r.checked);
        if (!rows.length) throw new Error("没有勾选要导入的记录");
        const r = await PW.api.post("m/money/import/commit", { rows, source: P.source });
        PW.toast(`✅ 已导入 ${r.added} 笔`);
      },
    });
    const f = m.form;
    const submitBtn = f.querySelector("button[type=submit]");
    const box = $("#mnPrev", f);
    const counts = () => {
      const on = P.rows.filter((r) => r.checked);
      const sum = (k) => on.filter((r) => r.kind === k).reduce((s, r) => s + r.amount, 0);
      $("#mnPsum", f).innerHTML = `已勾选 <b>${on.length}</b> / ${P.rows.length} 条 · 支出 <b>${money(sum("expense"))}</b> · 收入 <b>${money(sum("income"))}</b>`;
      submitBtn.textContent = `导入 ${on.length} 笔`;
      $("#mnAll", f).checked = on.length === P.rows.length;
      $("#mnAll", f).indeterminate = on.length > 0 && on.length < P.rows.length;
    };
    const draw = () => {
      const C = P.cats;
      box.innerHTML = `<div class="mn-phead">
          <span class="badge accent">${esc(P.source_name)}</span><span class="muted">${esc(P.filename)}</span>
          <span id="mnPsum" class="mn-psum"></span><span class="grow"></span>
          ${P.dups ? `<span class="badge">已记过 ${P.dups} 条</span>` : ""}${P.skipped ? `<span class="badge">跳过 ${P.skipped} 行说明</span>` : ""}</div>
        <div class="mn-ptable-wrap"><table class="mn-ptable"><thead><tr>
          <th><input type="checkbox" id="mnAll" title="全选"></th><th>日期</th><th>收/支</th><th class="r">金额</th><th>分类</th><th>对方 / 商品</th><th>账户</th><th>状态</th></tr></thead>
          <tbody>${P.rows.map((r, i) => `<tr class="${r.checked ? "" : "off"}" data-i="${i}">
            <td><input type="checkbox" data-i="${i}" ${r.checked ? "checked" : ""}></td>
            <td class="num">${r.date.slice(5)} <span class="muted">${esc(r.time || "")}</span></td>
            <td>${KIND[r.kind]}</td>
            <td class="r amt ${r.kind === "income" ? "in" : "out"}">${r.kind === "income" ? "+" : ""}${money(r.amount)}</td>
            <td><select data-ci="${i}">${C[r.kind].map((c) => `<option value="${esc(c.name)}" ${c.name === r.category ? "selected" : ""}>${esc(c.emoji)} ${esc(c.name)}</option>`).join("")}</select></td>
            <td class="mn-who"><b class="ellipsis">${esc(r.payee || "—")}</b><span class="ellipsis muted">${esc(r.note || "")}</span></td>
            <td>${esc(r.account)}</td>
            <td>${r.reason ? `<span class="badge ${r.dup ? "" : "danger"}">${esc(r.reason)}</span>` : `<span class="muted">${esc(r.status || "")}</span>`}</td></tr>`).join("")}</tbody></table></div>`;
      $(".mn-drop", f).classList.add("small");
      counts();
    };
    box.onchange = (e) => {
      const t = e.target;
      if (t.id === "mnAll") { P.rows.forEach((r) => (r.checked = t.checked)); $$("tbody input[type=checkbox]", box).forEach((c) => (c.checked = t.checked)); }
      else if (t.dataset.i != null && t.type === "checkbox") P.rows[+t.dataset.i].checked = t.checked;
      else if (t.dataset.ci != null) P.rows[+t.dataset.ci].category = t.value;
      else return;
      $$("tbody tr", box).forEach((tr) => tr.classList.toggle("off", !P.rows[+tr.dataset.i].checked));
      counts();
    };
    $("#mnFile", f).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const buf = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error("读取文件失败")); fr.readAsArrayBuffer(file); });
        let text;
        try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (err) { text = new TextDecoder("gbk").decode(buf); }
        box.innerHTML = `<div class="empty">正在识别…</div>`;
        P = await PW.api.post("m/money/import/preview", { text, filename: file.name });
        draw();
      } catch (err) { box.innerHTML = ""; P = null; PW.fail(err); }
    };
  }
  PW.moneyImport = openImport;

  function openExport(d) {
    PW.modal({
      title: "导出 CSV", cancelLabel: "关闭",
      body: `<p class="muted" style="margin-top:0;font-size:13px">UTF-8 编码（带 BOM），Excel / WPS / Numbers 直接打开不乱码；导出的文件也能再导入回来。</p>
        <div class="row" style="flex-wrap:wrap"><a class="btn btn-primary" href="/api/m/money/export?month=${d.month}" download>${icon("download")}导出 ${ymLabel(d.month)}</a>
        <a class="btn" href="/api/m/money/export?scope=all" download>${icon("download")}导出全部</a></div>`,
    });
  }

  function openBudget(d) {
    const ex = d.cats.expense;
    PW.modal({
      title: "预算设置",
      body: `<p class="muted" style="margin-top:0;font-size:12.5px">月预算用来算「剩余可用」和「日均可花」；分类预算不填就是不限。</p>
        ${PW.fields([{ name: "total", label: "每月总预算（元）", type: "number", value: d.budget || "", min: 0, step: "1", full: true, placeholder: "比如 4000" },
          ...ex.map((c) => ({ name: "c_" + c.name, label: `${c.emoji} ${c.name}`, type: "number", value: c.budget || "", min: 0, step: "1", placeholder: "不限" }))])}`,
      onSubmit: async (v) => {
        const categories = {};
        ex.forEach((c) => (categories[c.name] = v["c_" + c.name] || 0));
        await PW.api.post("m/money/budget", { total: v.total || 0, categories });
        PW.toast("✅ 预算已更新");
      },
    });
  }

  function openCats(d) {
    const chip = (c) => `<span class="chip">${esc(c.emoji)} ${esc(c.name)}</span>`;
    PW.modal({
      title: "分类",
      submit: "新增分类",
      body: `<div class="mn-catlist"><label>支出</label><div class="row" style="flex-wrap:wrap;gap:6px">${d.cats.expense.map(chip).join("")}</div>
          <label>收入</label><div class="row" style="flex-wrap:wrap;gap:6px">${d.cats.income.map(chip).join("")}</div></div>
        ${PW.fields([{ name: "name", label: "新分类名", placeholder: "比如 宠物" }, { name: "emoji", label: "图标（emoji）", placeholder: "🐱" },
          { name: "kind", label: "类型", type: "select", value: "expense", options: [["expense", "支出"], ["income", "收入"]], full: true }])}`,
      onSubmit: async (v) => {
        if (!v.name.trim()) throw new Error("分类名不能为空");
        const c = await PW.api.post("m/money/categories", v);
        CATS = null;
        PW.toast(`✅ 已新增分类 ${c.emoji} ${c.name}`);
      },
    });
  }

  /* ---------- 主视图 ---------- */
  const rowHTML = (t) => `<div class="row-item mn-row" data-id="${t.id}">
      <span class="ico">${esc(t.emoji)}</span>
      <span class="grow"><b class="ellipsis">${esc(t.note || t.category)}</b>
        <span class="ellipsis">${esc(t.category)} · ${esc(t.account || "")}${t.time ? " · " + t.time : ""}${t.payee ? " · " + esc(t.payee) : ""}${t.source === "shop" ? " · 购物清单" : t.source === "wechat" ? " · 微信导入" : t.source === "alipay" ? " · 支付宝导入" : ""}</span></span>
      <span class="amt ${t.kind === "income" ? "in" : "out"}">${t.kind === "income" ? "+" : "-"}${money(t.amount).replace("-", "")}</span>
      <span class="mn-acts"><button class="icon-btn sm" data-act="edit" data-id="${t.id}" title="编辑">${icon("edit")}</button>
        <button class="icon-btn sm" data-act="del" data-id="${t.id}" title="删除">${icon("trash")}</button></span></div>`;

  function render(el, d) {
    D = d;
    CATS = d.cats;
    const over = d.budget && d.remaining < 0;
    const cats = d.categories.filter((c) => c.amount > 0);
    const top = cats.slice(0, 6);
    const rest = cats.slice(6).reduce((s, c) => s + c.amount, 0);
    const donutItems = top.map((c, i) => ({ label: `${c.emoji} ${c.name}`, value: c.amount, color: PW.palette(i) }))
      .concat(rest ? [{ label: "📦 其余", value: rest, color: "var(--muted)" }] : []);
    const today = d.today;
    const days = d.days.map((x) => ({ ...x, items: S.kind ? x.items.filter((t) => t.kind === S.kind) : x.items })).filter((x) => x.items.length);
    const budgets = d.categories.filter((c) => c.budget);
    const cmp = d.compare;
    const diffs = d.categories.filter((c) => c.diff).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 6);
    const maxDiff = Math.max(1, ...diffs.map((c) => Math.abs(c.diff)));
    const sign = (v) => (v > 0 ? "+" : v < 0 ? "-" : "") + money(Math.abs(v));

    el.innerHTML = `<div class="mn-wrap">
      <div class="mn-top">
        <div class="mn-month"><button class="icon-btn" data-act="prev" title="上个月">${icon("left")}</button>
          <b>${ymLabel(d.month)}</b><button class="icon-btn" data-act="next" title="下个月">${icon("right")}</button>
          ${d.is_current ? "" : `<button class="btn btn-sm" data-act="this">回到本月</button>`}</div>
        <span class="grow"></span>
        <button class="btn btn-sm" data-act="cats">分类</button>
        <button class="btn btn-sm" data-act="budget">${icon("target")}预算</button>
        <button class="btn btn-sm" data-act="import">${icon("upload")}导入账单</button>
        <button class="btn btn-sm" data-act="export">${icon("download")}导出</button>
        <button class="btn btn-primary btn-sm" data-act="add">${icon("plus")}记一笔</button>
      </div>
      <div class="kpi-row">
        <section class="card kpi" style="--i:0"><span>${d.is_current ? "本月" : "当月"}支出</span>
          <div class="stat-big"><small>¥</small>${PW.count(d.expense, "mn-exp")}</div><div class="sub">${d.count} 笔记录${d.is_current ? ` · 今天 ${money((d.daily.find((x) => x.date === today) || {}).amount || 0)}` : ""}</div></section>
        <section class="card kpi" style="--i:1"><span>收入</span>
          <div class="stat-big mn-in"><small>¥</small>${PW.count(d.income, "mn-inc")}</div><div class="sub">${d.income_categories.map((c) => `${c.emoji}${esc(c.name)} ${money(c.amount)}`).slice(0, 2).join(" · ") || "还没有收入记录"}</div></section>
        <section class="card kpi" style="--i:2"><span>结余</span>
          <div class="stat-big">${d.balance < 0 ? "<small>-</small>" : ""}<small>¥</small>${PW.count(Math.abs(d.balance), "mn-bal")}</div><div class="sub">收入 − 支出${d.income ? ` · 存下 ${Math.max(0, Math.round((d.balance / d.income) * 100))}%` : ""}</div></section>
        <section class="card kpi mn-kpi-left ${over ? "mn-over" : ""}" style="--i:3"><span>${over ? "已超支" : "剩余可用"}</span>
          ${d.budget ? `<div class="stat-big"><small>¥</small>${PW.count(Math.abs(d.remaining), "mn-rem")}</div>
            ${PW.bar(Math.min(100, d.budget_pct), "mn-budget")}
            <div class="sub">${over ? `预算 ${money(d.budget)}，超出 ${d.budget_pct - 100}%` : d.days_left ? `剩 ${d.days_left} 天 · 日均可花 <b class="mn-perday">${money(d.per_day)}</b>` : `预算 ${money(d.budget)} · 用了 ${d.budget_pct}%`}</div>`
            : `<div class="stat-big muted">—</div><div class="sub"><a href="javascript:void 0" data-act="budget">设一个月预算 →</a></div>`}</section>
      </div>
      <div class="mod-grid">
        <section class="card c5 mn-donut-card" style="--i:4">
          <div class="card-h"><span class="card-t">支出构成</span><span class="spacer"></span><span class="badge">${cats.length} 类</span></div>
          ${cats.length ? `<div class="mn-donut">${PW.donut({ items: donutItems, size: 168, thickness: 24,
            center: `<div><div class="mn-dc-num">${money(d.expense)}</div><div class="muted" style="font-size:11.5px">总支出</div></div>` })}
            ${PW.legend(donutItems, { total: d.expense })}</div>` : `<div class="empty">这个月还没有支出</div>`}
        </section>
        <section class="card c7 mn-daily" style="--i:5">
          <div class="card-h"><span class="card-t">每日支出</span><span class="spacer"></span>
            ${d.daily_target ? `<span class="mn-target-lg"><i></i>预算日均 ${money(d.daily_target)}</span>` : ""}</div>
          ${PW.bars({ items: d.daily.map((x) => ({ label: String(x.day), value: x.amount, title: `${+d.month.slice(5)}月${x.day}日`,
            color: d.daily_target && x.amount > d.daily_target ? "var(--accent-2)" : "var(--accent)" })),
            height: 196, unit: "¥", target: d.daily_target, valueLabels: false, labelEvery: 3 })}
        </section>
        <section class="card c8 mn-list" style="--i:6">
          <div class="card-h"><span class="card-t">明细</span><span class="badge">${d.count}</span><span class="spacer"></span>
            <div class="seg" data-seg="kind"><button type="button" data-v="" class="${S.kind ? "" : "on"}">全部</button>
              <button type="button" data-v="expense" class="${S.kind === "expense" ? "on" : ""}">支出</button>
              <button type="button" data-v="income" class="${S.kind === "income" ? "on" : ""}">收入</button></div></div>
          <div class="card-body">${days.map((x) => `<div class="list-day"><span>${dayLabel(x.date)}</span>
              <b>${x.expense ? "支出 " + money(x.expense) : ""}${x.expense && x.income ? " · " : ""}${x.income ? "收入 " + money(x.income) : ""}</b></div>
              ${x.items.map(rowHTML).join("")}`).join("") || `<div class="empty">${d.is_current ? "这个月还没记账，点右上角「记一笔」或者导入微信 / 支付宝账单" : "这个月没有记录"}</div>`}</div>
        </section>
        <div class="c4 mn-side">
          <section class="card" style="--i:7">
            <div class="card-h"><span class="card-t">分类预算</span><span class="spacer"></span><button class="icon-btn sm" data-act="budget" title="设置预算">${icon("edit")}</button></div>
            ${budgets.length ? budgets.map((c) => `<div class="mn-bud ${c.pct > 100 ? "mn-over" : c.pct >= 85 ? "mn-warn" : ""}">
                <div class="row"><span class="grow ellipsis">${esc(c.emoji)} ${esc(c.name)}</span><b class="num">${money(c.amount)}</b><span class="muted num">/ ${money(c.budget)}</span></div>
                ${PW.bar(Math.min(100, c.pct), "mnb-" + c.name)}<div class="mn-bud-tip">${c.pct > 100 ? `超出 ${money(c.amount - c.budget)}` : `还剩 ${money(c.budget - c.amount)} · ${c.pct}%`}</div></div>`).join("")
              : `<div class="empty">还没有分类预算<br><a href="javascript:void 0" data-act="budget">给餐饮、购物设个上限 →</a></div>`}
          </section>
          <section class="card" style="--i:8">
            <div class="card-h"><span class="card-t">与上月对比</span><span class="spacer"></span><span class="muted" style="font-size:11.5px">${esc(cmp.label)}</span></div>
            <div class="mn-cmp">
              <div><span class="muted">上月</span><b class="num">${money(cmp.expense)}</b></div>
              <span class="mn-cmp-arrow">→</span>
              <div><span class="muted">${d.is_current ? "本月" : "当月"}</span><b class="num">${money(d.expense)}</b></div>
              <span class="badge ${cmp.diff > 0 ? "danger" : "ok"}">${cmp.diff > 0 ? "▲" : cmp.diff < 0 ? "▼" : ""} ${sign(cmp.diff)}${cmp.pct != null ? ` · ${Math.abs(cmp.pct)}%` : ""}</span>
            </div>
            ${diffs.map((c) => `<div class="mn-diff"><span class="ellipsis">${esc(c.emoji)} ${esc(c.name)}</span>
                <span class="mn-diff-bar"><i class="${c.diff > 0 ? "up" : "down"}" style="width:${Math.round((Math.abs(c.diff) / maxDiff) * 50)}%"></i></span>
                <b class="num ${c.diff > 0 ? "up" : "down"}">${sign(c.diff)}</b></div>`).join("") || `<div class="empty">两个月的分类花费一样</div>`}
          </section>
        </div>
      </div></div>`;

    el.onclick = async (e) => {
      const seg = e.target.closest("[data-seg] button");
      if (seg) { S.kind = seg.dataset.v; return PW.reload(); }
      const a = e.target.closest("[data-act]");
      const row = e.target.closest(".mn-row");
      if (!a && row) return openTx(findTx(+row.dataset.id));
      if (!a) return;
      const act = a.dataset.act;
      if (act === "prev" || act === "next") { S.month = act === "prev" ? d.prev_month : d.next_month; return PW.reload(); }
      if (act === "this") { S.month = ""; return PW.reload(); }
      if (act === "add") return openTx();
      if (act === "import") return openImport();
      if (act === "export") return openExport(d);
      if (act === "budget") return openBudget(d);
      if (act === "cats") return openCats(d);
      const t = findTx(+a.dataset.id);
      if (!t) return;
      if (act === "edit") return openTx(t);
      if (act === "del") return PW.confirm("删除这笔账", `${t.date} ${KIND[t.kind]} ${money(t.amount)} · ${t.category}${t.note ? " · " + t.note : ""}，删除后不能恢复。`,
        async () => { await PW.api.del("m/money/tx/" + t.id); PW.toast("🗑 已删除"); });
    };
  }
  const findTx = (id) => D && D.days.flatMap((x) => x.items).find((t) => t.id === id);

  PW.register("money", {
    title: "记账",
    sub: (d) => `${ymLabel(d.month)} · 支出 ${money(d.expense)} · 收入 ${money(d.income)}`,
    load: () => PW.api.get("m/money/month" + (S.month ? "?month=" + S.month : "")),
    render,
  });

  /* ---------- 首页卡片 ---------- */
  PW.homeCards.money = {
    title: "本月记账", icon: "wallet",
    actions: () => `<button type="button" class="btn btn-sm mn-home-add">${icon("plus")}记一笔</button>`,
    render: (md) => {
      const over = md.budget && md.remaining < 0;
      return `<div class="mn-home">
        <div class="mn-home-top"><div class="grow"><div class="mn-home-big num">${money(md.expense)}</div>
          <span class="muted">本月已花${md.budget ? ` / 预算 ${money(md.budget)}` : ""}</span></div>
          <div class="mn-home-today"><b class="num">${money(md.today_expense)}</b><span>今日 ${md.today_count} 笔</span></div></div>
        ${md.budget ? `<div class="mn-home-bar ${over ? "mn-over" : ""}">${PW.bar(Math.min(100, md.budget_pct || 0), "mn-home")}
          <span>${over ? `已超支 ${money(-md.remaining)}` : `还能花 ${money(md.remaining)}${md.days_left ? ` · 日均 ${money(md.per_day)}` : ""}`}</span></div>` : ""}
        ${md.recent.map((t) => `<div class="mn-mini" data-tx="${t.id}"><span>${esc(t.emoji)}</span><span class="grow ellipsis">${esc(t.note || t.category)}</span>
          <span class="muted">${PW.shortDate(t.date)}</span><b class="amt ${t.kind === "income" ? "in" : "out"}">${t.kind === "income" ? "+" : "-"}${money(t.amount)}</b></div>`).join("")
          || `<div class="empty">还没有记录，点右上角「记一笔」</div>`}</div>`;
    },
    bind: (card, md) => {
      const b = card.querySelector(".mn-home-add");
      if (b) b.onclick = () => openTx();
      card.querySelectorAll(".mn-mini[data-tx]").forEach((r) => (r.onclick = () => openTx(md.recent.find((t) => t.id === +r.dataset.tx))));
    },
  };

  /* ---------- 分享卡片区块 ---------- */
  PW.shareBlocks.money = {
    label: "记账",
    load: async (kind) => {
      const t = PW.today();
      const date = kind === "week" && new Date(t + "T00:00:00").getDay() === 1 ? PW.addDays(t, -7) : t;
      const d = await PW.api.get(`m/money/share?kind=${kind}&date=${date}`);
      return d.empty ? null : d;
    },
    height: () => 250,
    draw: (K, y, h, d, kind) => {
      const { ctx, t, PAD, inner } = K;
      const x0 = PAD + 40, x1 = PAD + inner - 40;
      K.card(y, h);
      K.title(kind === "day" ? "💰 今日记账" : d.past ? "💰 上周记账" : "💰 本周记账", y);
      if (kind === "day") {
        K.bigNum(money(d.total), x0, y + 166, 68, "left");
        K.font(500, 24); ctx.fillStyle = t.muted; ctx.fillText(`今日支出 · ${d.count} 笔`, x0, y + 212);
        const rx = PAD + inner * 0.5;
        d.top.forEach((c, i) => {
          const ry = y + 112 + i * 46;
          K.font(500, 26); ctx.fillStyle = t.text; ctx.fillText(K.ellipsis(`${c.emoji} ${c.name}`, x1 - rx - 150), rx, ry);
          K.bigNum(money(c.amount), x1, ry, 28, "right", t.text2);
        });
        return;
      }
      K.bigNum(money(d.total), x0, y + 166, 68, "left");
      K.font(500, 24); ctx.fillStyle = t.muted; ctx.fillText(`${d.past ? "上周" : "本周"}支出 · 日均 ${money(d.avg)}`, x0, y + 212);
      const rx = PAD + inner * 0.5;
      d.top.forEach((c, i) => {
        const ry = y + 100 + i * 50;
        K.font(500, 24); ctx.fillStyle = t.text; ctx.fillText(K.ellipsis(`${c.emoji} ${c.name}`, x1 - rx - 150), rx, ry);
        K.bigNum(money(c.amount), x1, ry, 26, "right", t.text2);
        K.bar(rx, ry + 12, x1 - rx, 10, c.pct);
      });
    },
  };
})();
