# 输入层修复后的隔离 DSH 复验（2026-12-30）

这是对分支 `feature/input-layer-refactor`（提交 `8726200`）的 Studio/Client 输入层改动，在**独立隔离的 DSH 0.4.0-rc.1 Host** 上进行的真实 Host + 真实浏览器流程复验。它补上了 2026-12-29 首轮隔离验证之后由独立审查修复的若干问题；模型仍是本地 deterministic loopback mock，不是外部 Provider。

## 隔离环境

- 运行版 Folio Host 仍在 `127.0.0.1:28157` 运行，PID 21268；复验前后 PID、命令行、监听端口均相同。没有停止、重启或操作运行版界面。
- 隔离宿主进程由官方 CLI 启动：`node <global dsh>/lib/bin.js --profile web --host 127.0.0.1 --port 0 --no-open`，最终端口 `:31988`。隔离 Host 验收后停止，端口已释放。
- 隔离根：`%TEMP%\auraf-isolated-run`。该目录已整体清理；临时 home、profile、Chrome profile 均不保留。
  - `DSH_HOME=%TEMP%\auraf-isolated-run\home`（全新 `web` profile，不复制 live profile）
  - `DSH_AGENTS_HOME=%TEMP%\auraf-isolated-run\agents`
  - `%TEMP%\auraf-isolated-run\documents` 作为 Workspace 文档根
  - `%TEMP%\auraf-isolated-run\workspace` 作为 Host 启动目录
- 通过 `dsh plugin --profile web add <paths>` 把当前分支的全部 13 个 `@aurafolio/*` local 包以 `link:` 链接进临时 profile，bundle 注册为 profile layer。隔离 profile 的 `cordis.patch.yml` 额外写入（仅临时 profile）：
  - `agent-default-model`: `mock-provider/default-chat`
  - `llm-pi-ai`: `mock-provider`（OpenAI-compatible，`baseURL=http://127.0.0.1:18999/v1`，`apiKeyEnv=AURAF_MOCK_KEY`，模型 `default-chat`、`alt-chat`）
  - `workspace-controller.documentsDirectory`: `%TEMP%\auraf-isolated-run\documents`
- 本地 mock LLM 在 `127.0.0.1:18999`，提供 OpenAI chat completions 流式响应；系统提示含工程自己的边界标记时按 `tidy` / `prefill` / `alignment` 协议返回，否则返回普通助手文本。没有使用真实账号、密钥或外网搜索。
- 浏览器：Chrome `--headless=new`，每轮一个 `%TEMP%` 下的全新 user-data-dir（CDP），桌面视口 1440×1000。没有操作运行中的 Folio 窗口或 live WebView。

## 隔离的关键条件：Workspace 文档根

DSH 的 `workspace-controller` 默认在 `<系统 Documents>\deepseek-harness\default-workspace` 创建首次使用工作区（见已安装 `@deepseek-ai/dsh-api-workspace-controller` 的 `default-directory` 实现）。只设置 `DSH_HOME`/`DSH_AGENTS_HOME` 不会改变这一工作区路径。

**首次尝试没有覆盖 `workspace-controller.documentsDirectory`**，隔离 Host 的「默认工作区」因此指向共享的 `C:\Users\cxk\Documents\deepseek-harness\default-workspace`。该次隔离运行在该目录产生且仅产生两个文件：

- `.aurafolio\notes.json`：仅含本次 mock 对齐写出的「对齐术语」笔记（两个术语「对齐」「工作区笔记」），`workspaceId` 为隔离 Host 的 workspace；文件与笔记的创建时间是本次运行时间。
- `HANDOFF.md`：自动区块记录的 `session` 为隔离会话 `session-c18a2e13-…`，正文是本次 mock 回复。

这两个文件被复制到临时隔离目录留证后删除；该目录原有的 `.aurafolio\memory`、`AGENTS.md`、`debug.log` 未动。记录文件清单/大小/时间的快照在复验前后一致（11 项，无新增、无改动）。后续重建隔离环境时加入上述 `documentsDirectory` 覆盖；重建后的 `notes.json` 确认落在 `%TEMP%\auraf-isolated-run\documents\deepseek-harness\default-workspace\.aurafolio\notes.json`，共享 Documents 目录不再被写入。

因此：**要完全隔离，除 `DSH_HOME`/`DSH_AGENTS_HOME`、全新 profile、独立端口、临时工作目录外，还必须把 `workspace-controller.documentsDirectory` 指向临时目录**（以及使用隔离模型与凭据）。

## 通过的流程

### 输入区与整理 / 预填

- 空草稿：[data-auraf-terminologize-button] `disabled`；[data-auraf-alignment-button] 可用；模型选择器显示 `AuraFolio Mock`。
- 第一次整理：弹窗状态 `done`，可编辑区含 mock 整理稿；[data-auraf-terminologize-action="accept"]（填入输入框）后输入区文本与弹窗结果一致，没有发送消息。
- 发送该草稿并等待 mock 助手回复后，预填第二行出现：标签「模型推测」、一条内容、三个图标按钮 `aria-label` 依次为「接受预填」「换一条」「忽略预填」（↑ / ↻ / ×）。
- 点击「换一条」产生第二次 `/auraf-prefill` 调用并得到另一条建议；点击「接受预填」只把建议填入空输入框，没有增加助手/发送调用。
- 发送接受后的建议完成第二轮，再整理一次：mock 日志中两次 `tidy` 的 `hasHistory` 分别为 `false`、`true`（整理请求确实带上了当前会话历史）。

