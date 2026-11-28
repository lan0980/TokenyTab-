import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createBridgeServer } from "../src/server.mjs";
import { sanitizeMailHtml } from "../src/mail.mjs";

async function withServer(run) {
	const dir = await mkdtemp(join(tmpdir(), "tokenytab-"));
	const bridge = createBridgeServer({ port: 0, dbPath: join(dir, "bridge.sqlite"), pairingCode: "123456" });
	await new Promise((resolve, reject) => {
		bridge.server.once("error", reject);
		bridge.server.listen(0, "127.0.0.1", resolve);
	});
	const address = bridge.server.address();
	try {
		await run(`http://127.0.0.1:${address.port}`);
	} finally {
		await new Promise((resolve) => bridge.server.close(resolve));
		bridge.store.close();
		await rm(dir, { recursive: true, force: true });
	}
}

test("Bridge only exposes loopback and supports pairing/status/items", async () => {
	await withServer(async (base) => {
		const status = await fetch(`${base}/v1/status`).then((r) => r.json());
		assert.equal(status.protocol, "tokenytab-bridge-v1");
		assert.equal(status.paired, false);

		const pair = await fetch(`${base}/v1/pair`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ code: "123456", name: "Test Edge" }),
		}).then((r) => r.json());
		assert.ok(pair.token);

		const unauthorized = await fetch(`${base}/v1/items`);
		assert.equal(unauthorized.status, 401);

		const saved = await fetch(`${base}/v1/items`, {
			method: "POST",
			headers: { authorization: `Bearer ${pair.token}`, "content-type": "application/json" },
			body: JSON.stringify({ type: "note", title: "Test", content: "Hello", source: "extension" }),
		}).then((r) => r.json());
		assert.equal(saved.item.title, "Test");
		assert.equal(saved.item.version, 1);

		const items = await fetch(`${base}/v1/items?type=note`, { headers: { authorization: `Bearer ${pair.token}` } }).then((r) => r.json());
		assert.equal(items.items.length, 1);

		const updated = await fetch(`${base}/v1/items/${saved.item.id}`, {
			method: "PUT",
			headers: { authorization: `Bearer ${pair.token}`, "content-type": "application/json" },
			body: JSON.stringify({ title: "Updated", content: "World", source: "tokeny" }),
		}).then((r) => r.json());
		assert.equal(updated.item.title, "Updated");
		assert.equal(updated.item.version, 2);

		const deleted = await fetch(`${base}/v1/items/${saved.item.id}`, {
			method: "DELETE",
			headers: { authorization: `Bearer ${pair.token}` },
		}).then((r) => r.json());
		assert.ok(deleted.item.deletedAt);

		const conflict = await fetch(`${base}/v1/items/${saved.item.id}`, {
			method: "PUT",
			headers: { authorization: `Bearer ${pair.token}`, "content-type": "application/json" },
			body: JSON.stringify({ title: "Stale", content: "Stale", source: "tokeny", version: 1 }),
		});

		test("Mail HTML is sanitized and scripts/tracking pixels are removed", () => {
			const sanitized = sanitizeMailHtml('<div onclick="alert(1)">正文<script>alert(2)</script><img src="https://tracker.test/pixel" alt="跟踪图片"></div>');
			assert.equal(sanitized.includes("onclick"), false);
			assert.equal(sanitized.includes("<script"), false);
			assert.equal(sanitized.includes("https://tracker.test"), false);
			assert.match(sanitized, /跟踪图片/);
		});
		assert.equal(conflict.status, 409);
	});
});
