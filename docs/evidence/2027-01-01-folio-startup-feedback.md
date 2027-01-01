# Folio 启动过渡动画：按用户反馈修正时机、尺寸与卡冈图雅素材（2027-01-01）

本轮只响应用户对 [2026-12-30 启动过渡实现记录](./2026-12-30-folio-startup-transition.md) 的三点反馈。**以下为隔离测试构建、无头 Chrome 渲染与单元测试记录，不是正式发布验收。**

## 1. 反馈与改动

| 用户反馈 | 原行为 | 本轮改动 |
|---|---|---|
| 时机不对：本意是在三次检查之后，而不是覆盖三次检查的界面 | `begin_session` 立即隐藏主窗口并显示覆盖层（Preflight 中性遮罩），本地三次检查界面不可见 | Preflight 期间主窗口保持可见（本地三次检查界面），覆盖层隐藏；`preflight_passed` 确认 `Preflight → FootprintCollapse` 转换成功后才调用 `show_overlay_covering_main()` 显示覆盖层并隐藏主窗口 |
| 大小不对：应是 Folio 窗口大小，不是全屏 | 覆盖层用 `monitor.work_area()` 铺满显示器工作区 | 删除 `work_area()`；新增 `sync_overlay_bounds`，按主窗口 `outer_position()`/`outer_size()` 设置覆盖层位置与尺寸，创建时与每次显示前同步 |
| 卡冈图雅不对：不要背景，仅留存主体 | 参考帧 1238×646 含暗色太空背景与星点，仅靠 6%/8% 边缘淡化融入桌面 | 原帧保留为 `gargantua-source.png`；`scripts/gargantua-cutout.mjs` 用亮度门 120 + 最大连通域 + 128→170 平滑 alpha 生成 RGBA 的 `gargantua.png`；星点与背景完全透明，透明像素 RGB 清零；`splash.js` 去掉着色器边缘系数与 Canvas2D `destination-in` 渐变，纹理自身 alpha 即轮廓 |

涉及文件：

- `folio-desktop/src-tauri/src/startup.rs`：`StartupPhase::presents_overlay`、`begin_session`、`preflight_passed`、`show_main_for_preflight`、`show_overlay_covering_main`、`show_overlay`、`overlay_ready`、`main_should_stay_hidden`、`sync_overlay_bounds`；新增单测 `overlay_is_only_presented_after_preflight_passes`。
- `folio-desktop/src-tauri/src/lib.rs`：去掉 `main_monitor`/`work_area()`，创建覆盖层后按主窗口矩形同步。
- `folio-desktop/src/splash.js`：去掉 WebGL 边缘系数与 Canvas2D `destination-in`；注释改为透明抠图素材。
- `folio-desktop/src/assets/gargantua.png`（替换为抠图）、`folio-desktop/src/assets/gargantua-source.png`（原始参考帧，新增）、`folio-desktop/scripts/gargantua-cutout.mjs`（新增，纯 Node zlib，可重建）。
- `folio-desktop/tests/startup.test.mjs`：新增抠图 alpha 检查、时机/尺寸源码契约检查；旧测试同步更新。
- 证据图：`docs/evidence/2027-01-01-folio-gargantua-cutout.png`（无头 Chrome 的 WebGL2 呼吸态）、`docs/evidence/2027-01-01-folio-gargantua-alpha.png`（抠图叠在透明棋盘上）。

## 2. 本轮实际执行

### 单元与构建

- `cargo test --manifest-path folio-desktop/src-tauri/Cargo.toml --lib startup::tests`：**12 passed / 0 failed**（含新增时机测试）。
- `cargo test --manifest-path folio-desktop/src-tauri/Cargo.toml --lib`：**220 passed / 15 failed / 1 ignored**。15 个失败全部在 `remote::tests::*`，错误均为 `AURAFOLIO_CADDY 不可用：missing-asset-caddy-win32-x64-caddy.exe`（本机未暂存受版本忽略的 Caddy/cloudflared 可执行文件，与启动过渡无关；本轮未改 `remote.rs`）。
- `node --test tests/startup.test.mjs tests/launcher.test.mjs tests/updater.test.mjs tests/window-actions.test.mjs tests/speech-output.test.mjs tests/pet-motion.test.mjs tests/pet-behavior.test.mjs tests/release.test.mjs`：**55 tests / 54 pass / 0 fail / 1 skipped**。
- `node node_modules/vite/bin/vite.js build`：通过；产出 `dist/splash.html` 与带 alpha 的 `dist/assets/gargantua-B39fjkJn.png`（330,927 bytes）。
- `node node_modules/@tauri-apps/cli/tauri.js build --debug --no-bundle --features folio-test-harness`：通过，生成内嵌前端的调试测试程序 `src-tauri/target/debug/folio-desktop.exe`。

