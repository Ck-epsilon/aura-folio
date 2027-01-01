# 预填去标签与时机修正的隔离 DSH 验证（2027-01-01 第二轮）

用户指出两点：去掉提示行里的「模型推测」「直接发送/Tab 直接发送」文字，只留建议本身；以及时机不对——总是在输入框打完字、发送前才短暂弹出，正确时机应是**上一次对话结束就存在**。本记录验证修复后的行为：预填请求在上一轮回合结束、会话真正空闲时立即发起，不再以「输入框为空」为请求前提；提示行只显示建议文本；用户打字、点发送时不会闪出旧提示。环境仍是隔离 DSH + 本地 loopback mock，不是真实外部 Provider。

## 修复要点

- 移除行内 `模型推测` 标签与 `Tab 直接发送` 提示及对应样式/节点；`aria-label` 改为「预填建议」，提示容器只渲染一个 `.auraf-prefill-text` 文本节点。
- 请求条件改为只看会话是否真正空闲：`openState === 'open'`、`running === false`、`blank !== true`、`awaitingFirstTurn !== true`、`pendingSubmissions.length === 0`；不再依赖输入框草稿、附件、引用或 `phase`。
- 显示仍要求输入框为空且 `phase === 'plain'`、无 claim/附件/引用（`inputAllowsSuggestion`），因此已有草稿、提交中、等待 Host 接收、运行中都不显示旧提示。
- 在 `session.pendingSubmissions.length` 变化时也重置当前建议并取消在途请求；发送后从提交中到 `running true` 的任何空档都不会显示上一轮建议。新回合结束才重新请求并显示新建议。

## 隔离环境

- 隔离根：`%TEMP%\auraf-prefill-verify2`（验收后已整体清理）。
  - `DSH_HOME=%TEMP%\auraf-prefill-verify2\home`（全新 `web` profile），`DSH_AGENTS_HOME=%TEMP%\auraf-prefill-verify2\agents`，`workspace-controller.documentsDirectory=%TEMP%\auraf-prefill-verify2\documents`，启动目录 `%TEMP%\auraf-prefill-verify2\workspace`。
  - 隔离 Host：官方 CLI `node <global dsh>/lib/bin.js --profile web --host 127.0.0.1 --port 0 --no-open`，实际监听 `127.0.0.1:15444`；启动时有无关的 `dsh-working-directory-context` 模块缺失 warning，其余正常。
  - 临时 profile 以 `link:` 链接本工作树（分支 `dsh-8c57dc54-cdff`，改动未提交）全部 `@aurafolio/*` 包；临时 `cordis.patch.yml` 配置 `agent-default-model=mock-provider/default-chat`、`llm-pi-ai` 的 `mock-provider`（`baseURL=http://127.0.0.1:18999/v1`、`apiKeyEnv=AURAF_MOCK_KEY`）与上述 documents 目录。
- 本地 mock LLM：`127.0.0.1:18999`。普通主对话延迟 **1200ms** 后返回 `这是本地模拟助手的第 N 条回答：已收到你的消息。`；标题/交接等辅助请求延迟 60ms；检测到系统提示含 `<<<AURAF_PREFILL_<nonce>_OPEN/CLOSE>>>` 时延迟 **350ms** 返回 `第N条预填建议：先运行隔离测试，确认结果后再继续。`。请求写入临时 `mock-log.jsonl`。
- 浏览器：Chrome `--headless=new --remote-debugging-port=19222 --user-data-dir=<temp>\chrome --window-size=1440,1000`（CDP），未操作用户浏览器窗口。

## 验证流程与结果

### 1. 回答结束即请求，即使输入框已有草稿

1. 新建会话，发送「请先给我一个简短回答。」；草稿被清空后立即（主对话 mock 仍在 1200ms 延迟内、尚未显示回答）在输入框输入并保留草稿 `我先写自己的下一句，等回答结束后保留。`。采样时 `answers=[]`（助手回答尚未出现）、`draft` 为该草稿、`hintPresent=false`、`focused=true`，确认是在回合运行中输入。
2. 等待回合结束与 mock 日志出现预填请求：`prefill=1`、`mainChats=1` 时，**草稿仍为 `我先写自己的下一句，等回答结束后保留。`**，`hintPresent=false`（输入框有字时提示隐藏，但请求已经完成）。
3. 用 Ctrl+A、Backspace 清空草稿（Lexical 清空后 `innerText` 为 `\n`，`inputAllowsSuggestion` 按 trim 视为空）；提示随即出现，文本为 `第1条预填建议：先运行隔离测试，确认结果后再继续。`。清空前后 mock 计数均为 `prefill=1, mainChats=1`，没有因为清空草稿或此前的输入而重新请求。

