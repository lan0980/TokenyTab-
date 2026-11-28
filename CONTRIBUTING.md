# 贡献指南

## 环境

- Node.js 22.5+
- npm
- Microsoft Edge 120+

```powershell
npm ci
npm run check
npm run bridge:test
npm run build
npm run check:edge
npm run package:edge
```

提交前至少运行上述检查。修改 Bridge 时，额外测试：

```powershell
npm run bridge:start
```

## 修改范围

- 扩展 UI 和构建：`src/`、`public/`
- 本地 Bridge：`bridge/`
- 打包和 CI：`scripts/`、`.github/workflows/`
- 发布说明：`release/`、`CHANGELOG.md`

## 规则

- 不提交密钥、令牌、Cookie、个人邮箱或真实配对码；
- 不把凭据写入 SQLite、日志、截图或配置文件；
- 邮件功能保持只读，发送和批量删除需要独立用户确认；
- 网络端点只允许用户明确请求的域名；
- Bridge 新接口必须验证配对令牌、长度和类型；
- UI 修改要同时考虑窄窗口、缩放和深浅色主题；
- 避免破坏外观抽屉固定两列对齐规则。
