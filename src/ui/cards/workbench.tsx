// 个人工作台 card: embeds the built-in workbench page (public/workbench/). The page is a dual-mode data layer
// (bridge.js): online it proxies the local skill server at 127.0.0.1:8790 (auto-increments the port when taken)
// and mirrors responses; offline it runs a sandbox (IndexedDB replay + local write queue), so the card works with
// the app closed. When the app starts, a handshake syncs both sides (pull export → push queue → record-level LWW
// conflict handling). The skill's CLI writes the same SQLite on the app side.
import { useEffect, useState } from "react";
import { CardFrame, Status } from "./CardFrame";
import { useAsyncAction } from "../hooks";
import "./workbench.css";

const FIRST_PORT = 8790;
const PORT_RANGE = 12; // server.py walks 8790→8801 when the port is taken

async function probeOnline(): Promise<boolean> {
	for (let port = FIRST_PORT; port < FIRST_PORT + PORT_RANGE; port++) {
		try {
			const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1200) });
			if (res.ok) return true;
		} catch {
			// nothing listening on this port — try the next one
		}
	}
	return false;
}

export function WorkbenchCard() {
	const action = useAsyncAction();
	const [online, setOnline] = useState<boolean | null>(null);

	useEffect(() => {
		void action.run(async () => setOnline(await probeOnline()));
	}, []);

	if (online === null) return <Status action={action} label="检测本地工作台…" />;
	return (
		<CardFrame
			icon="layout"
			tone="violet"
			title="个人工作台"
			subtitle={online ? "Tokeny 技能 · 在线联动" : "离线沙盒 · 服务启动后自动同步"}
		>
			<div className="wb-frame">
				<iframe src="workbench/index.html" title="个人工作台" loading="lazy" />
			</div>
		</CardFrame>
	);
}
