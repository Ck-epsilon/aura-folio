# Favilla · dsh 轻量记忆插件

Favilla 给 dsh 补一层「蒸馏结论残留」：一条结论一个纯 Markdown 文件，放在会话工作区的 `.favilla/` 下；每会话通过系统提示注入极薄的常驻索引，只在模型判断相关时读取全文。写入卫生、查重、更新、退役由模型在写入时完成，没有定期整理管线。本页记录实际落地的参数与验证边界，设计依据为仓库根 `Favilla.md`。

## 落点与安装

- 包：`packages/favilla`（`@aurafolio/favilla`），host-only，无 Client/UI、无设置页、无路由。
- 由 `@aurafolio/bundle` 的 `aurafolio-favilla` 行加载；`inject = ['fs', 'tools', 'systemPrompt']`。
- 真实 DSH 入口仍是官方插件机制；`package.json` 声明 `engines.dsh = "0.4.0-rc.2"`，peer 依赖 `@deepseek-ai/dsh-tools` 与 `@deepseek-ai/dsh-llm` 同样精确要求 `0.4.0-rc.2`，由宿主安装提供。

## 参数回填

| 参数 | 取值 |
| --- | --- |
| `P-A1` 存储根 | 会话 `cwd` 下 `.favilla/`；无 cwd 的会话不注入索引，工具返回 `FAVILLA_NO_WORKSPACE` |
| `P-A2` 命名 | `<slug>.md`；slug 为小写 kebab-case，最长 64，`name` 必须等于文件 stem |
| `P-A3` 可选字段 | `source_session`（`favilla_add` 自动写入当前会话 id，更新保留）、`links`（由正文 `[[slug]]` 自动派生并可附显式链接）；`detail` 先同文件后段 |
| `P-A4` 分类 | 固定六类：`decision`、`preference`、`pitfall`、`fact`、`reference`、`open_question` |
| `P-B1` 注入 | `ctx.systemPrompt.section()`；`favilla:instructions`（order 2350，静态）与 `favilla:index`（order 2351，动态），`interpolate:false`，随 section 机制自动准入/更新/撤回 |
| `P-B2` 预算 | 索引总字符上限 2000（含标题）；超出只保留完整行并显示未展示条数 |
| `P-B3` 行格式 | `- [<name>](.favilla/<slug>.md) — <description>` |
| `P-B4` 排序 | 先按 type 固定顺序分组，组内 `modified` 倒序，最后按 name 升序 |
| `P-C1` 工具 | `favilla_add`、`favilla_update`、`favilla_retire`、`favilla_read`；输出为规范 JSON 并由 `defineTool` 校验参数、由输出 schema 约束 |
| `P-C2` 指令 | 见 `lib/prompt.js`；覆盖自包含、点名系统/仓库/命令/版本、保留检索词、查重更新、错则删、不记仓库已有/临时态/密钥、链接遍历与原生搜索回退 |
| `P-C3` 查重 | 模型查索引/钩子并判断；工具强制 name 唯一：重复 `add` 返回 `FAVILLA_EXISTS` |
| `P-C4` settled 时机 | 用户确认决定/偏好、纠正旧结论、根因/命令/版本/引用/稳定项目事实被验证时 |
| `P-D1` 链接 | 正文 `[[slug]]`；前向引用允许；`links` 为冗余元数据；不建反向链接或图库 |
| `P-D2` 自动建议链接 | 否 |
| `P-E1` 召回读 | `favilla_read`（内部 `ctx.fs.readText`）返回全文与新鲜度；原生 read 仍可读文件 |
| `P-E2` 搜索回退 | 索引不足时提示使用原生 `session_search` / `session_event_search`（仅在可用时；本插件不注册或强制启用它们） |
| `P-E3` 原生工具名 | `session_search`、`session_event_search`（`tool-session-query` 需由官方配置启用） |
| `P-E4` 遍历指令 | 鼓励按任务跟随相关 `[[链接]]`，传递遍历，不设跳数/条数上限；链接是软引用 |
| `P-F1` 新鲜度 | 以宿主文件 mtime 为准；默认超过 30 天标 `stale` 并提示复核；每次读取都从磁盘重读正文；同一会话按文件 version 报告 `changed`（进程内最多保留最近 256 个会话的读取版本） |

