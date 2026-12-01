/* 生活 · 购物清单：多个清单、按超市动线分区、勾选已买、常买 TOP、一键记账 */
(function () {
  "use strict";
  const { $, $$, esc, icon } = PW;
  let D = null;
  const money = (v) => PW.money(v);
  const qtyText = (i) => (i.qty === 1 && !i.unit ? "" : `${i.qty}${i.unit || ""}`);
  const moneyOn = (d) => d.money && !PW.moduleHidden("money");

  PW.registerModule({ key: "shop", name: "购物清单", icon: "cart", group: "life" });

  async function toggle(id, bought, name) {
    try {
      await PW.api.post(`m/shop/items/${id}/toggle`, { bought });
      PW.toast(bought ? `✅ ${name} 买到了` : `↩ ${name} 改回没买`);
      PW.reload();
    } catch (e) { PW.fail(e); }
  }

  /* ---------- 弹窗 ---------- */
  function openList(lst) {
    const d = D;
    PW.modal({
      title: lst ? "修改清单" : "新建清单",
      body: PW.fields([
        { name: "name", label: "清单名", value: lst ? lst.name : "", placeholder: "超市 / 网购 / 家庭采购", required: true },
        { name: "icon", label: "图标（emoji）", value: lst ? lst.icon : "🛒" },
        { name: "category", label: "一键记账时记到哪个分类", value: lst ? lst.category : "购物", full: true, placeholder: "购物",
          ...(d && d.cats ? { type: "select", options: d.cats.map((c) => [c.name, `${c.emoji} ${c.name}`]) } : {}) },
      ]),
      onSubmit: async (v) => {
        const r = lst ? await PW.api.patch("m/shop/lists/" + lst.id, v) : await PW.api.post("m/shop/lists", v);
        if (!lst) await PW.api.post("m/shop/current", { id: r.id });
        PW.toast(lst ? "✅ 已保存" : `✅ 已新建清单 ${r.icon} ${r.name}`);
      },
    });
  }

  function openItem(it) {
    const d = D;
    PW.modal({
      title: "修改条目",
      body: PW.fields([
        { name: "name", label: "名称", value: it.name, required: true, full: true },
        { name: "qty", label: "数量", type: "number", value: it.qty, min: 0.01, step: "any" },
        { name: "unit", label: "单位", value: it.unit || "", placeholder: "盒 / 斤 / 袋" },
        { name: "price", label: "预估单价（元）", type: "number", value: it.price ?? "", min: 0, step: "0.01", placeholder: "可不填" },
        { name: "section", label: "分区", type: "select", value: it.section, options: d.sections.map((s) => [s.name, `${s.emoji} ${s.name}`]) },
        { name: "list_id", label: "所在清单", type: "select", value: it.list_id, full: true, options: d.lists.map((l) => [l.id, `${l.icon} ${l.name}`]) },
      ]),
      onSubmit: async (v) => { await PW.api.patch("m/shop/items/" + it.id, v); PW.toast("✅ 已保存"); },
    });
  }

  async function openCheckout(listId) {
    let p;
    try { p = await PW.api.get("m/shop/checkout?list=" + listId); } catch (e) { return PW.fail(e); }
    if (!p.money) return PW.toast("记账模块没有开启，不能一键记账", true);
    if (!p.items.length) return PW.toast("还没有勾选已买（且没记过账）的东西", true);
    const m = PW.modal({
      title: `一键记账 · ${p.list.icon} ${p.list.name}`, submit: "记账",
      body: `<div class="sp-co">
        <div class="sp-co-table"><table><thead><tr><th>已买</th><th class="r">数量</th><th class="r">单价</th><th class="r">小计</th></tr></thead>
          <tbody>${p.items.map((i) => `<tr><td>${esc(i.emoji)} ${esc(i.name)}</td><td class="r">${esc(qtyText(i) || "1")}</td>
            <td class="r num">${i.price ? money(i.price) : "—"}</td><td class="r num">${i.subtotal ? money(i.subtotal) : "—"}</td></tr>`).join("")}</tbody>
          <tfoot><tr><td colspan="3">预估合计（${p.priced}/${p.items.length} 样有价格）</td><td class="r num">${money(p.estimate)}</td></tr></tfoot></table></div>
        <p class="muted sp-co-tip">实付金额可以改成小票上的数字；记账后这些条目会标记「已记账」，不会重复记。</p>
        ${PW.fields([
          { name: "amount", label: "实付金额（元）", type: "number", value: p.estimate || "", min: 0.01, step: "0.01", required: true, placeholder: "小票上的合计" },
          { name: "category", label: "分类", type: "select", value: p.category, options: (p.cats || []).map((c) => [c.name, `${c.emoji} ${c.name}`]) },
          { name: "account", label: "账户", type: "select", value: localStorage.getItem("pwb-money-account") || "微信", options: (p.accounts || ["微信"]).map((a) => [a, a]) },
          { name: "date", label: "日期", type: "date", value: PW.today() },
          { name: "note", label: "备注", value: p.note, full: true },
        ])}</div>`,
      onSubmit: async (v) => {
        const r = await PW.api.post("m/shop/checkout", { ...v, list_id: p.list.id });
        PW.toast(`✅ 已记账 ${money(r.tx.amount)} · ${r.tx.emoji} ${r.tx.category}`);
      },
    });
    return m;
  }
  PW.shopCheckout = openCheckout;

  /* ---------- 主视图 ---------- */
  const itemHTML = (i, done) => `<div class="sp-item ${done ? "done" : ""}" data-id="${i.id}">
      <button type="button" class="sp-ck ${done ? "on" : ""}" data-act="toggle" data-id="${i.id}" title="${done ? "改回没买" : "买到了"}">${icon("check")}</button>
      <span class="grow sp-name"><b class="ellipsis">${esc(i.name)}</b>${qtyText(i) ? `<em>${esc(qtyText(i))}</em>` : ""}
        ${done && i.tx_id ? `<span class="badge ok">已记账</span>` : ""}</span>
      ${i.subtotal ? `<span class="sp-price num">${money(i.subtotal)}</span>` : ""}
      <span class="sp-acts"><button class="icon-btn sm" data-act="edit" data-id="${i.id}" title="修改">${icon("edit")}</button>
        <button class="icon-btn sm" data-act="del" data-id="${i.id}" title="删除">${icon("trash")}</button></span></div>`;

  function render(el, d) {
    D = d;
    const L = d.list;
    const mon = moneyOn(d);
    const pend = d.pending || { count: 0, estimate: 0 };
    el.innerHTML = `<div class="mod-grid sp-wrap">
      <div class="c3 sp-side">
        <section class="card" style="--i:0">
          <div class="card-h"><span class="card-t">清单</span><span class="spacer"></span>
            <button class="icon-btn sm" data-act="new-list" title="新建清单">${icon("plus")}</button></div>
          <div class="sp-lists">${d.lists.map((l) => `<div class="sp-list ${l.id === L.id ? "on" : ""}" data-list="${l.id}">
              <span class="sp-li-ico">${esc(l.icon)}</span><span class="grow ellipsis">${esc(l.name)}</span>
              <span class="sp-acts"><button class="icon-btn sm" data-act="edit-list" data-id="${l.id}" title="修改清单">${icon("edit")}</button>
                <button class="icon-btn sm" data-act="del-list" data-id="${l.id}" title="删除清单">${icon("trash")}</button></span>
              <span class="badge ${l.left_count ? "accent" : ""}">${l.left_count}</span></div>`).join("")}</div>
        </section>
        <section class="card sp-sum" style="--i:1">
          <div class="card-h"><span class="card-t">这张清单</span></div>
          <div class="sp-sum-grid">
            <div><b class="stat-big">${PW.count(d.left, "sp-left")}</b><span>样没买</span></div>
            <div><b class="stat-big">${PW.count(d.bought.length, "sp-bought")}</b><span>样已买</span></div>
          </div>
          <div class="sp-sum-row"><span>未买预估</span><b class="num">${money(d.estimate)}</b></div>
          ${mon ? `<div class="sp-sum-row"><span>已买待记账</span><b class="num">${pend.count} 样${pend.estimate ? " · " + money(pend.estimate) : ""}</b></div>
            <button class="btn btn-primary sp-co-btn" data-act="checkout" ${pend.count ? "" : "disabled"}>${icon("wallet")}一键记账</button>` : ""}
        </section>
      </div>
      <section class="card c6 sp-main" style="--i:2">
        <div class="card-h"><span class="card-t">${esc(L.icon)} ${esc(L.name)}</span><span class="badge accent">${d.left} 样没买</span><span class="spacer"></span>
          ${mon && pend.count ? `<button class="btn btn-sm" data-act="checkout">${icon("wallet")}一键记账</button>` : ""}
          ${d.bought.length ? `<button class="btn btn-sm" data-act="clear">${icon("trash")}清空已买</button>` : ""}</div>
        <form class="sp-add" autocomplete="off">
          <input class="input" name="text" placeholder="牛奶 2盒、鸡蛋、面包，回车加入" aria-label="要买的东西">
          <input class="input sp-add-price" name="price" type="number" min="0" step="0.01" placeholder="单价" aria-label="预估单价">
          <select class="input sp-add-sec" name="section" aria-label="分区"><option value="">自动分区</option>${d.sections.map((s) => `<option value="${s.name}">${s.emoji} ${s.name}</option>`).join("")}</select>
          <button class="btn btn-primary">${icon("plus")}添加</button></form>
        <div class="card-body sp-body">
          ${d.groups.map((g) => `<div class="sp-sec"><span>${g.emoji} ${esc(g.section)}</span><i>${g.items.length}</i></div>${g.items.map((i) => itemHTML(i, false)).join("")}`).join("")
            || `<div class="empty">${d.bought.length ? "🎉 都买齐了" : "清单是空的：上面输入，或者从右边「常买」一键加回来"}</div>`}
          ${d.bought.length ? `<div class="sp-sec sp-sec-done"><span>✅ 已买</span><i>${d.bought.length}</i>${d.bought_total ? `<em class="num">${money(d.bought_total)}</em>` : ""}</div>
            ${d.bought.map((i) => itemHTML(i, true)).join("")}` : ""}
        </div>
      </section>
      <section class="card c3 sp-freq" style="--i:3">
        <div class="card-h"><span class="card-t">常买 TOP</span><span class="spacer"></span><span class="muted" style="font-size:11.5px">按买过的次数</span></div>
        <div class="card-body">${d.frequent.map((f, k) => `<div class="sp-fq">
            <span class="sp-fq-rank ${k < 3 ? "top" : ""}">${k + 1}</span><span>${esc(f.emoji)}</span>
            <span class="grow ellipsis">${esc(f.name)}</span><span class="muted num">${f.count}次</span>
            ${f.in_list ? `<span class="sp-fq-in" title="已在清单里">${icon("check")}</span>`
              : `<button class="icon-btn sm" data-act="freq" data-name="${esc(f.name)}" title="加回「${esc(L.name)}」">${icon("plus")}</button>`}</div>`).join("")
          || `<div class="empty">勾选过的东西会出现在这里</div>`}</div>
      </section></div>`;

    const form = $(".sp-add", el);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim();
      if (!text) return;
      try {
        const r = await PW.api.post("m/shop/items", { list_id: L.id, text, price: form.elements.price.value, section: form.elements.section.value });
        form.reset();
        $$("input", form).forEach((x) => x.blur());
        PW.toast(r.added ? `✅ 加入 ${r.items.map((i) => i.name).join("、")}` : `${r.items.map((i) => i.name).join("、")} 已在清单里`);
        PW.reload();
      } catch (err) { PW.fail(err); }
    };
    el.onclick = async (e) => {
      const a = e.target.closest("[data-act]");
      const li = e.target.closest("[data-list]");
      if (!a && li) {
        if (+li.dataset.list === L.id) return;
        try { await PW.api.post("m/shop/current", { id: +li.dataset.list }); PW.reload(); } catch (err) { PW.fail(err); }
        return;
      }
      if (!a) return;
      const act = a.dataset.act;
      const all = d.groups.flatMap((g) => g.items).concat(d.bought);
      const it = all.find((x) => x.id === +a.dataset.id);
      const lst = d.lists.find((x) => x.id === +a.dataset.id);
      try {
        if (act === "toggle" && it) return toggle(it.id, !it.bought, it.name);
        if (act === "edit" && it) return openItem(it);
        if (act === "del" && it) return PW.confirm("删除条目", `从「${L.name}」删除「${it.name}」？`, async () => { await PW.api.del("m/shop/items/" + it.id); PW.toast("🗑 已删除"); });
        if (act === "new-list") return openList(null);
        if (act === "edit-list" && lst) return openList(lst);
        if (act === "del-list" && lst) return PW.confirm("删除清单", `删除「${lst.name}」和里面的 ${lst.total} 样东西？常买记录会保留。`,
          async () => { await PW.api.del("m/shop/lists/" + lst.id); PW.toast("🗑 已删除清单"); });
        if (act === "clear") return PW.confirm("清空已买", `把「${L.name}」里已买的 ${d.bought.length} 样移出清单？常买记录会保留。`,
          async () => { const r = await PW.api.post("m/shop/clear", { list_id: L.id }); PW.toast(`🧹 已清空 ${r.cleared} 样`); });
        if (act === "checkout") return openCheckout(L.id);
        if (act === "freq") {
          const r = await PW.api.post("m/shop/frequent", { list_id: L.id, name: a.dataset.name });
          PW.toast(`✅ 已加回 ${r.items[0].name}`);
          return PW.reload();
        }
      } catch (err) { PW.fail(err); }
    };
  }

  PW.register("shop", {
    title: "购物清单",
    sub: (d) => `${d.list.icon} ${d.list.name} · ${d.left} 样没买${d.estimate ? " · 预估 " + money(d.estimate) : ""}`,
    load: () => PW.api.get("m/shop/view"),
    render,
  });

  /* ---------- 首页卡片：当前清单未买条目，可直接勾选 ---------- */
  PW.homeCards.shop = {
    title: "购物清单", icon: "cart",
    actions: (md) => (md ? `<span class="badge accent">${esc(md.list.icon)} ${esc(md.list.name)} · ${md.left}</span>` : ""),
    render: (md) => (md.items.length ? `<div class="sp-home">${md.items.map((i) => `<button type="button" class="sp-hi" data-sp="${i.id}" title="勾选：买到了">
        <i class="sp-ck">${icon("check")}</i><span class="grow ellipsis">${esc(i.emoji)} ${esc(i.name)}</span>${qtyText(i) ? `<em>${esc(qtyText(i))}</em>` : ""}</button>`).join("")}</div>
      ${md.left > md.items.length ? `<div class="muted sp-home-more">还有 ${md.left - md.items.length} 样…</div>` : ""}`
      : `<div class="empty">「${esc(md.list.name)}」都买齐了 🎉${md.bought ? `<br>已买 ${md.bought} 样` : ""}</div>`),
    bind: (card, md) => {
      card.querySelectorAll(".sp-hi[data-sp]").forEach((b) => (b.onclick = () => {
        const it = md.items.find((x) => x.id === +b.dataset.sp);
        b.classList.add("on");
        b.disabled = true;
        toggle(it.id, true, it.name);
      }));
    },
  };
})();
