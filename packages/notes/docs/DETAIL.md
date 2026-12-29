# 工作区笔记（`@aurafolio/notes`）

输入层与对齐的工作区级笔记真相源。按用户标注 C8/C9/C6 修订：**原生笔记存工作区目录；首版只暴露 `.xmind` 导出；补拖拽/右键菜单、Ctrl+S 与离开提醒；笔记与术语可独立开关**。

## 数据模型

- 每条笔记：`id`、`title`、`version`、`createdAt`、`updatedAt`、`nodes`、`relations`。
- 节点：稳定 `id`、`parentId`、`order`、`kind`（`topic` / `term` / `claim` / `source` / `question` / `note`）、`title`、`body`、`sources`、可选 `term`。
- 术语节点 `term` 至少保留：`canonicalName`（规范名称）、`aliases`、`definition`（一句话工作定义）、`scope`（适用范围）、`status`（来源与状态）、`whyNeeded`（为何需要它）和 `sources`。
- 外部依据 `sources[]`：`url`、`title`、`publisher`、`accessedAt`、`supports`（它支持的具体说法）、`status`。没有可靠来源时由调用方写入「模型知识，未核实」。
- 跨分支关系 `relations[]`：`from`、`to`、`type`、`label`，引用必须存在于同一笔记的节点。
- 父链会检查引用存在与无循环；节点/关系数量、文本长度均有上限（见 `lib/model.js` 的 `NOTE_LIMITS`）。
- **视图状态**（折叠、当前节点）不保存在笔记内容里；由客户端另行保存在浏览器 `localStorage` 的 `auraf.notes.view.<workspaceId>`。

## 持久化（C8 已确认：工作区目录）

- **存储位置**：`<工作区根目录>/.aurafolio/notes.json`（`workspaceNotesFile()`）。工作区根由 `workspaceRegistry.get(workspaceId)` 的 `defaultEnvironmentId` 经 `workspaceRegistry.environments.mainDirectory(defaultEnvironmentId)` 解析；仅有测试/兼容用 fallback `workspace.path`。无法解析时返回中文错误，不静默写别处。
- 文件内容 `{ version: 1, workspaceId, notes: [...] }`；首次写入创建 `.aurafolio/`。同一工作区读写在进程内串行化；写入先写同目录临时文件再原子 `rename`，失败清理临时文件。
- 不写 `AGENTS.md`；不会自动进入 DSH 主 Agent 会话上下文；`prefill` 与 `terminologize` 不读取笔记。`alignment` 只通过 `addTerms` 写术语节点。
- **首版 `.xmind` 只提供导出**（C8）。库内 `lib/xmind.js` 仍保留导入转换器与单测（Zen/2020+ `content.json` 与旧版 XMind 8 `content.xml` 解析、ZIP 安全上限），但本版不暴露导入入口：界面没有「导入 .xmind」，`POST /auraf-notes/xmind` 返回 405「仅支持 GET；首版只提供 .xmind 导出」。存储层 `importNotes()` 保留供后续版本，不对外路由。
- 功能开关：`aurafolio.prefs.notesEnabled`（默认 true）。关闭时：侧栏 `sidebar.panellist` 的「笔记」入口和 `sidebar.workspaces.header.action` 的头部「笔记」按钮注销，不显示；若 Notes 主面板正打开则显示已关闭提示，但面板保持挂载、当前未保存草稿不丢，重新打开后可继续编辑；已保存内容不被删除。

## Host 接口

`GET /auraf-notes?workspaceId=<id>` → `{ workspaceId, notes: Note[] }`。

`POST /auraf-notes`，请求体 `{ workspaceId, action, ... }`：

| action | 参数 | 返回 |
|---|---|---|
| `create` | `title?` | `{ note }` |
| `save` | `note`（完整笔记） | `{ note }`（校验/归一化并保留原 createdAt，更新 updatedAt） |
| `delete` | `noteId` | `{ deleted: boolean }` |
| `addTerms` | `terms: Term[]`，`noteId?` 或 `title?`（默认找/建「对齐术语」） | `{ note, added: nodeId[] }`（按 canonicalName 合并已有术语节点；模型重发时的空字段与占位状态不覆盖已有定义/别名/来源/状态，来源按 URL 合并并同步 `node.sources` 与 `term.sources`） |

