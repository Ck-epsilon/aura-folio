# 兼容映射（slot / service → 包 → 规则）

维护规则：每次开工前用 `cordis_inspect_query` 取真实契约；dsh 升级时按此表定位
`docs/upgrade-guide/v<旧版本>/` 条目。

> 这张表按**代码实际注册的槽位**维护，不按设计文档。2026-12-23 加入 `terminologize`、2026-12-27 再为它加入自己的
> 设置页、2026-12-29 加入 `prefill` 并按用户标注完成 `terminologize` / `prefill` / `alignment` / `notes` 后，本表覆盖
> `settings.section`、`main`、`sidebar.panellist`、`sidebar.workspaces.header.action`、`conversation.input.left`、
> `conversation.composer.dock` 等槽位；`settings.section` 由 `@aurafolio/settings` 与 `@aurafolio/terminologize`、`@aurafolio/prefill`、
> `@aurafolio/alignment` 四个包注册，`main`、`sidebar.panellist`、`sidebar.workspaces.header.action`、
> `conversation.session.header.actions` 各有多个注册点；其余槽位仍是 2026-12-14 的校验。`conversation.composer.dock` 是原生统计条（activity / usage / ContextMeter）的横向行，2027-01-01 起不再由 Folio 注册任何条目；`@aurafolio/prefill` 改注册到输入卡片上方的 `conversation.input.dock`（order 30）。旧表把 `openSession` / `formatRelative` 当成标准 prop，实际
> `openSession` 来自 `ctx.uiWorkspace.openSession`、`formatRelative` 来自
> `ctx.aurafolio.formatRelative`，都是 rail 自己组装的 props，不是槽位契约。
>
> 隔离 Host 验证（2026-12-30 复核）：Folio 桌面启动器会在启动前扫描本机所有官方 DSH Web Host（`node.exe` 命令行含 `dsh\lib\bin.js`）并在找到时拒绝启动自己的 Host（`folio-desktop/src-tauri/src/host.rs`、`launcher.rs`）；这是启动器策略，不是官方 DSH CLI 的全机互斥锁。官方 CLI 可以在运行版 Folio Host（:28157）在线时另起隔离 Host：独立 `DSH_HOME`、`DSH_AGENTS_HOME`、全新 `web` profile、独立端口、本地模型桩，并把 `workspace-controller.documentsDirectory` 覆盖到临时目录——否则 DSH 的首次工作区会落在系统 `Documents\deepseek-harness\default-workspace`，不属于隔离。2026-12-29 的标注改动验证与 2026-12-30 的审查修复复验均按此隔离方式完成；复验覆盖 28px 图标头部入口、目标会话对齐自动打开、起点草稿摘要与用空起点、笔记离开保护/开关保草稿、术语落盘合并、预填设置保存与热重载。隔离运行期间不要重启/更新 Folio 桌面应用；结束后停止隔离 Host 并清理临时目录。详见 [隔离复验证据](evidence/2026-12-30-input-layer-isolated-verification.md)；真实外部 Provider、构建/安装和桌面壳仍未验证。

