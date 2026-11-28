# 个人本地安装说明

本项目不计划上架 Microsoft Edge 商店，以下内容仅用于个人使用和社区源码构建。

## 安装方式

1. 下载或构建 `tokenytab-edge-0.3.0.zip`
2. 解压到固定目录，不要删除其中的 `manifest.json` 和 `dist` 内容
3. 打开 `edge://extensions`
4. 开启「开发人员模式」
5. 点击「加载解压缩的扩展」
6. 选择解压后的目录

也可以加载源码目录中的 `dist/`：

```powershell
npm ci
npm run package:edge
```

在 Edge 中加载解压后的 `dist/` 或解压后的 ZIP 根目录。

## 个人使用建议

- 默认使用开发者模式加载，不需要商店账号；
- 保留固定扩展目录，避免每次构建后需要重新配对；
- 更新时先卸载旧扩展再加载新版本，或在 Edge 扩展页重新加载；
- API Key 和设置保存在本机浏览器；
- 本地 Bridge 默认只监听 `127.0.0.1`；
- 邮箱授权码保存在 Windows Credential Manager；
- 不承诺商店审核兼容、自动更新或商店分发。