- 非 GET/POST 返回 405；请求体超过 4 MiB 返回 413；工作区无效/不存在返回 400/404；模型/存储错误返回 400 或 404（含「不存在」时）。
- `GET /auraf-notes/xmind?workspaceId=<id>&noteId=<id>`：把一张已保存的笔记导出为 `.xmind` 工作簿（`Content-Type: application/vnd.xmind.workbook`，`Content-Disposition` 带 UTF-8 文件名，二进制 ZIP）；未保存草稿不导出。
- 导出的 XMind 为 Zen/2020+ `content.json`（ZIP 内含 `content.json`、`metadata.json`、`manifest.json`）：主题树/顺序 ↔ `parentId`/`order`，标题、`notes.plain.content` ↔ 正文、标签与 `auraf.kind` ↔ 类型、`href`/`auraf.sources` ↔ 来源、`auraf.term` ↔ 术语字段、`relationships` ↔ 跨分支关系；根主题是带 `auraf.role = "note-root"` 的合成主题。不嵌入缩略图或图片资源。
- `.xmind` 导入转换器（未暴露）支持 `content.json` 与旧版 XMind 8 `content.xml`；后者读取工作表、主题树、标题、纯文本/HTML 备注（转纯文本）、labels、`href`/`xlink:href` 与 relationships，不解析自定义实体，不导入图片/附件/样式/主题，不导出旧格式。XMind 重写工作簿若丢弃 `auraf` 字段，标题/结构/正文/类型/来源仍可导入，术语详细字段会退化。
- 接口沿用 Host 同源认证，不新增匿名入口。

## 客户端主面板（基础编辑器）

- 入口：
  - `sidebar.panellist`（id `auraf-notes`，order 34，标签「笔记」）+ `main` keyed panel `auraf-notes`。
  - `sidebar.workspaces.header.action` 的「笔记」按钮（`data-auraf-notes-entry`），点击调用 `ctx.layout.selectPanel('auraf-notes')`；对应原型 C1 的工作区顶部入口。
  - 切换 DSH 会话不影响笔记；`main` 面板在功能关闭时显示已关闭提示。
- 面板顶栏：工作区选择、新建笔记、保存笔记（有修改才可用，标题提示 Ctrl+S）、导出 `.xmind`（需已保存且当前无未保存修改）、删除当前笔记；显示加载/保存/错误状态。**没有导入 `.xmind` 入口**。
- 布局：多笔记列表 + 树形大纲（可折叠、搜索）+ 简单思维导图画布（按深度/顺序排布节点、父边与跨分支虚线关系）+ 节点详情（标题、类型、正文、术语字段、来源、跨分支关系）+ 术语表页签；窄屏按列堆叠。四列桌面布局沿用原型 C4。
- 节点编辑：顶层节点、子节点、删除子树、修改类型/标题/正文；术语字段完整；来源可增删编辑 URL/标题/发布者/访问时间/支持说法/状态（术语节点的外部依据与 `term.sources` 保持同步）；关系可添加/删除；笔记标题在未选中节点时也可编辑。
- 移动分支：详情面板「移动分支」选择新父节点（禁止移到自身或子节点下）或「顶层」；「上移 / 下移」调整同级顺序；「复制节点及子节点」深拷贝子树及内部关系。
- **拖拽（C6）**：大纲行与画布节点均可拖拽。拖到目标上部/下部插入为目标同级的前/后，拖到中部成为目标的子节点；拖动悬停有插入指示，循环移动会被拒绝并显示错误。实现使用 `moveNodeRelative` 与 `moveNode` 的防循环校验。
- **右键菜单（C6）**：在大纲或画布节点上右键打开节点菜单，可添加子节点、复制节点及子节点、上移、下移、删除节点及子节点；Esc 或点击外部关闭。
- 搜索：大纲顶部对标题、正文、术语字段、来源（含 URL）与支持说法做不区分大小写匹配；点击结果展开祖先并选中节点。
- 保存与离开（C9）：支持 **Ctrl+S**（macOS 也接受 ⌘+S）保存当前草稿；切换笔记/工作区/新建笔记前确认；侧栏导航离开笔记面板时若未保存会 `confirm` 提醒（可取消后按 Ctrl+S；确认则按「默认丢弃」还原到最后保存状态并离开）。保护范围覆盖按钮/链接、会话行与搜索结果行（DSH 中为可点击的 `div[role="treeitem"]`，不是 button/a）以及行上的 Enter / Space 键盘打开；浏览器关闭/刷新通过 `beforeunload` 提醒。没有「另存草稿到浏览器」的隐式保存。
- 视图状态保存在浏览器 `localStorage` 的 `auraf.notes.view.<workspaceId>`；搜索词与临时展开不持久化。
- 仍未实现：完整 XMind 式自由画布（画布布局固定、不做画布拖动定位）；`.xmind` 导入入口（首版不暴露）；大纲/画布的键盘完整树编辑无障碍细节。