| 表面 | 用到的槽位/服务 | 所属包 | 风险 | 状态（未另注时为 rc.1 证据；rc.4 隔离复核见下） |
|---|---|---|---|---|
| 主题令牌 + 字体 | `theme.overrideTokens`、`theme.setFontFamily`、`theme.setTheme`（服务，不是槽位） | `@aurafolio/theme` | 低（命名/语义变化只降级外观） | ✅ 冒烟：设置页「实际生效」显示 Sarasa Gothic SC |
| 帧级浮层 | `shell.overlay`（list，replaceRisk:none） | `@aurafolio/rail` | 低 | ✅ 随面板加载 |
| 工具卡 | `tool.call.toolview`（keyed；**占座需 `priority:-1`**） | `@aurafolio/tools` | 中（实占 6 个 key） | ✅ 会话内 tool 行正常渲染 |
| 主面板 | `main`（keyed `aurafolio` / `auraf-remote`） | `@aurafolio/rail` | 低 | ✅ 项目栈面板出内容（工作区/会话/时间） |
| 官方侧栏入口 | `sidebar.panellist`（list；**不替换 `sidebar`**） | `@aurafolio/rail` | 中 | ✅ 项目栈 / 手机远程 两个入口 |
| 设置页 | `settings.section`（list，none） | `@aurafolio/settings` | 低 | ✅ 设置里出现 AuraFolio 页（build 299） |
| 说AI话设置页 | `settings.section`（list；`aurafolio-terminologize` order 42；模块为 `@aurafolio/terminologize` 的插件行也会认领它作为该行配置入口） | `@aurafolio/terminologize` | 中（通过 `ctx.fiber.entry` 与可选的 `ctx.get('configEditor')` 把 `config.model` / `config.reasoningEffort` 写回该插件行；模型目录来自 `ctx.llm` 的提供方/模型列表与 `resolveModelInfo`，无编辑器时只读） | 2026-12-29 Node 测试通过（含 POST 保存/校验/清除）；隔离 DSH + 本地模拟 provider 中设置页成功展示「跟随共享默认 · AuraFolio Mock」及模型/推理下拉；隔离中未执行 POST 保存。2027-01-02 用户可见名称改为「说AI话」，设置协议未变，Node 测试通过 |
| 会话头左侧 | `conversation.header.leading`（**single**，0.3 契约） | `@aurafolio/rail` | 中（单座；与其它占位者冲突会抛错，当前官方无占位） | ✅ 会话头 chip 正常；长期自有座位或与官方协调策略待定 |
| 会话头动作 | `conversation.session.header.actions`（list；`auraf-prev` order -6、`auraf-chip` order -4） | `@aurafolio/rail` | 中（窄行会被 `.titleCluster` 裁剪） | ✅ 窄屏已改 |
| Chat 节点 | `conversation.chat.node`（keyed `turn-process`，`priority:-1`；读 `usePresentation`） | `@aurafolio/cardea` | 高（占位即替换） | ✅ 0.3.0-rc.1：四模式折叠语义接入；完全展开无隐藏规则、官方过程行与程序调用可见；台账用 `turnProcess.open`；Cardea 无独立折叠开关，官方策略让位时仍保留只读台账头。程序子调用纯逻辑通过，真实 `run_code` 浏览器回归待补；空闲 rAF 151→0（见 `evidence/2026-12-15-cardea-v2.md`） |
| 输入区工具栏 | `conversation.input.left`（list；`auraf-terminologize` order -5；按钮文案「说AI话」；空草稿或仅图片时按钮置灰；消费 `useInput` / `inputActions` / `sessionId` 及草稿附件） | `@aurafolio/terminologize` | 中（弹窗依赖官方输入状态、草稿附件、草稿快照与 `setDraft` 动作；不走原生发送按钮路径，样式挂在 portal 与主题 token 上；接受结果只整段填入输入框，不调用 `submit`） | 2027-01-02 改版后 51 项 Node 测试通过（提示词改为当前任务边界内补全未说出口/没想到的提示词，名称改为说AI话；历史读取随后改为全部可见正文候选并由 Host 程序按草稿相关性排序）；2026-12-29 隔离 DSH + 本地模拟 provider 验证空输入按钮 disabled、有草稿可用、弹窗 done、填入替换草稿且不发送；2027-01-02 隔离影子 DSH 0.4.0-rc.2 + 本地 mock + 真实 Chrome 验证 4 轮会话中弹窗 done、一次 tidy 调用、结果可编辑、填入替换草稿且不发送（93 项检查全过，见 [影子验证](evidence/2027-01-02-input-layer-shadow-verification.md)）；真实外部 Provider 与 Tauri 桌面壳/安装包未验证 |
| 会话历史读取（说AI话） | Host 服务 `ctx.sessions`（可选 `sessionId`；`deriveMessages()` 只读当前会话；`history.js` 收集当前会话全部可见正文轮次（此前的用户与助手正文）与压缩摘要、历史图片作为背景；全部轮次进入候选、不按相关性阈值筛除；Host 程序用确定性词元重合按当前草稿相关性从高到低排序，同分较新优先；受 12000 码点 / 200 轮预算截断，按相关性省略低相关轮次，摘要优先保留；标签同时给出相关性序号与原第 N 轮） | `@aurafolio/terminologize` | 中（忽略 system/developer/tool 与运行期注入；历史只作理解背景，不得把历史中的新目标加入结果；不读工作区笔记；历史图片被拒时去掉历史图片重试；不读其他会话） | 2026-12-29 历史/图片单元与端点测试通过；隔离 DSH + 本地模拟 provider 验证第二次请求日志 `historyMarker` 由 false 变 true；2027-01-02 改为全部可见正文候选 + 程序化草稿相关性排序后 51 项 Node 测试通过（含全部轮次保留、相关早先轮次优先、同分较新、按相关性省略低相关轮次、`maxTurns` 选最相关、原轮次标签）；当日隔离影子中 4 轮会话的 tidy 请求历史顺序为 `原第 1 → 4 → 3 → 2 轮`、全部用户与助手正文保留，见 [实际历史摘录](evidence/2027-01-02-terminologize-shadow-history.txt)；真实外部 Provider 与真实模型改写质量未验证 |
| 预填提示行 | `conversation.input.dock`（list；`auraf-prefill` order 30，位于输入卡片上方、待办 0 / 目标 10 / 队列与任务 20 之后，紧贴输入卡片独占一组；消费 `useSession` / `useInput` / `inputActions` / `sessionId` 与 `ctx.aurafolio.prefs`） | `@aurafolio/prefill` | 中（默认开启；上一轮回答存在且会话真正空闲（`openState=open`、`running=false`、非 blank/awaitingFirstTurn、`pendingSubmissions` 为空）即请求，不依赖输入框草稿/附件/引用；提示仅在输入为空且 plain、无 claim/附件/引用时显示；渲染两条可选建议（默认选中第一条）与一个 `↑` 发送按钮，每条自动换行、最长 240 码点，无「模型推测」/「Tab 直接发送」标签或说明文字；仅当提示可见且焦点在 `[data-composer-input]` 时拦截不带 Ctrl/Alt/Meta 的 ↑/↓ 与 Tab，接管时同时 `preventDefault()` 与 `stopPropagation()` 阻止官方 Lexical 输入框的历史召回，↑/↓ 切换选中项，Tab 依次调用 `setDraft(选中的一条)` 与 `submit()` 直接发送并立即隐藏，不把建议留在输入框；鼠标点击建议只改为选中、`mousedown` 保输入焦点，点击 `↑` 按钮发送当前选中项；提交中/待 Host 接收时不显示旧建议；Shift+Tab、Shift+方向键、输入框外与其他按键不拦截；关闭开关后不请求） | 2027-01-01 30 项 Node 测试与隔离 DSH 0.4.0-rc.2 + 本地模拟 provider + Headless Chrome 验证（旧单条纯文本、无按钮交互历史）：提示行仅建议文本（无「模型推测」/Tab 提示、无按钮、`aria-label=预填建议`、仍在卡片上方且宽与卡片一致）、回合结束时即使草稿非空也已发起并取回预填、清空草稿后显示且不重复请求、手动发送至新回答与新预填返回前旧提示从未出现、Tab 直接发送（32ms 采样到 setDraft、81ms 起草稿清空/提示隐藏）、Shift+Tab 与输入框外 Tab 不发送；位置/键盘第一轮证据见 [第一轮](evidence/2027-01-01-prefill-tab-send-isolated-verification.md)，时机与去标签见 [第二轮](evidence/2027-01-01-prefill-timing-text-only-verification.md)；2027-01-02 改为两条候选、↑/↓ 选择、Tab 或 `↑` 按钮发送、只读上一条助手正文后 34 项 Node 测试通过；当日隔离影子真实浏览器验证两条候选、默认选中、Tab/按钮发送后立即隐藏并刷新下一对、点击不发送、`Shift` 组合与框外按键不拦截、`ArrowUp` 不再召回宿主历史（`stopPropagation()` 修复），见 [影子验证](evidence/2027-01-02-input-layer-shadow-verification.md)；真实外部 Provider 的候选质量与 Tauri 桌面壳/安装包未验证 |
| 预填上一轮读取 | Host 服务 `ctx.sessions`（`POST /auraf-prefill`，只取最后一条对话 user 之后最后一条 assistant 文本，不返回也不发送用户上一句；Host 仍兼容 `refresh` 参数但当前客户端不发送；独立 `settings.section` 与 `/auraf-prefill/settings` 模型设置） | `@aurafolio/prefill` | 中（`ctx.sessions.get(sessionId).deriveMessages()` 读 live 会话；最后一条 user 后无 assistant 不回退旧轮；默认模型或插件行 `config.model`/`reasoningEffort` 调用；返回 `{ suggestions: string[] \\| null, turnKey }`，有候选时恰好两条；缓存 50 项、每项一对建议，不写盘；`turnKey` 只哈希上一条助手正文） | 2027-01-01 Node 单元/协议/设置测试 30 项通过（旧单条协议 `{suggestion}`；含 POST 保存、校验、清除与 Host 缓存/refresh 绕过）；隔离 DSH 中确认每回合结束即请求预填（草稿非空时也请求，`prefill n=1/2/3`）并发送上一条建议；设置页展示与设置热重载仍以 2026-12-29/30 证据为准，当时未重测；2027-01-02 改为只读上一条助手正文、两条候选协议后 34 项 Node 测试通过（含单行/重复/空行/NONE 混写响应重试、只取助手正文、`suggestions` 两条与缓存/refresh）；当日隔离影子中 3 次预填请求（seq 4/7/10）各只含对应上一条助手正文、不含用户消息或其他轮次回答，见 [影子验证](evidence/2027-01-02-input-layer-shadow-verification.md)；真实外部 Provider 未验证候选质量，设置热重载与安装包本轮未重跑 |
| 工作区笔记 | Host 接口 `GET/POST /auraf-notes`（工作区目录经 `ctx.workspaceRegistry.environments.mainDirectory` 解析；默认存 `<workspace>/.aurafolio/notes.json`）与 `GET /auraf-notes/xmind` 导出（`POST` 返回 405；首版只导出）；客户端 `main` keyed panel `auraf-notes` + `sidebar.panellist` id `auraf-notes` order 34 + `sidebar.workspaces.header.action` 的 28px 图标按钮（`aria-label`「笔记」）；`prefs.notesEnabled` 动态开关 | `@aurafolio/notes` | 中（原生结构化模型、原子写、单工作区串行；依赖 `useWorkspaces`、`layout` 与同源接口；支持拖拽/右键菜单/Ctrl+S；未保存保护覆盖按钮/链接、会话行 `role=treeitem` 及 Enter/Space，关闭开关保留当前草稿；术语合并保留已有字段并同步 `node.sources`/`term.sources`；不注入会话上下文） | 2026-12-30 Node 测试 35 项通过（含新增离开保护、开关保留草稿、来源同步）；2026-12-29 隔离 DSH + 本地模拟 provider 验证工作区文件 `.aurafolio/notes.json`、对齐术语写入、Ctrl+S、未保存提醒、入口开关、无导入按钮（早于本轮审查修复）；完整自由画布未实现 |
| 对齐入口与抽屉 | `conversation.input.left`（list；`auraf-alignment` order -4）+ `sidebar.workspaces.header.action` 的 28px 图标按钮（`aria-label`「对齐」）+ `settings.section` id `aurafolio-alignment` order 44；消费 `sessionId` / `useInput` / `inputActions` / `useWorkspaces` / `useSessions` / `uiWorkspace` | `@aurafolio/alignment` | 中（按钮打开可拖宽/全屏的 portal 右侧抽屉；输入区按钮空输入仍可用；顶部显示起点草稿摘要与用空起点；阶段可点击查看；问题多选/自由文本；来源默认 2 条；成稿只 `setDraft`；头部入口在有会话控件挂载时用 `uiWorkspace.openWorkspace` 的 `beforeOpen(sessionId)` 定位目标会话，否则回退 `startSession` + 无目标请求，请求只匹配目标会话或请求后挂载的控件且 15 秒过期；`prefs.alignmentEnabled` 开关） | 2026-12-30 Node 客户端测试通过（含起点摘要、唯一 cwd 回退、自动打开请求匹配与过期）；2026-12-29 隔离 DSH + 本地模拟 provider 验证头部入口新建会话并自动打开、抽屉/单选问题/阶段查看/术语提示/最终填入、无不知道/先调查按钮，无 JS 异常（早于本轮审查修复）；真实模型未验证 |
| 对齐 Host 能力 | Host 接口 `POST /auraf-alignment`（start/reply/snapshot/stop；reply 接受 `option` / `options` / `other` 与可选 `otherText`）；`/auraf-alignment/settings`；服务 `ctx.llm`、`ctx.agentDefaultModel`、`ctx.web.search`、`ctx.workspaceRegistry` 及 `@aurafolio/notes` 存储 | `@aurafolio/alignment` | 中（内存状态 TTL 2h、模型 JSON 协议、来源 URL 白名单、术语立即写入工作区笔记、独立模型/推理设置默认跟随共享默认；不写会话/磁盘） | 2026-12-30 Node Host/校验/设置/客户端测试 24 项通过（设置 POST 保存、校验、清除以新配置重启验证生效）；隔离 DSH + 本地模拟 provider 验证模型调用/自动推进/问题作答/成稿，术语写入工作区 `.aurafolio/notes.json`；真实外部 Provider 与真实联网检索未验证 |

