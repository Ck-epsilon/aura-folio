# Folio 启动卡冈图雅改用 HinaAyanami 着色器（2027-01-02）

用户反馈旧卡冈图雅「太丑」，并在候选素材中选定
[HinaAyanami/gargantua-webgl](https://github.com/HinaAyanami/gargantua-webgl)。
本轮把启动覆盖层的 WebGL2 路径从「旧参考帧抠图纹理」换成该仓库的实时
光线步进着色器，并重做 Canvas2D 兜底图。**以下为隔离构建、无头 Chrome 与
单元测试记录，不是正式发布验收；未构建安装包、未运行真实桌面应用。**

## 1. 来源、许可与改动边界

- 上游：`HinaAyanami/gargantua-webgl`，MIT License，
  Copyright (c) 2026 HinaAyanami；取用文件 `blackhole.html`，提交
  `b6b9eb4b6d24fbbe0accbd122084a5089e743923`（下载文件 SHA-256
  `3dfffdcc1a1eef66dd4198a453a65ce3cfc674c59f119dbb8d896edc7453f5c3`）。
- `folio-desktop/src/gargantua.js`（新增）保存改编后的顶点/片元着色器、
  96 DIP 高度、3.0 宽高比、步数 220、盘内/外半径 3/15、曝光 0.85、FOV 42°
  和固定相机（yaw 0.55、pitch 0.16、dist 33）。相对上游的修改：
  - 去掉星场/星空，天空像素 `alpha = 0`；被视界捕获的像素 `alpha = 1`，
    因此主体在没有矩形底板的情况下叠加在任意背景上。
  - 只绘制居中画框（`uImageHeight × uAspect × uScale`），框外直接透明；
    相机距离由 42 改为 33，保证吸积盘与上下透镜弧完整落在透明边距内。
  - `uTime` 驱动吸积盘细节缓慢转动，`uBright` 驱动亮度呼吸，`uScale`
    驱动原有缩放呼吸与奇点收敛。
  - 输出改为预乘 alpha，并把 `max(coverage, max(rgb))` 作为 alpha，使
    超出吸收覆盖率的发光也能随 alpha 保存进 PNG，从而让 Canvas2D 兜底
    在任意底色上与 WebGL 的叠加结果一致（不会因反预乘被截断）。
  - 测地线积分、吸积盘采样、多普勒/红移、ACES 色调映射与 gamma 沿用上游。
- `folio-desktop/src/splash.js`：WebGL2 路径不再创建纹理、不再等待 PNG
  加载，改为逐帧提交上述 uniform；`drawBlackHole` 的呼吸周期（5600 ms）、
  振幅（0.04）、坍缩/奇点/爆发阶段和 `webglcontextlost` 回退逻辑保持原样。
  Canvas2D 兜底仍用 `drawImage(gargantuaImage)` 与 `brightness()` 滤镜。
- `folio-desktop/src/assets/gargantua.png`：替换为同一着色器在透明背景下
  预渲染的 **1152×384 RGBA**（4 像素/ CSS 像素）兜底图；旧的
  `gargantua-source.png` 与 `scripts/gargantua-cutout.mjs` 已删除。
  新 `folio-desktop/scripts/gargantua-render.mjs` 从 `src/gargantua.js` 取
  着色器和相机，用本机无头 Chromium（`CHROME_PATH` 或自动查找 Chrome/Edge）
  的 WebGL2 上下文渲染并反预乘编码成 PNG；重建结果与仓库内 PNG 字节一致
  （SHA-256 `80f097d2750457242e76ba00df09afd4e19b4fc8bd8860787e95569089660cc0`）。
  该脚本是开发工具，不参与启动或打包构建。
- `folio-desktop/THIRD_PARTY_NOTICES.md`（新增）：MIT 全文、上游提交与
  修改说明；已加入 `src-tauri/tauri.conf.json` 的 `bundle.resources`，
  安装后随应用资源分发。
- `folio-desktop/tests/startup.test.mjs`：更新资产尺寸/透明分布断言，新增
  对共享着色器模块、许可文件、资源打包与兜底生成脚本的检查；旧抠图相关
  断言与文件引用移除。

## 2. 本轮实际执行

### 单元测试与构建

- `node --test tests/launcher.test.mjs tests/window-actions.test.mjs
  tests/updater.test.mjs tests/release.test.mjs tests/speech-output.test.mjs
  tests/pet-motion.test.mjs tests/pet-behavior.test.mjs tests/dafeiyu-ui.test.mjs
  tests/startup.test.mjs`：**58 tests / 57 pass / 0 fail / 1 skipped**。
  跳过项是既有的 `if local frozen 0.3.1 production assets exist, their public
  signature and metadata verify`（本机缺少该冻结资产前提）。
- `node .../vite/bin/vite.js build`：通过，73 个模块；`dist/splash.html`、
  `dist/assets/splash-C7rWUC_1.js`（20.51 kB，含新着色器）与
  `dist/assets/gargantua-BGI3GlhI.png`（412.37 kB）生成成功。
- 未运行 `cargo test`、Tauri debug/正式构建或安装包构建；`tauri.conf.json`
  的资源新增未经打包器实际验证。

### 无头 Chrome（构建产物 + 模拟快照）

环境：Chrome 159.0.8154.113 无头模式，SwiftShader 软件 ANGLE
（`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`），
本地 HTTP 服务 `folio-desktop/dist`，新文档脚本注入
`window.__TAURI_INTERNALS__.invoke`，`get_startup_snapshot` 恒返回
`{ session_id: 7, phase: 'BlackHoleBreathing', main_presented: false,
reduced_motion: false, ... }`；视口 1280×820。截图使用透明默认底色，
再用深/蓝/浅底色合成展示；没有读取真实 Tauri/Host。

| 路径 | 结果 |
|---|---|
| WebGL2，DPR 2 | `splash-gl` 显示、`splash-hole2d` 隐藏；`gl.getError() = 0`；GL 画布 2560×1640；截图 alpha 内容框 509×162 物理像素（约 255×81 CSS，随呼吸缩放变化），四角 alpha 全 0，98.9% 像素完全透明。 |
| WebGL2，DPR 1 | 同上，GL 画布 1280×820；内容框 272×86 CSS，四角 alpha 全 0；无矩形底板、星点或方框边。 |
| Canvas2D 兜底（`getContext('webgl2')` 返回 null） | `splash-gl` 隐藏、`splash-hole2d` 显示；内容框 274×87 CSS，四角 alpha 全 0；与 WebGL 截图在同一深色背景下平均每通道绝对差 **0.083/255**（呼吸相位不同导致微小差异），肉眼观感一致，无空白帧。 |
| 运行中 `WEBGL_lose_context.loseContext()` | 约 700 ms 后 `splash-gl` 隐藏、`splash-hole2d` 显示，截图内容框 256×82 CSS，四角透明；`gl.isContextLost() = true`、`gl.getError() = 37442`（CONTEXT_LOST_WEBGL）。 |
| 渲染成本采样（软件 ANGLE，2x DPR） | 页面呼吸循环期间额外 rAF 采样：**5 帧 / 约 2012–2322 ms（约 2–2.5 fps）**。这是纯 CPU 软件光栅化结果，不能代表真实 GPU；但说明 220 步光线步进比旧纹理采样明显更重，真实硬件性能门禁尚未执行。离屏对比显示步数降到 160/180 时与 220 步平均每通道差仅 0.04/0.02（/255），若实机吃力可下调。 |

### 截图证据

- [2027-01-02-folio-gargantua-hina-webgl2.png](./2027-01-02-folio-gargantua-hina-webgl2.png)：构建产物 WebGL2 呼吸态，1280×820，深色 `#0c0b09` 合成（覆盖层实际背景透明）。
- [2027-01-02-folio-gargantua-hina-fallback.png](./2027-01-02-folio-gargantua-hina-fallback.png)：禁用 WebGL2 后的 Canvas2D 兜底，1280×820。
- [2027-01-02-folio-gargantua-hina-context-lost.png](./2027-01-02-folio-gargantua-hina-context-lost.png)：运行中失去 WebGL 上下文后的兜底，1280×820。
- [2027-01-02-folio-gargantua-hina-detail.png](./2027-01-02-folio-gargantua-hina-detail.png)：2x DPR 截图中心 680×340 区域，依次叠在深色 `#0c0b09`、蓝色 `#2a4a7a`、浅色 `#f2efe8` 上，用于检查透明天空、发光 alpha 与边缘。

观感：左侧/上方大透镜弧、下方小透镜弧、右侧亮环和中间的黑色事件视界均
完整；吸积盘呈金棕到暗红的径向色带和湍流纹理，不再只剩一个发白小环。
`repo` 中旧证据（`2027-01-01-folio-gargantua-cutout.png`、
`...-alpha.png`、`...-breathing-tuning.md`）描述的是上一版抠图实现，保留为
历史记录，未改动。

## 3. 尚未验证 / 不能据此宣称通过

- 真实 Tauri `splash-overlay` 窗口（WebView2）、真实 GPU 与真实桌面叠加：
  未运行。无头 Chrome 的透明截图与合图只是等效验证；软件 ANGLE 的
  2 帧级采样不构成硬件性能结论。
- 正式安装包构建、签名与 `THIRD_PARTY_NOTICES.md` 资源实际落盘位置未验证；
  未改动 `RELEASE*.md` 等发布记录，也未发布。
- 真实桌面 100%–200% DPI、多显示器、减少动效策略、Hardware WebGL 被禁用
  时的行为未在真实应用复核；无头环境仅覆盖 DPR 1/2 与显式禁用 WebGL2。
- 启动阶段时序（FootprintCollapse→Breathing→SingularityConverge→BurstReveal）
  未在本轮重新截图逐阶段复核；`startup.test.mjs` 对既有阶段与时序契约的
  断言全部通过。真实 Host 首页就绪探针的端到端联调未执行。
- 本机 `folio-desktop/node_modules` 在主 checkout，worktree 内用 junction
  指向主 checkout 的 `node_modules` 完成构建；该 junction 未提交，结束前会
  移除。构建产物 `dist/` 亦未提交。
