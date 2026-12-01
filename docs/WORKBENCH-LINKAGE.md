# 个人工作台 × TokenyTab 联动架构

「个人工作台」技能（Python 服务 + SQLite）与 TokenyTab 扩展**双向可用**：应用开着时实时联动，应用没开时扩展内置页面照常工作。服务启动后自动握手同步。

## 卡片形态

扩展内置页面（`public/workbench/`，从技能 assets 搬入）：卡片库添加「个人工作台」后，瓦片内直接渲染完整工作台——**不依赖本地服务在线**，创建、编辑、提醒、分享全部可用。双击标题放大。

## 双模数据层（public/workbench/bridge.js）

```
打开卡片 → bridge.js 启动
  ├─ 探测 127.0.0.1:8790–8801 成功 → 在线模式
  │    所有 /api/* 代理到本地服务，响应镜像进 IndexedDB
  └─ 探测失败 → 离线沙盒
       GET   → 回放 IndexedDB 里缓存的响应（上次在线时的数据）
       写操作 → dirty 队列 + 镜像本地表（界面立即可用）
```

- 在线模式与技能 CLI 写同一个 SQLite，页面 30s 轮询 `/api/rev` 自动重绘
- 离线沙盒：待办、笔记、日程、习惯、目标、设置可离线读写；生活模块离线只读

## 握手同步协议（服务启动后）

```mermaid
flowchart LR
    P[探测服务上线] --> L["拉取 /api/export 全量<br/>（跳过有待推送脏数据的表）"]
    L --> Q["推送 dirty 队列<br/>（离线期间的写操作）"]
    Q --> C{"记录级冲突检测<br/>服务端 updated_at 更新？"}
    C -->|是| F["记入 conflicts 清单<br/>服务端版本生效"]
    C -->|否| G["清空队列<br/>刷新回放缓存"]
```

- 由页面（bridge.js，开着时）或 background（`src/background/wb-sync.ts`，每 30s alarm，页面没开时兜底）执行，两者通过 `meta.syncingBy` 互斥
- 冲突策略：记录级 LWW（updated_at 大者胜）；被覆盖的本地改动进 conflicts 清单

## 改动文件

| 文件 | 内容 |
| --- | --- |
| `public/workbench/` | 工作台页面全套（技能 assets 搬入）+ `bridge.js` 双模数据层 |
| `src/ui/cards/workbench.tsx` | iframe 指向扩展内置页；副标题显示在线/离线状态 |
| `src/background/wb-sync.ts` | 兜底握手同步（探测→拉取→推送→冲突） |
| `src/background/index.ts` | 接入 wb-sync |
| `src/shared/cards.ts` | `CardSpec` 注册 workbench 卡片（AI 可生成，2×1） |
| `src/ui/cards/CardView.tsx` | 渲染分发 |
| `src/ui/board/CustomizeDrawer.tsx` | 卡片库一键添加 |
| `src/ui/nav/PinnedCards.tsx` | 图标注册 |

## 使用

1. Tokeny 里说「打开工作台」启动技能服务（可选——不启动也能用沙盒）
2. 新标签页 → 定制首页 → 卡片库 → 添加「个人工作台」
3. 服务启动后自动同步；副标题显示「在线联动」或「离线沙盒」