> 2026-12-30 隔离复验已覆盖上表中标注改动后的 28px 图标入口、目标会话对齐自动打开、起点草稿、笔记离开保护与开关保留草稿、术语落盘合并、预填设置热重载；详情见 [隔离复验证据](evidence/2026-12-30-input-layer-isolated-verification.md)。2027-01-01 两轮隔离复验见 [第一轮（位置与 Tab）](evidence/2027-01-01-prefill-tab-send-isolated-verification.md) 与 [第二轮（去标签与时机修正）](evidence/2027-01-01-prefill-timing-text-only-verification.md)。2027-01-02 的预填两条候选/键鼠交互、说AI话全部可见正文候选与 Host 程序化草稿相关性排序改动，已在现有隔离影子的 DSH 0.4.0-rc.2 + 本地 mock provider + 真实 Chrome 中重跑，93 项检查全部通过；证据见 [影子验证记录](evidence/2027-01-02-input-layer-shadow-verification.md) 与 [检查结果 JSON](evidence/2027-01-02-input-layer-shadow-verification.json)。本轮未接入真实外部 Provider、未重建 Folio 构建、未验收 Tauri 安装包。

## 标准 prop 依赖（不是槽位，但同样会变）

0.3.0-rc.1 起可用的框架级标准 props 比 0.2.2 多：`useTheme`（0.2.3-alpha.2 起）、
`useMediaQuery` / `useMobile`（0.2.3-alpha.2 起，需 `uiResponsive` 服务）、
`useDocumentPortal` / `useDocumentViewport`。**AuraFolio 不手工构造槽位 props**
（没有 TypeScript 侧、也没有测试桩），所以这些新增不会造成编译或运行破坏；
插件只消费自己注册时拿到的 owner props 和 `ctx.*` 服务。

