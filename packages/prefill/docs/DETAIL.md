# 预填（`@aurafolio/prefill`）

输入层三能力「说AI话 / 预填 / 对齐」中的**预填**。它是会话内的可选能力，不是说AI话，也不是工作区对齐。按用户标注 A5–A9、2027-01-01 的位置 / 交互调整，以及 2027-01-02 用户明确的职责分工修订。

## 用途与边界

- **帮助用户说出下一步想说的话**：只读**上一条正文**（助手上一轮的最终回答），写出两条用户接下来可能、值得发出的下一句候选，在输入卡片上方显示两行浅色预填建议，供用户选择后发送其中一条。
- **与说AI话分工**：说AI话读取**当前会话的全部可见正文历史**（全部轮次进入候选，Host 程序按与草稿的词元相关性排序、同分较新优先，预算不足省略低相关轮次）作背景，但只补全输入框里**已经写下的草稿**、只在当前任务边界内补全、不新增目标；预填**不读取也不改写输入框草稿**，不读用户上一句或完整历史，只从上一条助手正文向前生成用户下一句。下一句可以是追问、回应助手提出的问题、确认或选择方案、补充或修改约束、纠偏、下达下一步指令、要求继续、要求验证或交付结果，也可以是用户原先没写、但顺着上一条回答成立的下一步方向；可扩展问题广度或边界。
- 两条建议是**模型根据上一条正文给出的下一句候选**，第一条最推荐，第二条方向或落点应明显不同；不是用户已决定的内容；每个空闲窗口最多显示两条。每条只显示候选文本本身（自动换行，最长 240 码点，超出由 Host 裁剪并以省略号结尾），不添加「你可能想接着问」之类前缀，也不显示「模型推测」「Tab 直接发送」等标签或说明文字；每条提示行的 title 仅作鼠标悬停说明，不占页面可见文本。
- 请求在上一轮回合结束、会话空闲时立即发起，不以输入框为空为前提；提示行只在存在上一轮回答、会话空闲、输入框为空且为 plain、无附件/引用时显示；输入框已有文字、会话运行中、提交中或等待 Host 接收（pendingSubmissions 非空）时不显示；没有上轮回答时不显示。
- 开启时只读取助手上一轮最终回答的文字（最多 6000 码点），不读取用户上一句、输入框已有草稿、完整历史、工作区笔记或文件；不写笔记。建议不能冒充用户已确认的事实或授权，不替用户宣布任务完成或作价值取舍。
- 不占用、不覆盖 DSH 原生灰字。只有显示预填且焦点位于输入框内时，↑/↓ 才用于切换选中项、Tab 才用于发送选中的一条；其余时候不改变原生按键行为。接管这些按键时同时 `preventDefault()` 并 `stopPropagation()`，不让事件继续冒泡到官方 Lexical 输入框的历史召回（↑）或其他默认处理。
- 没有接受/忽略/换一条或回填输入框的流程；交互是先用 ↑/↓ 或用鼠标点击选择两条中的一条，再按 Tab 或点击右侧 `↑` 按钮发送当前选中项。发送走 `setDraft` 后 `submit`，不把建议留在输入框里供编辑。

## 开关与默认

- 按标注 A8：开关位于 AuraFolio 设置分区的「输入层」卡片，文案「预填下一句」，**默认开启**（`prefillEnabled: true`）。
- 关闭时不请求 Host、不读取会话、不生成、不显示建议。开关只影响这台设备上的客户端界面，保存在 `aurafolio.prefs`。
- 「说AI话」「预填」「对齐」「工作区笔记」各自有独立开关；预填关闭不影响其他能力。

## 客户端行为（A5、A6、A7；2027-01-01 调整）

