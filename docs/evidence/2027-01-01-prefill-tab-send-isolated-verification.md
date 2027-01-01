# 预填提示与 Tab 直接发送的隔离 DSH 浏览器验证（2027-01-01）

> 后续调整（2027-01-01 第二轮）：用户要求去掉行内的「模型推测」与「Tab 直接发送」文字，并修正预填时机（应在上一轮对话结束就存在，而不是发送前才短暂弹出）。当前源码的行为与证据见 [2027-01-01-prefill-timing-text-only-verification.md](./2027-01-01-prefill-timing-text-only-verification.md)。本文件保留第一轮验证记录；其中的标签与提示文字截图属于调整前状态。

针对 2027-01-01 用户确认的调整——预填从 `conversation.composer.dock` 移到输入卡片上方的 `conversation.input.dock`，只保留一行浅色「模型推测」+「Tab 直接发送」，去掉接受/忽略/换一条按钮与回填输入框设计——在独立隔离的 **DSH 0.4.0-rc.2 Host + 真实浏览器（Headless Chrome via CDP）** 中验证了位置、样式和键盘交互。模型是本地 loopback mock，不是真实外部 Provider。

## 结论

- 预填提示独占一行，位于输入卡片正上方；不在原生统计条所在的 `[data-composer-dock]` 内。
- 提示内容为 `模型推测` + 建议文本 + `Tab 直接发送`；内部没有按钮、没有边框/底色/卡片强调色；宽度与输入卡片完全对齐。
- 焦点在空输入框内按 Tab：提示立即隐藏，输入框最终保持为空，建议作为用户消息直接发送；下一轮回答结束后出现新的预填建议。
- Shift+Tab、焦点不在输入框时按 Tab 均未触发发送，提示保留。
- 边界：没有验证真实外部 Provider 的模型质量、没有构建/安装 Folio 桌面候选包、没有在 Tauri 壳内验收、本轮没有重测设置热重载。运行中的 live 环境未被验证写入。

## 隔离环境

- 隔离根：`%TEMP%\auraf-prefill-verify`（验收后已整体清理）。
  - `DSH_HOME=%TEMP%\auraf-prefill-verify\home`，全新 `web` profile，不复制 live profile。
  - `DSH_AGENTS_HOME=%TEMP%\auraf-prefill-verify\agents`。
  - `workspace-controller.documentsDirectory` 覆盖到 `%TEMP%\auraf-prefill-verify\documents`，启动目录为同根的 `workspace`。
- 隔离 Host：官方 CLI `node <global dsh>/lib/bin.js --profile web --host 127.0.0.1 --port 0 --no-open`，实际监听 `127.0.0.1:43973`，启动时有一次与本验证无关的 `dsh-working-directory-context` 模块缺失 warning，其余正常。
- 临时 profile 通过 `dsh plugin --profile web add <paths>` 以 `link:` 链接本工作树（分支 `dsh-8c57dc54-cdff`，改动未提交）的全部 `@aurafolio/*` 包；`cordis.patch.yml` 仅在临时 profile 中写入：
  - `agent-default-model`: `mock-provider/default-chat`
  - `llm-pi-ai`: `mock-provider`（OpenAI-compatible，`baseURL=http://127.0.0.1:18999/v1`，`apiKeyEnv=AURAF_MOCK_KEY`，模型 `default-chat` / `alt-chat`）
  - `workspace-controller.documentsDirectory`: 上述临时 documents 目录
- 本地 mock LLM：`127.0.0.1:18999`。普通对话回复 `这是本地模拟助手的第 N 条回答：已收到你的消息。`；系统提示含 `<<<AURAF_PREFILL_<nonce>_OPEN/CLOSE>>>` 边界时按预填协议回复 `第N条预填建议：先运行隔离测试，确认结果后再继续。`。请求记录写入临时 `mock-log.jsonl`。
- 浏览器：Chrome `--headless=new --remote-debugging-port=19222 --user-data-dir=<temp>\chrome --window-size=1440,1000`，通过 CDP 在真实页面输入、发送与按 Tab；没有操作用户正在使用的浏览器窗口。
- 运行中的 live DSH/Folio GUI（`http://127.0.0.1:51145`）与 live profile 未停止、未写入；本次只在临时 `DSH_HOME` 内操作。

## 位置与样式

流程：新建会话 → 在输入框输入并发送「请告诉我当前进度。」→ 等待 mock 第 1 条回答与回合结束 → 预填提示出现。

