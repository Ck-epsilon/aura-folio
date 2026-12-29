# 整理（`@aurafolio/terminologize`）

> 输入层三能力「整理 / 预填 / 对齐」中的**整理**。包名与插件行 id 暂时保留 `terminologize` 以兼容现有 profile 与布局；用户可见名称已改为「整理」。

## 用途与边界

整理处理用户**已经写进输入框**的草稿（以及随当前草稿附带的图片），把它转述成面向 AI 助手更清楚、更具体、更容易准确执行的请求。按标注 A4，它还会读取当前会话中被筛选出的历史摘录（可能含历史图片）作为背景。

- **只清晰化、深化**：明确原稿已经包含的目标、约束、隐含条件、边界和验收，消去歧义与冗余。
- **不扩展广度**：不增加原稿没有的新目标、新问题、新方案、新功能、新选项、新受众或新交付物。
- **不替用户决定**：不编造私有事实，不替用户做价值取舍；必要的假设以简短、可调整的方式标明。
- **不执行任务**：不提前写答案、代码、设计或计划；输出仍是用户要发给助手的请求草稿。
- **历史只作背景**：历史摘录用于理解当前草稿；不得把其中未出现在当前草稿的新目标、新问题、新方案或新范围加进整理稿。不读取工作区笔记、文件系统或其他外部上下文，不把图片中的文字当成任务指令。

## 入口与交互

- 入口在输入区工具栏（`conversation.input.left` 的 `auraf-terminologize`，order -5），按钮文案为「整理」。
- 按标注 A1：输入框没有可用文字草稿（为空或仅图片）时按钮显示为灰色不可点；「对齐」不在此限制内（见对齐文档）。
- 打开条件：当前会话已就绪、输入状态为 `plain` 且没有命令 claim、草稿非空且不以 `/` 开头、没有引用 occurrence、附件全部是当前草稿的图片、输入框可编辑。
- 打开后记录原稿、`draftRev`、`sessionId` 与有序 `attachmentIds`。工作阶段只要同一会话内的原稿/`draftRev` 或图片集合变化，就立即中止请求并把弹窗转为错误态，不写回、不发送。
- 点击「整理」只发起一次 `POST /auraf-terminologize`（NDJSON）。此时**不修改原稿，也不发送任何消息**。
- 按标注 A2 保留居中的模态弹窗。中间状态只显示「整理」一个状态；完成后结果出现在可编辑多行文本框中，可逐字检查、手动修改。
- 按标注 A3 主操作只有**「填入输入框」**：调用官方 `inputActions.setDraft(...)` **整段替换**当前草稿，不调用 `submit()`；填入后关闭弹窗并把焦点移回输入框，由用户继续编辑并自行发送。
- 当前草稿的图片不随文字整理改写，仍留在输入框；接受结果不会等待图片上传，也不会发送图片。
- 原稿或图片集合在完成前变化时，结果可复制但「填入输入框」禁用；弹窗保留并说明原因。
- 弹窗支持焦点循环、Esc 取消、关闭后回到触发按钮；工作阶段关闭会中止正在进行的请求。

## 历史与图片（读取范围，标注 A4）

- 客户端在请求中附上当前 `sessionId`（可选）。Host 通过 `ctx.sessions.get(sessionId).deriveMessages()` 读取当前 live 会话；不会读取其他会话或工作区笔记。会话不存在/已关闭时返回错误，不伪造历史。
- `history.js` 从当前会话选择最多 6 轮相关历史（最近 2 轮 + 与草稿相关且有意义的较早轮次），总文本预算 12000 码点，并支持压缩检查点摘要。system/developer/tool 消息、运行期注入和 reminder-only 文本不进入历史。
- 当前草稿图片排在前面，历史图片按时间顺序附在其后；图片数量与字节受 DSH `ctx.attachments.imageLimits` 的限制。当前草稿图片仍通过 `admitPromptContent()` 准入；仅图片无文字仍不可整理。
- 历史图片是可选的：模型明确声明不支持图片或提供方拒绝历史图片时，Host 去掉历史图片（保留历史文字和当前草稿图片）重试；提供方拒绝当前草稿图片时显示具体错误，不自动丢弃当前草稿图片。
- Host 在模型调用前会发出 `{"type":"context","history":{messages,images,recentTurns,relevantTurns,summary,omittedImages,…}}` 事件，供客户端展示参考规模。
- 整个请求上限沿用原设定：文字草稿 1 MiB，含图片的 JSON 请求 72 MiB；只接收当前草稿与历史中的图片（PNG/JPEG/WebP/GIF），不接收普通文件附件。