### 预填模型设置（`configEditor` 热重载）

在隔离页面内通过同源 `fetch` 调用真实 Host 路由：

- `GET /auraf-prefill/settings`：`saved` 为 `{ model: null, reasoningEffort: null }`，`writable: true`，共享默认模型为 `mock-provider/default-chat`。
- `POST /auraf-prefill/settings` 选择 `mock-provider/alt-chat` 后返回 200；Loader 热重载后再次 GET，`saved` 与 `effective` 均为 `alt-chat`。
- 热重载后以同一会话调用 `/auraf-prefill`（`refresh: true`），mock 日志显示模型为 `alt-chat`。
- 再 `POST` 恢复 `{ model: null, reasoningEffort: null }`；再次 GET 后 `saved` 为 null、`effective` 为 `default-chat`，下一次预填请求也回到 `default-chat`。

这验证了设置保存的真 Host → profile 写入 → Loader 热重载 → 下次调用使用新模型链路（预填；对齐共用同一机制，但其 POST 本轮未在 Host 重测）。

### 对齐：起点、头部入口与成稿

- 从带草稿的输入区打开对齐：抽屉顶部显示「起点草稿：…」摘要及「用空起点」按钮；五阶段按钮（01 领域测绘 / 02 术语提炼 / 03 问题重构 / 04 反向对齐 / 05 成稿收敛）均存在；确认清单 8 项且状态分别显示已确认/显式假设/待定；mock 返回的问题为单选选项 + 自由文本，没有「不知道，先调查」。
- 新浏览器配置下打开会话后点击工作区头部的 28px 图标按钮「对齐」：自动打开抽屉，起点显示「起点：空草稿」，只有新/目标会话接手该请求；没有误由旧会话控件打开。
- 选择选项 A 并提交：mock 第二轮返回最终稿；「填入输入框」后输入区文本等于最终稿，抽屉关闭；助手/发送调用数不增加（不自动发送）。
- 对齐术语写入隔离工作区的 `.aurafolio\notes.json`，多次对齐后仍只有 1 条「对齐术语」笔记与 2 个术语节点（同名术语合并，无重复）。

### 笔记面板、未保存保护与开关

- 通过头部 28px 图标「笔记」打开面板：可见「AURAFOLIO · WORKSPACE NOTES」、工作区 `default-workspace`、「对齐术语」笔记与术语「对齐」「工作区笔记」；界面有「导出 .xmind」，没有导入入口。
- 点击「＋ 顶层节点」使笔记变为未保存（按钮变为「保存笔记（Ctrl+S）」）。点击侧栏真实会话行（`div[role="treeitem"]`）：触发 `window.confirm`（文案含「当前笔记有未保存的修改」），取消后笔记面板仍在、草稿（新节点）仍在。
- 打开真实的 AuraFolio 设置页（账号菜单 → 设置 → AuraFolio），将「工作区笔记」开关关闭并关闭设置：头部「笔记」入口消失、面板显示关闭提示，但面板仍挂载（未保存草稿未丢）。重新打开设置把开关打开：头部入口恢复，面板回来，新增节点仍在且仍是未保存状态。
- 隔离运行前记录的共享 `C:\Users\cxk\Documents\deepseek-harness\default-workspace` 文件快照在复验前后一致；该目录没有被这次正确隔离的运行写入。

### 头部入口

- 工作区头部的「笔记」「对齐」均为 28×28 px、有 `aria-label`（「笔记」「对齐」）和 `title`、无文字的图标按钮（内联 16px SVG），在 1440×1000 侧栏展开时均可见（x>0）。

## 未覆盖 / 边界

- 模型是本地 mock；没有调用真实外部 Provider、没有真实联网检索，不能证明模型生成质量。
- 本轮整理流程未附图片；图片准入/预算/历史图片由 `packages/terminologize` 的 Node 测试及此前 2026-12-27 隔离证据覆盖，本轮未复验多模态 UI。
- `/auraf-alignment/settings` 的 Host POST 热重载没有在真实 Host 重测（使用相同 configEditor 机制，并由 Node 设置测试覆盖）；本轮真实热重载验证的是 `/auraf-prefill/settings`。
- `.xmind` 导出按钮存在且无导入入口；本轮没有下载并解析导出文件。
- 没有构建/安装 Folio 候选包，也没有在 Folio Tauri 桌面壳中验收；本轮验证的是 Folio 实际加载的同一套 DSH Web Host + 全部 `@aurafolio/*` 插件，而非 Tauri 壳。
- 隔离 Host 运行期间没有重启/更新 Folio 桌面应用；Folio 启动器会扫描到额外的官方 DSH Host 并拒绝启动自己的 Host，这是启动器保护，不是 DSH CLI 的全机锁。验收后隔离 Host 与 mock 均已停止，临时目录已清理；运行版 Host `:28157`（PID 21268）始终未变。
