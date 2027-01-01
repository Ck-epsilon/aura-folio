# 预填（`@aurafolio/prefill`）

输入层三能力「整理 / 预填 / 对齐」中的**预填**。它是会话内的可选能力，不是整理，也不是工作区对齐。按用户标注 A5–A9 与 2027-01-01 的位置 / 交互调整修订。

## 用途与边界

- 根据**上一轮问答**推测用户下一句可能怎样提问，在输入卡片上方显示一行浅色预输入提示。
- 建议是**模型推测**，不是用户已决定的内容；每个空闲窗口只显示一条。提示行只显示推测文本本身（最多两行截断），不添加「你可能想接着问」之类前缀，也不显示「模型推测」「Tab 直接发送」等标签或提示文字。
- 请求在上一轮回合结束、会话空闲时立即发起，不以输入框为空为前提；提示行只在存在上一轮回答、会话空闲、输入框为空且为 plain、无附件/引用时显示；输入框已有文字、会话运行中、提交中或等待 Host 接收（pendingSubmissions 非空）时不显示；没有上轮回答时不显示。
- 开启时只读取上一轮用户提问与助手最终回答所需的必要文字，不读取完整历史、工作区笔记或文件；不写笔记。
- 不占用、不覆盖 DSH 原生灰字。只有显示预填且焦点位于输入框内时，Tab 才拦截用于直接发送该建议；其余时候不改变原生 Tab 行为。
- 没有接受/忽略/换一条等按钮，也没有把建议回填进输入框供编辑的流程；唯一交互是在空输入框内按 Tab 直接发送。

## 开关与默认

- 按标注 A8：开关位于 AuraFolio 设置分区的「输入层」卡片，文案「预填下一句」，**默认开启**（`prefillEnabled: true`）。
- 关闭时不请求 Host、不读取会话、不生成、不显示建议。开关只影响这台设备上的客户端界面，保存在 `aurafolio.prefs`。
- 「整理」「预填」「对齐」「工作区笔记」各自有独立开关；预填关闭不影响其他能力。

## 客户端行为（A5、A6、A7；2027-01-01 调整）

- 插槽：`conversation.input.dock`（`id: auraf-prefill`，`order: 30`），位于输入卡片上方的 composerStack 末尾。现有条目按 order 纵向排列：待办 0、目标 10、队列/任务 20，预填 30 因此紧贴输入卡片、独占一行，不与原生统计条（`conversation.composer.dock`）共享横向空间。使用会话作用域标准 props（`sessionId`、`useSession`、`useInput`、`inputActions`）并注入 `prefs`。
- 请求条件：开关打开、会话已打开且真正空闲（`openState === 'open'`、`running === false`、非空白、未等待首个回合、`pendingSubmissions` 为空）。请求不依赖输入框草稿、附件、引用、claim 或 `phase`：回合结束即请求，即使输入框已有草稿；因此不会等到发送清空草稿时才请求。
- 每个空闲窗口最多自动请求一次；会话开始新一轮（`running` 变真）、提交等待 Host 接收（`pendingSubmissions` 变化）、切换会话、关闭开关时取消在途请求、丢弃当前建议并重置。失败或没有有意义的推测（`NONE`）时静默不显示。客户端只发送 `{ sessionId }`，界面不再提供「换一条」。
- 建议显示为一行浅色文本：只有建议文本（最多两行截断）；不渲染标签、Tab 提示、按钮，也不显示卡片边框、强调色或底色。宽度与输入卡片对齐（`--dsh-composer-card-max-width`），使用次要文字色 token。
- **Tab 直接发送**：仅当预填可见、焦点在输入框（keydown 事件目标位于 `[data-composer-input]`）、且为不带 Shift/Ctrl/Alt/Meta 的单个 Tab 时拦截（捕获阶段 `preventDefault`）。处理方式为依次调用 `inputActions.setDraft(suggestion)` 与 `inputActions.submit()`，随后立即隐藏建议；建议不会留在输入框里供编辑，也不提供回填入口。若 `setDraft` / `submit` 抛出，清空草稿并保持可重试状态。其他按键、Shift+Tab、输入框外 Tab、输入法组合期间的 Tab 一律不拦截。
- 用户输入非空草稿、输入阶段非 `plain`、提交中或等待 Host 接收时隐藏建议（不删除已取回的结果；清空后可再次显示同一建议，不再请求，除非已发送进入新回合）。发送后的空档不会闪回上一轮建议：新回合结束才重新请求并显示。
- 会话运行中不显示；前端也只在会话真正空闲时发起请求。
- 提示行为 `role="group"`、`aria-label="预填建议"` 的非交互纯文本，不含按钮、标签或提示文字。