### 2. 纯文本提示与位置

提示快照：

- `innerText`：`第1条预填建议：先运行隔离测试，确认结果后再继续。`（仅建议文本）。
- `aria-label`：`预填建议`；子元素只有 `SPAN.auraf-prefill-text`（无 tag/tab 节点）；`button, [role="button"], a` 数量为 **0**。
- 不含 `模型推测`、`Tab` 或 `直接发送` 文字。
- 仍在输入卡片正上方：`aboveCard=true`，宽度与卡片一致（差 `0`），`closest('[data-composer-dock]')=false`，位于 `[data-slot="conversation.input.dock"]` 内。
- 背景透明 `rgba(0, 0, 0, 0)`、上边框 `0px`、正文色 `rgb(201, 190, 165)`、字号 `12px`；无卡片强调色或按钮。
- 截图：[只有建议文本的提示行](./2027-01-01-prefill-text-only.png)。

### 3. 手动发送不会闪出旧预填

在提示可见时，用户开始输入自己的消息 `这次手动发送，检查发送时不会闪出旧预填。`，提示立即隐藏（`hintPresent=false`，`draft` 为该消息）。随后按 Enter 手动发送，以约 10ms 间隔采样 400 次（约 4s），状态变化时间线（`ms` 为按下 Enter 后）：

| 时间 | 提示可见 | 输入框 | 页面可见的助手回答数量 | mock prefill 次数 |
|---|---|---|---|---|
| 20ms | false | 用户自己的消息 | 3 | 1 |
| 66ms | false | 空 | 3 | 1 |
| 1385ms | false | 空 | 4（新回答出现） | 1 |
| 1845ms | false | 空 | 4 | 2（新回合预填请求已返回） |
| 1868ms | true（第 2 条建议） | 空 | 4 | 2 |

从按下 Enter 到新回答出现、再到新预填返回之前，旧提示一次都没有出现；`prefill` 只从 1 增至 2（新回合完成后的一次），没有在发送空档多请求。页面用户气泡是手动输入的 `这次手动发送，检查发送时不会闪出旧预填。`，不是旧建议。截图：[手动发送后出现的第 2 条提示](./2027-01-01-prefill-after-manual-send.png)。

### 4. Tab 直接发送仍正常

第 2 条提示可见、输入框为空且聚焦时按 Tab：

| 时间 | 提示可见 | 输入框文本 | 焦点在输入框 |
|---|---|---|---|
| 32ms | false | `第2条预填建议：先运行隔离测试，确认结果后再继续。`（`setDraft` 已执行、`submit` 尚未完成） | false |
| 81ms | false | 空 | true |
| 178ms | false | 空 | true |

等待新回合完成：mock `mainChats` 2→3、`prefill` 2→3，页面出现 `第3条预填建议` 的新提示，且会话记录中用户消息为第 2 条建议原文。截图与时间线与上一轮证据一致；本轮同时确认新提示也只显示建议文本。

### 5. 不触发发送的情况

第 3 条提示可见时：

- **Shift+Tab**：提示仍为第 3 条、输入框空、焦点按原生行为离开输入框；mock 计数保持 `prefill=3, chats=7` 不变。
- **焦点不在输入框时 Tab**：提示仍为第 3 条、输入框空；mock 计数仍为 `prefill=3, chats=7` 不变（Tab 将焦点移入输入框但未触发发送）。

Node 测试另覆盖：带 Ctrl/Alt/Meta 的 Tab、Enter、IME composing、输入框有文字、提交中、`pendingSubmissions` 非空、运行中均不发送/不显示；发送后同一建议不重复发送；新回合重新请求。`packages/prefill/test/*.test.mjs` **30 项通过**。

## 未验证范围与边界

- 模型为本地 deterministic loopback mock（带固定延迟）；没有验证真实外部 Provider 的延迟分布、失败模式、模型质量或计费。
- 未重新测试设置页展示/设置热重载；本轮未改 Host 协议与设置页逻辑。
- 未构建/安装 Folio 候选包，未在 Tauri 桌面壳内验收；验证的是同一套 DSH Web Host 与 `@aurafolio/*` 插件源码（经临时 profile 链接）。
- 未改动 live profile 与 `C:\Users\cxk\AppData\Local\Folio\packages`；live GUI `http://127.0.0.1:51145`（PID 18196）在验证期间与清理后均保持运行，未被重启或写入。

## 清理

隔离 Host、mock 与 Headless Chrome 已停止，端口 `15444`、`18999`、`19222` 已释放；`%TEMP%\auraf-prefill-verify2` 已删除。