真正会变的是 owner props：`useWorkspaces`、`useSessions`（`byId` /
`projectionsBySession` / `retainedBy`）、`useSessionStatus`（`running` /
`pendingInteraction` / `completionUnread`）、`useChat`、`turnProcess`、`loadImage`、
`useDisclosure`；0.3 起节点 renderer 还直接获得 `usePresentation`。升级时优先看
`conversation.chat.node` / `tool.call.toolview` 两处。

## 槽位契约要点（实测）

1. **keyed 槽位「占用即替换」是有条件的**：同 key 同名 priority 注册会抛错，必须用更低的
   `priority`（最低者渲染）才覆盖官方视图。
2. **apply 期抛错会带崩整个 Client 启动**（整页空白），不只是空一个槽位。所有
   `ctx.slots.register` 必须 try/catch 兜底。
3. `dsh.client.inject`（package.json）只排加载顺序；client 模块返回的 `inject: [...]`
   才是服务注入。两者不同层。
4. 单包禁用 = 从 profile 依赖与 `bundles` 移除 + 重启；改链接包源码后强制刷新页面可加载新
   bundle，但 HMR 在本机 `--profile` 启动方式下不热重组；profile 组合/禁用变化仍需重启。

## 安装与选中语义（0.3.0 变了，实测）