## 数据文件

固定 schema：`name`、`description`、`type`、`created`、`modified` 必填；`source_session`、`links` 可选；正文自包含。frontmatter 采用可读的受控 YAML 子集：字符串（含描述）用双引号 JSON 转义，其余字段为裸标量；解析器拒绝缺失/未知/重复字段、非法 slug/type/时间、空正文与损坏文件。未知字段不会被静默丢弃后覆盖——它会作为损坏文件在索引中给出警告，`favilla_update` 拒绝改写，`favilla_read` 返回原文并附 warning，模型可 `favilla_retire` 后重建。

写入路径全部通过 `ctx.fs`：

- `favilla_add` → `writeText(..., { kind: 'createIfAbsent' })`，重复不会覆盖。
- `favilla_update` → 读当前文件后 `replaceIfVersion`，并发变更返回 `FAVILLA_STALE`。
- `favilla_retire` → `deleteFile(..., { version })`，删除错误/过时事实。
- 解析后的目标必须经 `fs.contains` 确认在 `.favilla/` 内；`.favilla` 或目标不是真实普通文件/目录（包括符号链接）时拒绝。
- `add`/`update`/`retire` 每次按工具 `exec` 的 `agent.session` 与可选 `parent.token` 调 `ctx.sandboxPolicy.resolve(...)`，把结果作为 `writeText`/`deleteFile` 的 `sandboxPolicy` 参数传入；`ctx.fs.sandboxMode` 存在但策略服务缺失时插件在 apply 阶段拒绝加载。只读会话写入得到原生 `FS_SANDBOX_DENIED`，不会被包装成 `FAVILLA_IO`。
- 取消信号经 `ctx.fs` 产生 `FS_ABORTED` 时原样传播；其他 `FsError`（权限、沙箱、非普通文件等）同样保留原错误码。

## 索引与注入

- `systemPrompt.section` 的 `text` 回调是同步的，而 `ctx.fs` 是异步的，所以索引渲染只读地使用宿主 `node:fs` 读取 `.favilla/*.md` 的 frontmatter；所有写入、删除、正文读取仍经 `ctx.fs`。首个步骤即得到磁盘上的当前索引，外部手改也会在下一次 assembly 反映，不维护第二份索引存储。
- `ctx.fs.stat()` 的 `FsInfo` 不暴露 mtime，因此 `favilla_read` 的 staleness 读取宿主 mtime（`fs.processPath(target)` 后 `stat`），正文与 version 仍来自 `ctx.fs`。
- 索引渲染前用 `lstatSync`/`realpathSync` 确认 `.favilla` 是工作区内的真实目录；符号链接/junction 根目录返回 unavailable 提示，不读取外部事实；条目只接受 regular file。
- 描述与 `source_session` 必须是单行且不含控制字符（拒绝 CR、LF、U+2028、U+2029）。索引行只放 `name + hook`，不放结论全文。
- 索引超预算时从尾部丢弃整行，并追加 `(N more not shown; inspect .favilla/*.md)`；解析失败或非普通 `.md` 条目显示 `⚠` 警告行且同样计入预算。没有事实时索引 section 输出空串。
- 索引排序用确定性代理（类型顺序 + 修改时间 + 名称），不是 per-session 相关性模型；相关性判断归模型。

## 工具语义

