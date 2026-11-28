import { createServer as createHttpServer } from "node:http";
import { randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import { BridgeStore } from "./store.mjs";

export function createBridgeServer({ port = Number(process.env.TOKENYTAB_BRIDGE_PORT || 43117), dbPath, pairingCode } = {}) {
	const store = new BridgeStore(dbPath);
	const code = pairingCode || String(randomInt(100000, 1000000));
	let codeExpiresAt = Date.now() + 10 * 60_000;

	const json = (res, status, body) => {
		res.writeHead(status, {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			"access-control-allow-origin": "*",
			"access-control-allow-headers": "authorization,content-type",
			"access-control-allow-methods": "GET,POST,OPTIONS",
		});
		res.end(JSON.stringify(body));
	};

	const readJson = async (req) => {
		let body = "";
		for await (const chunk of req) {
			body += chunk;
			if (body.length > 1_000_000) throw new Error("Request body too large");
		}
		return body ? JSON.parse(body) : {};
	};

	const bearer = (req) => {
		const value = req.headers.authorization;
		return typeof value === "string" && value.startsWith("Bearer ") ? value.slice(7) : null;
	};

	const authorized = (req) => {
		const token = bearer(req);
		return token ? store.findClientByToken(token) : null;
	};

	const server = createHttpServer(async (req, res) => {
		try {
			if (req.method === "OPTIONS") return json(res, 204, {});
			const url = new URL(req.url || "/", "http://127.0.0.1");
			if (req.method === "GET" && url.pathname === "/v1/status") {
				return json(res, 200, {
					ok: true,
					paired: !!authorized(req),
					protocol: "tokenytab-bridge-v1",
					itemCount: store.listItems({ limit: 200 }).length,
				});
			}
			if (req.method === "POST" && url.pathname === "/v1/pair") {
				const body = await readJson(req);
				if (Date.now() > codeExpiresAt) return json(res, 410, { error: "PAIRING_CODE_EXPIRED" });
				if (String(body.code || "") !== code) return json(res, 401, { error: "INVALID_PAIRING_CODE" });
				const client = store.createClient(typeof body.name === "string" ? body.name : "TokenyTab Edge");
				codeExpiresAt = Date.now();
				return json(res, 200, { ok: true, token: client.token, clientId: client.id });
			}
			if (req.method === "GET" && url.pathname === "/v1/items") {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const limit = url.searchParams.get("limit");
				const offset = url.searchParams.get("offset");
				const type = url.searchParams.get("type") || undefined;
				return json(res, 200, { ok: true, items: store.listItems({ limit, offset, type }) });
			}
			if (req.method === "POST" && url.pathname === "/v1/items") {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const body = await readJson(req);
				if (!["page", "selection", "note", "task", "mail"].includes(body.type)) {
					return json(res, 400, { error: "INVALID_ITEM_TYPE" });
				}
				if (typeof body.title !== "string" || typeof body.content !== "string") {
					return json(res, 400, { error: "INVALID_ITEM" });
				}
				return json(res, 200, { ok: true, item: store.saveItem(body) });
			}
			if (req.method === "GET" && url.pathname.startsWith("/v1/items/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/items/".length));
				const item = store.getItem(id);
				return item ? json(res, 200, { ok: true, item }) : json(res, 404, { error: "ITEM_NOT_FOUND" });
			}
			if ((req.method === "PUT" || req.method === "PATCH") && url.pathname.startsWith("/v1/items/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/items/".length));
				const body = await readJson(req);
				const existing = store.getItem(id);
				if (!existing) return json(res, 404, { error: "ITEM_NOT_FOUND" });
				if (Number(body.version || 0) && Number(body.version) < existing.version) return json(res, 409, { error: "STALE_VERSION", item: existing });
				return json(res, 200, { ok: true, item: store.saveItem({ ...existing, ...body, id }) });
			}
			if (req.method === "DELETE" && url.pathname.startsWith("/v1/items/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/items/".length));
				const item = store.deleteItem(id);
				return item ? json(res, 200, { ok: true, item }) : json(res, 404, { error: "ITEM_NOT_FOUND" });
			}
			return json(res, 404, { error: "NOT_FOUND" });
		} catch (error) {
			const invalidJson = error instanceof SyntaxError;
			return json(res, invalidJson ? 400 : 500, { error: invalidJson ? "INVALID_JSON" : "INTERNAL_ERROR" });
		}
	});

	return { server, store, port, pairingCode: code };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const bridge = createBridgeServer();
	bridge.server.listen(bridge.port, "127.0.0.1", () => {
		console.log(`TokenyTab Bridge listening on http://127.0.0.1:${bridge.port}`);
		console.log(`Pairing code (10 minutes): ${bridge.pairingCode}`);
	});
}
