# Folio Windows 启动过渡动画实现记录（2026-12-30）

> 2027-01-01 按用户反馈修正了三处行为：动画改到 L1–L3 三次检查通过之后（Preflight 期间主窗口显示本地检查界面、覆盖层隐藏）、覆盖层改为主窗口同位置同尺寸（不再铺满显示器工作区）、卡冈图雅改为透明抠图（去掉太空背景与星点）。见 [启动过渡反馈修正](./2027-01-01-folio-startup-feedback.md)。本文件保留 2026-12-30 的实现与采样记录；其中“Preflight 隐藏主窗/覆盖层铺满工作区/参考帧带背景及边缘淡化”的描述已被替代。呼吸参数也在后续调慢：周期 2.8s → 5.6s、缩放/亮度幅度 ±6% → ±4%，见 [呼吸周期与幅度调整](./2027-01-01-folio-gargantua-breathing-tuning.md)。

本轮按 [启动.txt](</E:/aura/aura-folio/启动.txt>) 实现启动过渡的 Rust 权威状态、独立覆盖层、就绪探针与测试接缝。**以下均是开发中的实现与当前机隔离冒烟记录，不是正式发布验收。**

## 1. PreflightGate(L1–L3) 的代码映射

未新增、未改写版本/依赖检查语义。现有 `Launcher` 启动链对应为：

| 层 | 现有实现 | 内容 |
|---|---|---|
| L1 核对官方 DSH | `Launcher::run` 的只读检查 | `host::try_find_hosts`；`dsh_setup::probe`/`classify` 版本与兼容范围 |
| L2 装载 Folio 增强 | `Launcher::continue_launch` | profile 迁移、`bootstrap::bootstrap`、`profile_defaults::apply_once` |
| L3 启动并连接 Host | `Launcher::spawn_host` 等待官方 URL | 只派生一个自有 Host，解析 loopback 地址 |

只有 L1–L3 全部走完、Host 已给出地址时才调用 `StartupCoordinator::preflight_passed`，隐藏主窗随即导航到官方页面，覆盖层进入 FootprintCollapse；20 秒首页超时从该时刻计时。在此之前任何失败、已有 Host、升级分支都会中断覆盖层并回到原有本地恢复界面。

## 2. 实现内容

- `src-tauri/src/startup.rs`：`StartupPhase`、`StartupMachine`（注入时钟，纯状态机）、`StartupCoordinator`、20 秒 `home_ready` 超时、400ms 最小呼吸驻留、阶段超时与幂等上报校验。
- `get_startup_snapshot`、`report_home_ready`、`report_main_presented`、`report_reveal_complete`、`report_crt_complete` 与补充的 `report_phase_complete`、`report_crt_armed`、`startup_overlay_ready`、`report_overlay_cleared`、`get_startup_trace`。
- 应用命令已纳入 Tauri app ACL（`build.rs` + 各 capability）。官方 loopback 页面仅获准快照与主窗口自己的上报；覆盖层不能上报首页就绪、主窗口首帧或 CRT 完成。
- `src-tauri/src/startup/probe.js`：主窗口注入探针，只在 loopback 官方页面运行；以官方 BootPage 的 `[data-dsh-boot]`/`[data-dsh-boot-spinner]` 生命周期（`BootHandoff` 移除 boot 节点）作为已挂载/水合交接证据，并结合 `/` 路由、可交互 DOM、`document.readyState`、字体与图片完成判断；不依赖单个首页控件选择器。
- `splash.html` + `src/splash.js`：独立覆盖层前端。中性遮罩、视觉占位坍缩（340ms）、WebGL2 黑洞 + Canvas2D 兜底、2.8 秒呼吸、奇点收敛（200ms）、径向孔径揭示（240ms）与 `prefers-reduced-motion`/远程/省电降级。覆盖层只读快照，不裁决就绪。
- 黑洞外观已按用户提供的卡冈图雅参考帧替换：`src/assets/gargantua.png`（1238×646）作为 WebGL2 纹理 1:1 采样，Canvas2D 兜底直接 `drawImage`；绘制高度 96 DIP（光环约 72 DIP），呼吸阶段只做 ±6% 缩放与亮度调制，奇点沿用同一纹理缩小；仅对外缘 6% 横向、8% 纵向做透明淡出以融入桌面，不再使用程序化着色器近似盘面/光环。无头 Chrome 对构建产物的 `BlackHoleBreathing` 截图见[启动覆盖层截图](./2026-12-30-folio-gargantua-screenshot.png)。
- CRT 在主窗口真实 `#root` 上施加灰度滤镜与独立扫描线/噪声/滚动条/暗角/辉光层，并启用 `inert` + `pointer-events` 输入门禁；结束后 100ms 交叉淡出并清理全部类名、样式、节点和定时器。
- 主窗口与覆盖层都使用隔离的 WebView 数据目录；覆盖层透明无边框置顶、跳过任务栏、不可缩放/关闭、`WS_EX_NOACTIVATE`、鼠标穿透。
- `folio-test-harness` 下的隔离本地 HTTP 假首页（`FOLIO_TEST_STARTUP_FIXTURE=happy|no-boot|never-ready`）不会启动任何 DSH Host。
- 帧统计：覆盖层在坍缩/呼吸/奇点/爆发揭示各阶段采集 rAF 帧间隔，按最近秩计算 P50/P95/P99、最大帧、>50ms 帧数、长任务数并上报 `report_metrics`；主窗口采集 CRT 阶段同样统计。Rust 只接收当前会话、已知阶段、有限非负值的指标并记入 `StartupPhaseMetrics`。