| 工具 | 参数 | 行为 |
| --- | --- | --- |
| `favilla_add` | 必填 `name`、`description`、`type`、`content`；可选 `links` | 新建一个事实文件；已存在同名时失败并提示改用 update |
| `favilla_update` | 必填 `name`；至少提供 `description`/`type`/`content`/`links` 之一 | 原位更新；保留 `created` 与 `source_session`，刷新 `modified`；`content` 整体替换正文并重算 `[[slug]]` 链接；只更新描述等字段时链接沿用 |
| `favilla_retire` | 必填 `name` | 版本守卫删除事实文件；不存在返回 `FAVILLA_NOT_FOUND` |
| `favilla_read` | 必填 `name` | 返回原始全文、mtime ISO、`ageDays`、`stale`、`changed`；frontmatter 损坏时附 `warning` 且仍返回原文 |

稳定 Favilla 错误码：`FAVILLA_INVALID_NAME`、`FAVILLA_INVALID_TYPE`、`FAVILLA_INVALID_INPUT`、`FAVILLA_INVALID_FILE`、`FAVILLA_EXISTS`、`FAVILLA_NOT_FOUND`、`FAVILLA_STALE`、`FAVILLA_NOT_REGULAR_FILE`、`FAVILLA_OUTSIDE_WORKSPACE`、`FAVILLA_NO_WORKSPACE`、`FAVILLA_NO_SESSION`、`FAVILLA_IO`。参数 schema 校验失败由 `defineTool` 抛 `INVALID_ARGS`；原生 `FsError`（如 `FS_SANDBOX_DENIED`、`FS_ABORTED`、`FS_PERMISSION_DENIED`）原样透传。

## 边界（不做）

不做向量/embedding、额外全文搜索、dreaming 式整理、跨机器/跨工作区共享、后台定时任务、自动事实抽取、硬性 token 淘汰机、图数据库或加权边、子代理结构化输出；不重造持久化/spill；不创建或读取旧的 `@aurafolio/memory` / `.aurafolio/memory` 数据。detail 独立文件与 spill 复用仅作为后续有真实需求时的候选，本版未实现。

本版只支持宿主本地 `cwd` 与本地 `ctx.fs`；远程 execution host 与自定义 `ctx.fs` provider 未验证。bundle 的四个 deep-role 子代理以 native allow 清单限制工具面，未包含 `favilla_*`，因此它们不能调用记忆工具（根级 systemPrompt section 仍会出现在其上下文中）；这是刻意的只读/受限角色边界，如需开放应单独评审。

## 验证

- 确定性测试：`node scripts/test-favilla.cjs`，Node 24；13 组检查全部通过。脚本按 PATH 自动定位已安装的 DSH；定位不到时用 `DSH_INSTALL_ROOT` 指向 `@deepseek-ai/dsh` 包目录。
- 进程内真实服务：测试用真实 DSH 0.4.0-rc.2 的 `defineTool` / `HarnessError`，并用 Cordis 进程内挂载 `@deepseek-ai/dsh-fs-local`（`LocalFileSystem`）与 `@deepseek-ai/dsh-fs-sandbox`（`SandboxedFileSystem` + 测试策略服务）跑通真实 `ctx.fs`：add/update/read/retire、duplicate 拒绝、只读拒绝、workspace-write 放行与 parent token 透传；这不是启动 Host 进程。
- 安全与边界探针：`.favilla` 为指向外部目录的 junction/symlink 时索引只返回 unavailable 且不含外部 hook；已取消信号返回 `FS_ABORTED`；含 U+2028/U+2029 的描述被拒绝；超长 hook 不会被截成半行。
- 测试工作区全部在 `os.tmpdir()`，不读写真实 `~/.dsh` / `~/.agents`，不向当前 profile 安装插件，也未启动第二个 Host（单 Host 约束）。
- 尚待真实 Host 会话验收：真实 `systemPrompt.section` 的准入/替换/撤回表现、真实模型在跨两个会话时是否按指令写入/查重/跟链、当前 web profile 下 `session_search` / `session_event_search` 可见性。需在完全隔离的 `DSH_HOME`/`DSH_AGENTS_HOME`/临时 profile/临时工作区里进行；本机当前 Host 运行时不得并发启动第二个 Host。

测试命令只验证本包逻辑与官方服务的接口契约，不能替代真实 Host + 模型的端到端回念验收。
