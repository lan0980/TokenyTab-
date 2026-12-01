/* 个人工作台 · 扩展桥（bridge.js）
   双模数据层：本地服务在线 → 代理 /api/* 并镜像缓存；离线 → 沙盒（IndexedDB 回放 + 本地写队列）。
   服务启动后握手同步：拉取 export 全量 → 推送离线写队列 → 记录级 LWW 冲突处理。
   加载顺序：app.js 之后、PW.start() 之前（覆盖 PW.api）。 */
(function () {
  "use strict";
  const FIRST_PORT = 8790;
  const PORT_RANGE = 12; // server.py 端口被占会自动顺延到 8801

  let base = null; // 本地服务基址；null = 离线沙盒
  let db = null;
  let localRev = 0;
  let syncing = false;

  /* ── IndexedDB（pwb-bridge：cache 表镜像 / dirty 写队列 / meta 杂项）── */
  function openDB() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open("pwb-bridge", 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("cache")) d.createObjectStore("cache", { keyPath: "table" });
        if (!d.objectStoreNames.contains("dirty")) d.createObjectStore("dirty", { keyPath: "qid", autoIncrement: true });
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  function tx(name, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(name, mode);
      const st = t.objectStore(name);
      let out;
      try { out = fn(st); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const readTable = (table) => tx("cache", "readonly", (s) => s.get(table)).then((v) => (v ? v.rows : []));
  const writeTable = (table, rows) => tx("cache", "readwrite", (s) => s.put({ table, rows }));
  const readMeta = (key) => tx("meta", "readonly", (s) => s.get(key)).then((v) => (v ? v.value : null));
  const writeMeta = (key, value) => tx("meta", "readwrite", (s) => s.put({ key, value }));

  const nowStr = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  };

  /* ── 探测本地服务 ── */
  async function probe() {
    for (let port = FIRST_PORT; port < FIRST_PORT + PORT_RANGE; port++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1200) });
        if (res.ok) return `http://127.0.0.1:${port}`;
      } catch (e) { /* 端口未监听，试下一个 */ }
    }
    return null;
  }

  /* ── 在线代理 ── */
  async function proxy(path, method, body) {
    const res = await fetch(base + "/api/" + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || "操作没有成功，请稍后再试");
    return data;
  }

  /* ── 响应回放缓存（离线 GET 用）── */
  const cacheResponse = (path, json) => writeMeta("resp:" + path, JSON.stringify(json));
  const replay = (path) => readMeta("resp:" + path).then((v) => (v ? JSON.parse(v) : null));

  /* ── 离线写：进 dirty 队列 + 镜像本地表（界面立即可用）── */
  const TABLE_OF = { tasks: "tasks", notes: "notes", events: "events", goals: "goals", habits: "habits", projects: "projects", countdowns: "countdowns", settings: "settings" };
  async function enqueue(op, path, body) {
    await tx("dirty", "readwrite", (s) => s.add({ op, path, method: op === "del" ? "DELETE" : op.toUpperCase(), body: body || null, ts: Date.now(), table: TABLE_OF[path] || null }));
  }
  async function bumpRev() { localRev += 1; await writeMeta("rev", localRev); }

  async function mirrorWrite(path, body) {
    const table = TABLE_OF[path];
    if (!table) return; // 复杂接口（focus/templates/inbox/report）只进队列
    const rows = await readTable(table);
    const stamp = nowStr();
    if (table === "settings") { await writeMeta("settings", JSON.stringify(body)); return; }
    if (path === "tasks" || path === "notes" || path === "events" || path === "goals" || path === "projects" || path === "countdowns") {
      const fields = { title: "标题", content: "内容", start_time: "时间" };
      const label = fields[Object.keys(body || {})[0]] || "记录";
      const row = { id: -(Date.now()), created_at: stamp, updated_at: stamp };
      Object.assign(row, body);
      if (!row.title && !row.content) row.title = label;
      rows.push(row);
      await writeTable(table, rows);
      // today 响应缓存同步注入，让「今日焦点」立即看到新记录
      const t = await replay("today");
      if (t) {
        const key = { tasks: "tasks", notes: "notes", events: "events" }[table];
        if (key && Array.isArray(t[key])) { t[key].push(row); await cacheResponse("today", t); }
      }
    } else if (path === "habits") {
      rows.push({ id: -(Date.now()), name: body.name || "新习惯", created_at: stamp, updated_at: stamp });
      await writeTable(table, rows);
    }
    await bumpRev();
  }

  /* ── 握手同步：拉取 → 推送 → 冲突处理 ── */
  async function sync() {
    if (!base || syncing) return;
    syncing = true;
    try {
      const rev = await proxy("rev");
      const exp = await (await fetch(base + "/api/export")).json();
      const dirty = await new Promise((res) => {
        const t = db.transaction("dirty", "readonly").objectStore("dirty").getAll();
        t.onsuccess = () => res(t.result || []);
      });
      // 1) 拉取：全量覆盖缓存（dirty 里未推送的记录按表跳过，避免冲掉待同步数据）
      const dirtyTables = new Set(dirty.map((q) => q.table).filter(Boolean));
      for (const [table, rows] of Object.entries(exp)) {
        if (!table || typeof rows !== "object" || rows === null) continue;
        if (dirtyTables.has(table)) continue; // 该表有待推送的本地改动，推送后再拉
        await writeTable(table, rows);
      }
      const s = await proxy("settings");
      await writeMeta("settings", JSON.stringify(s));
      // 2) 推送离线写队列
      const conflicts = [];
      for (const q of dirty) {
        try {
          const ret = await proxy(q.path, q.method, q.body);
          // 冲突检测：服务端记录 updated_at 比本地改动更新 → 记录被覆盖
          if (q.table && ret && ret.updated_at) {
            const local = (await readTable(q.table)).find((r) => String(r.id) === String(q.body && q.body.id));
            if (local && local.updated_at && ret.updated_at > local.updated_at) {
              conflicts.push({ table: q.table, local: local, remote: ret, ts: Date.now() });
            }
          }
        } catch (e) { break; } // 服务端仍不可用，保留队列
      }
      if (dirty.length) await tx("dirty", "readwrite", (s) => s.clear());
      // 3) 冲突清单进 meta（设置页可查看）
      if (conflicts.length) {
        const prev = (await readMeta("conflicts")) || [];
        await writeMeta("conflicts", JSON.stringify([...prev.slice(-19), ...conflicts.map((c) => ({ ...c, ts: c.ts || Date.now() }))]));
      }
      // 4) 刷新响应回放缓存（让界面看到最新数据）
      await proxy("rev").then((r) => writeMeta("rev", r.rev));
      localRev = +(await readMeta("rev")) || 0;
      const today = await proxy("today");
      await cacheResponse("today", today);
      const board = await proxy("board");
      await cacheResponse("board", board);
    } catch (e) { /* 服务中途掉线：下次轮询重试 */ }
    finally { syncing = false; }
  }

  /* ── 覆盖 PW.api：在线代理 / 离线沙盒 ── */
  window.PW = window.PW || {};
  PW.api = {
    get: async (p) => {
      if (base) { const d = await proxy(p); void cacheResponse(p, d); return d; }
      const rp = await replay(p);
      if (rp) return rp;
      if (p === "rev") return { rev: localRev, focus: null, inbox: 0, settings: JSON.parse((await readMeta("settings")) || "{}") };
      if (p === "modules") return { items: [] };
      return {};
    },
    post: async (p, b) => {
      if (base) { const d = await proxy(p, "POST", b); void cacheResponse(p, d); return d; }
      await enqueue("post", p, b);
      await mirrorWrite(p, b);
      return {};
    },
    patch: async (p, b) => {
      if (base) { const d = await proxy(p, "PATCH", b); void cacheResponse(p, d); return d; }
      await enqueue("patch", p, b);
      await mirrorWrite(p, b);
      return {};
    },
    del: async (p) => {
      if (base) { const d = await proxy(p, "DELETE"); void cacheResponse(p, d); return d; }
      await enqueue("del", p);
      return {};
    },
  };

  /* ── 启动：探测 → 首次握手 → 30s 轮询 ── */
  (async function init() {
    db = await openDB();
    localRev = +(await readMeta("rev")) || 0;
    base = await probe();
    if (base) await sync();
    setInterval(async () => {
      const b = await probe();
      if (b && b !== base) { base = b; await sync(); }
      else if (!b && base) base = null;
      else if (base && !syncing) await sync();
    }, 30000);
    window.addEventListener("focus", async () => {
      const b = await probe();
      if (b && b !== base) { base = b; await sync(); }
      else if (base && !syncing) await sync();
    });
    // 同步状态条：让页面知道当前是「在线联动」还是「离线沙盒」
    const upd = () => {
      const el = document.getElementById("syncState");
      if (!el) return;
      el.textContent = base ? "扩展本地 · 与工作台服务同步中" : "离线沙盒 · 改动将在服务启动后同步";
    };
    window.addEventListener("pwb-mode", upd);
    setTimeout(upd, 0);
  })();
})();