### 无头 Chrome 渲染（构建产物）

- 用构建后的 `dist/assets/splash-*.js` 与 `gargantua-*.png` 在 1280×820 视口、伪造 `get_startup_snapshot` 的条件下分别渲染 `BlackHoleBreathing`：
  - WebGL2 路径：主体居中（96 DIP 高），画布其余区域完全透明；截图 `2027-01-01-folio-gargantua-cutout.png` 中只看到 hero 与黑洞主体，没有矩形暗底、星空或边缘方框。
  - Canvas2D 兜底（禁用 webgl2）：同一主体、同一透明度，无矩形背景。
- 同一 harness 的 `FootprintCollapse` 与 `BurstReveal` 截图确认遮罩/孔径仍按既有逻辑工作。

### 隔离桌面冒烟（`folio-test-harness`，不启动真实 Host）

运行环境：Windows 11 单显示器 2560×1440，系统缩放 150%（窗口 DPI 144）；独立设置 `FOLIO_TEST_APP_DATA_DIR`、`FOLIO_TEST_TEMP_DIR`、`FOLIO_TEST_WEBVIEW_DATA_DIR`、`DSH_HOME`、`FOLIO_TEST_STARTUP_FIXTURE=happy`；未触碰真实 `~/.dsh`，未启动官方 Host。

同一次 `happy` 运行中的窗口状态（Win32 `GetWindowRect`，物理像素；两个窗口均为 960,465 1920×1230）：

| 时间（进程启动后） | 主窗口 | 覆盖层 | 对应阶段/含义 |
|---|---|---|---|
| 183–618 ms | 隐藏（已创建） | 未创建/隐藏 | 应用启动 |
| 712 ms | 隐藏 | 隐藏，位置已从默认 380,380 同步到 960,465 | 覆盖层创建后与主窗口同矩形 |
| 1001–1623 ms | **可见** | **隐藏** | Preflight：本地三次检查界面可见，尚未播放动画 |
| 约 1800 ms 起（`preflight_passed` 之后） | 隐藏 | **可见**，同一矩形 | 进入 FootprintCollapse，覆盖的是已通过检查的启动过渡 |
| 约 2970 ms（BurstReveal） | 可见（在覆盖层之后） | 可见 | 主窗口首帧确认与孔径揭示 |
| 约 3348 ms（`crt_start` 之后） | 可见 | 隐藏 | CRT 后处理与接管 |
| 6984 ms | 隐藏 | 隐藏 | 测试 fixture 退出 |

同轮 Rust trace（ms）：`session_started 865`、`overlay_window_created 600`、`overlay_first_paint 692`、`preflight_passed 1676`、`collapse_start 1676`、`breathing_start 2153`、`home_ready_adjudicated 2321`、`singularity_start 2580`、`burst_start 2805`、`main_presented 2827`、`reveal_complete 3081`、`crt_start 3177`、`crt_end/interactive 4283`；最终 `phase=Interactive`、`exit=0`。后续两次同配置 `happy` 运行也都到达 `Interactive`。

真实桌面截图（150% DPI 物理窗口区域）确认：呼吸态黑洞主体直接叠在后方真实窗口内容上，四周透明，没有旧的矩形暗背景；奇点收敛时主体作为同一透明素材缩小。因测试进程由脚本启动，主窗口未获得前景焦点，检查界面被测试机上的其他窗口遮挡，因此未保存三次检查界面的屏幕抓图；其可见性由上述窗口状态采样确认。

## 3. 尚未验证 / 不能据此宣称通过

- 真实官方 DSH Host 与真实首页/插件的端到端联调未执行；证据来自隔离 fixture，不能证明真实首页在全部插件组合下及时满足探针。
- 正式性能门禁（基线机、各 20 次冷/热启动、CPU/GPU/内存/IPC 统计）未执行；本轮 debug 采样仍出现首次配置的坍缩/爆发帧停顿（如坍缩 P95 287ms、爆发单帧 175ms），属于既有性能缺口，本轮未修复。
- 多显示器、100%–200% DPI（本轮仅在 150% 单显示器复核）、WebGL 禁用/context lost 真实触发、减少动效系统策略的人工复核未执行。
- 检查阶段用户拖动/缩放主窗口后，覆盖层只在 `preflight_passed` 显示前重新同步矩形；动画开始后主窗口隐藏且不可交互，没有运行时跟随同步，符合当前流程。
- 未做正式安装包构建、签名、发布或真实安装路径验证；未修改 `RELEASE-0.3.9.md` 等发布记录。
