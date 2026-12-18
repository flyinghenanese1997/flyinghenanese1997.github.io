# 北极宅狐狸个人主页 & 《雪王大战上海滩》

纯静态零构建、零外部 CDN 依赖站点。

## 目录结构
- `/`（`index.html`、`home.css`）：北极宅狐狸（小红书：北极圈废宅狐狸）的 90 年代复古个人主页
- `/snowking/`（`snowking/index.html`、`style.css`、`src/`、`data/`、`assets/`）：9:16 竖屏弹幕空战小游戏《雪王大战上海滩》

## 本地预览
启动零依赖本地预览服务（自动兼容 `/snowking` → 301 `/snowking/`，并支持实时读取 `snowking/data/copy.txt`）：

```powershell
node dev-server.js
# 个人主页：http://127.0.0.1:8765/
# 小游戏：  http://127.0.0.1:8765/snowking/
```

## 自定义《雪王大战上海滩》文案与素材
- 文案与弹幕池：编辑 [`snowking/data/copy.txt`](snowking/data/copy.txt) 中等号右侧文字，保存刷新即生效（保持左侧 ID 不变）。
- 图片与音频素材：按 [`snowking/assets/sprites/README.txt`](snowking/assets/sprites/README.txt) 文件名放入 `snowking/assets/sprites/` 或 `snowking/assets/audio/`。
- 测试快捷栏：游戏右上角点 🛠️ 图标可快速测试道具、Boss 与双结局。
