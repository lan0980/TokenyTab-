/* 副屏待机模式 #/standby：超大时钟 + 现在该做什么 + 倒计时 + 番茄钟 + 下一件事；
   鼠标 3 秒不动隐藏光标和按钮；可进入浏览器全屏；配色跟随主题。 */
(function () {
  "use strict";
  const { $, esc, icon } = PW;
  const P = PW.Pomo;
  let D = null;
  let lastMinute = "";
  let idleTimer = 0;

  function nowHTML(now) {
    const nn = PW.nowNext(D.events, D.tasks, P.session, now, +D.settings.focus_minutes || 25, +D.settings.break_minutes || 5);
    const later = D.events.filter((e) => e.start_time && e.start_time > PW.hm(now)).slice(1, 3);
    const s = P.session;
    const t = s && s.task_id ? D.tasks.find((x) => x.id === s.task_id) : null;
    const head = s
      ? `<div class="label"><i class="pulse"></i>${s.paused ? "专注已暂停" : "正在专注"}</div>
        <div class="sb-now-title">${esc(s.title)}</div>
        <div class="sb-now-detail">${s.task_id ? `这件事已用 🍅 ${s.task_pomos != null ? s.task_pomos : t ? t.pomos || 0 : 0}${s.task_estimate ? " / 预计 " + s.task_estimate : ""} · ` : ""}计划 ${s.planned} 分钟</div>`
      : !s && P.brk
        ? `<div class="label"><i class="pulse"></i>休息一下</div><div class="sb-now-title">${P.brk.title ? `刚专注完「${esc(P.brk.title)}」` : "刚完成一个番茄"}</div>
          <div class="sb-now-detail">站起来走走、喝口水，到点会提醒你</div>`
        : `<div class="label"><i class="pulse"></i>现在该做什么</div>
      <div class="sb-now-title">${esc(nn.do.title)}</div>
      <div class="sb-now-detail">${esc(nn.do.tip || nn.do.detail)}</div>`;
    return `${head}
      <div class="sb-next">${nn.next
        ? `<div><span>NEXT · 下一件</span><b>${nn.next.start_time} ${esc(nn.next.title)}</b>${nn.next.location ? `<em>${esc(nn.next.location)}</em>` : ""}</div>
           <div class="sb-cd num" id="sbCd" data-at="${nn.next.start_time}"></div>`
        : `<div><span>NEXT · 下一件</span><b>今天没有更多日程了</b></div>`}</div>
      ${later.length ? `<div class="sb-later">${later.map((e) => `<span>${e.start_time} ${esc(e.title)}</span>`).join("")}</div>` : ""}`;
  }

  function render(el, data) {
    D = data;
    PW.applyServerTheme(data.settings.theme);
    P.sync(data.focus);
    const now = PW.now();
    const nn0 = PW.nowNext(D.events, D.tasks, P.session, now, +D.settings.focus_minutes || 25, +D.settings.break_minutes || 5).do;
    const inBreak = !P.session && P.brk;
    lastMinute = PW.hm(now);
    const [, mo, da] = data.date.split("-").map(Number);
    el.innerHTML = `<div class="standby" id="standby">
      <div class="sb-top"><span id="sbGreet">${PW.greeting(now.getHours())}${data.user_name ? "，" + esc(data.user_name) : ""}</span>
        <span>${mo} 月 ${da} 日 ${data.weekday} · 待办 ${data.tasks_done}/${data.tasks_total} · 专注 ${data.focus_minutes} 分钟</span></div>
      <div class="sb-clock num" id="sbClock"></div>
      <div class="sb-row">
        <section class="card sb-now" id="sbNow">${nowHTML(now)}</section>
        <section class="card sb-pomo pomo-card ${P.session ? "running" : ""} ${inBreak ? "pomo-break" : ""}">
          ${PW.ring({ size: 230, value: inBreak ? P.breakRemain() / P.brk.total : P.remain / P.total, key: "sbpomo", linear: true, cls: "pomo-ring",
            inner: `<div class="sb-pomo-time num" data-pomo-time>${PW.mmss(inBreak ? P.breakRemain() : P.remain)}</div><div class="pomo-state">${P.session ? (P.session.paused ? "PAUSED" : "FOCUS") : inBreak ? "BREAK" : "READY"}</div>` })}
          <div class="pomo-btns sb-ctl">${P.buttons(nn0.type === "task" ? nn0.id : null)}</div>
        </section>
      </div>
      <div class="sb-controls sb-ctl">
        <button class="btn" data-sb="full">${icon("expand")}全屏</button>
        <button class="btn" data-sb="theme">${icon("palette")}换主题</button>
        <button class="btn" data-sb="exit">${icon("x")}退出待机</button>
      </div>
      <a class="sb-by" href="${PW.link("standby")}" target="_blank" rel="noopener"><img src="tokeny.png" alt="" width="16" height="16">by Tokeny</a>
    </div>`;
    tick(now, true);
    el.onclick = async (e) => {
      const b = e.target.closest("[data-sb]");
      if (!b) return;
      if (b.dataset.sb === "exit") { if (document.fullscreenElement) document.exitFullscreen(); return PW.go("#/today"); }
      if (b.dataset.sb === "theme") return $("#themeNext").click();
      if (b.dataset.sb === "full") {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen().catch(() => PW.toast("浏览器不允许全屏，按 F11 试试", true));
      }
    };
    wake();
  }

  /* 鼠标 3 秒不动：隐藏光标与按钮 */
  function wake() {
    const s = $("#standby");
    if (!s) return;
    s.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { const x = $("#standby"); if (x) x.classList.add("idle"); }, 3000);
  }

  function tick(now, force) {
    if (!D || !$("#sbClock")) return;
    $("#sbClock").innerHTML = `${PW.pad(now.getHours())}<span class="colon">:</span>${PW.pad(now.getMinutes())}<small>${PW.pad(now.getSeconds())}</small>`;
    const hm = PW.hm(now);
    if (hm !== lastMinute && !force) {
      lastMinute = hm;
      $("#sbNow").innerHTML = nowHTML(now);
      $("#sbGreet").textContent = PW.greeting(now.getHours()) + (D.user_name ? "，" + D.user_name : "");
    }
    const cd = $("#sbCd");
    if (cd) {
      const [h, m] = cd.dataset.at.split(":").map(Number);
      const target = new Date(now);
      target.setHours(h, m, 0, 0);
      const s = Math.max(0, Math.round((target - now) / 1000));
      cd.textContent = `${PW.pad(Math.floor(s / 3600))}:${PW.pad(Math.floor((s % 3600) / 60))}:${PW.pad(s % 60)}`;
    }
  }

  ["mousemove", "pointerdown", "keydown", "touchstart"].forEach((ev) => document.addEventListener(ev, () => { if (PW.current === "standby") wake(); }, { passive: true }));

  PW.register("standby", {
    title: "待机模式",
    load: () => {
      const q = new URLSearchParams(location.search).get("clock");
      return PW.api.get("today?date=" + PW.today() + (q ? "&at=" + encodeURIComponent(PW.hm(PW.now())) : ""));
    },
    render,
    tick: (now) => tick(now, false),
    leave: () => { clearTimeout(idleTimer); document.title = "个人工作台"; },
  });
})();
