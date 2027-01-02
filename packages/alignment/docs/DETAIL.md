# 对齐（`@aurafolio/alignment`）

输入层三能力「说AI话 / 预填 / 对齐」中的**对齐**。工作区级能力；读取当前会话最近对话作为只读背景，但对齐过程不写入当前会话或主 Agent 会话历史。按用户标注 B1–B10 及 2027-01-01 用户对上下文边界的澄清修订：用户担心的是对齐过程污染上下文，而不是禁止读取上下文。

> 已落地 Host 状态机与接口，以及客户端输入区「对齐」入口、工作区头部入口与工作区级右侧抽屉。已在隔离 DSH 0.4.0-rc.1（独立 DSH_HOME/DSH_AGENTS_HOME、全新 profile、临时工作区根、本地模拟 provider）中复验完整 UI 流程（最近 2026-12-30）；真实外部 Provider/检索未验证。

## 五阶段

| id | 名称 | 产物 |
|---|---|---|
| `domain` | 领域测绘 | 领域假设、关键维度、已核实事实与来源、未核实项 |
| `terms` | 术语提炼 | ≤10 条核心术语（规范名称、别名、工作定义、适用范围、来源与状态、为何需要它）；由 Host 写入工作区笔记（10 条是给模型的上限，不是用户限制，界面不显示该上限） |
| `reframe` | 问题重构 | 推荐的问题框架、其他可行框架、范围、非目标 |
| `reverse` | 反向对齐 | 临时用户确认状态（目标/私有事实/约束/非目标/授权/验收/偏好/显式假设）与问题选择 |
| `finalize` | 成稿收敛 | 一份自包含的最终输入稿（任务、范围与非目标、约束、验收、必要术语约定、已知假设与限制） |

阶段由模型根据证据推进或回退；输出里包含 `stage`。按标注 B3，抽屉顶部的五阶段状态**可点击**：用户可随时点任一阶段查看该阶段产物（不是改动模型阶段；当前阶段仍由模型推进）。当前展示的产物块按所查看阶段过滤；问题卡片与最终稿在适当时候始终可见。

## 界面（B1、B2、B3、B5、B6、B8、B9）

- **入口**：
  - 输入区工具栏「对齐」按钮（`conversation.input.left`，order -4）：即使用户没有草稿也可从空起点打开（按澄清，仅「说AI话」在空输入时置灰）；打开时把当前草稿作为可选起点，并把当前会话 id 发给 Host 读取最近对话作为只读背景。
- 工作区头部动作（`sidebar.workspaces.header.action`，`data-auraf-alignment-header`）：按 DSH 槽位契约渲染 28px 图标按钮，`aria-label` 为「对齐」并带 `title`；在没有打开会话/在任意页面时也可用。当前有会话对齐控件挂载时，点击后用该控件最近记录的工作区调用 `uiWorkspace.openWorkspace(workspaceId, beforeOpen)`；`beforeOpen(sessionId)` 给出目标会话 id（新建或复用的空白会话），客户端把待打开请求记录为 `{ sessionId, at }`，仅该会话的控件消费（新挂载的控件在 effect 中消费；已挂载的复用会话由 `auraf-align-open` 事件通知），15 秒过期。若当前没有会话控件挂载（例如停留在笔记面板）或尚无已知工作区，则回退为 `uiWorkspace.startSession(undefined, …)` + 无目标请求，且只有请求之后挂载的控件能消费。此入口在 `alignmentEnabled` 为 false 时注销。
- **抽屉**：固定右侧、默认约 570px；左边缘有拖动把手（最小 380px，最大不超过视口-24px），宽度存入 `localStorage` 的 `auraf.alignment.drawerWidth`；标题栏有「全屏 / 还原」按钮。窄屏下仍以 `max-width:100vw` 落在视口内。
- **来源**：领域事实的来源默认只显示前 2 条，其余折叠在「查看全部 N 条依据 / 收起依据」按钮后（B5）。
- **术语**：模型返回非空 `terms` 时 Host 立即通过 `@aurafolio/notes` 的 `addTerms` 写入/合并到工作区笔记中的「对齐术语」笔记（B6），界面显示已写入数量；用户可在侧栏「笔记」中继续编辑这些术语节点。10 条上限只作为模型提示，不显示为用户限制。
- **起点草稿（B1）**：抽屉顶部显示「起点草稿」摘要（空草稿显示「起点：空草稿」）、「用空起点」按钮与「当前会话上下文」提示；起点取打开对齐（或重新开始）时的输入框草稿，同时读取当前会话最近对话作为只读背景。抽屉为覆盖式浮层，打开期间不直接编辑输入框；要换草稿须关闭后修改再打开，或点「用空起点」重新开始（活动中的对齐会先确认丢弃进度，已写入笔记的术语保留；从空起点重开仍会重新读取当前会话上下文）。
- **关闭**：关闭未完成抽屉、刷新/切走会丢弃本次未完成的领域图、问答与确认状态（B8 保留原型），已写入的术语保留；关闭前用 `window.confirm` 确认。Esc 同样触发确认，停止按钮结束本次对齐。
- **填入输入框**：成稿可编辑；「填入输入框」只调用当前会话的 `inputActions.setDraft`，不调用 `submit()`，不自动发送。输入框已有草稿、附件或引用时先确认，然后**替换文字**（附件保留、引用芯片清除，与原型确认文案一致）。若当前组件拿不到可用输入动作，客户端回退为 `uiWorkspace.startSession(workspaceId, { prompt, whenDraftExists: 'replace' })` 新建会话并填入。无打开会话时由工作区头部入口先建立会话。
- 功能开关：`aurafolio.prefs.alignmentEnabled`（默认 true）；关闭后输入区按钮与工作区头部入口都不渲染，不影响其他能力。

