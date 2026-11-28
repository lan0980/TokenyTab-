import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export class BridgeStore {
	constructor(dbPath = resolve(process.env.TOKENYTAB_BRIDGE_DB || ".tokenytab", "bridge.sqlite")) {
		mkdirSync(dirname(dbPath), { recursive: true });
		this.db = new DatabaseSync(dbPath);
		this.db.exec(`
			PRAGMA journal_mode = WAL;
			PRAGMA foreign_keys = ON;
			CREATE TABLE IF NOT EXISTS clients (
				id TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				token TEXT NOT NULL UNIQUE,
				created_at TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS items (
				id TEXT PRIMARY KEY,
				type TEXT NOT NULL,
				title TEXT NOT NULL,
				content TEXT NOT NULL,
				source TEXT NOT NULL,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				version INTEGER NOT NULL DEFAULT 1,
				deleted_at TEXT
			);
			CREATE TABLE IF NOT EXISTS mail_accounts (
				id TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				host TEXT NOT NULL,
				port INTEGER NOT NULL,
				secure INTEGER NOT NULL,
				username TEXT NOT NULL,
				folder TEXT NOT NULL,
				created_at TEXT NOT NULL,
				updated_at TEXT NOT NULL
			);
			CREATE TABLE IF NOT EXISTS mails (
				id TEXT PRIMARY KEY,
				account_id TEXT NOT NULL,
				folder TEXT NOT NULL,
				uid TEXT NOT NULL,
				message_id TEXT,
				sender TEXT NOT NULL,
				recipients TEXT NOT NULL,
				subject TEXT NOT NULL,
				summary TEXT NOT NULL,
				html TEXT NOT NULL,
				text TEXT NOT NULL,
				received_at TEXT NOT NULL,
				unread INTEGER NOT NULL,
				attachments TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				UNIQUE(account_id,folder,uid)
			);
		`);
	}

	createClient(name) {
		const id = randomBytes(16).toString("hex");
		const token = randomBytes(32).toString("base64url");
		const createdAt = new Date().toISOString();
		this.db.prepare("INSERT INTO clients(id,name,token,created_at) VALUES (?,?,?,?)").run(id, name.slice(0, 80), token, createdAt);
		return { id, name, token, createdAt };
	}

	findClientByToken(token) {
		return this.db.prepare("SELECT id,name,token,created_at AS createdAt FROM clients WHERE token=?").get(token) ?? null;
	}

	listItems({ limit = 50, offset = 0, type } = {}) {
		const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
		const safeOffset = Math.max(Number(offset) || 0, 0);
		if (type) {
			return this.db.prepare("SELECT id,type,title,content,source,created_at AS createdAt,updated_at AS updatedAt,version,deleted_at AS deletedAt FROM items WHERE deleted_at IS NULL AND type=? ORDER BY updated_at DESC LIMIT ? OFFSET ?").all(type, safeLimit, safeOffset);
		}
		return this.db.prepare("SELECT id,type,title,content,source,created_at AS createdAt,updated_at AS updatedAt,version,deleted_at AS deletedAt FROM items WHERE deleted_at IS NULL ORDER BY updated_at DESC LIMIT ? OFFSET ?").all(safeLimit, safeOffset);
	}

	saveItem(item) {
		const now = new Date().toISOString();
		const id = typeof item.id === "string" && item.id.length ? item.id.slice(0, 128) : randomBytes(16).toString("hex");
		const existing = this.db.prepare("SELECT version FROM items WHERE id=?").get(id);
		const nextVersion = existing ? Number(existing.version) + 1 : 1;
		this.db.prepare(`
			INSERT INTO items(id,type,title,content,source,created_at,updated_at,version,deleted_at)
			VALUES (?,?,?,?,?,?,?,?,NULL)
			ON CONFLICT(id) DO UPDATE SET
				type=excluded.type,title=excluded.title,content=excluded.content,source=excluded.source,
				updated_at=excluded.updated_at,version=excluded.version,deleted_at=NULL
		`).run(
			id,
			String(item.type || "").slice(0, 32),
			String(item.title || "").slice(0, 240),
			String(item.content || "").slice(0, 100_000),
			String(item.source || "extension").slice(0, 32),
			existing ? this.db.prepare("SELECT created_at FROM items WHERE id=?").get(id).created_at : now,
			now,
			nextVersion,
		);
		return this.db.prepare("SELECT id,type,title,content,source,created_at AS createdAt,updated_at AS updatedAt,version,deleted_at AS deletedAt FROM items WHERE id=?").get(id);
	}

	getItem(id) {
		return this.db.prepare("SELECT id,type,title,content,source,created_at AS createdAt,updated_at AS updatedAt,version,deleted_at AS deletedAt FROM items WHERE id=?").get(id) ?? null;
	}

	deleteItem(id) {
		const existing = this.getItem(id);
		if (!existing) return null;
		const now = new Date().toISOString();
		this.db.prepare("UPDATE items SET deleted_at=?,updated_at=?,version=version+1 WHERE id=?").run(now, now, id);
		return this.getItem(id);
	}

	listMailAccounts() {
		return this.db.prepare("SELECT id,name,host,port,secure,username,folder,created_at AS createdAt,updated_at AS updatedAt FROM mail_accounts ORDER BY updated_at DESC").all();
	}

	saveMailAccount(account) {
		const id = account.id || randomBytes(16).toString("hex");
		const now = new Date().toISOString();
		this.db.prepare(`
			INSERT INTO mail_accounts(id,name,host,port,secure,username,folder,created_at,updated_at)
			VALUES (?,?,?,?,?,?,?,?,?)
			ON CONFLICT(id) DO UPDATE SET name=excluded.name,host=excluded.host,port=excluded.port,secure=excluded.secure,username=excluded.username,folder=excluded.folder,updated_at=excluded.updated_at
		`).run(id, account.name.slice(0, 80), account.host.slice(0, 253), Number(account.port), account.secure ? 1 : 0, account.username.slice(0, 253), (account.folder || "INBOX").slice(0, 120), now, now);
		return this.db.prepare("SELECT id,name,host,port,secure,username,folder,created_at AS createdAt,updated_at AS updatedAt FROM mail_accounts WHERE id=?").get(id);
	}

	getMailAccount(id) {
		return this.db.prepare("SELECT id,name,host,port,secure,username,folder,created_at AS createdAt,updated_at AS updatedAt FROM mail_accounts WHERE id=?").get(id) ?? null;
	}

	deleteMailAccount(id) {
		this.db.prepare("DELETE FROM mails WHERE account_id=?").run(id);
		this.db.prepare("DELETE FROM mail_accounts WHERE id=?").run(id);
	}

	upsertMails(messages) {
		const stmt = this.db.prepare(`
			INSERT INTO mails(id,account_id,folder,uid,message_id,sender,recipients,subject,summary,html,text,received_at,unread,attachments,updated_at)
			VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
			ON CONFLICT(account_id,folder,uid) DO UPDATE SET
				message_id=excluded.message_id,sender=excluded.sender,recipients=excluded.recipients,subject=excluded.subject,
				summary=excluded.summary,html=excluded.html,text=excluded.text,received_at=excluded.received_at,
				unread=excluded.unread,attachments=excluded.attachments,updated_at=excluded.updated_at
		`);
		for (const mail of messages) stmt.run(
			mail.id,
			mail.accountId,
			mail.folder,
			mail.uid,
			mail.messageId,
			mail.from,
			mail.to,
			mail.subject,
			mail.summary,
			mail.html,
			mail.text,
			mail.date,
			mail.unread ? 1 : 0,
			JSON.stringify(mail.attachments),
			mail.updatedAt,
		);
	}

	listMails({ limit = 50, offset = 0, accountId, unread } = {}) {
		const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
		const safeOffset = Math.max(Number(offset) || 0, 0);
		const conditions = [];
		const params = [];
		if (accountId) { conditions.push("account_id=?"); params.push(accountId); }
		if (unread === true || unread === "true") { conditions.push("unread=1"); }
		const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
		params.push(safeLimit, safeOffset);
		const rows = this.db.prepare(`SELECT id,account_id AS accountId,folder,uid,message_id AS messageId,sender,recipients,subject,summary,html,text,received_at AS date,unread,attachments,updated_at AS updatedAt FROM mails ${where} ORDER BY received_at DESC LIMIT ? OFFSET ?`).all(...params);
		return rows.map((row) => ({ ...row, unread: !!row.unread, attachments: JSON.parse(row.attachments || "[]") }));
	}

	getMail(id) {
		const row = this.db.prepare("SELECT id,account_id AS accountId,folder,uid,message_id AS messageId,sender,recipients,subject,summary,html,text,received_at AS date,unread,attachments,updated_at AS updatedAt FROM mails WHERE id=?").get(id);
		return row ? { ...row, unread: !!row.unread, attachments: JSON.parse(row.attachments || "[]") } : null;
	}

	setMailUnread(id, unread) {
		const mail = this.getMail(id);
		if (!mail) return null;
		this.db.prepare("UPDATE mails SET unread=?,updated_at=? WHERE id=?").run(unread ? 1 : 0, new Date().toISOString(), id);
		return this.getMail(id);
	}

	close() {
		this.db.close();
	}
}
