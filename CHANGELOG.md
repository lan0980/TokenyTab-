# 更新日志

## 0.4.0-edge - 2026-12-02

- 个人工作台卡片：扩展内置完整工作台页面（今日、待办、目标、习惯、笔记、报告、设置、分享、收件箱、12 个生活模块），双击标题放大；
- 双模数据层（bridge.js）：服务在线时代理本地技能 API 并镜像缓存，服务离线时沙盒运行（IndexedDB 回放 + 写操作队列），应用没开也能用；
- 握手同步：服务启动后自动拉取全量、推送离线写操作、记录级 LWW 冲突处理；
- background 兜底同步（wb-sync.ts，每 30s alarm，页面没开时执行）；
- 卡片库一键添加「个人工作台」，AI 可生成该卡片（2×1），副标题显示在线/离线状态。

## 0.3.0-edge - 2026-11-29

- Edge Manifest V3 构建与加载说明；
- Microsoft Edge 新标签页、侧边栏、Service Worker、Offscreen 多入口；
- 外观抽屉固定两列对齐修复；
- 本地 Bridge：环回监听、配对码、Bearer Token、SQLite；
- HTTP `/v1/status`、配对、共享项、邮箱接口；
- MCP：状态、共享项、笔记、任务和邮件工具；
- 笔记/任务双向同步与版本冲突处理；
- 邮箱只读账号配置、IMAP 同步、邮件净化、未读状态；
- Windows Credential Manager 保存邮箱授权码；
- GitHub Actions 构建、类型检查、Bridge 测试和 ZIP 校验；
- 安装包 SHA-256 校验；
- 仓库地址、隐私政策、社区声明和安全文档收尾。

## 0.1.0-edge

- 基础 Chromium/Edge Manifest 和本地加载构建目标。