## 问题卡片（B4）

问题对象由模型给出，经 Host 校验后的形状：

```json
{
  "id": "q-...",
  "title": "这一轮最能改变结果的问题",
  "why": "为什么需要用户回答",
  "multiple": false,
  "options": [{ "id": "A", "label": "选项", "detail": "后果/取舍", "recommended": true }]
}
```

- 按标注 B4，**不再提供「不知道 / 先调查」按钮**，Host 的 `unknown` / `investigate` 回答类型已被移除（提交会返回 400「回答类型无效」）。
- `multiple` 由模型按情况设置为 false（单选）或 true（多选）；界面分别渲染 radio / checkbox。
- 用户始终可以直接填写「其他」自由文本；也可在选项上叠加自由文本补充。
- Host 回答协议：单选用 `answerType: "option"` + `optionId`；多选用 `answerType: "options"` + `optionIds: [...]`（去重后至少 1 个）；只用自由文本时用 `answerType: "other"` + `otherText`；单选/多选均可附带 `otherText` 作为补充。选项必须存在于当前问题且问题必须匹配单选/多选类型。

## Host 接口

`POST /auraf-alignment`，请求体 `{ action, ... }`：

| action | 参数 | 返回 |
|---|---|---|
| `start` | `workspaceId`，`draft?`（≤12000 字符，可为空） | 对齐快照 |
| `reply` | `alignmentId`、`questionId`、`answerType`（`option` / `options` / `other`）、`optionId?`、`optionIds?`、`otherText?` | 新快照 |
| `snapshot` | `alignmentId` | 当前快照 |
| `stop` | `alignmentId` | `{ ok, existed }` |

快照包含：`alignmentId`、`workspaceId`、`status`（`active` / `final`）、`stage`、`stages`、`sessionContext`（`{ read, messageCount, truncated }`，不返回会话原文）、`artifacts`（`domain`、`terms`、`framework`、`confirmations`、`finalDraft`、`notes: { noteId, termCount }`）、`question`、`message`、`turn`、`history`（最近 10 条用户/模型简短记录）。

### 状态与生命周期

- 每个对齐会话保存在 Host 进程内存 `Map`，TTL 2 小时，最多 100 个会话；`start` 读取的当前会话最近对话只保存在这次对齐的内存状态中，不写回会话。不写磁盘、不写会话日志、不写笔记（术语除外）。关闭/刷新/切换会话后旧 `alignmentId` 失效；`stop` 立即删除。
- 同一会话的并发 `reply` 会被拒绝（`409 对齐正在处理上一步`）。
- `start` 或 `reply` 的模型/协议失败不会提交部分阶段产物：`reply` 出错时恢复上一个问题、历史与 turn；`start` 出错时删除新会话。
- `reply` 需要当前 `questionId`；过期问题返回 409。
- 对齐状态不写 DSH 会话、不注册主 Agent 工具；只有最终输入稿被用户接受后才进入输入框，主 Agent 只有在用户发送后才会看到它。

### 模型决策协议

模型每轮返回一个包裹在随机标记内的 JSON：

- `{ "action": "search", "queries": ["…"] }`：每轮最多检索一次，最多 3 条查询；Host 调 `ctx.web.search({ query, maxResults: 3, llmProvider })` 并把结果与可用 URL 发回模型。
- `{ "action": "update", ... }`：阶段产物、`question`、`finalDraft` 等（完整字段见 `prompts.js`）。`question` 字段包含 `multiple`，不再有 `allowOther/allowUnknown/allowInvestigate`。

