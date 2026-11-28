# 反馈第二轮：项目栈偏移 + 字体（build 15）

## 1. 项目栈偏右 — 已修

**原因**：`main` 面板的宿主已经给单元格做了内边距，我们的面板又加了
`padding: 20px 24px`，于是整块内容比官方面板向右多出 24px —— 就是那"一点点"。

**修法**：横向内边距归零，纵向保留 20px（`padding: '20px 0'`）。

验证：面板内容左缘从 x≈122 移到 x≈118（预览像素，1073 宽），与侧栏列对齐。

## 2. 字体：UI 用更纱黑体，对话区用 Sarasa Term — 已接上

本机已安装（`C:\Windows\Fonts`）：

```
SarasaGothicSC-Regular/Bold/Italic/BoldItalic.ttf   → "Sarasa Gothic SC"
SarasaTermSC-Regular/Bold/Italic/BoldItalic.ttf     → "Sarasa Term SC"
```

实现（`packages/theme/client.js`）：

- 官方排版全部由两个 CSS 变量派生（已从 `dsh-client-ui-theme` 源码确认）：
  - `--dsw-font-family`（正文/Markdown 的基础族）
  - `--dsw-font-markdown-code-font-family`（代码族）
  - `--ds-font-family-code`（旧名，部分组件仍读）
- 主题引擎用**行内样式**写这些变量，样式表会输；因此我们同样用
  `documentElement.style.setProperty(..., 'important')` 写，并在 1.5s 节拍里重申一次。
- 对话区：找到输入框（contenteditable / textarea）最近的、可纵向滚动且高度 > 240px 的祖先，
  打上 `aurafont-term`；该类只对**容器自身**设 font-family 并覆盖上述变量——图标、代码块等
  自带字体声明的元素不受影响。

**实测**（设置 → AuraFolio → 诊断）：

```
字体: "Sarasa Gothic SC", "Sarasa UI SC", "更纱黑体 SC", system-ui, -apple-system, "Segoe UI", sans-serif
对话区字体: 未命中（打开一个会话后生效）
```

UI 侧已生效（computed 值就是我们的族）。对话区需要**打开一个会话**才会出现输入框，届时
1.5s 内自动打标；在隔离 home 里无法创建会话（双 Host → 403），所以这一半留给用户在真实
home 里确认（诊断行会显示 `Sarasa Term`）。

## 3. 顺带

- 不再打印调试用的 `console.info`（桥只收 error/warning，打印也没用）。
- 打包 build 15。

## 待用户确认

- 项目栈现在是否与官方面板对齐；
- 打开一个会话后，对话区是否变为 Sarasa Term（设置诊断行会显示）。
