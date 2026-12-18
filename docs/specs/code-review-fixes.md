# 《雪王大战上海滩》Code Review 修复与上线前收口记录

## 1. 目标
基于 `2fb8b05` 全面 Code Review 结论，在 `/snowking/` 迁移后的代码基线（`5c86a10`）上，集中修复 P0 核心 Bug、P1 移动端/微信与音频兼容性隐患、清理死代码并完成上线前收口（保留第二道双选门 33px 中缝可漏选设计）。

## 2. 改动文件
- `snowking/index.html`：
  - 补齐 `description`、`theme-color`、`og:type/title/description/url/image`、内联 SVG `favicon` 与 `apple-touch-icon`
  - 默认隐藏 `#btn-debug-toggle` 与 `#copy-source-note`（仅 `?debug=1` 可见），标题徽章改为 `9:16 竖屏弹幕空战`
  - 清理已废弃的 `#btn-swing` DOM
  - 统一脚本/样式/资源版本号 `window.APP_VERSION = '20261218d'`
- `snowking/style.css`：
  - 修复手机竖屏（19.5:9 / 20:9）与桌面高屏强制拉伸 Canvas 的问题，全端锁定精确 `9:16` 比例并补齐 `100vh` → `100dvh` 渐进回退
  - 为 `#top-tools`、`#debug-bar`、`#action-pads`、`.skip-btn` 与 `.overlay.end-transparent` 增加 `env(safe-area-inset-*)` 安全区适配
  - 补齐 `-webkit-backdrop-filter` 前缀，清理死样式 `.action-btn.swing`
- `snowking/data/copy.txt` & `snowking/src/copy.js`：
  - 移除死文案 Key `ui_btn_swing`（两边 158 个 Key 100% 同步）
  - `CopyStore.getList` 改为自然数排序（`localeCompare(..., { numeric: true })`）
  - 生产环境按统一 `APP_VERSION` 缓存 `copy.txt`（仅 `localhost` / `?debug=1` 走 `no-store`），增加 3.5s `AbortController` 超时
- `snowking/src/sprites.js`：
  - 新增 `CanvasRenderingContext2D.prototype.roundRect` polyfill，兼容旧版 Android 微信 X5 / iOS 15
  - 仅预加载仓库中实际存在的 16 张图（`AVAILABLE_SPRITES`），消除 11 个首屏 404 请求，统一使用 `APP_VERSION`
  - 用复用离屏 Canvas + `source-atop` 替代 `ctx.filter` 实现受击闪白（全端 iOS/微信兼容且避免滤镜掉帧）
- `snowking/src/audio.js`：
  - 仅探测已存在的 `ye_shanghai.mp3`（消除 `oh_susanna.mp3` 404），`error` 事件自动回退合成演奏
  - 静音仅暂停不归零 `currentTime`，新增 `getCustomTrackState()` 配合第 1 格切格，监听 `visibilitychange` 切后台自动暂停/回前台续播
  - 接入 `masterGain + DynamicsCompressorNode` 防爆音限幅、缓存插塔褐噪 `AudioBuffer`、对高速连射 `snowball`/`peach`/`enemyPop` 音效做节流
- `snowking/src/game.js`：
  - 修复 Boss P1→P2 激光未重置（消除二阶段幽灵激光）与激光判定上沿对齐 `b.y + 80`
  - 修复 Boss 血量优先判击杀、独立阶段转场避免跳阶段、P2 强刷广州塔后重置 `cantonDropCd = 9.5`、阿姆斯特朗炮禁止屏外偷 Boss 血
  - 修复多指触控 `pointerId` 追踪、`setPointerCapture` 容错、微信防下拉回弹 `touchmove` 拦截，以及低帧率 2× 子步防大裤衩高速穿弹（大裤衩阻尼 `4.1 → 5.6`）
  - 修复 `resetGame` / `window.blur` / `visibilitychange` / `startVictory` / `startLose` / 调试按钮状态残留
  - 首屏非阻塞启动（先用内置默认文案立即可见，异步热更新 `copy.txt`）
  - 插塔震动与音效对齐 `t = 2.98s` 触地瞬间，背景增加 16px–20px overscan 防震屏露黑边
  - 粒子/子弹/弹幕加数量上限并合并粒子渲染 `save/restore`；开场美漫网点改为离屏 `CanvasPattern` 缓存 + 气泡分行缓存
  - 清理死代码（`btnSwing`、`fulushou`/`guangxi` 未使用拾取分支、ES2020 可选链、注释外设代号），仅 `?debug=1` 开启调试工具栏

## 3. 测试结果
- `node --check`：`dev-server.js` 与 `snowking/src/{copy,sprites,audio,game}.js` 全部通过（5/5）。
- 文案一致性：`snowking/data/copy.txt` 与 `snowking/src/copy.js` 均为 158 Key，0 差异、0 缺失引用。
- 静态与隐私扫描：`ctx.filter=` / `btnSwing` / `?.` / 敏感身份关键词全仓 0 命中。
- 本地 `dev-server.js` HTTP 校验：`28/28` 全通过（0 个 404）。
- 内置浏览器真机比例与全流程冒烟测试（`http://127.0.0.1:18766/snowking/` 与 `?debug=1`）：
  - 0 console error，24/24 网络请求 HTTP 200（0 个 404）。
  - 桌面端（`862×722`）画布比例 `0.562500`，手机端（`393×852`）画布比例 `0.562507`（精准 9:16，无拉伸）。
  - 普通入口隐藏 `#btn-debug-toggle` 与 `#copy-source-note`，`#btn-swing` DOM 数为 `0`。
  - `?debug=1` 正常展开调试栏，四格漫画 → 跳 Boss → 隐藏郑州结局 → 从结算页切上海结局全流程无报错。

## 4. 未解决问题 / 后续项
- 老大提及的“文案文档新增 comments”在本机 `文案表.md`（mtime `2026-12-17 23:48`）、`snowking/data/copy.txt` 及 Google Drive 评论区均未检测到新记录，待老大保存/提交评论内容后再补落一轮。
- 剩余 11 张可选精灵图待补齐时，将其 ID 加入 `snowking/src/sprites.js` 的 `AVAILABLE_SPRITES` 并压缩体积。
- 实机 iOS / Android 微信内置浏览器体验仍待推上 `flyinghenanese1997.github.io` 后真机验收。
