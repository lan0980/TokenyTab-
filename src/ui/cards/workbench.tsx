// 个人工作台 card: embeds the local personal-workbench skill panel. The skill runs a Python server on
// 127.0.0.1:8790 (auto-increments the port when taken) that serves the page and its /api/* JSON API; SQLite is
// the single source of truth. Linkage: the browser writes through /api/*, Tokeny (the assistant) writes through the
// skill's CLI — both land in the same database, and the page re-renders on its revision poll (30s / window focus).
// Detection probes /api/rev (not /api/health): Tokeny's own LinkAI Gateway occupies 8790/8799 and answers
// /api/health too, so only the workbench-specific endpoint distinguishes the two.
import { useEffect, useState } from "react";
import { CardFrame, Empty, Status } from "./CardFrame";
import { useAsyncAction, useBi } from "../hooks";
import "./workbench.css";

const FIRST_PORT = 8790;
const PORT_RANGE = 12; // server.py walks 8790→8801 when the port is taken

type RevData = { focus?: { paused?: boolean; planned?: number; task_title?: string } | null; inbox?: number };

/** Probe /api/rev (workbench-specific): Tokeny's own LinkAI Gateway also answers /api/health on 8790,
 *  so the health endpoint alone would embed the wrong page. /api/rev is ours alone. */
async function detectWorkbench(): Promise<{ url: string; rev: RevData } | null> {
	for (let port = FIRST_PORT; port < FIRST_PORT + PORT_RANGE; port++) {
		try {
			const res = await fetch(`http://127.0.0.1:${port}/api/rev`, { signal: AbortSignal.timeout(1500) });
			if (res.ok) return { url: `http://127.0.0.1:${port}/`, rev: (await res.json()) as RevData };
		} catch {
			// nothing listening on this port — try the next one
		}
	}
	return null;
}

/** One-line live status from /api/rev: the pomodoro state and the pending inbox count. Best-effort. */
function summarize(data: RevData, t: (zh: string, en: string) => string): string {
	const focus = data.focus;
	const parts: string[] = [];
	if (focus) {
		const title = focus.task_title ? ` · ${focus.task_title}` : "";
		parts.push(focus.paused ? t(`番茄已暂停${title}`, `Pomodoro paused${title}`) : t(`番茄进行中 ${focus.planned ?? 25} 分钟${title}`, `Pomodoro ${focus.planned ?? 25} min${title}`));
	} else {
		parts.push(t("空闲", "Idle"));
	}
	if (data.inbox) parts.push(t(`收件箱 ${data.inbox} 条待整理`, `${data.inbox} inbox`));
	return parts.join(" · ");
}

export function WorkbenchCard() {
	const t = useBi();
	const action = useAsyncAction();
	const [url, setUrl] = useState<string | null>(null);
	const [status, setStatus] = useState("");

	useEffect(() => {
		void action.run(async () => {
			const found = await detectWorkbench();
			if (!found) {
				setUrl("");
				return;
			}
			setUrl(found.url);
			setStatus(summarize(found.rev, t));
		});
	}, []);

	if (url === null) return <Status action={action} label={t("检测本地工作台…", "Checking workbench…")} />;
	if (url === "") {
		return (
			<Empty>
				{t("本地服务未启动：在 Tokeny 里说「打开工作台」即可启动；启动后点这里重试。", "Workbench service not running — start it from Tokeny, then retry.")}
				<br />
				<button type="button" className="btn sm" disabled={action.busy} onClick={() => void action.run(async () => { const found = await detectWorkbench(); setUrl(found?.url ?? ""); if (found) setStatus(summarize(found.rev, t)); })}>
				{t("重新检测", "Retry")}
			</button>
			</Empty>
		);
	}
	return (
		<CardFrame icon="layout" tone="violet" title={t("个人工作台", "Workbench")} subtitle={status ? <><span className="wb-dot" aria-hidden />{t("在线", "Online")} · {status}</> : undefined}>
			<div className="wb-frame">
				<iframe src={url} title={t("个人工作台", "Workbench")} loading="lazy" />
			</div>
		</CardFrame>
	);
}
