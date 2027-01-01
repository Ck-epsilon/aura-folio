# 对齐读取当前会话上下文（只读）——2027-01-01

**本轮为源码修改与单元/集成测试记录；未同步 live 安装，也未经正式集成/发布，不是 live 验收。** 工作树：`E:\aura\aura-folio\.agents\worktrees\dsh-353632b2-369e`，分支 `dsh-353632b2-369e`（基线 `a5430b5`；对齐源码与 main / 已发布 0.3.9 安装副本的原文件一致）。

## 1. 问题与用户澄清

用户在 live 会话（`session-353632b2-494d-4cdb-9f20-77afdedf7f6b`，工作区 `aura-folio`）里打开「对齐」；输入框草稿是“关于开屏动画你还有什么好的建议？”，模型却把领域测绘成 Android / iOS / Material 3 的移动端开屏动画。

定位：

- 旧实现 `start` 只接收 `workspaceId` 和 `draft`，模型收到的状态只有工作区 ID、草稿、对齐自己的阶段产物/问答/检索来源，不含当前会话对话、工作区名称或笔记。
- 用户讨论的是 Folio 桌面应用的启动过渡动画；抽掉上文后，“开屏动画”最常见的含义是移动端开屏/启动页。模型按最常见含义检索和测绘，不是插件写死，也不是读到了其他会话。
- 设计基线与 `packages/alignment/docs/DETAIL.md` 原本明确写“拥有独立于 DSH 会话的上下文”“不读工作区笔记或会话历史”。

用户随后修正边界（原话）：

> 只读取，不写入上下文不就不会污染上下文了吗？我之前担心的是对齐的过程会污染上下文，而不是不能读取上下文

因此本次修改的目标是：**打开对齐时只读读取当前会话最近对话作为背景；对齐自己的领域图、问答、确认与成稿仍不写入会话历史；“过程不污染上下文”继续成立。**

## 2. 改动

| 文件 | 改动 |
|---|---|
| `packages/alignment/session-context.js`（新增） | `SESSION_CONTEXT_LIMITS`：最多 8 条、用户单条 4000 字符、助手单条 6000 字符、总上限 16000 字符。只提取可见用户/助手文本；跳过 `system`、`tool`、`runtime-context` 等运行期注入、`<system-reminder>` 块和工具调用块；保留对话来源（`user`、`user-question-reply`、`im` 等）。取最近消息，逐条截断，超总上限从旧到新丢弃，返回 `{ messages, truncated }`，纯只读。 |
| `packages/alignment/index.js` | `inject` 增加 `sessions`；`start` 接受可选 `sessionId`，在 `sessions.get(sessionId).deriveMessages()` 上读取一次并存入本次对齐状态；没有会话服务 → 503，会话不存在/未就绪 → 404，读取异常 → 409，会话标识非法 → 400；不传 `sessionId` 时保持旧行为（`read:false`）。状态新增 `sessionContext`，后续 `reply` 各轮复用同一份，不重新读取、不调用任何会话写入方法。`snapshot` 只返回 `{ read, messageCount, truncated }`，不回传会话原文；`stateSummary` 向模型附带只读 `sessionContext`。 |
| `packages/alignment/prompts.js` | 起点改为“当前会话最近对话、草稿或一句话”；要求领域测绘先读 `sessionContext` 还原指代和对象，指代/对象/平台仍不明确时先提一个澄清问题再检索，明确不要按最常见领域默认假设测绘；说明上下文可能截断、只读不回写、对齐过程不进入主 Agent 会话历史。 |
| `packages/alignment/client.js` | `start` 请求携带当前 `sessionId`（存在时）；抽屉副标题改为“以打开时的输入框草稿（可为空）和当前会话最近对话为起点……对齐过程只读取当前会话，不写入 DSH 会话历史”；起点区增加 `data-auraf-align-session-context` 提示（最近 N 条 / 暂无对话 / 未读取）。「用空起点」仍读取当前会话。 |
| `packages/alignment/package.json` | `files` 加入 `session-context.js`。 |
| `packages/alignment/docs/DETAIL.md` | 更新定位、入口、起点、快照字段、内存状态、模型输入边界、错误码与测试计数（24 → 32）。 |
| `意图对齐与输入层能力.md` | 更新定位、输入、五阶段提问/进入条件、输入区 UI 描述：读取当前会话最近对话为只读背景、不写入。 |
| `packages/alignment/test/session-context.test.mjs`（新增） | 5 项：只提可见对话并跳过注入/工具/提醒、空输入、最近窗口、截断与总上限、单条超长截断。 |
| `packages/alignment/test/alignment.test.mjs` | 更新 inject 断言；新增fake sessions 及读取/写入计数；新增读取当前会话背景、后续轮保持、只读一次、零写入的集成测试，空白会话测试，503/404/400/409 错误测试。 |
| `packages/alignment/test/client.test.mjs` | 断言 `start` 携带 `sessionId`、上下文 chip 与“只读取当前会话，不写入 DSH 会话历史”文案。 |
| `packages/alignment/test/validate.test.mjs` | 断言提示包含只读背景、先读 `sessionContext`、不得按最常见领域假设测绘。 |

## 3. 实际执行的验证

在 `E:\aura\aura-folio\.agents\worktrees\dsh-353632b2-369e\packages\alignment` 下：

- 改动前基线：`node --test test/alignment.test.mjs test/validate.test.mjs test/client.test.mjs test/settings.test.mjs` → **24 tests / 24 pass / 0 fail**。
- 改动后：`node --test test/alignment.test.mjs test/validate.test.mjs test/client.test.mjs test/settings.test.mjs test/session-context.test.mjs` → **32 tests / 32 pass / 0 fail**。

测试覆盖到的“不污染”证据（fake session）：`start` 读取 1 次、`reply` 后读取仍为 1 次、会话写入方法调用 0 次、会话消息数组长度不变；发给模型的输入包含当前会话对话但不含系统提示、运行期注入、工具结果和提醒块。测试为 fake ctx + fake LLM，不是真实 DSH Host / 真实 Provider。

## 4. 未验证项与 live 状态

- **live 未改动、未验证**：安装目录 `C:\Users\cxk\AppData\Local\Folio\packages\alignment` 仍为 0.3.9 发布产物；运行中的 Host 仍加载旧版对齐代码。用户浏览器里已打开的那次移动端领域图属于旧对齐，重开后才会按新实现运行——而这一步需要先把改动集成进 main 并走发布/升级，或由用户明确授权对生产安装做带备份的同步与重载。
- 未在真实 DSH 0.4.0-rc.2 Host 上验证 `sessions` 注入、`deriveMessages()` 在空白新会话/冷会话/长会话上的时序；特别未验证工作区头部入口新建空白会话时 `sessionId` 是否已可由 `sessions.get` 取到（若取不到会返回 404 而非按空上下文打开）。
- 真实 Provider 在真实长会话中的领域判断质量、是否能稳定从上下文还原指代；其他会话类型（IM/团队/子代理生成的消息、较早消息被截断后的效果）。
- 本次没有新增“不读取会话上下文”的开关；「用空起点」与工作区头部入口（新建空白会话）的行为见上。
- 未处理：工作区名称/路径仍未传给模型，界面也只显示工作区 ID；这是本次定位到的另一个次要线索，未包含在本轮修改内。
- 写入本记录时未 commit、未 push、未发布；候选提交与交接状态以 `main-handoff` 运行记录为准。
