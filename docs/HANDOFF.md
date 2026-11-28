# 交接：重启后的三步验收

> 当前构建：**164**。代码与文档已完成；下面两步各差一次应用重启。

## 1. 重启 AuraFolio

关掉应用再打开（不是刷新页面）。这一步让启动器主进程装载 `launcher/bridge.js`，页面里的写盘队列才会真正落到磁盘。

## 2. 跑一条验收命令

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File E:\workspaces\aura-folio\scripts\verify-sidecar.ps1
```

期望输出（`ledger.jsonl` 除外，它还没实现）：

```
dossier.md        PASS 924 字 · 修改于 <时间>
state.json        PASS running · 8 节点 / 7 边 · 无环=True
launcher bridge   PASS file bridge error 出现 0 次
bridge 往返测试     PASS {"pass":true,...}
```

再在界面上看三处：

| 位置 | 重启前 | 重启后应为 |
|---|---|---|
| 项目行（deepseekharness） | `待写盘 1` | 消失 |
| `⋯ → 副档自检…` | `状态 state.json 不可读` | `running · 8 节点 / 7 边` |
| `⋯ → 副档自检…` | `写盘队列 1 条待写盘` | `空`；`上次写盘 成功 ≥1` |

## 3. agent 侧副档工具：已接线，待重启

`@aurafolio/context` 已加进 `packages/bundle/cordis.patch.yml`，profile 已链接该包，dist 已按新源码重打包。

插件改成零外部 import（`link:` 安装的包没有自己的 `node_modules`，裸 import `@deepseek-ai/*` 会解析失败），`apply` 里唯一可能失败的 `ctx.tools.register` 有 try/catch——即使注册失败也只是少一个工具，不会拖垮启动。

重启后验证：让 agent 调用 `aurafolio_project` 的 `read_dossier`，应返回 `dossier.md` 的内容。

## 已知边界

- 回执（`改 N 文件 · 跑 M 命令`）只读；撤销依赖 `ledger.jsonl`，尚未实现。
- `state.json` 里的 `t-writeback` 仍是 `running`、`t-undo` 是 `pending`——与真实状态一致。
