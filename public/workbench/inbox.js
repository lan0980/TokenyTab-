/* 收件箱（粘贴即整理）：粘贴聊天记录 / 会议纪要 → 规则拆出候选待办和日程 → 逐条确认入库；
   或者「交给 Tokeny 整理」：原文存进数据目录 inbox/*.md，复制一句提示词给 Tokeny。 */
(function () {
  "use strict";
  const { esc, icon } = PW;

  /* ---------- 中文时间表达解析 ---------- */
  const CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  const cnNum = (s) => {
    if (/^\d+$/.test(s)) return +s;
    if (s.length === 1) return CN[s];
    if (s[0] === "十") return 10 + (CN[s[1]] || 0);
    if (s[1] === "十") return CN[s[0]] * 10 + (CN[s[2]] || 0);
    return NaN;
  };
  const NUM = "(\\d{1,2}|[一二两三四五六七八九十]{1,3})";
  const WD = "一二三四五六日天";
  const ymd = PW.ymd;
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  function findDate(s, base) {
    const rules = [
      [/(大后天)/, () => addD(base, 3)],
      [/(后天)/, () => addD(base, 2)],
      [/(明天|明早|明晚|明日)/, () => addD(base, 1)],
      [/(今天|今晚|今早|今日|今儿)/, () => base],
      [/(下下|下|这|本)?(?:周|星期|礼拜)([一二三四五六日天])/, (m) => {
        const idx = Math.min(6, WD.indexOf(m[2]));
        const mon = addD(base, -((base.getDay() + 6) % 7));
        if (m[1]) return addD(mon, idx + ({ 下: 7, 下下: 14 }[m[1]] || 0));
        const d = addD(mon, idx);
        return d < new Date(ymd(base) + "T00:00:00") ? addD(d, 7) : d; // 单说「周五」指最近的那个周五
      }],
      [/周末/, () => addD(base, 5 - ((base.getDay() + 6) % 7))],
      [new RegExp(NUM + "月" + NUM + "[日号]?"), (m) => {
        const d = new Date(base.getFullYear(), cnNum(m[1]) - 1, cnNum(m[2]));
        return d < addD(base, -30) ? new Date(base.getFullYear() + 1, d.getMonth(), d.getDate()) : d;
      }],
      [/(\d{1,2})[/.](\d{1,2})(?![\d:])/, (m) => new Date(base.getFullYear(), +m[1] - 1, +m[2])],
      [new RegExp("(?:本月|这个月)?" + NUM + "号"), (m) => {
        const d = new Date(base.getFullYear(), base.getMonth(), cnNum(m[1]));
        return d < new Date(ymd(base) + "T00:00:00") ? new Date(base.getFullYear(), base.getMonth() + 1, cnNum(m[1])) : d;
      }],
      [/(月底|月末)/, () => new Date(base.getFullYear(), base.getMonth() + 1, 0)],
      [/(下周)/, () => addD(base, 7 - ((base.getDay() + 6) % 7))],
    ];
    for (const [re, fn] of rules) {
      const m = s.match(re);
      if (m) { const d = fn(m); if (d && !isNaN(d)) return { date: ymd(d), text: m[0], index: m.index }; }
    }
    return null;
  }

  function findTime(s) {
    const re = new RegExp("(上午|早上|早晨|早|中午|下午|傍晚|晚上|晚|今晚|明晚|明早)?\\s*" + NUM + "\\s*(?:[点时](半|" + NUM + "分?)?|[:：](\\d{2}))");
    const m = s.match(re);
    if (!m) return null;
    let h = cnNum(m[2]);
    const mi = m[3] === "半" ? 30 : m[4] ? cnNum(m[4]) : m[5] ? +m[5] : 0;
    const p = m[1] || "";
    if (/下午|傍晚|晚/.test(p) && h < 12) h += 12;
    if (/中午/.test(p) && h < 6) h += 12;
    if (!p && h >= 1 && h <= 6 && !/[:：]/.test(m[0])) h += 12; // 「3点开会」默认下午
    if (isNaN(h) || h > 23 || mi > 59) return null;
    const res = { time: `${PW.pad(h)}:${PW.pad(mi)}`, text: m[0], index: m.index };
    const rest = s.slice(m.index + m[0].length);
    const end = rest.match(new RegExp("^\\s*(?:到|至|-|~|～)\\s*" + NUM + "\\s*(?:[点时](半|" + NUM + "分?)?|[:：](\\d{2}))"));
    if (end) {
      let eh = cnNum(end[1]);
      if (eh < h && eh + 12 <= 23) eh += 12;
      res.end = `${PW.pad(eh)}:${PW.pad(end[2] === "半" ? 30 : end[3] ? cnNum(end[3]) : end[4] ? +end[4] : 0)}`;
      res.text += end[0];
    }
    return res;
  }

  const ACK = /^(收到|好的|好嘞|ok|OK|嗯+|哈+|没问题|谢谢|辛苦了?|👌|👍|\+1|明白|了解|行)[\s!！~～。.👌👍]*$/;
  const SPEAKER = /^(\S{1,12})\s+((\d{4}[/-])?\d{1,2}[/-]\d{1,2}\s+)?\d{1,2}:\d{2}(:\d{2})?$/;           // 王经理 10:12
  const SPEAKER2 = /^((\d{4}[/-])?\d{1,2}[/-]\d{1,2}\s+)?\d{1,2}:\d{2}(:\d{2})?\s+(\S{1,12})$/;          // 2026/11/16 19:02 妈妈
  const HEADER = /^(会议纪要|会议记录|纪要|待办事项|TODO|To ?do)/i;
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const MEETING = /(会|评审|例会|面试|沟通|电话|约|见面|聚餐|上课|课程|讲座|直播|汇报|拍摄|体检|复诊|看牙|对齐)/;
  const ACTION = /(要|需要|记得|提醒|请|麻烦|帮|发|写|改|整理|准备|提交|交|完成|出|做|寄|买|订|确认|联系|回复|上传|看看|跟进|报名|缴|付)/;

  function cleanTitle(s, kind) {
    let t = s
      .replace(/@\S+\s*/g, "")
      .replace(/^(另外|还有|然后|对了|那|那个|嗯|哦)[，,\s]*/, "")
      .replace(/^(您好|你好)[，,\s]*/, "")
      .replace(/(大家|各位)(辛苦了?|好)?[～~，,！!]*/g, "")
      .replace(/(记得)?提醒(我|一下)?/g, "")
      .replace(/(记得|麻烦|请|帮忙|帮我|一下|给我看看|给我|吧|哈|啊|呀|呢|您的|你的)/g, "")
      .replace(/^(之前|以前|前|截止|为止)/, "")
      .replace(/^(我们|我|要|需要|得|把|先)+/, "")
      .replace(/我(?=把)/, "")
      .replace(/(改到|改成|改为|定在|定于)$/, "")
      .replace(/^[，,。;；：:\s~～!！]+|[，,。;；：:\s~～!！]+$/g, "")
      .trim();
    if (kind === "event") t = t.replace(/^(开个|开一个|开|来个|约个|约)/, "");
    return t.replace(/(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])/g, "").replace(/\s{2,}/g, " ").trim().slice(0, 40);
  }

  /* 返回候选：{kind: task|event|note, title, date, time, end, due, location, confidence: high|low, source} */
  PW.parseInbox = (text, baseDate) => {
    const base = new Date((baseDate || PW.today()) + "T00:00:00");
    const out = [];
    let speaker = "";
    text.split(/\r?\n/).forEach((raw) => {
      let line = raw.trim();
      if (!line || /^【.*】$|^\[.*\]$|^-{3,}$|^#/.test(line)) return;
      if (HEADER.test(line)) { speaker = ""; return; }
      const sp = line.match(SPEAKER) || line.match(SPEAKER2);
      if (sp) { speaker = sp[1] && !/^\d/.test(sp[1]) ? sp[1] : sp[4]; return; }
      line = line.replace(/^\[?\d{1,2}:\d{2}\]?\s*/, "").replace(/^([^\s：:]{1,8})[：:]\s*/, (m0, name) => { speaker = name; return ""; })
        .replace(/^(\d{1,2}[.、)）]|[（(]\d{1,2}[)）]|[-•·*])\s*/, "");
      if (!line || ACK.test(line) || line.length < 4) return;
      line.split(/[。；;！!？?]/).map((x) => x.trim()).filter(Boolean).forEach((sentence) => {
        const parts = sentence.split(/[，,]/).map((x) => x.trim()).filter(Boolean);
        const date = findDate(sentence, base);
        const time = findTime(sentence);
        const deadline = /(之前|以前|截止|ddl|DDL|前(?![面天])|底前)/.test(sentence) && (date || time);
        let main = parts.find((p) => (date && p.includes(date.text)) || (time && p.includes(time.text))) || parts.find((p) => MEETING.test(p) || ACTION.test(p)) || sentence;
        const loc = ((sentence.match(/(?:地点|地址)(?:还是|是|在|改到|定在)?\s*([^，,。；;\s]{2,16})/) ||
          sentence.match(/在([^，,。；;\s]{2,12}(?:会议室|教室|办公室|咖啡馆|楼|厅|中心|[A-Z]))/) || [])[1] || "";
        // 去掉日期 / 时间表达，以及紧跟其后的「之前 / 前」
        const strip = (s) => [date && date.text, time && time.text].filter(Boolean)
          .reduce((acc, x) => acc.replace(new RegExp(reEsc(x) + "(之前|以前|前)?"), ""), s);
        let kind = null;
        if (time && !deadline && (MEETING.test(sentence) || date)) kind = "event";
        else if (date || deadline) kind = "task";
        else if (ACTION.test(sentence) && MEETING.test(sentence)) kind = "task";
        else if (ACTION.test(sentence)) kind = "task";
        if (!kind) return;
        let title = cleanTitle(strip(main), kind);
        if (loc) title = title.replace(new RegExp("[，,]?\\s*(地点|地址)?(还是|是|在)?" + reEsc(loc)), "").trim();
        if (title.length < 3) return;
        const item = { kind, title, location: loc || "", source: (speaker ? speaker + "：" : "") + sentence, confidence: date || time ? "high" : "low" };
        if (kind === "event") { item.date = date ? date.date : ymd(base); item.time = time.time; item.end = time.end || ""; }
        else { item.date = date ? date.date : ""; item.time = time && deadline ? time.time : ""; item.due = !!deadline; }
        out.push(item);
      });
    });
    return out;
  };

  /* ---------- 弹窗 ---------- */
  const rowHTML = (c, i) => `<div class="ibx-row ${c.confidence}" data-i="${i}">
      <input type="checkbox" ${c.confidence === "high" ? "checked" : ""} aria-label="入库">
      <select class="input" name="kind"><option value="task" ${c.kind === "task" ? "selected" : ""}>待办</option><option value="event" ${c.kind === "event" ? "selected" : ""}>日程</option><option value="note">笔记</option></select>
      <input class="input" name="title" value="${esc(c.title)}">
      <input class="input" name="date" type="date" value="${c.date || ""}">
      <input class="input" name="time" type="time" value="${c.time || ""}">
      <div class="ibx-src" title="${esc(c.source)}">${c.due ? "截止 · " : ""}${esc(c.source)}</div></div>`;

  PW.openInbox = async () => {
    const pending = (await PW.api.get("inbox")).items;
    const m = PW.modal({
      title: "收件箱 · 粘贴即整理", cls: "modal-wide",
      body: `<div class="ibx">
        <textarea class="input ibx-text" id="ibxText" placeholder="把群聊记录、会议纪要、邮件粘贴到这里……&#10;例如：明天下午3点开首页评审会；菜单页图标周五前出一版"></textarea>
        <div class="row" style="flex-wrap:wrap;margin:10px 0">
          <button type="button" class="btn btn-primary" id="ibxParse">${icon("sparkle")}拆出待办 / 日程</button>
          <button type="button" class="btn" id="ibxTokeny"><img src="tokeny.png" alt="" width="16" height="16" style="border-radius:4px">交给 Tokeny 整理</button>
          <span class="muted" style="font-size:12px">规则识别：明天 / 周五 / 下周一 / 11月20日 / 月底 / 下午3点 / 截止 / 前</span>
        </div>
        <div id="ibxResult"></div>
        <div class="ibx-pending" id="ibxPending">${pendingHTML(pending)}</div>
      </div>`,
    });
    const f = m.form;
    let cands = [];
    const ta = f.querySelector("#ibxText");
    f.querySelector("#ibxParse").onclick = () => {
      cands = PW.parseInbox(ta.value, PW.today());
      f.querySelector("#ibxResult").innerHTML = cands.length
        ? `<div class="ibx-head"><b>识别出 ${cands.length} 条</b><span class="muted">（灰色是没有明确时间的，默认不勾选）逐条确认后入库</span><span class="grow"></span>
            <button type="button" class="btn btn-primary btn-sm" id="ibxSave">${icon("check")}确认入库</button></div>
           <div class="ibx-list">${cands.map(rowHTML).join("")}</div>`
        : `<div class="empty">没认出带时间的待办或日程，可以「交给 Tokeny 整理」</div>`;
      const save = f.querySelector("#ibxSave");
      if (save) save.onclick = async () => {
        let n = 0;
        try {
          for (const row of f.querySelectorAll(".ibx-row")) {
            if (!row.querySelector("input[type=checkbox]").checked) continue;
            const c = cands[+row.dataset.i];
            const kind = row.querySelector("[name=kind]").value;
            const title = row.querySelector("[name=title]").value.trim();
            const date = row.querySelector("[name=date]").value;
            const time = row.querySelector("[name=time]").value;
            if (!title) continue;
            if (kind === "event") await PW.api.post("events", { title, date: date || PW.today(), start_time: time || null, end_time: c.end || null, location: c.location || null, kind: "工作" });
            else if (kind === "note") await PW.api.post("notes", { content: title + "\n—— " + c.source });
            else await PW.api.post("tasks", { title, [c.due ? "due_date" : "plan_date"]: date || null, note: c.source + (time ? `（${time}）` : "") });
            n++;
          }
          m.close();
          PW.toast(`已入库 ${n} 条`);
          PW.reload();
        } catch (err) { PW.fail(err); }
      };
    };
    f.querySelector("#ibxTokeny").onclick = async () => {
      const content = ta.value.trim();
      if (!content) return PW.toast("先粘贴要整理的内容", true);
      try {
        const r = await PW.api.post("inbox", { content, source: "网页粘贴" });
        await copyText(r.prompt);
        ta.value = "";
        f.querySelector("#ibxResult").innerHTML = `<div class="ibx-tip"><b>已存进收件箱 #${r.id}，提示词已复制</b>：打开 Tokeny 粘贴发送即可。<pre>${esc(r.prompt)}</pre></div>`;
        f.querySelector("#ibxPending").innerHTML = pendingHTML((await PW.api.get("inbox")).items);
        PW.setInboxBadge((await PW.api.get("rev")).inbox);
      } catch (err) { PW.fail(err); }
    };
    f.querySelector("#ibxPending").onclick = async (e) => {
      const b = e.target.closest("[data-ibx]");
      if (!b) return;
      const id = +b.dataset.id;
      const item = pending.find((x) => x.id === id) || (await PW.api.get("inbox")).items.find((x) => x.id === id);
      if (b.dataset.ibx === "load") { ta.value = item.content; f.querySelector("#ibxParse").click(); }
      if (b.dataset.ibx === "copy") { await copyText(promptOf(item)); PW.toast("提示词已复制，粘贴到 Tokeny"); }
      if (b.dataset.ibx === "done") {
        await PW.api.post("inbox/clear", { ids: [id] });
        const items = (await PW.api.get("inbox")).items;
        f.querySelector("#ibxPending").innerHTML = pendingHTML(items);
        PW.setInboxBadge(items.length);
      }
    };
  };

  const promptOf = (i) => `用个人工作台技能整理收件箱 #${i.id}（原文在 ${i.file}）：把里面的日程和待办记进工作台，拿不准的先问我，整理完把这条收件箱标记为已整理。`;
  const pendingHTML = (items) => (items.length ? `<div class="muted" style="font-size:12px;margin:14px 0 6px">待整理（${items.length}）· 文件在数据目录 inbox/ 下，Tokeny 能直接读</div>
    ${items.map((i) => `<div class="ibx-p"><span class="badge">#${i.id}</span><span class="grow ellipsis">${esc(i.preview)} <span class="muted">· ${i.lines} 行 · ${esc(i.source || "")}</span></span>
      <button type="button" class="btn btn-sm" data-ibx="load" data-id="${i.id}">规则拆分</button>
      <button type="button" class="btn btn-sm" data-ibx="copy" data-id="${i.id}">复制提示词</button>
      <button type="button" class="icon-btn sm" data-ibx="done" data-id="${i.id}" title="标记已整理">${icon("check")}</button></div>`).join("")}` : "");

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const t = document.createElement("textarea");
      t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
  }
})();
