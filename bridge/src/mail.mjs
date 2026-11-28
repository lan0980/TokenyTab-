import sanitizeHtml from "sanitize-html";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { readCredential, writeCredential } from "./credentials.mjs";

export const credentialTarget = (accountId) => `TokenyTab:mail:${accountId}`;

export function sanitizeMailHtml(html) {
	return sanitizeHtml(html || "", {
		allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
		allowedAttributes: {
			...sanitizeHtml.defaults.allowedAttributes,
			img: ["alt", "title", "width", "height"],
			span: ["aria-label", "title"],
		},
		allowedSchemes: ["http", "https", "mailto"],
		allowProtocolRelative: false,
		transformTags: {
			img: (tagName, attribs) => ({ tagName: "span", attribs: { "aria-label": attribs.alt || "图片已隐藏", title: "邮件图片未加载" } }),
		},
	});
}

export async function saveMailCredential(accountId, username, password) {
	await writeCredential(credentialTarget(accountId), username, password);
}

export async function readMailCredential(accountId) {
	return readCredential(credentialTarget(accountId));
}

export async function syncMailbox(account, limit = 50) {
	const credential = await readMailCredential(account.id);
	if (!credential?.secret) throw new Error("MAIL_CREDENTIAL_MISSING");
	const client = new ImapFlow({
		host: account.host,
		port: account.port,
		secure: account.secure,
		auth: { user: credential.username, pass: credential.secret },
		logger: false,
	});
	await client.connect();
	const mailbox = await client.mailboxOpen(account.folder || "INBOX");
	const messages = [];
	const from = Math.max(1, mailbox.exists - limit + 1);
	if (mailbox.exists > 0) {
		for await (const message of client.fetch(`${from}:${mailbox.exists}`, { uid: true, envelope: true, source: true, flags: true })) {
			try {
				const parsed = await simpleParser(message.source);
				messages.push({
					id: `${account.id}:${message.uid}`,
					accountId: account.id,
					folder: account.folder || "INBOX",
					uid: String(message.uid),
					messageId: parsed.messageId || null,
					from: parsed.from?.text || "",
					to: parsed.to?.text || "",
					subject: parsed.subject || "(无主题)",
					summary: (parsed.text || "").replace(/\s+/g, " ").trim().slice(0, 500),
					html: sanitizeMailHtml(typeof parsed.html === "string" ? parsed.html : ""),
					text: (parsed.text || "").slice(0, 200_000),
					date: (parsed.date || new Date()).toISOString(),
					unread: !(message.flags?.has("\\Seen")),
					attachments: (parsed.attachments || []).map((a) => ({ filename: a.filename || "", size: a.size || 0, contentType: a.contentType || "" })),
					updatedAt: new Date().toISOString(),
				});
			} catch {
				// Skip one malformed message; the mailbox sync can continue.
			}
		}
	}
	await client.logout();
	return messages.reverse();
}

export async function markMailSeen(account, uid, seen = true) {
	const credential = await readMailCredential(account.id);
	if (!credential?.secret) throw new Error("MAIL_CREDENTIAL_MISSING");
	const client = new ImapFlow({
		host: account.host,
		port: account.port,
		secure: account.secure,
		auth: { user: credential.username, pass: credential.secret },
		logger: false,
	});
	await client.connect();
	await client.mailboxOpen(account.folder || "INBOX");
	await client.messageFlagsAdd(uid, seen ? ["\\Seen"] : [], { uid: true });
	if (!seen) await client.messageFlagsRemove(uid, ["\\Seen"], { uid: true });
	await client.logout();
}