## 3. 本轮实际执行

- `cargo test --manifest-path folio-desktop/src-tauri/Cargo.toml --lib startup::tests`：11 passed。
- `node --test folio-desktop/tests/startup.test.mjs folio-desktop/tests/updater.test.mjs`：18 passed。
- `pnpm test`（folio-desktop，全量前端测试）：52 passed / 1 failed。失败项为既有的 `tests/dafeiyu-ui.test.mjs` 中 “DafeiyuApp keeps in-flight operator and draft state across close confirmation” 等待 `.operator-button` 超时；本轮未改该窗口 UI/脚本或该测试，单独重跑仍复现，未把它当作通过。
- `cargo check --manifest-path folio-desktop/src-tauri/Cargo.toml`（无 harness feature）：通过（仅既有未使用字段警告）。
- `pnpm build`（folio-desktop）：通过，生成 `dist/splash.html` 与独立资源。
- 隔离桌面冒烟（`folio-test-harness` 调试构建 + 本地 Vite 开发服务 + 假首页）：
  - `happy`：Preflight → FootprintCollapse → BlackHoleBreathing → 就绪裁决 → SingularityConverge → BurstReveal → CrtPostProcess → Interactive。
  - `FOLIO_TEST_REDUCED_MOTION=1` + `happy`：跳过黑洞/爆发/CRT，仍完成权威阶段到 Interactive。
  - `never-ready`：约 20 秒触发 `home_ready_timeout` → Fallback，日志确认主窗口返回本地 Folio 恢复壳。
- 以上每次运行均设置独立 `FOLIO_TEST_APP_DATA_DIR`、`FOLIO_TEST_TEMP_DIR`、`FOLIO_TEST_WEBVIEW_DATA_DIR`、`DSH_HOME`，且未启动真实 Host、未触碰真实 `~/.dsh`。
- 覆盖层窗口也显式使用同一隔离 WebView 数据根（不是浏览器默认共享目录）。
- `pnpm tauri build --debug --no-bundle --features folio-test-harness`：生成内嵌前端的调试测试程序；不启动 Vite、不依赖开发端口完成 `happy` 冒烟，验证了覆盖层本地来源的 ACL 与独立 `splash.html` 打包结果。
- 最近一次 `happy` 的 Rust trace（毫秒，当前机调试构建）：`overlay_window_created 628`、`overlay_first_paint 934`、`preflight_passed 1722`、`breathing_start 2273`、`home_ready_adjudicated 2301`、`singularity_start 2683`、`burst_start 2928`、`main_presented 2985`、`reveal_complete 3275`、`crt_start 3364`、`crt_end/interactive 4472`。
- 另在优化 release 测试构建的一次全新隔离配置冒烟中观察到坍缩 P95 262.5ms、爆发 250ms 单帧，说明首次配置停顿并非仅调试构建现象；仅单次观察，未做 release 冷/热矩阵。

