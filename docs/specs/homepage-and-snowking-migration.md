# 站点首页搭建与 `/snowking/` 迁移记录

## 1. 目标
1. 将《雪王大战上海滩》整体迁移至仓库 `/snowking/` 子目录，确保所有相对路径在 GitHub Pages（`/snowking/`）与本地 `dev-server.js` 下均可正常加载，兼容 `/snowking` 与 `/snowking/`，且保持零外部 CDN 依赖。
2. 在根目录 `/` 新增「北极宅狐狸」（小红书：北极圈废宅狐狸）的 90 年代高饱和度复古个人主页，纯本地 HTML + CSS，兼容手机端与桌面端，游戏栏目仅提供《雪王大战上海滩》唯一入口（`./snowking/`）。
3. 同步更新 `dev-server.js`，支持 `/` 首页预览、`/snowking` → `301 /snowking/` 跳转与 `/snowking/` 全资源预览。

## 2. 改动文件
- 迁移至 `snowking/`：`index.html`、`style.css`、`src/`、`data/`、`assets/`（`git mv` 保留历史）
- `snowking/index.html`、`snowking/style.css`：在标题页卡片底部增加返回首页链接 `../`（开玩后随标题层隐藏，不影响 9:16 游戏录屏）
- `index.html`、`home.css`：新建 90 年代复古个人主页（深蓝星空底、荧光绿/亮黄/品红/青色高饱和配色、立体斜边表格框、纯 CSS 跑马灯、彩虹分割线、内联像素风北极狐 SVG、施工中警示条、纯本地 `localStorage` 访客计数器、88×31 复古徽章、手机端响应式适配）
- `dev-server.js`：重写为同时支持 `/` 与 `/snowking/`，补全 `.jpeg`/`.gif`/`.webp`/`.ico` MIME、目录无斜杠 `301` 跳转并保留 query string、`HEAD` 请求、路径穿越与隐藏目录（如 `/.git`）`403` 防护
- `README.md`：更新目录结构、`node dev-server.js` 启动说明与 `snowking/` 素材/文案路径

## 3. 测试结果
- `node --check`：`dev-server.js` 与 `snowking/src/{copy,sprites,audio,game}.js` 全部通过（exit 0）。
- 本地 `dev-server.js` 全路由与全静态资源 HTTP 校验：共 `39/39` 通过：
  - `GET /`、`GET /home.css` → `200`
  - `GET /snowking` → `301 Location: /snowking/`
  - `GET /snowking?debug=1` → `301 Location: /snowking/?debug=1`
  - `GET /snowking/`、`HEAD /snowking/`、`GET /snowking/index.html`、`style.css`、`src/*.js`、`data/copy.txt` 及 `snowking/assets/` 全部 17 个图片/音频文件 → `200`
  - `GET /.git/HEAD`、`GET /../package.json` → `403`
- 隐私与零外链扫描：无外部 CDN/字体/图片/统计链接，无主身份敏感信息残留（仅存 `dev-server.js`/`README.md` 的本地地址及既有 spec 中的 `flyinghenanese1997.github.io`）。

## 4. 未解决问题 / 待验收
- 待本地浏览器（桌面端与手机端/窄屏）人工预览 90 年代首页排版、跑马灯、配色效果与跳转体验后，再决定是否合入并推送 `main` 发布至 `flyinghenanese1997.github.io`。
- `snowking/src/game.js:776` 既有注释含外设代号字样（本次未改动原逻辑），若需彻底清理可单独确认后处理。
