# Microsoft Edge 适配说明

TokenyTab 使用 Manifest V3，基于 Microsoft Edge 支持的 Chromium 扩展 API：

- 新标签页：`chrome_url_overrides.newtab`
- 侧边栏：`sidePanel`
- 后台任务：Service Worker + Offscreen Document
- 标签页、标签组、书签、历史和可访问性脚本：`chrome.*`
- 本地存储：`chrome.storage.local`

## 开发加载

1. 运行 `npm install`
2. 运行 `npm run build`
3. 打开 `edge://extensions`
4. 开启「开发人员模式」
5. 点击「加载解压缩的扩展」
6. 选择项目中的 `dist/` 目录

## 推荐兼容版本

- Edge 120 或更高版本
- 浏览历史、书签和 Top Sites 是可选权限，默认不开启

## 商店打包

构建完成后，直接打包 `dist/` 的内容（不要打包整个项目目录）。安装包中应包含：

- `manifest.json`
- `background.js`
- HTML 页面
- `assets/`
- `icons/`

提交 Microsoft Edge 加载项时，可使用 `release/` 中的商店图标、宣传图和截图。

可使用以下命令生成 Edge 安装包：

```powershell
npm run package:edge
```