## 与对齐的关系

对齐的术语提炼阶段通过 `addTerms` 把核心术语立即写入工作区笔记的 `.aurafolio/notes.json`；`addTerms` 只创建/更新术语节点，不保存领域图、问答与确认状态。对齐过程的临时状态与最终对齐卡不入笔记。

## 测试与验证

- `node --test packages/notes/test/*.test.mjs`：**35 项**通过。覆盖模型校验、树循环、术语合并（保留用户字段、来源同步）、跨分支关系、原子持久化、并发写、Host 接口、工作区目录解析与 `.aurafolio/notes.json` 位置、`.xmind` 导出/往返/外部工作簿/旧版 XML/损坏文件/ZIP 安全、`importNotes` 的保留测试、布局/移动/复制/搜索/相对落点辅助函数、面板加载与右键菜单渲染、会话行/键盘 Enter/Space 的未保存离开保护、关闭开关保留草稿、术语来源双向同步。
- 真实 DSH 验证（2026-12-29，隔离 DSH 0.4.0-rc.1 + 本地模拟 provider；临时 home 端口 18257，未读写运行版存储）：
  - 笔记面板列出对齐写入的「对齐术语」，其来源文件确认为 `%TEMP%/auraf-dsh-mock/workspace/.aurafolio/notes.json`（旧 DSH home 路径不写入）；界面只有「导出 .xmind」、没有导入入口。
  - 新建笔记、添加节点、派发 Ctrl+S 后状态变「已保存」，磁盘文件中新笔记多出节点；再次修改后点击侧栏导航，触发未保存确认并留在笔记面板（取消）；刷新/导航时 `beforeunload` 确实阻止了离开（验证脚本因此需处理对话框）；无 JS 异常。
  - 侧栏与工作区头部均有「笔记」入口（头部按 DSH 槽位契约渲染 28px 图标按钮，`aria-label`/`title` 为「笔记」）；关闭 `notesEnabled` 后两者消失，重新打开后恢复。
  - 之前的真实 DSH 验证已确认 `.xmind` 导出下载可被解析、搜索/复制/移动分支可用；工作区存储迁移后导出调用同一 `store.get`，由本目录的 API 单测覆盖。
- 2026-12-30 审查修复后隔离复验（独立 DSH_HOME/DSH_AGENTS_HOME、全新 profile、临时 `workspace-controller.documentsDirectory`、本地 mock；端口 31988；运行版 Host PID 21268/端口 28157 未变）：头部与侧栏「笔记」入口（头部 28×28 图标，`aria-label`/`title` 为「笔记」）；面板加载「对齐术语」与 2 个术语；只有「导出 .xmind」、没有导入入口；点击真实会话行（`role=treeitem`）触发未保存确认，取消后笔记面板与草稿节点保留；通过真实设置页关闭「工作区笔记」后头部入口消失、面板显示关闭提示但保持挂载；重新打开开关后入口恢复、未保存节点与 dirty 状态仍在。隔离工作区的 `.aurafolio/notes.json` 落在 `%TEMP%` 临时文档根下；共享 `Documents\deepseek-harness\default-workspace` 前后快照一致（11 项，无新增/改动）。本轮未下载复验 `.xmind`。
- 隔离说明：上述 2026-12-29 与 2026-12-30 验证均在运行版 Host 在线时，用官方 CLI 的独立隔离 Host 完成，未读写 live profile 或 `~/.dsh`。Folio 桌面启动器另有单 Host 探测，不能在其运行时重启 Folio；DSH CLI 本身没有该全机互斥锁。详见 [docs/compat.md](../../../docs/compat.md) 与 [隔离复验证据](../../../docs/evidence/2026-12-30-input-layer-isolated-verification.md)。
- 设计基线：[意图对齐与输入层能力.md](../../../意图对齐与输入层能力.md)；本次标注以用户确认的 C1–C9 为准（未填写项按同意原型）。
