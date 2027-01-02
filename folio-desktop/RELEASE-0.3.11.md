# Folio Desktop 0.3.11

这是 Folio Desktop 0.3.10 之后的一次公开更新。Folio 继续作为官方 DeepSeek Harness（DSH）Web 的 Windows 桌面入口：官方 Host 负责对话、工具、权限、会话、模型和插件加载，Folio 负责桌面窗口、生命周期、托盘、手机通路、更新与随包增强。本版保持与 **DSH 0.4.0-rc.2** 的精确兼容配对不变。

## 更新入口与 DSH 升级恢复

- 官方主视图右下角新增只读的「新版本」入口：仅在安装版且已确认存在可用更新时显示，无更新或便携版隐藏；悬浮或键盘聚焦显示版本与发布说明（最多 600 字），支持 Esc 与外部点击关闭，窄窗上移并遵循 reduced-motion。点击只打开既有 Folio 更新窗，下载、验签与安装仍需在更新窗内明确确认，入口不直接写入 DSH 或 Folio 数据。
- 官方页 capability 只新增 `allow-update-entry-status` 与 `allow-update-entry-open`，仍限定 `main` 窗口、`local:false` 与 loopback 来源；不授予 updater 状态/动作、下载器或启动器权限。发布说明由更新徽标持久化，并在写入与读回时净化、截断。
- 加强 DSH 破坏性升级失败时的恢复：完成快照与 SHA-256 读回校验后才开始 npm 安装；安装开始后的失败（npm 安装失败、安装后版本不符、Host 就绪前准备失败）在确认没有其他官方 Host 且状态可确认时，恢复旧程序与升级前的配置、会话数据并重探真实入口。若发现另一个官方 Host 或无法确认状态，保留新程序、现场与完整备份并停止；Host 就绪后的写入不自动回退；升级成功后仍保留完整升级前备份。

## Cardea 账本

- 修复 AuraCardea 账本每个事件整本同步读盘、全量合并与序列化写回导致的写放大和主线程压力：改为每写者分段 WAL、周期/阈值轮换快照、内存索引与待重价集合，并对保留、归档与迁移前备份分级管理。
- `/summary` 不再触发重价，`/errors` 改为分页查询并新增 `offset`（`limit` 夹取 1–500、默认 200；`offset` 夹取 0–100000）；查询、导出与只读请求不重写快照。首次打开旧 `ledger.json` 会迁移为新快照加 WAL，并保留迁移前备份；多 Host 通过 WAL tail 与 checkpoint 收敛。计费价目、币种、汇率、峰谷、缓存分桶、pending/unbillable 语义与金额精度保持不变。

## 启动过渡

- 启动覆盖层的卡冈图雅改为改编自 HinaAyanami/gargantua-webgl（MIT）的实时 WebGL2 光线步进着色器：去掉星场、背景透明，按 96 DIP 高、3.0 宽高比居中绘制，由盘面流动、呼吸亮度与缩放驱动；WebGL2 不可用或 context lost 时继续切换到 Canvas2D 兜底，阶段时序、报告语义、5600ms 呼吸周期与 0.04 振幅保持不变。
- 新增 MIT 许可与修改说明（`THIRD_PARTY_NOTICES.md`）并随安装包打包；兜底 PNG 由同一着色器经 `scripts/gargantua-render.mjs` 重建，移除旧抠图脚本与旧参考帧素材。

## 主题与窗口

- 构成主义主题移除正文列固定 `39rem` 覆盖，宽度交回 DSH 宿主原生宽度轴：左右拖拽手柄可同时调整正文列、输入区与宽度偏好，主题不再设置 `[data-chat-flow]` 的宽度或 `--dsh-chat-content-width`，同时保留正文排版与主题其余样式。
- 官方页注入窗口 chrome 的顶栏识别去掉 80px 高度上限：贴住视口顶边且水平位于视口内的可见 `header`（如约 92px 高的笔记面板标题区）都按顶栏处理，获得右侧窗口控制避让与拖动区域，不再被 fallback 拖动条遮挡顶部按钮；短顶栏与无顶栏行为保持不变。

## 大肥鱼

- 窗口被拖出或恢复到当前显示器工作区外后，在拖动停止或打开弹窗前自动拉回工作区，不干扰正常拖动与多显示器/缩放行为；新增 `dafeiyu_keep_visible` 命令并在 Tauri capability 中按窗口授权。
- 选项/聊天、设置、关闭确认与通话面板改为在宠物本体之外布局并按弹窗实测高度上移宠物，70%/80%/120% 窗口大小下弹窗完整位于视口内、可滚动并可点击底部按钮与通话输入栏；关闭仍须经窗口内确认，原有通话/语音/自动监听、命中区域与持久化行为不变。
- 修复大肥鱼窗口残影的 Tao 0.38.1 基线、角色卡 3.1、20 字回复上限、免按键半双工应用内通话均保持 0.3.10 的行为。

## 包版本与验证

- 本版桌面壳为 `0.3.11`；随包插件版本与 0.3.10 相同：`@aurafolio/bundle`、`@aurafolio/cardea`、`@aurafolio/core`、`@aurafolio/rail`、`@aurafolio/settings`、`@aurafolio/terminologize`、`@aurafolio/theme`、`@aurafolio/tools` 为 `0.1.4`，`@aurafolio/handoff` 为 `0.2.0`，`@aurafolio/alignment`、`@aurafolio/favilla`、`@aurafolio/notes`、`@aurafolio/prefill` 和 `@aurafolio/dafeiyu` 为 `0.1.0`。
- 正式发布版本的测试、签名、装配与公开读回以 `.github/workflows/folio-desktop-feed.yml` 在准确标签 `folio-desktop-v0.3.11` 上的运行和 `folio-desktop-feed` 清单为准。
- 更新器签名是 Tauri updater minisign，不是 Windows Authenticode，SmartScreen 仍可能显示未知发布者。自动化验证与隔离环境不能替代真实 Windows 麦克风/扬声器回声环境与真实 DSH 模型/语音 provider 的端到端验收，也不替代真实多显示器与 DPI、启动过渡性能门禁、真实 GPU/WebView 端到端、真实手机/公网链路、UAC 或不同机器上的安装验收。
