import { getAll, put } from "./db";
import { listBridgeItems, saveBridgeItem } from "./bridge";
import type { Note, Task } from "./types";

export interface BridgeSyncResult {
	pushed: number;
	pulled: number;
}

export async function syncBridgeContent(): Promise<BridgeSyncResult> {
	const [notes, tasks, remoteNotes, remoteTasks] = await Promise.all([
		getAll("notes"),
		getAll("tasks"),
		listBridgeItems("note"),
		listBridgeItems("task"),
	]);

	let pushed = 0;
	for (const note of notes) {
		await saveBridgeItem({
			id: note.id,
			type: "note",
			title: note.title,
			content: JSON.stringify({ kind: note.kind, url: note.url, tags: note.tags, summary: note.summary, content: note.content }),
			source: "extension",
		});
		pushed++;
	}
	for (const task of tasks) {
		await saveBridgeItem({
			id: task.id,
			type: "task",
			title: task.title,
			content: JSON.stringify({ detail: task.detail, priority: task.priority, estimateMin: task.estimateMin, due: task.due, plannedFor: task.plannedFor, done: task.done, doneAt: task.doneAt }),
			source: "extension",
		});
		pushed++;
	}

	let pulled = 0;
	for (const item of remoteNotes) {
		if (item.source === "extension") continue;
		let payload: Partial<Note>;
		try {
			payload = JSON.parse(item.content) as Partial<Note>;
		} catch {
			payload = {};
		}
		const existing = (await getAll("notes")).find((n) => n.id === item.id);
		const note: Note = {
			id: item.id,
			kind: payload.kind === "clip" ? "clip" : "note",
			title: item.title,
			url: payload.url,
			content: typeof payload.content === "string" ? payload.content : item.content,
			summary: payload.summary,
			tags: Array.isArray(payload.tags) ? payload.tags : [],
			related: existing?.related ?? [],
			status: "ready",
			createdAt: existing?.createdAt ?? Date.parse(item.createdAt),
			review: existing?.review ?? { due: Date.now(), interval: 1 },
		};
		await put("notes", note);
		pulled++;
	}
	for (const item of remoteTasks) {
		if (item.source === "extension") continue;
		let payload: Partial<Task>;
		try {
			payload = JSON.parse(item.content) as Partial<Task>;
		} catch {
			payload = {};
		}
		const existing = (await getAll("tasks")).find((t) => t.id === item.id);
		const task: Task = {
			id: item.id,
			title: item.title,
			detail: typeof payload.detail === "string" ? payload.detail : undefined,
			priority: payload.priority === 1 || payload.priority === 3 ? payload.priority : 2,
			estimateMin: typeof payload.estimateMin === "number" ? payload.estimateMin : undefined,
			due: typeof payload.due === "string" ? payload.due : undefined,
			plannedFor: typeof payload.plannedFor === "string" ? payload.plannedFor : undefined,
			done: payload.done === true,
			doneAt: typeof payload.doneAt === "number" ? payload.doneAt : undefined,
			createdAt: existing?.createdAt ?? Date.parse(item.createdAt),
		};
		await put("tasks", task);
		pulled++;
	}
	return { pushed, pulled };
}
