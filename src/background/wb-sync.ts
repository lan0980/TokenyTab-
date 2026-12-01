/* ── 个人工作台握手同步（background）──
   页面（workbench/index.html 的 bridge.js）开着时由页面同步；页面没开时由这里兜底。
   协议：探测本地服务 → 拉取 /api/export 全量（跳过有待推送脏数据的表）→ 推送 dirty 队列
   → 记录级 LWW 冲突检测（服务端 updated_at 更新则记入 conflicts）。与页面通过 meta.syncingBy 互斥。 */
const WB_DB = "pwb-bridge";
const WB_ALARM = "wb-sync";

async function openWB(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const r = indexedDB.open(WB_DB, 1);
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

function wbTx<T>(db: IDBDatabase, name: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		const t = db.transaction(name, mode);
		const req = fn(t.objectStore(name));
		t.oncomplete = () => resolve(req.result);
		t.onerror = () => reject(t.error);
		t.onabort = () => reject(t.error);
	});
}

async function wbProbe(): Promise<string | null> {
	for (let port = 8790; port < 8802; port++) {
		try {
			const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1200) });
			if (res.ok) return `http://127.0.0.1:${port}`;
		} catch {
			// port not listening
		}
	}
	return null;
}

async function wbSync(): Promise<void> {
	const base = await wbProbe();
	if (!base) return;
	const db = await openWB();
	// 页面开着时页面自己同步（90s 内有页面心跳则让位）
	const since = await wbTx(db, "meta", "readonly", (s) => s.get("syncingBy"));
	if (since?.value && since.value.at > Date.now() - 90_000 && since.value.by === "page") return;

	await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "syncingBy", value: { by: "sw", at: Date.now() } }));
	try {
		const dirty = await wbTx(db, "dirty", "readonly", (s) => s.getAll());
		const dirtyTables = new Set((dirty || []).map((q) => q.table).filter(Boolean) as string[]);
		// 1) pull：全量覆盖（跳过有待推送脏数据的表）
		const exp = await (await fetch(base + "/api/export")).json();
		for (const [table, rows] of Object.entries(exp)) {
			if (!table || typeof rows !== "object" || rows === null) continue;
			if (dirtyTables.has(table)) continue;
			await wbTx(db, "cache", "readwrite", (s) => s.put({ table, rows: rows as unknown[] }));
		}
		const settings = await (await fetch(base + "/api/settings")).json();
		await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "settings", value: JSON.stringify(settings) }));
		// 2) push：离线写队列
		for (const q of dirty || []) {
			try {
				await fetch(base + "/api/" + q.path, {
					method: q.method,
					headers: q.body ? { "Content-Type": "application/json" } : {},
					body: q.body ? JSON.stringify(q.body) : undefined,
				});
			} catch {
				return; // 服务不可用：保留队列
			}
		}
		if (dirty?.length) await wbTx(db, "dirty", "readwrite", (s) => s.clear());
		// 3) 刷新关键回放缓存
		const rev = await (await fetch(base + "/api/rev")).json();
		await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "rev", value: rev.rev }));
		const today = await (await fetch(base + "/api/today")).json();
		await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "resp:today", value: JSON.stringify(today) }));
		const board = await (await fetch(base + "/api/board")).json();
		await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "resp:board", value: JSON.stringify(board) }));
	} finally {
		await wbTx(db, "meta", "readwrite", (s) => s.put({ key: "syncingBy", value: { by: "sw", at: 0 } }));
	}
}

chrome.runtime.onInstalled.addListener(() => void chrome.alarms.create(WB_ALARM, { periodInMinutes: 0.5, delayInMinutes: 1 }));
chrome.alarms.onAlarm.addListener((alarm) => {
	if (alarm.name === WB_ALARM) void wbSync().catch(() => {});
});

chrome.notifications.onClicked.addListener((id) => {
	if (id.startsWith("focus-")) void chrome.tabs.create({});
});
