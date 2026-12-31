# Folio Desktop 0.3.9

这是 0.3.6 之后的首个公开更新（0.3.7 与 0.3.8 未作为公开版本发布）。Folio 继续作为官方 DeepSeek Harness（DSH）Web 的 Windows 桌面入口：官方 Host 负责对话、工具、权限、会话、模型和插件加载，Folio 负责桌面窗口、生命周期、托盘、手机通路、更新与随包增强。

## DSH 兼容

- 随包增强与启动器的精确兼容目标升级为 **DSH 0.4.0-rc.2**。不再接受 0.4.0-rc.1、其他预发布版或正式版；版本不匹配时启动页会说明原因并停在可恢复的本地界面。
- 修复 Rust 启动器把裸版本要求误当成 caret 范围的问题：以前 `0.4.0-rc.2` 会错误放行 `0.4.0-rc.10` 和 `0.4.0`，现在与 JS/npm 的精确比较一致。
- 当前 DSH 低于配对目标且确认为 npm 全局安装时，Folio 可在用户按下“备份并升级 DSH”后执行受保护升级：先核对没有官方 Host、版本未变并完成快照与读回校验，再安装目标版本；失败时按边界恢复旧程序与数据。不会后台自动升级。

## 输入层与工作区

- 新增 `@aurafolio/prefill`（预填）：在输入框下方显示一条标明“模型推测”的下一步提问建议，可接受、忽略或换一条；接受只替换空草稿，不自动发送。
- 新增 `@aurafolio/alignment`（对齐）：对当前草稿做意图对齐，提供可编辑的结果与明确的接受/放弃操作；不接管原生发送。
- 新增 `@aurafolio/notes`（工作区笔记）：以稳定 ID 和父子顺序保存工作区级结构化笔记，包含大纲、简单导图、术语与来源节点、关系、搜索、未保存提醒和 XMind 导出；完整自由画布与旧版 XMind 8 导入仍未实现。
- 输入层的独立设置与布局沿用当前构成主义界面，相关边界见 [PRODUCT.md](../docs/PRODUCT.md)、[alignment 详情](../packages/alignment/docs/DETAIL.md)、[prefill 详情](../packages/prefill/docs/DETAIL.md) 与 [notes 详情](../packages/notes/docs/DETAIL.md)。

## Favilla 轻量记忆

- 新增 `@aurafolio/favilla`：在会话工作区 `.favilla/` 中每条结论保存为一个带固定 frontmatter 的 Markdown 文件，用薄索引在会话中召回；提供 `favilla_add`、`favilla_update`、`favilla_retire`、`favilla_read` 四个工具，支持 `[[slug]]` 链接、30 天 staleness 提示和同会话版本变更提示。
- 不创建并行搜索服务，不做后台整理，不读取旧 `@aurafolio/memory` 数据。写入受会话沙箱策略约束，只读会话会被拒绝。

## 大肥鱼与界面

- 大肥鱼待机动作更克制，加入应用内通话、午夜自动睡眠与点击唤醒、显示开关和关闭确认、更精确的可交互区域、10 秒自动收起气泡及主动每日问候；核心性格提示只在内部生效，不再出现在设置中。
- 桌面壳、更新窗、Cardea 和官方状态展示统一使用语义状态色（运行、完成、等待、警告/错误），保留朱砂主色系。
- 启动时增加独立覆盖层的过渡动画：视觉坍缩、黑洞/奇点、径向孔径揭示与真实首页上的短暂 CRT 处理；系统减少动效时跳过黑洞和 CRT，Host 未就绪时仍回落到本地恢复界面。
- 手机远程、Cardea、术语化、rail 与 handoff 继续保留并随本版一起交付；细节与历史边界见 [PRODUCT.md](../docs/PRODUCT.md)。

## 包版本与验证

- 本版桌面壳为 `0.3.9`；`@aurafolio/bundle` 与 `@aurafolio/rail` 为 `0.1.4`；`@aurafolio/alignment`、`@aurafolio/notes`、`@aurafolio/prefill`、`@aurafolio/favilla` 和 `@aurafolio/dafeiyu` 为 `0.1.0`。旧 `@aurafolio/loop` 已移除，旧 profile 的受管链接仍由启动迁移清理。
- 0.4.0-rc.2 的适配已在独立的影子 Folio + DSH 环境中完成：精确兼容、预设、Favilla、19 个插件回归、桌面测试和 Rust 库测试通过，真实 rc.2 官方 Host 在两个全新隔离状态下就绪；证据见 [rc.2 影子适配记录](../docs/evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)。正式发布版本的测试、签名、装配与公开读回以 `.github/workflows/folio-desktop-feed.yml` 在准确标签 `folio-desktop-v0.3.9` 上的运行和 `folio-desktop-feed` 清单为准。
- 更新器签名是 Tauri updater minisign，不是 Windows Authenticode，SmartScreen 仍可能显示未知发布者。自动化验证与隔离环境不能替代真实模型 provider、完整浏览器人工验收、真实手机/公网链路、UAC 或不同机器上的安装；首次配置较慢时的启动过渡帧耗时也仍待基线机复测。