- `dsh plugin add <目录>` = pnpm 链接安装 + （若声明 `dsh.bundle`）写入 `dsh.profile.bundles`。
- **bundle 插入的行加载「bundle 自己声明的包」**（0.2.3-alpha.2 `bundle-row-package-selection`）：
  bundle 的 `dependencies` 里声明了子包、但 bundle 目录没有 `node_modules` 时，这些行
  **不再回退到 profile 里的副本**，启动时报 `entries did not activate ... Cannot find
  package '@aurafolio/theme'`（移除 Loop 前该清单有 9 条，当时报错为 `9 entries...`）。
- 因此 `@aurafolio/bundle` 的子包声明必须放在 `peerDependencies`（+ 本地 `devDependencies`
  用 `link:`），让行从 profile 解析。正确配方（一条命令）：
  `dsh plugin --profile web add <alignment> <core> <rail> <tools> <theme> <settings> <cardea> <handoff> <terminologize> <notes> <prefill> <dafeiyu> <favilla> <bundle>`
- bundle 的 `link:` 依赖**不会**被自动装进 profile 根 → 必须显式 add 每个子包；
  子包不声明 `dsh.bundle` 时 CLI 会提示按普通依赖安装，不会被当作 profile 层。

## dsh 基线与精确支持版本

- **限制**来自随包 `packages/bundle/package.json` 的 `engines.dsh`：当前精确为 `0.4.0-rc.2`。DSH 以精确 SemVer 匹配；`0.4.0-rc.1`、其他预发布版、正式版和旧版本都不在支持范围。`engines.dsh` 是判断兼容与否的唯一来源。Rust 启动器与 JS 兼容检查都把裸版本按精确比较处理，不会把 rc.2 的要求放宽成 caret 范围。
- **推荐**来自 `launcher/known-good.json`：`dsh 0.4.0-rc.2`、Node `^24.22.3 || >=26.13.1`、pnpm `11.22.0`。rc.2 已在固定隔离影子里完成首轮适配验证（[2027-01-01 证据](evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)）；正式发布仍须经过 `release-gate` 与 `release-run`。该文件只是推荐基线；是否接受由 bundle 的精确 `engines.dsh` 决定。Node/pnpm 字段只为历史实验外壳的旧 helper 保留建议值，当前 `folio-desktop` 不读取该文件（也不校验或安装 Node/pnpm），见下条。
- 精确候选直接沿用，其他版本或无法读取版本时阻断；当前 `folio-desktop` 通过 `dsh_setup::probe` / `classify` / `support_range` 读取同一个精确候选。仅当前版本低于支持候选、入口经确认是 npm 在该前缀管理的全局安装，且升级目标就是该精确候选并满足当前 Node 的引擎要求时，启动页才提供“备份并升级 DSH”。它不是自动/静默升级：点击后重新确认无官方 Host 且版本未变，校验持久数据与旧程序快照，在同一前缀安装并真实入口重探；恢复范围与限制见 [0.3.5 发布说明](../folio-desktop/RELEASE-0.3.5.md)，不是降级、跨通道切换或兼容矩阵签名推荐。`known-good.json` 未被当前启动器读取，只是仓库推荐基线资料。历史实验性 `launcher-tauri` 的 `main.rs` 仍调用其同目录旧 `dsh_setup.rs` 副本中的安装函数，不属于当前应用；没有重跑或改动旧实验路径。Electron 当前也只做同一精确候选的阻断与手动修复提示。
- 会话落盘格式未变（`session.v4.jsonl.zstd`）。

