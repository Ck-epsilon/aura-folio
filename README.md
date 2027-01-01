# AuraFolio · Folio Desktop 0.3.10

> Windows 上官方 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai) Web 的桌面入口与官方插件增强。<br>
> Tauri 2 + React + Rust launcher; the official Host remains authoritative.

**当前产品是 [`folio-desktop/`](folio-desktop/README.md)。** 它启动同一个官方 DSH Web Host，由官方 Host 负责对话、工具、权限、会话、模型与插件加载；Folio 负责无边框原生窗、启动监管、托盘、手机通路和手动签名更新。0.2.0 的独立任务/依据旅程与 SQLite 账本只保留为[历史版本](folio-desktop/RELEASE-0.2.0.md)，0.3.x 不读取、迁移或删除旧资料。

- **当前设计：** [DESIGN.md](folio-desktop/DESIGN.md)（进程/信任边界、无边框窗与窄权限、loopback 桥、手机远程、更新交接）。
- **发布说明：** [RELEASE-0.3.10.md](folio-desktop/RELEASE-0.3.10.md)（[0.3.9 发布说明](folio-desktop/RELEASE-0.3.9.md)、[0.3.6 发布说明](folio-desktop/RELEASE-0.3.6.md)、[0.3.5 发布说明](folio-desktop/RELEASE-0.3.5.md) 与 [0.3.3 发布说明](folio-desktop/RELEASE-0.3.3.md) 保留为历史）。
- **历史验收：** [Folio 0.3.0 验收记录](docs/evidence/2026-12-20-folio-desktop-0.3.0.md)；0.3.1 的构建、签名、安装、实启与回滚证据记录在工作区本地。
- **下载与隐私：** [DOWNLOAD.md](docs/DOWNLOAD.md) · [PRIVACY.md](docs/PRIVACY.md) · [CODE_SIGNING_POLICY.md](docs/CODE_SIGNING_POLICY.md)。

> **已发布 0.3.5 的发布范围：** Folio Desktop 0.3.5 的签名安装资源包含 `@aurafolio/bundle` 加九个增强，见 [RELEASE-0.3.5.md](folio-desktop/RELEASE-0.3.5.md)。0.3.3 及更早版本的发布说明与验证记录保留为历史；源码发布包不等于每一台机器已安装并验收该版本。

> **当前源码的 Loop 移除：** `@aurafolio/loop`、Folio `/loop`、`loop_delay`、`loop-read`、`/__aura/loop` 和 rail 的循环展示均已移除；旧 profile 中残留的受管链接由启动迁移清理。已签名的 0.3.5 安装包仍保留当时随包的 Loop，属于历史发布物，不代表当前源码仍提供该能力。

## 保留的官方增强

当前 `folio-desktop` 的随包清单包含十四个 `@aurafolio/*` 包，由官方 Host 通过 `@aurafolio/bundle` 加载；在原有九个包之外新增了 `@aurafolio/dafeiyu`（大肥鱼聊天桌宠）：聊天、名字、独立记忆、清空确认、可调整大小（默认缩小 20%）、降频待机动作、应用内通话、午夜睡眠与唤醒、可持久化显示开关与关闭确认、10 秒气泡、主动每日问候，可选的 DSH 官方语音输入和默认关闭的回复朗读，以及会新建真实 DSH 会话的受限代办 MVP（默认只读，可单次确认后改默认工作区文件）。核心性格提示只保留在内部，不再在设置中展示或编辑。使用说明、存储、计费、权限边界和素材许可见 [docs/DAFEIYU.md](docs/DAFEIYU.md)。版本号 0.1.x 是这些包自己的版本，桌面壳已是 0.3.10，二者不混写。大肥鱼进入 0.3.6 起的发布范围，但**不在已签名 0.3.5 的安装资源内**。输入层另新增 `@aurafolio/prefill`（预填）、`@aurafolio/alignment`（对齐）与 `@aurafolio/notes`（工作区笔记），详见下表与各自 `docs/DETAIL.md`。

`@aurafolio/favilla` 是新增的 dsh 轻量记忆包：在会话工作区 `.favilla/` 中一条结论一个 Markdown 文件，常驻索引只放 name 与一行钩子，提供 `favilla_add` / `favilla_update` / `favilla_retire` / `favilla_read` 四个工具；不创建并行存储或搜索，不做后台整理管线，也不读取旧的 `@aurafolio/memory` 数据。详见 [Favilla 说明](packages/favilla/docs/DETAIL.md)。