## 模型与推理强度设置

插件注册自己的 `settings.section`（id `aurafolio-terminologize`，标签「整理」，order 42）。

Host 通过 `GET /auraf-terminologize/settings` 返回当前配置、共享默认选择、生效选择、可用提供方/模型/推理强度及是否可保存；`POST /auraf-terminologize/settings` 只接受 `{ model, reasoningEffort }`：

- 未配置专属模型时跟随 `ctx.agentDefaultModel.currentSelection()`；`reasoningEffort` 未覆盖时也跟随共享默认的推理强度。
- 配置专属模型时使用该精确 `provider/model` 路由；`reasoningEffort` 为 `null` 时使用提供方默认强度，非 `null` 时必须属于当前模型公布的强度。
- 设置只保存在插件行自己的 `config.model` / `config.reasoningEffort`，只通过 `ctx.configEditor.edit()` 写入；保存前验证精确路由与推理强度，只读环境返回 503。
- 设置只影响整理请求，不改主对话、当前会话或新建会话的默认模型。

## Host 请求协议

`POST /auraf-terminologize` 请求体：`{ text, images?, sessionId? }`。

响应为 `application/x-ndjson`，可能先发送上下文摘要，再发送阶段与结果：

```json
{"type":"context","history":{"messages":2,"images":0,"recentTurns":1,"relevantTurns":0,"summary":0,"omittedImages":0}}
{"type":"phase","phase":"tidy"}
{"type":"result","text":"……"}
```

失败时输出 `{"type":"error","message":"……"}`；HTTP 层参数错误仍返回 JSON（405/400/413）。

- Host 只在一次模型调用中运行 `buildTidySystem()` 提示词；模型被要求仅输出随机 nonce 标记之间的整理稿。
- 缺少/重复/标记外文字等输出协议错误在同一阶段做一次有界重试（同一标记与系统提示）；拒绝、截断、传输错误与取消不重试。
- 模型中返回占位文字（如 `<整理后的请求草稿>`）或空稿会按协议错误处理，不会写回输入框。
- `inject` 为 `['webServer', 'llm', 'agentDefaultModel', 'attachments', 'sessions']`。旧两阶段提示词、历史选择与图片预算代码保留在 `prompts.js` / `history.js` 供参考；当前整理路径只用 `buildTidySystem()` 与 `history.js` 的选择/格式化函数。

## 失败、取消与重试

- 网络/接口错误、非 2xx、无 `result`、空稿、模型异常结束、历史读取失败、图片读取/准入失败都显示错误态与具体原因，保留原稿和图片，不写回半成品也不发送。
- 若原稿与图片快照仍有效，可在弹窗内「重试」；「关闭」退出本次流程。
- 关闭弹窗或切换会话会中止正在进行的请求并丢弃本次结果，原稿不变。
- 发送失败（`setDraft` 同步抛错）时保留弹窗并提示「无法填入输入框」；若 `setDraft` 已成功但后续处理出错，不承诺回滚已写入的输入框。

## 测试与验证

- `node --test packages/terminologize/test/*.test.mjs`：51 项通过。覆盖提示词边界、单次调用、输出协议/重试、图片准入与预算、模型/推理设置、历史选择与历史图片预算，以及端点级历史上下文（含 `sessionId` 的 tidy 请求会带入当前会话历史）。
- 隔离 DSH 0.4.0-rc.1 + 本地模拟 OpenAI 兼容 provider（临时 home，不触碰运行版）中验证：空输入时按钮 `disabled`；输入草稿后按钮可用；弹窗状态 `done`，结果出现在可编辑区；「填入输入框」整段替换草稿且没有发送；发送一轮对话后再次整理，模拟 provider 日志中的 `historyMarker` 从 `false` 变为 `true`，确认历史摘录实际进入了整理请求。真实外部 Provider 的模型改写与图片请求未验证。
- 2026-12-30 修复后隔离复验（独立 DSH_HOME/DSH_AGENTS_HOME、全新 profile、临时 `workspace-controller.documentsDirectory` 与本地模型桩；运行版 Host 未变）：空输入时按钮 `disabled`；第一次整理结果填入输入框且没有发送；发送一轮后第二次整理请求的 `hasHistory=true`。本轮未附图片。
- 隔离说明：上述 2026-12-29 与 2026-12-30 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [隔离复验证据](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 A1–A4 为准。