## 升级流程（每次升级照做）

1. `npm view @deepseek-ai/dsh versions` 取新版本；确认与 `known-good.json` 不同。
2. 读新版本安装目录 `docs/upgrade-guide/README.md` 的索引，取 v<当前版本> 到目标之间的
   所有 `v<T>` 段（每段描述「从 T 到下一个版本」），只读命中上表的条目。
3. 只改命中包；每个命中 = 预期 1 个包内文件 + 本表 1 行更新。
4. 当前 `folio-desktop` 按[其验证入口](../folio-desktop/README.md#从源码验证)选与改动对应的 Node/Rust 测试及所需隔离验收；[acceptance.md](acceptance.md) 开头的历史范围声明说明它记录的是截至 2026-12-19 的旧外壳，不是当前 0.3.x 的验收清单。只有仍维护旧 Electron 或实验性 Tauri 壳时，才按该历史表独立核对，不能把结果计入当前桌面。
5. 记录：命中条目数、改动文件数、是否出现「改到 ≥3 个包」的情况（出现即包边界有问题）。
6. 更新 `known-good.json`（推荐 DSH 基线；Node/pnpm 仅按需维护给历史实验外壳）与本文档的基线行；目标若不是当前精确 `engines.dsh` 候选，先完成隔离复测，再同时更新相关包的 `engines.dsh`（启动器读取 bundle 的精确值）并复跑检查。

## 升级时必查的 profile 配置（0.3.0 起，漏了会开不出窗口）

`dsh --profile <name> --dump-config` **只组合 patch，不校验插件 config**：它在这些
残留键上照样 exit 0，然后真正启动时报 `startup failed: N required plugins did not activate`。
实测踩过两条：

| 残留键 | 插件 | 症状 | 迁移 |
|---|---|---|---|
| `agent-loop.config.agents: []` | `@deepseek-ai/dsh-agent-loop` | `ValidationError: $.agents expected nullable but got` → **required 插件失败，进程退出** | 删掉该键（0.3.0 用 `ctx.agents`，不再接受声明式 agents） |
| `llm-deepseek` 模型项里的 `imageMaxBytes` | `@deepseek-ai/dsh-llm-deepseek` | `replace model imageMaxBytes with imageTargetBytes for the encoded-byte target` → 进程退出 | 改名为 `imageTargetBytes`（同一字节数） |

升级脚本因此有两道闸：`Get-RemovedConfigHits` 预检（默认拒绝，`-MigrateConfig` 才改，
改前备份 `.bak-<stamp>`），以及装完后的 `-SkipBootCheck` 可关的**真实启动冒烟**——
起一个 `--host 127.0.0.4 --port 0` 的临时实例，必须打印 `dsh web: …` 才算通过，
失败时把最新 `logs/startup-*.log` 的 Failed plugins 段带进错误里并回滚。

## 变更半径基准（历史实测）

- 2026-12-19 rc.1 → 0.3.0-rc.4：目标 tarball 内命中路径为 rc.1 段 1 条（旧 CUA bundle 退役）
  与 rc.2 段 4 条（chat 预设工具、CUA skill 默认值/默认开启、源码构建清理），没有 rc.3 段；
  全部属于 CUA 或内置 chat 预设，AuraFolio 命中 **0** 条、兼容性代码改动 **0** 个文件。
  推荐基线更新为 rc.4，`engines.dsh` 保持 `>=0.3.0-rc.1 <0.4.0`。隔离安装 rc.4 后在全新
  home 与复制的现有 web profile 上都完成 `plugin add` + dump，fresh Host 的 Web UI 返回
  HTTP 200；副本中观察到 DSH 自动移除 `@deepseek-ai/dsh-cua-bundle` 并向 patch 写入
  `ui-cua.enabled: true`。同日晚实机切换成功：全局包与 live Host 均为 rc.4，真实 profile
  执行了同一条迁移，`dsh-pstack` 保留（dump 17 条、无失败标记）。实机首次 npm `EEXIST`
  旧手工 shim 后自动回滚 rc.1，修正 shim 处理并重试成功；证据见
  [`evidence/2026-12-19-dsh-0.3.0-rc.4.md`](evidence/2026-12-19-dsh-0.3.0-rc.4.md)。
- 2026-12-14 rc.5 → 0.3.0-rc.1：6 个 guide 段、约 90 条，命中 4 条
  （bundle 行选包、chat node `usePresentation`、agent-loop `config.agents`、
  llm-deepseek `imageMaxBytes`）；代码改动 **1 个文件**（`packages/bundle/package.json`，
  deps → peerDeps），加 engines 10 个文件、profile 两条配置迁移与文档。
  冒烟见 `docs/evidence/2026-12-14-dsh-0.3.0-rc.1.md`。
  - 后续 T7（2026-12-15）：cardea 已接入 `usePresentation` 并按四模式让位，见
    `docs/evidence/2026-12-15-cardea-v2.md`；当日升级记录里的“待接入”状态已结束。
- v0.2.2-rc.4 演练：1 条（web 搜索默认）→ 0 个文件。
- 历史上真正命中客户端表面的条目（v0.2.1-rc.2 context-menu-services、v0.2.1-rc.4
  reasoning-body-props、v0.2.2-alpha.2 context-menu-target）均为「单 surface、单文件级」。
- 因此 AuraFolio 的升级成本应按「命中的包数」估算：1–2 个包属正常，≥3 个包即视为需要重构包边界。