### 当前机重复采样（内嵌前端调试构建，不是正式验收）

当前机：Windows 11 专业版 10.0.26300，i7-12700H（14 核 20 线程），15.7 GB RAM，RTX 3060 Laptop，2560×1440@160Hz，96 DPI。**不符合规格基线机（4 核 / 8GB / 集显 / 1080p@60Hz）**，以下只用于发现退化与验证埋点。

隔离口径：`cold` = 每次进程启动都使用全新的临时 appdata/WebView 配置目录（相当于首次配置）；`hot` = 先预热一次后复用同一隔离配置目录。它不是规格要求的 OS 冷/热缓存与 20 次统计。

- 3 次 `cold` + 3 次 `hot` 全部到达 `Interactive`。
- `hot` 3 次：Rust trace 坍缩 372–405ms（动画常量 340ms + 派发/轮询）、奇点 207–243ms、`main_presented` 距 BurstReveal 开始 38–41ms、`main_presented` 到 `reveal_complete` 250–254ms、CRT 1104–1111ms。帧统计：坍缩/呼吸/奇点/爆发/CRT 的 P95 均 6.3–12.5ms，最大帧 18.8ms，>50ms 帧 0，长任务 0。
- `cold` 3 次：时间线均完成（坍缩 481–519ms、`main_presented`→揭示 272–291ms、CRT 1105–1110ms），但**帧统计仍有明显首次配置停顿**：坍缩阶段仅 4 帧、P95 275–294ms、>50ms 帧 2；爆发揭示仅 1 帧间隔、P95 256–269ms；CRT 每次有 1 帧 100–125ms；两次呼吸阶段出现约 50ms 帧与 1 个长任务。**按规格帧门禁，这组 cold 数据不通过。**

定位实验（均已回退，不留在最终代码）：`no-boot` 静态页面与 `never-ready` 完全不水合页面的冷配置同样复现坍缩停顿；400ms 隐藏主页稳定等待、先导航后文档就绪再坍缩、Preflight rAF 预热、透明预热坍缩/揭示绘制路径都没有消除停顿。可排除假首页水合替换和单纯时序重叠；剩余怀疑集中在全新 WebView2 配置下透明窗口首次栅格化/合成初始化，尚未证实或修复。

## 4. 尚未验证 / 不能据此宣称通过

- 真实官方 DSH Host 与真实首页/插件的端到端联调未执行：本机存在单 Host 约束，本轮遵守不并行启动。当前证据来自隔离假首页，不能证明真实首页的所有插件组合都会及时满足探针条件。
- 正式性能门禁未执行：规格要求的基线机、20 次冷启动 + 20 次热启动、CPU/GPU/内存/IPC 统计、转圈可见帧高帧率屏幕捕获均待做。当前 trace 时间包含轮询/主线程调度，不等于纯视觉动画时长，不能直接当验收值。当前机全新配置（cold）采样已观察到首次配置的 256–294ms 帧停顿，属于尚未解决的性能缺口。
- 多显示器、100%–200% DPI、4K、WebGL 禁用/context lost 真实触发、减少动效的系统级远程桌面/省电策略、透明窗口 DWM 合成与鼠标穿透的人工/逐帧复核未完成。
- 未做正式安装包构建、签名、发布或真实安装路径验证；Tauri app ACL 改动在默认/发布构建的完整 UI 路径（本地恢复壳、更新窗、大肥鱼窗口）只做了代码与静态测试核对，尚未逐窗桌面复核。
- 未做 CR 视觉美学验收；WebGL shader 在真实 GPU 上的质量/帧耗时待基线机测量。
