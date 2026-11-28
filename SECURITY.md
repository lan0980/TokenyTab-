# 安全政策

请不要在公开 Issue 中提交邮箱凭据、配对令牌、API Key、Cookie、个人邮件正文或浏览器数据。

## 报告安全问题

请发送报告到仓库私有渠道，或在修复前通过 GitHub Security Advisory 私下披露：

https://github.com/lan0980/TokenyTab-/security/advisories

报告应包含：

- 受影响版本；
- 复现步骤；
- 影响范围；
- 最小化日志和脱敏证据；
- 建议修复（可选）。

## 安全边界

- Bridge 必须只监听 `127.0.0.1`；
- 配对令牌不得写入日志或公开仓库；
- 邮箱授权码只保存到 Windows Credential Manager；
- 邮件 HTML 默认净化，不加载跟踪图片；
- 不会自动发送、转发、删除或批量修改邮件；
- AI API Key、对话和设置保存在浏览器本机存储；
- Bridge SQLite 不保存邮箱授权码。