| 包 | 作用 |
|---|---|
| `bundle` | 单一安装入口与插件清单；十三个增强由 bundle 声明、由应用逐项随包携带 |
| `rail` | 独立项目栈主面板、会话头部状态入口、手机远程面板与官方侧栏入口 |
| `cardea` | 按类聚合的过程台账、工具/推理/上下文与失败统计 |
| `tools` | read / bash / pwsh / edit / write / apply_patch 的工具卡展示 |
| `dafeiyu` | 大肥鱼聊天桌宠：聊天、名字、独立记忆、清空确认、应用内通话、睡眠与唤醒、显示开关与关闭确认、点击穿透、官方语音输入和默认关闭的回复朗读、可调大小与受限 DSH 代办；见 [DAFEIYU.md](docs/DAFEIYU.md) |
| `favilla` | 轻量记忆：工作区 `.favilla/` 下一条结论一个 Markdown 文件，系统提示注入极薄常驻索引，提供写入/更新/退役/读取工具；无 UI、无后台整理、无并行搜索；见 [Favilla 说明](packages/favilla/docs/DETAIL.md) |
| `theme` | 唯一主题「构成主义 / Constructivist」：工业黑、骨白、朱砂红主命令、铜色微标签、直角板与压缩展示字，正文列宽跟随 DSH 原生拖拽手柄，覆盖设置弹层和主页面／递归子页面；只随官方浅色／深色切换。不再提供 AuraFolio 皮肤选择或旧主题服务，见[构成主义主题记录](docs/evidence/2026-12-26-constructivist-theme.md) |
| `settings` | 官方设置里的 AuraFolio 分节：唯一静态构成主义身份卡、轻动效、纸叠厚度、声音与提示及诊断 |
| `core` | 输入框行为与共享小工具 |
| `handoff` | 交接与规则：当前源码分支在每个合格的本机普通顶层轮次自然收尾时自动整理并写入当前工作区根的 `HANDOFF.md`，可审阅、编辑、保存；会额外调用当前模型路由，把 `role/source` 为 user/user 或 assistant/model 的文字（user 来源可能含官方插件生成的续跑／附注）及已有交接交给当前模型提供方。`AGENTS.md` 仍仅显式保存。官方指令加载器读取；不建独立账本、索引或记忆工具。已签名 0.3.5 不含该自动整理改动 |
| `terminologize` | 输入区工具栏的「整理」按钮：对当前输入框草稿（可带当前草稿图片）打开独立弹窗，以单次模型调用把原目标、约束、隐含条件和验收说得更清楚；按标注 A4 读取当前会话历史与图片作为背景（只用于理解草稿，不扩范围），不读取工作区笔记，不扩展广度，不增加新目标、新问题或新方案。结果可预览、手动修改，接受后整段填入输入框、不自动发送；输入框为空时按钮置灰。`设置 → 整理`（也是本插件的配置页）可单独选择整理模型与推理强度；未配置时跟随共享默认模型。不支持普通文件附件、引用或仅图片无文字；不拦截原生发送 |
| `prefill` | 输入卡片上方的浅色预填提示：默认开启（A8）；上一轮问答结束且会话真正空闲时即请求，只读上一轮问答的必要内容，由模型推测下一句可能的提问；提示行只显示一条建议文本本身（无标签、无按钮、无 Tab 文字提示），输入框有文字或会话运行/提交中时隐藏；空输入框内按 Tab 直接发送该建议，不把建议回填到输入框、发送后不闪回旧建议，不占用或覆盖 DSH 原生灰字，不读取工作区笔记或完整历史；开关位于 AuraFolio 设置「输入层」，可在设置页「预填」单独选择模型与推理强度（默认跟随共享默认模型） |
| `notes` | 工作区级原生结构化笔记：稳定 ID、父子顺序、跨分支关系、术语节点、来源与状态；术语是笔记中的节点而不是独立系统。Host 模型/存储/接口默认存于工作区目录 `.aurafolio/notes.json`；侧栏与工作区头部均有「笔记」入口（独立开关）。支持多笔记、大纲、简单导图、节点/术语/来源/关系编辑、术语表、分支移动、节点复制、跨字段搜索、拖拽排序/改父子、右键菜单、Ctrl+S 保存及离开未保存提醒；首版 `.xmind` 只提供导出（XMind Zen/2020+ `content.json` 工作簿）；完整 XMind 式自由画布尚未实现。见 [packages/notes/docs/DETAIL.md](packages/notes/docs/DETAIL.md) |
| `alignment` | 输入区工具栏与工作区头部的「对齐」入口：打开可拖宽/全屏的工作区级右侧对齐抽屉，从当前草稿或空起点开始（没有打开会话时新建会话并自动打开），五阶段（领域测绘、术语提炼、问题重构、反向对齐、成稿收敛）模型状态机，阶段可点击查看；受控联网检索只接受真实返回的 URL 作为来源；问题卡片按情况支持单选/多选与「其他」自由文本（不再提供不知道/先调查），来源默认显示 2 条并可展开全部；核心术语提炼完成即写入工作区笔记；成稿可编辑后填入当前会话输入框（替换草稿），不自动发送。对齐状态只在本次运行内存中存在；可在设置页「对齐」独立选择模型与推理强度（默认跟随共享默认模型） |

