# 三阶魔方零基础入门指南（3D 交互式层先法 + 填色一键求解器）

面向零基础小白的三阶魔方分步学习与求解网站，采用「白底黄顶 · 七步层先法（LBL）」，内嵌基于 `cubing.js`（`<twisty-player>`）的可交互 3D 魔方演示器及本地静态托管的 `cubejs` Kociemba 求解引擎。

## 功能特点
- **第 0 课 · 符号实验室**：点击 `R / R' / U / U' / F / F' / L / L'` 等按钮，3D 魔方实时慢动作演示，鼠标可 360° 拖动观察。
- **7 步层先法分情况演示**：从底层白十字（小花法）到顶层三棱换，每一步支持切换不同初始形态，并提供 0.5x 极慢速跟练。
- **3D 填色一键求解器**：支持 2D 展开图涂色（6 色实时 `9/9` 计数、中心块锁定、物理无解自动校验），Web Worker 后台计算 20 步内还原公式，联动 3D 魔方慢放与中文逐步骤清单。
- **小白卡点排查**：每步附带高频翻车问题解答及魔方装错无解自查方法。
- **本地学习打卡**：自动记录已掌握的章节（`localStorage`）。
- **一页公式速查卡**：支持弹窗 3D 预览及一键打印（`Ctrl + P`）。

## 本地运行

```powershell
cd d:\work\projects\rubiks-cube-guide
python -m http.server 8765
```

浏览器访问 `http://localhost:8765`。

## 参考开源项目
- [cubing/cubing.js](https://github.com/cubing/cubing.js) — 开源 3D 魔方渲染与动画引擎
- [ldez/cubejs](https://github.com/ldez/cubejs) — 纯 JavaScript Kociemba 三阶魔方求解库
- [ychenzgithub/RubiksCube](https://github.com/ychenzgithub/RubiksCube) — 面向新手的低记忆负担层先法教程参考