- 插槽：`conversation.input.dock`（`id: auraf-prefill`，`order: 30`），位于输入卡片上方的 composerStack 末尾。现有条目按 order 纵向排列：待办 0、目标 10、队列/任务 20，预填 30 因此紧贴输入卡片、独占一行，不与原生统计条（`conversation.composer.dock`）共享横向空间。使用会话作用域标准 props（`sessionId`、`useSession`、`useInput`、`inputActions`）并注入 `prefs`。
- 请求条件：开关打开、会话已打开且真正空闲（`openState === 'open'`、`running === false`、非空白、未等待首个回合、`pendingSubmissions` 为空）。请求不依赖输入框草稿、附件、引用、claim 或 `phase`：回合结束即请求，即使输入框已有草稿；因此不会等到发送清空草稿时才请求。
- 每个空闲窗口最多自动请求一次；会话开始新一轮（`running` 变真）、提交等待 Host 接收（`pendingSubmissions` 变化）、切换会话、关闭开关时取消在途请求、丢弃当前建议并重置。失败或没有两条有意义且不同的候选（`NONE`，或协议/模型错误）时静默不显示。客户端只发送 `{ sessionId }`，界面不提供「换一条」。
- 建议显示为两条可点选的浅色列表，右侧一个 `↑` 发送按钮；默认选中第一条（`data-selected="true"`、`aria-pressed="true"`）。每条可自动换行、最长 240 码点（超出由 Host 裁剪），选中项左侧有边框与浅底色；不渲染标签或 Tab 提示文字，也不显示卡片边框、强调色或底色。宽度与输入卡片对齐（`--dsh-composer-card-max-width`），使用次要文字色 token。容器是 `role="group"`、`aria-label="预填建议"`。
- **选择与发送**：仅当预填可见、焦点在输入框（keydown 事件目标位于 `[data-composer-input]`）、且不带 Ctrl/Alt/Meta、不在输入法组合期间时接管按键。`ArrowDown`/`ArrowUp`（不带 Shift）在两条候选间移动选中项，到边界停住；`Tab`（不带 Shift）发送当前选中项（捕获阶段 `preventDefault`），依次调用 `inputActions.setDraft(suggestion)` 与 `inputActions.submit()`，随后立即隐藏建议；建议不会留在输入框里供编辑，也不提供回填入口。若 `setDraft` / `submit` 抛出，清空草稿并保持可重试状态。其他按键、Shift+Tab、Shift+方向键、输入框外按键、输入法组合期间的按键一律不拦截。被接管的 `ArrowUp`/`ArrowDown`/`Tab` 在 `preventDefault()` 后调用 `stopPropagation()`：真实浏览器里官方 Lexical 输入框仍会在冒泡阶段处理 `↑` 并召回上一条用户消息，仅阻止默认行为不足以保住预填；`stopPropagation()` 只对已接管按键生效，Shift+方向键、Shift+Tab 与输入框外按键的事件仍照常传播。
- **鼠标交互**：每条建议是 `<button type="button">`（`tabIndex=-1`，避免在空输入框内按 Tab 时抢走焦点），`mousedown` 阻止默认以保住输入框焦点，点击只改变选中项、不发送；右侧 `↑` 按钮（`aria-label="发送选中的预填建议"`、`title="发送选中的预填建议（Tab）"`）点击后发送当前选中项。键盘焦点始终留在输入框，鼠标选择不会写入草稿。
- 用户输入非空草稿、输入阶段非 `plain`、提交中或等待 Host 接收时隐藏建议（不删除已取回的结果；清空后可再次显示同一建议，不再请求，除非已发送进入新回合）。发送后的空档不会闪回上一轮建议：新回合结束才重新请求并显示。
- 会话运行中不显示；前端也只在会话真正空闲时发起请求。
- 提示行所在分组为 `role="group"`、`aria-label="预填建议"`；除两条建议选择按钮与 `↑` 发送按钮外，不含标签或提示文字。

## Host 协议

`POST /auraf-prefill`，请求体 `{ "sessionId": "…" }`（Host 仍兼容可选的 `"refresh": true`，但当前客户端不再发送；`refresh` 跳过缓存并附上上一对建议请模型避免重复），返回 JSON `{ suggestions: string[] | null, turnKey: string | null }`；有两条候选时 `suggestions` 恰好含两项，没有可用候选时为 `null`。

- 通过 `ctx.sessions.get(sessionId).deriveMessages()` 读取 **live** 会话；无会话服务返回 503，会话未就绪/已关闭返回 404，读取失败返回 409。
- `extractLastReply()` 只取最后一条对话来源的 user 消息之后最后一条 assistant 文本；返回 `{ assistantText }`，不返回也不向提示词发送用户上一句。忽略 system/developer/tool、compaction 摘要与运行期注入。最后一条 user 之后没有 assistant 文本时不回退更早轮次，返回 `{ suggestions: null, turnKey: null }`。
- 助手文字最多 6000 码点送入提示词（超出时保留首尾并用省略号）；不发送用户上一句、完整历史或图片。`turnKey` 是会话内**上一条助手正文**的文字指纹（不持久化），用户上一句变化不会改变它。
- 模型选择：按标注 A9，预填有**独立模型与推理强度设置**（见下节），默认跟随共享默认模型。
- `buildPrefillSystem()` 要求只输出随机 nonce 标记之间恰好两行建议（每行一条），或只写 `NONE`；协议/模型失败做一次有界重试，仍失败返回 502。只给出一条、两条相同、空行、NONE 与建议混写、标记外文字、重复标记、占位文字或空响应都按协议错误处理。
- 每条建议最长 240 码点（超出裁剪并以省略号结尾），行内换行/连续空白折叠为空格；每条必须保持一行。用户提示只放上一条助手正文（`LAST_REPLY` 块）；`refresh` 时附上上一对建议并要求换一对。
- Host 维护最多 50 项的内存缓存（`sessionId:turnKey` → 两条建议数组 | null）。`refresh: true` 跳过缓存命中并重新调用模型（附上上一对建议以避免重复），随后更新缓存；不写磁盘、不进入会话日志、不写笔记。
- `inject` 为 `['webServer', 'llm', 'agentDefaultModel', 'sessions']`。

