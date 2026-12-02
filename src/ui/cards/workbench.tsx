// 个人工作台 card: embeds the local personal-workbench skill panel. The skill runs a Python server on
// 127.0.0.1:8790 (auto-increments the port when taken) that serves the page and its /api/* JSON API; SQLite is
// the single source of truth. Linkage: the browser writes through /api/*, Tokeny (the assistant) writes through the
// skill's CLI — both land in the same database, and the page re-renders on its revision poll (30s / window focus).
import { useEffect, useState } from "react";
import { CardFrame, Empty, Status } from "./CardFrame";
import { useAsyncAction, useBi } from "../hooks";
import "./workbench.css";

const FIRST_PORT = 8790;
const PORT_RANGE = 12; // server.py walks 8790→8801 when the port is taken

async function detectUrl(): Promise<string> {
	for (let port = FIRST_PORT; port < FIRST_PORT + PORT_RANGE; port++) {
		try {
			const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
			if (res.ok) return `http://127.0.0.1:${port}/`;
		} catch {
			// nothing listening on this port — try the next one
		}
	}
	return "";
}

export function WorkbenchCard() {
	const t = useBi();
	const action = useAsyncAction();
	const [url, setUrl] = useState<string | null>(null);

	useEffect(() => {
		void action.run(async () => setUrl(await detectUrl()));
	}, []);

	if (url === null) return <Status action={action} label={t("检测本地工作台…", "Checking workbench…")} />;
	if (url === "") {
		return (
			<Empty>
				{t("本地服务未启动：在 Tokeny 里说「打开工作台」即可启动；启动后点这里重试。", "Workbench service not running — start it from Tokeny, then retry.")}
				<br />
				<button type="button" className="btn sm" disabled={action.busy} onClick={() => void action.run(async () => setUrl(await detectUrl()))}>
					{t("重新检测", "Retry")}
				</button>
			</Empty>
		);
	}
	return (
		<CardFrame icon="layout" tone="violet" title={t("个人工作台", "Workbench")} subtitle={t("Tokeny 技能 · 本地面板", "Tokeny skill · local panel")}>
			<div className="wb-frame">
				<iframe src={url} title={t("个人工作台", "Workbench")} loading="lazy" />
			</div>
		</CardFrame>
	);
}