Host 只信任检索结果中实际出现的 URL 作为 `sources[].url`：未知 URL 会被丢弃；无有效来源的事实强制 `unverified`，无有效来源的术语状态改为「模型知识，未核实」。`terms` 返回时通过 `@aurafolio/notes` 的 `addTerms` 写入/合并「对齐术语」笔记（工作区目录 `.aurafolio/notes.json`），并回传 `artifacts.notes`。`finalDraft` 非空时状态变为 `final`、清空问题并进入 `finalize`。

模型选择：按标注 B10，对齐有**独立模型与推理强度设置**（`GET/POST /auraf-alignment/settings`，设置页「对齐」section，order 44），默认跟随共享默认模型；配置保存在插件行 `config.model` / `config.reasoningEffort`，保存前校验路由/强度，只读环境 503。只读读取当前会话最近最多 8 条可见用户/助手文本（单条用户 4000 / 助手 6000 字符截断，总上限 16000 字符，跳过系统、工具、运行期注入与 `<system-reminder>`）；`start` 时读取一次并固定在本次对齐状态中，后续每轮复用，不重新读取，也不调用任何会话写入方法。不读工作区笔记；只使用该只读上下文、对齐状态、用户回答与检索结果。缺少会话服务返回 503，会话不存在或未就绪返回 404，读取失败返回 409；不传 `sessionId` 时保持旧行为不读取。输出 JSON 解析/字段校验失败会有界重试（最多 4 次模型调用，含一次检索轮）；模型未提问且未成稿时 Host 自动推进阶段，最多 4 步。

## 边界

- 不实现自动化验收测试设计、工程终态或测试架构；最终稿只写用户可判断的任务和验收条件。
- 不把完整问答/对齐卡保存为笔记；只通过 `addTerms` 写核心术语节点，且术语提炼完成即写入。
- 不把工作区模块注册成主 Agent 工具；笔记库不对主 Agent 自动可见；不写 `AGENTS.md`。
- 完整 XMind 式对齐画布/检索质量与真实模型行为不在本包验证范围。

## 测试与验证

- 测试：协议校验、检索 URL 白名单、问题回答校验（单选/多选/自由文本/移除 unknown/investigate）、术语写入笔记、临时状态回滚、快照阶段状态、设置接口 GET/POST 的保存/校验/清除/只读/坏配置（以新配置重启实例验证后续调用采用该模型）、当前会话可见对话提取/截断（`test/session-context.test.mjs`）、`start` 读取会话上下文并在后续轮保持且零写入、空白会话、会话不可读时报 503/404/409/400，以及客户端抽屉打开、`start` 携带 `sessionId`、上下文条数提示、起点草稿摘要与用空起点按钮、阶段点击查看、来源默认 2 条/展开全部、多选+自由文本、全屏/拖宽把手存在、成稿填入、工作区解析（会话归属优先，其次唯一 `cwd ↔ workspace.path` 匹配；真实 SessionSummary 不含 workspaceId）、待打开对齐请求只匹配目标会话或请求后新挂载的控件并会过期。当前共 **32 项**通过。
- 2026-12-29 首轮隔离验证（临时 home，端口 18257；运行版未改）：输入区「对齐」空输入可用；模型返回的阶段/问题渲染为单选 + 自由文本，没有「不知道/先调查」；五阶段按钮可点击查看，术语阶段显示「术语已写入工作区笔记」并在 `%TEMP%/auraf-dsh-mock/workspace/.aurafolio/notes.json` 中出现「对齐术语」；全屏切换可用；作答后得到最终稿并「填入输入框」替换当前草稿、不产生额外发送。真实外部 Provider 与真实联网检索未验证。
- 2026-12-30 审查修复后隔离复验（独立 DSH_HOME/DSH_AGENTS_HOME、全新 profile、临时 `workspace-controller.documentsDirectory`、本地 mock；端口 31988；运行版 Host PID 21268/端口 28157 未变）：头部「对齐」28×28 图标可见（`aria-label`「对齐」）；从头部自动打开新/目标空白会话的抽屉（「起点：空草稿」）；从输入区打开带非空草稿的抽屉（「起点草稿：…」+「用空起点」）；五阶段、八项确认及已确认/显式假设/待定状态、单选问题、作答成稿、「填入输入框」替换草稿且不自动发送均通过；术语写入隔离临时工作区的 `.aurafolio/notes.json`，多次对齐后合并为 1 条「对齐术语」笔记与 2 个术语节点；无页面/控制台错误。预填设置热重载也在同一隔离 Host 上通过；对齐设置 POST 本轮未在 Host 重测。
- 隔离说明：上述 2026-12-29 与 2026-12-30 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [隔离复验证据](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 B1–B10 为准。