## Host 协议

`POST /auraf-prefill`，请求体 `{ "sessionId": "…" }`（Host 仍兼容可选的 `"refresh": true`，但当前客户端不再发送；`refresh` 跳过缓存并附上一条建议请模型避免重复），返回 JSON `{ suggestion: string | null, turnKey: string | null }`。

- 通过 `ctx.sessions.get(sessionId).deriveMessages()` 读取 **live** 会话；无会话服务返回 503，会话未就绪/已关闭返回 404，读取失败返回 409。
- `extractLastTurn()` 只取最后一条对话来源的 user 消息及其后最后一条 assistant 文本；忽略 system/developer/tool、compaction 摘要、运行期注入与 `<system-reminder>` 文本块。最后一条 user 之后没有 assistant 文本时不回退更早轮次，返回 `{ suggestion: null, turnKey: null }`。
- 用户文字最多 3000 码点、助手文字最多 6000 码点送入提示词（超出时保留首尾并用省略号）；不发送图片。`turnKey` 是会话内该轮文字指纹（不持久化）。
- 模型选择：按标注 A9，预填有**独立模型与推理强度设置**（见下节），默认跟随共享默认模型。
- `buildPrefillSystem()` 要求只输出随机 nonce 标记之间的一条建议或 `NONE`；协议/模型失败做一次有界重试，仍失败返回 502。
- 建议最长 240 码点（超出裁剪并以省略号结尾），换行折叠为空格；标记外文字、重复标记、占位文字或空响应按协议错误处理。
- Host 维护最多 50 项的内存缓存（`sessionId:turnKey` → 建议 | null）。`refresh: true` 跳过缓存命中并重新调用模型（附上一条建议以避免重复），随后更新缓存；不写磁盘、不进入会话日志、不写笔记。
- `inject` 为 `['webServer', 'llm', 'agentDefaultModel', 'sessions']`。

## 模型与推理强度设置（A9）

插件注册自己的 `settings.section`（id `aurafolio-prefill`，标签「预填」，order 43），与整理、对齐设置并列：

- `GET /auraf-prefill/settings` 返回 `saved`、`configError`、共享默认选择 `default`、`effective`、可用 `groups`/`failures` 与 `writable`。
- `POST /auraf-prefill/settings` 接受 `{ model: {provider, model} | null, reasoningEffort: string | null }`；只通过 `ctx.configEditor.edit()` 写入插件行的 `config.model` / `config.reasoningEffort`。
- 未单独配置模型时跟随 `ctx.agentDefaultModel.currentSelection()`；未覆盖推理强度时跟随共享默认的推理强度；单独覆盖模型时 `reasoningEffort: null` 使用该模型默认强度，非 `null` 必须是模型公布的强度。
- 保存前会验证模型路由与推理强度；只读环境返回 503。设置只影响预填请求。
- 输入区提示逻辑与开关仍由 `@aurafolio/prefill` 独立提供，可单独禁用该包。

## 测试与验证

