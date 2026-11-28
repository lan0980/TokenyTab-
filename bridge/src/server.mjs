import { createServer as createHttpServer } from "node:http";
import { randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import { BridgeStore } from "./store.mjs";
import { credentialTarget, markMailSeen, saveMailCredential, syncMailbox } from "./mail.mjs";
import { deleteCredential } from "./credentials.mjs";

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
			if (req.method === "GET" && url.pathname === "/v1/mail/accounts") {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				return json(res, 200, { ok: true, accounts: store.listMailAccounts() });
			}
			if (req.method === "POST" && url.pathname === "/v1/mail/accounts") {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const body = await readJson(req);
				if (!body.name || !body.host || !body.username || typeof body.password !== "string" || !body.password) return json(res, 400, { error: "INVALID_MAIL_ACCOUNT" });
				const port = Number(body.port || 993);
				if (!Number.isInteger(port) || port < 1 || port > 65535) return json(res, 400, { error: "INVALID_IMAP_PORT" });
				const account = store.saveMailAccount({
					id: body.id,
					name: body.name,
					host: body.host,
					port,
					secure: body.secure !== false,
					username: body.username,
					folder: body.folder || "INBOX",
				});
				await saveMailCredential(account.id, body.username, body.password);
				return json(res, 200, { ok: true, account });
			}
			if (req.method === "DELETE" && url.pathname.startsWith("/v1/mail/accounts/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/mail/accounts/".length));
				if (!store.getMailAccount(id)) return json(res, 404, { error: "MAIL_ACCOUNT_NOT_FOUND" });
				store.deleteMailAccount(id);
				await deleteCredential(credentialTarget(id));
				return json(res, 200, { ok: true });
			}
			if (req.method === "POST" && url.pathname.startsWith("/v1/mail/accounts/") && url.pathname.endsWith("/sync")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.split("/")[4]);
				const account = store.getMailAccount(id);
				if (!account) return json(res, 404, { error: "MAIL_ACCOUNT_NOT_FOUND" });
				const mails = await syncMailbox(account);
				store.upsertMails(mails);
				return json(res, 200, { ok: true, synced: mails.length, unread: mails.filter((mail) => mail.unread).length });
			}
			if (req.method === "GET" && url.pathname === "/v1/mail") {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const limit = url.searchParams.get("limit");
				const offset = url.searchParams.get("offset");
				const accountId = url.searchParams.get("accountId") || undefined;
				const unread = url.searchParams.get("unread");
				return json(res, 200, { ok: true, mails: store.listMails({ limit, offset, accountId, unread: unread === "true" ? true : undefined }) });
			}
			if (req.method === "GET" && url.pathname.startsWith("/v1/mail/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/mail/".length));
				const mail = store.getMail(id);
				return mail ? json(res, 200, { ok: true, mail }) : json(res, 404, { error: "MAIL_NOT_FOUND" });
			}
			if (req.method === "PATCH" && url.pathname.startsWith("/v1/mail/")) {
				if (!authorized(req)) return json(res, 401, { error: "UNAUTHORIZED" });
				const id = decodeURIComponent(url.pathname.slice("/v1/mail/".length));
				const body = await readJson(req);
				const mail = store.getMail(id);
				if (!mail) return json(res, 404, { error: "MAIL_NOT_FOUND" });
				if (typeof body.unread !== "boolean") return json(res, 400, { error: "INVALID_MAIL_STATE" });
				const account = store.getMailAccount(mail.accountId);
				if (!account) return json(res, 404, { error: "MAIL_ACCOUNT_NOT_FOUND" });
				await markMailSeen(account, mail.uid, !body.unread);
				return json(res, 200, { ok: true, mail: store.setMailUnread(id, body.unread) });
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
