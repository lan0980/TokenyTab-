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