## 模型与推理强度设置（A9）

插件注册自己的 `settings.section`（id `aurafolio-prefill`，标签「预填」，order 43），与说AI话、对齐设置并列：

- `GET /auraf-prefill/settings` 返回 `saved`、`configError`、共享默认选择 `default`、`effective`、可用 `groups`/`failures` 与 `writable`。
- `POST /auraf-prefill/settings` 接受 `{ model: {provider, model} | null, reasoningEffort: string | null }`；只通过 `ctx.configEditor.edit()` 写入插件行的 `config.model` / `config.reasoningEffort`。
- 未单独配置模型时跟随 `ctx.agentDefaultModel.currentSelection()`；未覆盖推理强度时跟随共享默认的推理强度；单独覆盖模型时 `reasoningEffort: null` 使用该模型默认强度，非 `null` 必须是模型公布的强度。
- 保存前会验证模型路由与推理强度；只读环境返回 503。设置只影响预填请求。
- 输入区提示逻辑与开关仍由 `@aurafolio/prefill` 独立提供，可单独禁用该包。

## 测试与验证

- `node --test --test-concurrency=1 packages/prefill/test/*.test.mjs`：**34 项通过**（2027-01-02，两条候选与键鼠交互修订后，另含 `ArrowUp`/`ArrowDown`/`Tab` 的 `stopPropagation` 回归断言），覆盖只取上一条助手正文（不含用户上一句）、指纹只看助手正文、提示词边界（帮助用户说出下一步想说的话、两条不同候选、不读取也不改写草稿、不读用户上一句/完整历史、`NONE`）、两条协议校验（单行/重复/空行/NONE 混写重试）、Host 协议/缓存/NONE、`refresh` Host 路径、设置接口 GET/POST 的保存/校验/清除/只读/坏配置、插槽注册为 `conversation.input.dock` 且不再注册 `conversation.composer.dock`、客户端只读与显隐条件、两条建议渲染与默认选中第一条、↑/↓ 选择后 Tab 发送选中项、点击建议改为选中并用 `↑` 按钮发送、`mousedown` 保焦点、Shift/Ctrl/其他键/输入框外/输入法组合不拦截且这些情况下不停止传播、新回合重新请求、回合结束时已有草稿仍立即请求、草稿清空显示已取回建议、提交中与 `pendingSubmissions` 非空时不显示旧建议且不闪回。
- 2027-01-02 在现有 `F:\FolioShadow` 的 DSH 0.4.0-rc.2 隔离影子状态（独立 `DSH_HOME`、本地 mock provider、独立 Chrome profile，当前 worktree 包以 `link:` 加载；未重建 Folio 构建）中重跑真实浏览器端到端：**93 项检查全部通过**。预填部分验证了空白新会话无建议且说AI话按钮置灰；首轮后出现两条不同候选、默认第一条选中、建议行不是 Tab 停靠点、`↑` 按钮 aria 为「发送选中的预填建议」；`Shift+ArrowDown` 不改选中与草稿；`ArrowDown` 选第二并夹在边界；`ArrowUp` 回到第一且**草稿仍为空、宿主历史不再被召回**，再按 `ArrowUp` 仍不召回；`Shift+Tab` 不发送；点击助手回复使焦点离开输入框后 `ArrowDown` 不改选中不发送；点击第二条只选中、不失焦、不发送、不写草稿；点击 `↑` 按钮发送选中第二条后旧预填立即消失、草稿清空、用户气泡先出现，回合结束出现全新第 2 对；第 2 对按 Tab 发送第一条后同理出现第 3 对。mock 请求日志确认 3 次预填调用（seq 4/7/10）各自只含对应上一条助手正文，不含任何用户消息、不含其他轮次回答。此前一轮真实浏览器探索复现了 `ArrowDown` 后按 `ArrowUp` 会把上一条用户消息召回输入框、导致预填消失的缺陷；仅 `preventDefault()` 无效，加入 `stopPropagation()` 后重跑通过。证据见 [影子验证 JSON](../../../docs/evidence/2027-01-02-input-layer-shadow-verification.json)、[影子验证记录](../../../docs/evidence/2027-01-02-input-layer-shadow-verification.md) 及其中截图。
- 证据边界：真实浏览器 + 真实 Host 进程 + 本地 mock provider；**未接入真实外部 Provider**，因此未验证候选质量、延迟；独立 DSH Web 页而非 Tauri 桌面安装包，未重建 Folio 构建，设置热重载本轮未重跑；生产 `~/.dsh`、`%LOCALAPPDATA%\Folio` 未触碰，未提交或发布。
- `scripts/test-sound.cjs` 已同步偏好默认：`prefillEnabled: true`，以及 `tidyEnabled` / `alignmentEnabled` / `notesEnabled` 默认 true。
- 2026-12-29 与 2026-12-30 的隔离 DSH 0.4.0-rc.1 + 本地模拟 provider 验证对应旧的三按钮 + 接受回填设计（默认开启；第二行标签「模型推测」+ 内容 + ↑/↻/×；换一条第二次请求；接受只填输入框不发送；设置热重载），证据见 [docs/evidence/2026-12-30-input-layer-isolated-verification.md](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)，不再代表当前源码的交互。
- 2027-01-01 第一轮隔离验证（调整前，保留为位置/交互历史）：提示位于输入卡片正上方独立一行（`bottom=764 <= card top=770`，宽与卡片一致，不在 `[data-composer-dock]` 内）；空输入框聚焦时按 Tab 后提示立即隐藏，22ms 采样到 `setDraft` 生效、59ms 起输入框清空，随后出现对应 mock 助手回答与下一条 `prefill n=2` 建议。证据见 [docs/evidence/2027-01-01-prefill-tab-send-isolated-verification.md](../../../docs/evidence/2027-01-01-prefill-tab-send-isolated-verification.md)（其中的标签与提示文字截图属于调整前状态）。
- 2027-01-01 第二轮隔离验证（单条纯文本交互历史，不再代表当前源码）：主对话 mock 延迟 1200ms、预填延迟 350ms。回合运行中输入并保留草稿，回合结束时 mock 已收到 `prefill n=1` 且草稿仍非空、提示隐藏；清空草稿后提示出现（仅建议文本、无标签/Tab 提示/按钮、`aria-label="预填建议"`、仍在卡片上方且宽度与卡片一致），清空前后没有额外请求。提示可见时输入自己的消息并按 Enter，约 10ms 采样从发送到新回答与新预填返回：提示全程为 false，直到新回答出现且 `prefill` 增至 2 后才显示第 2 条建议，没有闪回旧提示。Tab 发送在 32ms 采样到 `setDraft`、81ms 起草稿清空且提示隐藏；Shift+Tab 与输入框外 Tab 计数不变。证据见 [docs/evidence/2027-01-01-prefill-timing-text-only-verification.md](../../../docs/evidence/2027-01-01-prefill-timing-text-only-verification.md)。该历史证据不代表当前两条候选、↑/↓ 选择、`↑` 按钮发送与只读上一条正文的源码；当前源码的真实浏览器 + Host 复核见 2027-01-02 影子验证记录。真实外部 Provider 的模型质量、Folio 候选包构建/安装、Tauri 桌面壳与设置热重载仍未验证。
- 隔离说明：上述 2026-12-29、2026-12-30 与 2027-01-01 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`；2027-01-01 两轮验证使用临时 `DSH_HOME`、临时 `workspace-controller.documentsDirectory`、独立端口与临时 Chrome profile，结束后已清理。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [第二轮隔离验证证据](../../../docs/evidence/2027-01-01-prefill-timing-text-only-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 A5–A9 为准，2027-01-01 用户明确选择「输入卡片上方独立一行（方案 A）」并改为「只保留 Tab 直接发送交互 + 浅色提示，去掉其他按钮和回填输入框设计」；同日第二轮进一步去掉行内「模型推测」「Tab 直接发送」文字，并把请求时机修正为上一轮对话结束即请求、输入为空时显示、发送时不闪回。2027-01-02 用户明确预填职责是「帮助用户说出下一步想要说的话」，与说AI话（补全已有草稿）区分；同日晚些时候用户明确预填提供两条候选供选择，加 ↑/↓ + Tab 与 `↑` 按钮鼠标发送，且预填只读上一条正文（助手上一轮最终回答），说AI话读取会话所有正文历史。