- 提示文本：`模型推测\n第1条预填建议：先运行隔离测试，确认结果后再继续。\nTab 直接发送`。
- 提示内 `button, [role="button"], a` 数量为 **0**。
- 几何（CSS px，视口 1440×1000）：
  - 提示：`top=745, bottom=764, left=318.6875, right=1079, width=760.3125, height=19`
  - 输入卡片 `[data-composer-card]`：`top=770, bottom=872, left=318.6875, right=1079, width=760.3125`
  - 原生统计条 `[data-composer-dock]`：`top=872, bottom=898, left=500.84375, right=896.84375, width=396`
  - 提示 `bottom (764) <= card top (770)`，与卡片左/右边界及宽度差为 0。
  - 提示 `closest('[data-composer-dock]')` 为 `false`；位于 `[data-slot="conversation.input.dock"]` 内（`true`）。
- 计算样式：提示背景 `rgba(0, 0, 0, 0)`、上/左边框宽度 `0px`；正文字色 `rgb(201, 190, 165)`（12px/18px），`模型推测` 与 `Tab 直接发送` 为更浅的 `rgb(165, 154, 132)`。
- 原生统计条仍在卡片下方独立一行，未被预填挤压或替换（见截图）。
- 截图：[提示位于输入卡片上方](./2027-01-01-prefill-hint-above-composer.png)（`ui-hint.png`）。

## Tab 直接发送

在第一轮提示可见、输入框为空且已聚焦时：

1. 发送 Tab 前页面状态：提示可见（第 2 条建议），输入框空、焦点在 `[data-composer-input]`；mock 日志为 5 次 chat、2 次 prefill、共 7 条。
2. 按下 Tab 后立即采样（同一 CDP 流程，毫秒为按下后的近似时间）：

| 采样 | 提示可见 | 输入框文本 | 焦点在输入框 | 页面最后一条回答 |
|---|---|---|---|---|
| 22ms | false | `第2条预填建议：先运行隔离测试，确认结果后再继续。` | false | 第 5 条回答 |
| 59ms | false | 空 | true | 第 5 条回答 |
| 112ms | false | 空 | true | 第 5 条回答 |
| 190ms | false | 空 | true | 第 5 条回答 |
| 344ms | true（已是第 3 条建议） | 空 | true | 第 8 条回答 |

22ms 时观察到 `setDraft` 已写入建议、`submit` 尚未完成；59ms 起输入框已清空、提示已隐藏。最终用户消息就是该建议，输入框不保留建议文本。

3. mock 日志：第二次 Tab 后新增 chat 请求（回答 `第 8 条回答`）与 `prefill n=3`。后续自动交接请求的输入（`AURAF_HANDOFF_062655eb966456b1_TRANSCRIPT`）中，`[用户来源]` 正是 `第2条预填建议：先运行隔离测试，确认结果后再继续。`；第一次 Tab 后的交接请求同样记录 `[用户来源] 第1条预填建议：先运行隔离测试，确认结果后再继续。`。
4. 页面记录中，用户气泡依次为「请告诉我当前进度。」「第1条预填建议：先运行隔离测试，确认结果后再继续。」「第2条预填建议：先运行隔离测试，确认结果后再继续。」，各自后面是对应的 mock 助手回答；第 2 个新回合结束后出现 `第3条预填建议` 的新提示。
5. 截图：[Tab 发送后的会话与下一条提示](./2027-01-01-prefill-after-tab-send.png)（`ui-after-tab.png`，显示 Tab 发送产生的用户气泡、助手回答与新的第 2 条提示）。

## 不触发发送的情况

- **Shift+Tab**：提示（第 2 条）可见、焦点在输入框时按下；焦点按原生行为离开输入框，提示仍在、输入框为空，mock 日志仍为 5 chat / 2 prefill（无新增请求）。
- **焦点不在输入框时 Tab**：提示仍可见、输入框为空，mock 日志无新增请求（Tab 把焦点移入输入框，未触发拦截发送）。
- Node 测试另覆盖：带 Ctrl/Alt/Meta 的 Tab、Enter、其他按键、IME composing、提示隐藏时、输入框已有文字时均不发送；发送后同一建议不重复发送；新回合重新请求（`packages/prefill/test/*.test.mjs`，28 项通过）。

## 未验证范围与边界

- 本验证只覆盖「输入卡片上方浅色提示 + Tab 直接发送」的位置、样式与键位行为；预填设置页、设置热重载、`refresh` Host 路径仍是既有证据与 Node 测试，本轮未在真实 Host 重测。
- 模型为本地 deterministic loopback mock；没有验证真实外部 Provider 的延迟、失败、模型质量或 token 计费。
- 未构建/安装新的 Folio 候选包，未在 Folio Tauri 桌面壳内验收；验证的是 Folio 实际加载的同一套 DSH Web Host 与 `@aurafolio/*` 插件源码（经临时 profile 链接）。
- 未改动 live profile（`~/.dsh/profiles/web` 只读参考）与 `C:\Users\cxk\AppData\Local\Folio\packages`；验证没有覆盖 live 界面。

## 清理

隔离 Host、mock 与 Headless Chrome 在验收后停止，`%TEMP%\auraf-prefill-verify` 已删除；未残留本次占用的监听端口。
