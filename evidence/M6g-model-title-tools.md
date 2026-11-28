# 用户三条（模型命名 / 窗口标题 / 工具开关）

## 1. 模型名称 —— 已改（profile 层）

出厂 `dsh-llm-deepseek` 的目录里写着：

```
id: "deepseek-flash", name: "DeepSeek-V4.1-Flash"
id: "deepseek-v4-pro", name: "DeepSeek-V4-Pro"
```

所以模型选择器显示的是 **DeepSeek-V4.1-Flash** 这类目录名。用户的 web profile 里用
`llm-deepseek.models` 把它改成了 `name: deepseek-flash`（与模型 id 一致）。

已把这两行移进 `profiles\aurafolio\cordis.patch.yml`：

- `llm-deepseek`：`models: [{ id: deepseek-flash, name: deepseek-flash, contextWindow: 1000000,
   inputModalities: [text, image], ... }]`
- `agent-default-model`：`provider: deepseek-official, model: deepseek-flash, reasoningEffort: max`

校验：`dsh --profile aurafolio --dump-config` → exit 0，三处 override 都在。
生效时机：Host 重启（组合层变化）。

## 2. 窗口标题 —— 已改（启动器）

页面自己的标题是「会话名 — DeepSeek Harness」，Electron 默认直接用它替换窗口标题，于是
"AuraFolio" 消失。

现在监听 `page-title-updated`：`event.preventDefault()` 后 `win.setTitle('AuraFolio · ' + 会话名)`
（页面标题还是出厂名时只显示 "AuraFolio"）。重启生效。

## 3. 工具开关 —— 做了基础设施，并查清了真正的开关层级

**已有**：
- 启动器内置 loopback 控制面 `http://127.0.0.1:1837`（CORS 放开、只绑 127.0.0.1）：
  `GET /tools`、`POST /tools {disabled:[…]}`、`POST /host/restart`；
- 开关写入 `%APPDATA%\…\tools.json`，并生成叠加补丁 `tools.patch.yml`；
- 启动器启动 Host 时追加 `--patch "<tools.patch.yml>"`（`dsh --help` 确认存在、可重复）；
- 设置页新增「工具」区：按族列出开关、切换即写、界面上给「重启 Host 生效」按钮；
  在纯浏览器里打开时显示"控制通道不可用"，而不是假装能改。

实测（隔离 userData 起的第二实例）：

```
[aurafolio] control server on http://127.0.0.1:1837
GET  /tools → {"families":[…11 类…],"disabled":[]}
POST /tools {"disabled":["web","office"]} → {"ok":true,"disabled":["web","office"],"restartRequired":true}
tools.patch.yml →
  - id: tool-web
    disabled: true
  - id: tool-office
    disabled: true
```

**但验证到关键一层**：不是所有行都能被叠加补丁关掉，而且关掉也不一定作用于会话。

逐行探测结果（`dsh --profile aurafolio --patch <row> --dump-config`）：

| 行 | 可被补丁关闭 | 说明 |
|---|---|---|
| tool-fs / tool-fs-search / tool-pwsh / tool-bash | ✅ | 顶层行 |
| tool-web / tool-jobs / tool-skill / tool-subagent / tool-workflow | ✅ | 顶层行 |
| tool-office / tool-schedule / tool-cordis | ❌ | `patch: entry "…" not found`——它们只存在于 **agent preset** 里 |

更重要的发现：**会话的工具集由 agent preset 决定**。cordis 预设会自己挂载
`tool-fs`/`tool-pwsh`/`tool-subagent`… 的副本，所以把**顶层**行 disable 掉，会话里仍然有那份
由 preset 挂载的实例——开关看起来"开了但没用"。

即：真正能对"这个会话有哪些工具"生效的开关，必须落在 preset 层（给 AuraFolio 生成自己的
预设，或在预设的 plugins 列表里增删），而不是 profile 顶层。

### 因此这一条是"半成品 + 明确结论"

- 基础设施与 UI 已就绪、已实测；
- 对顶层行（fs/fs-search/shell/web/jobs/skill/subagent/workflow）开关有效；
- 对 office/schedule/cordis 无效（找不到行）；
- 对所有 preset 挂载的工具，会话层不受影响 —— **需要预设层改造**，这是下一步的设计决策：
  要么 AuraFolio 生成自己的 agent 预设（会改变"Agent 预设"页的默认行为），
  要么在预设 plugins 列表里做增删（需要把出厂列表整份复刻，随 dsh 版本漂移有风险）。
