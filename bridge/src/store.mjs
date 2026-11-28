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

	close() {
		this.db.close();
	}
}