- `packages/prefill/test/*.test.mjs`：30 项通过（2027-01-01 第二轮），覆盖最后一轮提取、提示词边界、Host 协议/缓存/NONE、`refresh` Host 路径、设置接口 GET/POST 的保存/校验/清除/只读/坏配置、插槽注册为 `conversation.input.dock` 且不再注册 `conversation.composer.dock`、客户端只读与显隐条件、纯建议文本提示（无标签/无 Tab 提示/无按钮）、Tab 在输入框内直接发送（`setDraft` 后 `submit`、立即隐藏、不重复发送）、Shift/Ctrl/其他键/输入框外/输入法组合输入不拦截、新回合重新请求、回合结束时已有草稿仍立即请求、草稿清空显示已取回建议、提交中与 `pendingSubmissions` 非空时不显示旧建议且不闪回。
- `scripts/test-sound.cjs` 已同步偏好默认：`prefillEnabled: true`，以及 `tidyEnabled` / `alignmentEnabled` / `notesEnabled` 默认 true。
- 2026-12-29 与 2026-12-30 的隔离 DSH 0.4.0-rc.1 + 本地模拟 provider 验证对应旧的三按钮 + 接受回填设计（默认开启；第二行标签「模型推测」+ 内容 + ↑/↻/×；换一条第二次请求；接受只填输入框不发送；设置热重载），证据见 [docs/evidence/2026-12-30-input-layer-isolated-verification.md](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)，不再代表当前源码的交互。
- 2027-01-01 第一轮隔离验证（调整前，保留为位置/交互历史）：提示位于输入卡片正上方独立一行（`bottom=764 <= card top=770`，宽与卡片一致，不在 `[data-composer-dock]` 内）；空输入框聚焦时按 Tab 后提示立即隐藏，22ms 采样到 `setDraft` 生效、59ms 起输入框清空，随后出现对应 mock 助手回答与下一条 `prefill n=2` 建议。证据见 [docs/evidence/2027-01-01-prefill-tab-send-isolated-verification.md](../../../docs/evidence/2027-01-01-prefill-tab-send-isolated-verification.md)（其中的标签与提示文字截图属于调整前状态）。
- 2027-01-01 第二轮隔离验证（当前源码）：主对话 mock 延迟 1200ms、预填延迟 350ms。回合运行中输入并保留草稿，回合结束时 mock 已收到 `prefill n=1` 且草稿仍非空、提示隐藏；清空草稿后提示出现（仅建议文本、无标签/Tab 提示/按钮、`aria-label="预填建议"`、仍在卡片上方且宽度与卡片一致），清空前后没有额外请求。提示可见时输入自己的消息并按 Enter，约 10ms 采样从发送到新回答与新预填返回：提示全程为 false，直到新回答出现且 `prefill` 增至 2 后才显示第 2 条建议，没有闪回旧提示。Tab 发送在 32ms 采样到 `setDraft`、81ms 起草稿清空且提示隐藏；Shift+Tab 与输入框外 Tab 计数不变。证据见 [docs/evidence/2027-01-01-prefill-timing-text-only-verification.md](../../../docs/evidence/2027-01-01-prefill-timing-text-only-verification.md)。真实外部 Provider 的模型质量、Folio 候选包构建/安装、Tauri 桌面壳与设置热重载仍未验证。
- 隔离说明：上述 2026-12-29、2026-12-30 与 2027-01-01 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`；2027-01-01 两轮验证使用临时 `DSH_HOME`、临时 `workspace-controller.documentsDirectory`、独立端口与临时 Chrome profile，结束后已清理。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [第二轮隔离验证证据](../../../docs/evidence/2027-01-01-prefill-timing-text-only-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 A5–A9 为准，2027-01-01 用户明确选择「输入卡片上方独立一行（方案 A）」并改为「只保留 Tab 直接发送交互 + 浅色提示，去掉其他按钮和回填输入框设计」；同日第二轮进一步去掉行内「模型推测」「Tab 直接发送」文字，并把请求时机修正为上一轮对话结束即请求、输入为空时显示、发送时不闪回。
