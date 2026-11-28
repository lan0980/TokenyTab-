import readline from "node:readline";
import { BridgeStore } from "./store.mjs";
import { markMailSeen } from "./mail.mjs";

const store = new BridgeStore();

const tools = [
	{
		name: "tokenytab_status",
		description: "Get local TokenyTab Bridge status.",
		inputSchema: { type: "object", properties: {}, additionalProperties: false },
	},
	{
		name: "tokenytab_list_items",
		description: "List local shared items.",
		inputSchema: {
			type: "object",
			properties: { type: { type: "string", enum: ["page", "selection", "note", "task", "mail"] }, limit: { type: "integer", minimum: 1, maximum: 200 }, offset: { type: "integer", minimum: 0 } },
			additionalProperties: false,
		},
	},
	{
		name: "tokenytab_save_note",
		description: "Save a note to the local Bridge.",
		inputSchema: {
			type: "object",
			required: ["title", "content"],
			properties: { title: { type: "string", minLength: 1, maxLength: 240 }, content: { type: "string", minLength: 1, maxLength: 100000 }, source: { type: "string", enum: ["tokeny", "extension", "mail"] } },
			additionalProperties: false,
		},
	},
	{
		name: "tokenytab_list_tasks",
		description: "List shared tasks.",
		inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 200 }, offset: { type: "integer", minimum: 0 } }, additionalProperties: false },
	},
	{
		name: "tokenytab_create_task",
		description: "Create a shared task.",
		inputSchema: {
			type: "object",
			required: ["title"],
			properties: { title: { type: "string", minLength: 1, maxLength: 240 }, detail: { type: "string", maxLength: 10000 }, done: { type: "boolean" } },
			additionalProperties: false,
		},
	},
	{
		name: "tokenytab_list_mail",
		description: "List locally synchronized mail.",
		inputSchema: {
			type: "object",
			properties: { accountId: { type: "string" }, unread: { type: "boolean" }, limit: { type: "integer", minimum: 1, maximum: 200 }, offset: { type: "integer", minimum: 0 } },
			additionalProperties: false,
		},
	},
	{
		name: "tokenytab_get_mail",
		description: "Get one locally synchronized mail message.",
		inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string", minLength: 1, maxLength: 256 } }, additionalProperties: false },
	},
	{
		name: "tokenytab_mark_mail_read",
		description: "Mark a synchronized mail message read or unread.",
		inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string", minLength: 1, maxLength: 256 }, unread: { type: "boolean" } }, additionalProperties: false },
	},
];

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on("line", async (line) => {
	if (!line.trim()) return;
	let request;
	try {
		request = JSON.parse(line);
	} catch {
		return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
	}
	let result;
	try {
		switch (request.method) {
			case "initialize":
				result = { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "tokenytab-bridge", version: "0.1.0" } };
				break;
			case "notifications/initialized":
				return;
			case "tools/list":
				result = { tools };
				break;
			case "tools/call": {
				const name = request.params?.name;
				const args = request.params?.arguments || {};
				if (name === "tokenytab_status") result = { content: [{ type: "text", text: JSON.stringify({ ok: true, protocol: "tokenytab-bridge-v1", itemCount: store.listItems({ limit: 200 }).length }) }] };
				else if (name === "tokenytab_list_items") result = { content: [{ type: "text", text: JSON.stringify(store.listItems(args)) }] };
				else if (name === "tokenytab_save_note") {
					if (typeof args.title !== "string" || !args.title.trim() || typeof args.content !== "string" || !args.content.trim()) throw new Error("title and content are required");
					const item = store.saveItem({ type: "note", title: args.title, content: args.content, source: args.source || "tokeny" });
					result = { content: [{ type: "text", text: JSON.stringify(item) }] };
				} else if (name === "tokenytab_list_tasks") {
					result = { content: [{ type: "text", text: JSON.stringify(store.listItems({ ...args, type: "task" })) }] };
				} else if (name === "tokenytab_create_task") {
					if (typeof args.title !== "string" || !args.title.trim()) throw new Error("title is required");
					const item = store.saveItem({
						type: "task",
						title: args.title,
						content: JSON.stringify({ detail: typeof args.detail === "string" ? args.detail : "", done: args.done === true }),
						source: "tokeny",
					});
					result = { content: [{ type: "text", text: JSON.stringify(item) }] };
				} else if (name === "tokenytab_list_mail") {
					result = { content: [{ type: "text", text: JSON.stringify(store.listMails(args)) }] };
				} else if (name === "tokenytab_get_mail") {
					if (typeof args.id !== "string" || !args.id) throw new Error("id is required");
					const mail = store.getMail(args.id);
					if (!mail) throw new Error("MAIL_NOT_FOUND");
					result = { content: [{ type: "text", text: JSON.stringify(mail) }] };
				} else if (name === "tokenytab_mark_mail_read") {
					if (typeof args.id !== "string" || !args.id) throw new Error("id is required");
					const mail = store.getMail(args.id);
					if (!mail) throw new Error("MAIL_NOT_FOUND");
					const unread = args.unread === true;
					const account = store.getMailAccount(mail.accountId);
					if (account) await markMailSeen(account, mail.uid, !unread);
					result = { content: [{ type: "text", text: JSON.stringify(store.setMailUnread(args.id, unread)) }] };
				} else throw new Error(`Unknown tool: ${name}`);
				break;
			}
			default:
				throw new Error(`Method not found: ${request.method}`);
		}
		send({ jsonrpc: "2.0", id: request.id, result });
	} catch (error) {
		send({ jsonrpc: "2.0", id: request.id, error: { code: -32602, message: error instanceof Error ? error.message : "Invalid request" } });
	}
});
