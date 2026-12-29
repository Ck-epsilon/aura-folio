# 预填（`@aurafolio/prefill`）

输入层三能力「整理 / 预填 / 对齐」中的**预填**。它是会话内的可选能力，不是整理，也不是工作区对齐。按用户标注 A5–A9 修订。

## 用途与边界

- 根据**上一轮问答**推测用户下一句可能怎样提问，在输入框下方给出第二行预输入建议。
- 建议是**模型推测**，不是用户已决定的内容；每个空闲窗口只显示一条。内容只保留推测文本（不添加「你可能想接着问」之类的前缀），左侧保留「模型推测」标识。
- 只在存在上一轮回答、会话空闲、输入框为空且为 plain、无附件/引用时显示；输入框已有文字、会话运行中、没有上轮回答时不显示。
- 开启时只读取上一轮用户提问与助手最终回答所需的必要文字，不读取完整历史、工作区笔记或文件；不写笔记。
- 不占用、不覆盖 DSH 原生灰字，也不接管原生 Tab 行为；不自动发送。

## 开关与默认

- 按标注 A8：开关位于 AuraFolio 设置分区的「输入层」卡片，文案「预填下一句」，**默认开启**（`prefillEnabled: true`）。
- 关闭时不请求 Host、不读取会话、不生成、不显示建议。开关只影响这台设备上的客户端界面，保存在 `aurafolio.prefs`。
- 「整理」「预填」「对齐」「工作区笔记」各自有独立开关；预填关闭不影响其他能力。

## 客户端行为（A5、A6、A7）

- 插槽：`conversation.composer.dock`（`id: auraf-prefill`，`order: 30`），位于输入卡片下方，作为独立第二行；使用会话作用域标准 props（`sessionId`、`useSession`、`useInput`、`inputActions`）并注入 `prefs`。
- 请求条件：开关打开、会话已打开且空闲（`openState === 'open'`、`running === false`、非空白、未等待首个回合）、输入框 `phase === 'plain'`、无 claim、草稿为空、无附件、无引用。
- 每个空闲窗口最多自动请求一次；会话开始新一轮、切换会话、关闭开关时取消在途请求、丢弃当前建议并重置。失败或没有有意义的推测（`NONE`）时静默不显示。
- 建议显示为第二行：`模型推测` 标签 + 内容 + 三个图标按钮（均带 `aria-label` 与 `title`）：
  - **↑**「接受预填」：只调用 `inputActions.setDraft(suggestion)` 替换空草稿并聚焦输入框，仍由用户编辑、自行发送；不调用 `submit()`；接受后隐藏。
  - **↻**「换一条」：按标注 A7 提供；带 `refresh: true` 重新请求同一轮的建议，提示模型避免重复上一次建议；刷新期间保留当前建议并禁用按钮。
  - **×**「忽略预填」：同一空闲窗口不再显示或自动请求。
- 用户输入非空草稿时隐藏建议（不删除已取回的结果；清空后可再次显示，除非已接受或忽略）。
- 会话运行中不显示；后端也只在会话空闲时由前端发起请求。

## Host 协议

`POST /auraf-prefill`，请求体 `{ "sessionId": "…", "refresh"?: boolean }`，返回 JSON `{ suggestion: string | null, turnKey: string | null }`。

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
- 输入区工具栏逻辑与开关仍由 `@aurafolio/prefill` 独立提供，可单独禁用该包。

## 测试与验证

- `packages/prefill/test/*.test.mjs`：27 项通过，覆盖最后一轮提取、提示词边界、Host 协议/缓存/NONE、`refresh` 换一条（Host 绕过缓存并带上一条建议）、设置接口 GET/POST 的保存/校验/清除/只读/坏配置、客户端只读条件、图标动作、换一条、接受不发送。
- `scripts/test-sound.cjs` 已同步偏好默认：`prefillEnabled: true`，以及 `tidyEnabled` / `alignmentEnabled` / `notesEnabled` 默认 true。
- 隔离 DSH 0.4.0-rc.1 + 本地模拟 provider（临时 home）中验证：默认开启；发送一轮对话后第二行出现，内容为 `模型推测` + 一条建议，三个按钮分别为 ↑/↻/×；点击 ↻ 产生第二次 `/auraf-prefill` 调用；接受后输入框被填入建议文本、没有发送消息；未打开会话或空草稿前不显示。真实外部 Provider 的模型质量未验证。
- 2026-12-30 修复后隔离复验（独立 DSH_HOME/DSH_AGENTS_HOME、全新 profile、临时 `workspace-controller.documentsDirectory`、本地模型桩；运行版 Host 未变）：默认开启；第二行标签「模型推测」+ 内容 + ↑/↻/×（`aria-label` 为接受预填/换一条/忽略预填）；换一条得到另一条建议；接受只填输入框、不增加发送；通过 `/auraf-prefill/settings` 保存 `alt-chat` 后，Loader 热重载后的 GET 与下一次预填请求都使用 `alt-chat`，恢复默认后回到 `default-chat`。
- 隔离说明：上述 2026-12-29 与 2026-12-30 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [隔离复验证据](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 A5–A9 为准。
