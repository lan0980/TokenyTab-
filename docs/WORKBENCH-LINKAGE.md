# 个人工作台（Workbench）联动说明

TokenyTab 新标签页的「个人工作台」卡片，与 Tokeny 桌面应用里的「个人工作台」技能（personal-workbench skill）共用同一份本机 SQLite 数据：浏览器页面和对话助手都能读写，切换到浏览器即可看到助手写入的内容，反之亦然。

## 架构

```
TokenyTab 新标签页                     本机（127.0.0.1）
┌─────────────────────┐                ┌────────────────────────────┐
│ WorkbenchCard       │  探测端口       │ 技能 personal-workbench     │
│ src/ui/cards/       │ ──────────────▶│ scripts/server.py          │
│   workbench.tsx     │  /api/rev      │ HTTP 服务（静态页 + JSON API）│
│   workbench.css     │                │                            │
└──────────┬──────────┘                │ scripts/cli.py  ← Tokeny 助手│
           │ iframe                    │ scripts/db.py  ← SQLite      │
           ▼                           └────────────────────────────┘
┌─────────────────────┐                          ▲          ▲
│ 技能页面 assets/     │  /api/* 读写              │          │
│ （原生 JS，无 CDN）  │ ────────────────────────┘          │
└─────────────────────┘                                    │
                                                           └─ cli.py 写入同一数据库
```

- 卡片只负责探测服务地址并嵌入 iframe，业务逻辑全部在技能侧。
- 技能安装位置：`~/.tokeny/skills/personal-workbench/`（含 `SKILL.md`、`assets/`、`scripts/`）。
- 数据存本机 SQLite（`data/workbench.db`，日志模式 DELETE），技能目录的 `config.json` 可改数据目录。

## 端口探测

`server.py` 启动时从 `--port`（默认 8790）开始，向上探测 12 个端口（8790–8801），占用则自动递增。卡片侧 `detectWorkbench()` 同样依次探测 8790–8801，但探测的是 `/api/rev` 而不是 `/api/health`：Tokeny 自身的 LinkAI Gateway 常驻 8790/8799 且也应答 `/api/health`，只有工作台专用的 `/api/rev` 才能区分两者；命中即嵌入，全部未命中显示「本地服务未启动」提示与重试按钮。

## 联动机制

- **浏览器写入**：页面所有操作（待办、习惯、番茄钟、记账等）经 `/api/*` 落库。
- **助手写入**：Tokeny 助手用技能 CLI 写同一数据库，例如
  `python scripts/cli.py task add "标题"`、
  `python scripts/cli.py review evening --text`。
- **自动重绘**：页面每 30 秒、以及窗口重新获得焦点时请求 `/api/rev` 比对数据版本号（`db.rev`），有变化即重绘。助手写入后切回浏览器即可看到，无需刷新。
- **番茄钟共享**：`focus` 状态由服务端持有，页面与 CLI 看到同一份计时状态，同一时刻至多一个进行中的专注（数据库唯一索引兜底）。

### 卡片状态灯与在线摘要

卡片标题栏在服务在线时显示绿点 + 一行摘要，数据来自 `/api/rev`（番茄状态、收件箱待整理数），随页面加载刷新；服务离线时显示启动指引与重试按钮。

### 对话读取：workbench_overview 工具

TokenyTab 对话里的 AI 可调用 `workbench_overview` 工具：探测 8790–8801 的 `/api/rev`，命中后读 `/api/rev` 与 `/api/today`，返回文本概况并渲染「个人工作台」统计卡片（番茄钟、收件箱、今日待办/日程/习惯数）；服务离线时提示用户先在 Tokeny 里说「打开工作台」。用户问「今天该干什么」「工作台里有什么」时触发。

### 开机自启（可选）

让服务开机自动运行，卡片永远在线。Windows：在启动文件夹（Win+R 输入 `shell:startup`）新建快捷方式，目标：

```text
pythonw "C:\Users\<用户名>\.tokeny\skills\personal-workbench\scripts\server.py"
```

macOS：在「系统设置 → 通用 → 登录项」添加同样命令（`python` 换成 `python3`）。停用就删掉快捷方式/登录项，不影响数据。

## 启动方式

- 对话里直接对 Tokeny 助手说「打开工作台」，助手以后台方式启动服务并告知地址。
- 手动启动：
  ```bash
  python scripts/cli.py status          # 先看服务在不在跑
  python scripts/server.py --port 8790  # 没在跑就启动（端口占用自动 +1）
  ```

## 维护与排障

| 现象 | 处理 |
| --- | --- |
| 卡片显示「本地服务未启动」 | 服务未启动或端口被占满（8790–8801 全占用才会失败）；点重试或重启服务 |
| 卡片嵌进了别的页面 | 8790/8799 被 Tokeny 自身的 LinkAI Gateway 占用；卡片已改为探测 `/api/rev`，更新扩展后会正确落到工作台实际端口（自动顺延） |
| 卡片空白/加载失败 | 检查 127.0.0.1 服务是否存活；页面无 CDN 依赖，离线可用 |
| 助手写入后页面没变 | 正常现象：最多 30 秒或切回窗口时重绘；确认 `/api/rev` 返回的 rev 已变化 |
| 换机器/同步数据 | 数据目录可指向网盘同步目录（`config data-dir <目录> [--move]`），备份在数据目录 `backups/` |

技能升级：替换 `~/.tokeny/skills/personal-workbench/` 下的 `assets/`、`scripts/`、`references/`、`SKILL.md`（`data/` 不动），重启服务即可。

## 改动清单（本卡片）

- `src/ui/cards/workbench.tsx` / `workbench.css`：新卡片组件，端口探测 + iframe 嵌入；标题栏带在线状态灯与 `/api/rev` 摘要（番茄状态、收件箱数）。
- `src/shared/ai/tools.ts`：新增 `workbench_overview` 工具，TokenyTab 对话 AI 可读工作台实时概况并渲染统计卡片。
- `src/shared/cards.ts`：新增 `workbench` 卡片 kind（库、标题、默认跨 2×1）。
- `src/ui/cards/CardView.tsx`：kind 分发到 `WorkbenchCard`。
- `src/ui/board/CustomizeDrawer.tsx`：卡片库加入「个人工作台」（仅中文界面显示）。
- `src/ui/nav/PinnedCards.tsx`：kind 图标映射。