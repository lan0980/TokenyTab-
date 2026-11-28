# TokenyTab 本地 Bridge

本地 Bridge 是 Edge 扩展与 MCP/Tokeny Desktop 之间的最小本地连接层。

## 安装要求

- Windows
- Node.js 22.5 或更高版本
- Microsoft Edge

## 启动

```powershell
npm run bridge:start
```

Bridge 只监听：

```text
http://127.0.0.1:43117
```

启动后终端会显示 6 位配对码，10 分钟有效。

## 配对

1. 启动 Bridge。
2. 在 Edge 扩展中打开：设置 → 隐私与权限 → 本地 Bridge。
3. 输入终端中的配对码。
4. 配对成功后，扩展保存随机 Bearer Token。

配对只授予本地进程访问权。断开配对只需在设置中点击“断开”；令牌轮换会在后续版本中加入。

## HTTP 接口

- `GET /v1/status`：连接状态
- `POST /v1/pair`：配对；需要配对码
- `GET /v1/items`：读取共享项；需要 Bearer Token
- `POST /v1/items`：保存共享项；需要 Bearer Token

共享项类型：

```text
page | selection | note | task | mail
```

## SQLite 数据

默认数据库：

```text
.tokenytab/bridge.sqlite
```

可通过环境变量覆盖：

```powershell
$env:TOKENYTAB_BRIDGE_DB='C:\Users\you\AppData\Local\TokenyTab\bridge.sqlite'
$env:TOKENYTAB_BRIDGE_PORT='43117'
npm run bridge:start
```

数据库外的内容不会上传到公网。卸载扩展不会删除 Bridge 数据；请单独删除数据库目录以清除本地共享项。

## MCP

启动 MCP stdio 服务：

```powershell
npm run bridge:mcp
```

当前提供：

- `tokenytab_status`
- `tokenytab_list_items`
- `tokenytab_save_note`
- `tokenytab_list_tasks`
- `tokenytab_create_task`
- `tokenytab_list_mail`
- `tokenytab_get_mail`
- `tokenytab_mark_mail_read`

## 邮箱只读同步

支持通过 IMAP 读取用户选择的账号；QQ 邮箱、163/126 邮箱等需使用对应的 IMAP 地址和授权码，不建议使用主密码。

配置入口：

```text
Edge 扩展 → 设置 → 隐私与权限 → 邮箱（只读）
```

凭据保存到 Windows Credential Manager；SQLite 不保存授权码。邮件 HTML 会净化脚本、事件属性、跟踪图片和外部附件预览。当前不会发送、转发、删除或批量标记垃圾邮件。
