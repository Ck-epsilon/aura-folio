# 笔记面板顶部按钮被窗口拖动层遮挡（2027-01-01）

用户报告「新建笔记」按钮的触发区域异常：鼠标要移到按钮底部才会触发。根因在 Folio Desktop 注入官方页的窗口 chrome 脚本，不在笔记插件的点击逻辑。**本轮为源码与无头浏览器复验，未替换或重启本机正在运行的 Folio 安装。**

## 根因

`folio-desktop/src-tauri/src/window_chrome/chrome.js` 的 `installReservations()` 原本只把满足 `top <= 1` 且 `bottom <= 80` 的可见 `header` 认作官方顶栏，并把其他情况标成 `data-folio-window-no-header`，显示高度 38px 的透明 fallback 拖动层（`z-index: 2147483645`，覆盖视口顶部、右侧留 140px）。

笔记面板的 `<header class="auraf-notes-top">` 贴住视口顶边，但标题区实际高约 **91.6px**（kicker 15px + 标题 29.4px + 副标题行 + 上下 padding 25px），超过 80px 上限。于是笔记页被误判为「没有顶栏」：

- fallback 拖动层显示，占据 y=0–38；
- 「＋ 新建笔记」按钮位于 y=14–44，按钮中心（y=29）和 3/4 高度（y≈36.5）的命中目标都是 `#folio-shell-drag-fallback`；
- 只有底部 y=38–44 这 6px 能命中按钮。

用真实 `chrome.js`/`chrome.css` 与 `packages/notes/client.js` 的 CSS/顶栏结构在无头 Chrome（1910×990 视口）测得：

| 项目 | 修复前 | 修复后 |
|---|---|---|
| `header` 高度 | 91.64px | 91.64px |
| `data-folio-window-no-header` | true | false |
| fallback 显示 | block（y=0–38） | none |
| 按钮中心命中 | `folio-shell-drag-fallback` | `new-note` |
| 按钮底部命中 | `new-note` | `new-note` |
| 顶栏属性 | 无 | `data-folio-window-reserve="gutter"`、`data-tauri-drag-region="deep"` |
| 顶栏右内边距 / 操作按钮右缘 | 18px / 1892px | 160px / 1750px（窗口按钮从 x=1778 开始） |

## 改动

- `folio-desktop/src-tauri/src/window_chrome/chrome.js`：顶栏资格去掉 `r.bottom <= 80` 高度上限；任何贴住视口顶边、水平完全落在视口内的可见 `header` 都算顶栏，照常加 160px gutter 和 `data-tauri-drag-region="deep"`。按钮、链接、输入框仍由 Tauri 原生 drag 处理器跳过，空白处拖动窗口。
- `folio-desktop/src-tauri/src/window_chrome/chrome.css`：只更新 fallback 注释，明确高顶栏也算顶栏。
- `folio-desktop/DESIGN.md`：同步顶栏资格与 fallback 的说明。
- `folio-desktop/tests/window-chrome.test.mjs`：用真实 `chrome.css`/`chrome.js` 在无头 Chrome 中覆盖三种页面：
  - 92px 高顶栏：fallback 隐藏、顶栏有 gutter/drag、按钮中心和底部都命中按钮、按钮右缘在窗口控制按钮左侧；
  - 48px 短顶栏：保持原有规避与可点行为；
  - 完全没有 `header`：fallback 仍显示（y=0–38），保留加载/错误页的拖动能力。

  该用例在旧逻辑下会失败（高顶栏用例在 `noHeaderFlag` 处断言失败），说明它能捕获本次回归。
- `folio-desktop/package.json`：把新测试加入 `pnpm test`。

## 验证

在候选来源树的 `folio-desktop` 下：

- `node --test tests/window-chrome.test.mjs` → **3 pass / 0 fail**（修复版）；临时恢复旧判断时同一用例 **2 pass / 1 fail**。
- `pnpm test` → **61 tests / 60 pass / 0 fail / 1 skipped**。跳过项是本地不存在冻结 0.3.1 生产资产时的既有验签测试。
- 上述无头复验使用与 `packages/notes/client.js` 相同的笔记顶栏 CSS 与 DOM 结构，视口 1932×1088（内视口 1910×990），与用户当前最大化窗口一致。

## 未验证

- 未构建、安装或重启 Folio Desktop，因此未在真正带 Tauri 原生拖动监听的 live 窗口里人工点击「新建笔记」。本机已安装的 0.3.10 `folio-desktop.exe` 内仍嵌旧脚本；本轮未改动该安装。渲染、命中与窗口控制避让由无头 Chrome 中的真实注入脚本验证，Tauri drag 对按钮的忽略由框架既有行为保证。
- 未跑 Rust `cargo test` 构建；本轮只改被 `include_str!` 嵌入的 JS/CSS 与文档/测试，Rust 代码未改。
