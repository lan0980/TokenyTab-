# 个人工作台 × TokenyTab 联动架构

「个人工作台」是一个 Tokeny 技能：Python 标准库服务（`server.py`）在 `127.0.0.1:8790` 提供页面与 `/api/*` JSON 接口，数据存本机 SQLite。TokenyTab 扩展通过新增的 `workbench` 卡片把这块面板嵌进新标签页，两侧写的是同一个数据库。

## 数据流

```mermaid
flowchart LR
    A[浏览器 iframe<br/>扩展卡片内] -->|/api/* 写入| S[(SQLite<br/>workbench.db)]
    B[Tokeny 助手<br/>技能 CLI] -->|cli.py 写入| S
    S -->|/api/rev 版本轮询 30s| A
    S -->|cli.py 读取| B
```

- 浏览器侧：卡片内 iframe 加载 `http://127.0.0.1:8790/`，页面所有读写走 `/api/*`，与独立打开工作台完全一致
- 助手侧：对话里说「记进工作台」→ 技能执行 `cli.py`，直接写同一个 SQLite 文件
- 同步：页面每 30 秒和窗口聚焦时轮询 `/api/rev`，任一侧写入后另一侧自动重绘，无需刷新

## 卡片机制

| 位置 | 内容 |
| --- | --- |
| `src/shared/cards.ts` | `CardSpec` 新增 `{ kind: "workbench" }`；AI 亦可通过 show_card 生成；默认跨度 2×1 |
| `src/ui/cards/workbench.tsx` | 组件：按序探测 8790–8801（服务端口被占会自动顺延），通了渲染 iframe，未通显示启动引导与「重新检测」 |
| `src/ui/cards/CardView.tsx` | 按 `kind` 分发渲染 |
| `src/ui/board/CustomizeDrawer.tsx` | 「定制首页 → 卡片库 → 工作」分组一键添加 |
| `src/ui/nav/PinnedCards.tsx` | 图标注册 |
| `src/ui/cards/workbench.css` | iframe 填满瓦片；双击标题放大查看全屏 |

## 使用

1. 启动技能服务：在 Tokeny 里说「打开工作台」，或技能目录运行 `python scripts/server.py`
2. TokenyTab 新标签页 → 定制首页 → 卡片库 → 添加「个人工作台」
3. 瓦片内即工作台；双击标题放大；服务未启动时卡片内引导启动

## 修改与扩展

- 改卡片外观：编辑 `workbench.css`
- 改探测端口范围：`workbench.tsx` 顶部 `FIRST_PORT` / `PORT_RANGE`
- 上游同步：fork 落后上游时先 `git fetch upstream main && git merge upstream/main`，卡片接入改动基于 `CardSpec` 体系，冲突面小