旧的「术语化」两阶段流程（参考会话历史、`reframe → sharpen`）的预注册评测与证据作为历史保留，见[评测记录](docs/evidence/2026-12-24-folio-terminologize-real-eval.md)、[2026-12-27 历史/图片证据](docs/evidence/2026-12-27-folio-terminologize-history.md) 与[旧弹窗 UI 复核](docs/evidence/2026-12-25-folio-terminologize-dialog-ui.md)。当前源码的「整理」使用单次提示词，并按标注 A4 读取当前会话历史与图片作为背景（不扩范围）；旧评测、证据与 0.3.5 发布范围不再代表当前实现；这些记录只描述各自评测时点。

`packages/folio` 是另一个试验性的总体层 mock，不属于上面十四个包，也不在 0.3.5 的安装资源内。增强的源码和官方兼容版本仍是真实接口：bundle 的 `engines.dsh = "0.4.0-rc.2"`，推荐基线见 [launcher/known-good.json](launcher/known-good.json)，维护映射见 [docs/compat.md](docs/compat.md)。不匹配该精确候选的官方 DSH 不会被启动器暗装或强升；只有确认是 npm 管理的全局安装且当前版本低于支持候选时，Folio 才可在用户按下按钮后按受保护的备份、安装、重探与回滚流程升级到该精确候选。完整契约与边界见 [0.3.5 发布说明](folio-desktop/RELEASE-0.3.5.md)。

**本版包含的提示音：** 没有音频文件，两枚木槌式三音由浏览器实时合成，共用根音、八度和三音轮廓。待决策用 D4–G♯4–D5 的三全音与短余韵，已完成用 D4–A4–D5 的纯五度、八度收束；「已完成」实际是运行稳定回落的回合收束提醒，不是成功回执。设置页「AuraFolio → 声音与提示」提供总开关、音量和两枚试听；默认开启、60%，首次页面点击或按键解锁后才会自动出声。触发规则、频率与分音设计、验证证据和未验范围见 [docs/SOUND.md](docs/SOUND.md)；源码与浏览器验证不等于安装版上的真实听感验收。

## 目录与历史

| 路径 | 现在是什么 |
|---|---|
| `folio-desktop/` | **当前桌面应用**：React 本地启动/恢复面、Rust 启动器与 Tauri 配置、0.3.10 文档 |
| `packages/` | 官方 DSH 插件与 bundle 源码；当前清单中的十四个包由 `folio-desktop` 随包安装 |
| `docs/` | 当前入口文档、兼容映射、证据；`FOLIO-*` 等历史设计稿不自动成为实现承诺 |
| `docs/evidence/` | 各日期验收原件与仍可复查的截图 |
| `launcher/`（Electron）、`launcher-tauri/`（旧实验 Tauri）、`preview/` | 历史外壳/预览；不是 0.3.5 的入口、更新通道或数据所有者 |

旧 shell 的说明、0.1.x/0.2.0 发布说明、旧备份、旧安装包名（如 AuraFolio-Tauri）仍可在原位置查到，只能用于理解历史。不要把它们混同于当前 `Folio` 的 `folio-desktop-feed` 签名更新通道，也不要把旧静态资源目录当成当前已安装插件列表。

## 当前运行约束

- Windows x64；Node 24 用于构建；官方 DSH 与模型凭据由用户另行安装/配置，Folio 不随包分发。
- 默认共用官方 `~/.dsh` 与 `web` profile；显式 `DSH_HOME` 受尊重。正常启动若发现已有官方 Host 只显示只读提示，不杀掉或接管。
- 无边框窗的本地和官方来源各有窄窗口权限；官方页面只能对回环来源使用六个已声明窗口操作。手机远程、签名更新和插件桥均有真实安全边界，见当前设计和验收记录。
- **0.3.5** 的 Windows x64 安装包由仓库 CI 在精确标签上构建、用项目生产 Tauri minisign 密钥签名并独立验签，经哈希、版本绑定与不可变上传核验后发布到公开 `folio-desktop-feed`；已有 0.3.3 的“检查更新”可以发现它。CI 产物与公开收据是发布证据，实际下载、安装确认与 UAC 由用户在本机触发。该签名不是 Windows Authenticode；安装开始后的失败不回滚。详见 [0.3.5 发布说明](folio-desktop/RELEASE-0.3.5.md) 与 [下载说明](docs/DOWNLOAD.md)。
- **0.3.1** 保留为历史：其安装器只在本地使用生产密钥签署并验证覆盖安装、受控实启与回退演练，没有上传公开更新源；当时那次冒烟隔离了官方 Host、profile、会话、记忆与 WebView 数据，但未完全隔离 Folio appdata（追加真实日志并短暂改写 `unread.json` 后从原字节恢复）。它不是 0.3.5 的测试或发布证据。

## 许可

[MITNC-1.0](LICENSE)（MIT + NO CLAUDE，源代码可用，非 OSI 开源）。向许可证定义的排除方以外的所有人提供 MIT 式许可。非官方项目，与 DeepSeek 官方无隶属关系；DSH 按自身条款分发，本仓库不包含其模型或完整运行时。
