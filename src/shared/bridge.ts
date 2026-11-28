export const BRIDGE_URL = "http://127.0.0.1:43117";
export const BRIDGE_TOKEN_KEY = "bridgeToken";

export interface BridgeStatus {
	ok: boolean;
	paired: boolean;
	protocol: string;
	itemCount: number;
}

export async function getBridgeStatus(): Promise<BridgeStatus> {
	const { bridgeToken } = await chrome.storage.local.get(BRIDGE_TOKEN_KEY);
	const headers: Record<string, string> = {};
	if (typeof bridgeToken === "string" && bridgeToken) headers.authorization = `Bearer ${bridgeToken}`;
	const response = await fetch(`${BRIDGE_URL}/v1/status`, { headers, cache: "no-store" });
	if (!response.ok) throw new Error(`Bridge returned ${response.status}`);
	return (await response.json()) as BridgeStatus;
}

export async function pairBridge(code: string): Promise<{ ok: boolean; clientId: string }> {
	const response = await fetch(`${BRIDGE_URL}/v1/pair`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ code: code.trim(), name: "TokenyTab Microsoft Edge" }),
	});
	const data = (await response.json()) as { ok?: boolean; token?: string; clientId?: string; error?: string };
	if (!response.ok || !data.token) throw new Error(data.error || "PAIR_FAILED");
	await chrome.storage.local.set({ [BRIDGE_TOKEN_KEY]: data.token });
	return { ok: true, clientId: data.clientId || "" };
}

export async function disconnectBridge(): Promise<void> {
	await chrome.storage.local.remove(BRIDGE_TOKEN_KEY);
}

export interface BridgeItem {
	id: string;
	type: "page" | "selection" | "note" | "task" | "mail";
	title: string;
	content: string;
	source: "extension" | "tokeny" | "mail";
	createdAt: string;
	updatedAt: string;
	version: number;
	deletedAt?: string | null;
}

async function bridgeFetch(path: string, init: RequestInit = {}): Promise<Response> {
	const { bridgeToken } = await chrome.storage.local.get(BRIDGE_TOKEN_KEY);
	if (typeof bridgeToken !== "string" || !bridgeToken) throw new Error("BRIDGE_NOT_PAIRED");
	const headers = new Headers(init.headers);
	headers.set("authorization", `Bearer ${bridgeToken}`);
	if (init.method && init.method !== "GET") headers.set("content-type", "application/json");
	return fetch(`${BRIDGE_URL}${path}`, { ...init, headers, cache: "no-store" });
}

export async function saveBridgeItem(item: Omit<BridgeItem, "createdAt" | "updatedAt" | "version" | "deletedAt"> & Partial<Pick<BridgeItem, "id" | "version">>): Promise<BridgeItem> {
	const response = await bridgeFetch(item.id ? `/v1/items/${encodeURIComponent(item.id)}` : "/v1/items", {
		method: item.id ? "PUT" : "POST",
		body: JSON.stringify(item),
	});
	const data = (await response.json()) as { item?: BridgeItem; error?: string };
	if (!response.ok || !data.item) throw new Error(data.error || "BRIDGE_SAVE_FAILED");
	return data.item;
}

export async function listBridgeItems(type?: BridgeItem["type"]): Promise<BridgeItem[]> {
	const query = type ? `?type=${encodeURIComponent(type)}` : "";
	const response = await bridgeFetch(`/v1/items${query}`);
	const data = (await response.json()) as { items?: BridgeItem[]; error?: string };
	if (!response.ok) throw new Error(data.error || "BRIDGE_LIST_FAILED");
	return data.items || [];
}
