# 雪王大战上海滩（9:16 竖屏空战 MVP 原型）

纯前端零构建 HTML5 Canvas 原型。

## 本地运行
推荐开本地静态服务（可实时读取 `data/copy.txt` 文案改动）：

```powershell
python -m http.server 8765
# 浏览器打开 http://localhost:8765
```

也可直接双击 `index.html` 预览（此时自动回退内置默认文案）。

## 自定义文案
直接编辑 [`data/copy.txt`](data/copy.txt) 中等号右侧的文字，保存后刷新页面即可生效（保持左侧 ID 不变）。

## 替换地标与角色图片
把透明底 PNG 按文件名放进 `assets/sprites/`（清单见 [`assets/sprites/README.txt`](assets/sprites/README.txt)），刷新即自动替换占位方块。

## 测试快捷栏
游戏右上角点 🛠️ 图标，可一键测试：刷广州塔、刷福禄寿（寿桃）、发射阿姆斯特朗回旋加速炮、直跳东方明珠 Boss、直接预览郑州结局。
