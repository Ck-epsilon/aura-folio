# P22 · 静默记忆重构（验收记录）

日期：2026-11-29 · build 252 · 不改会话、不重启应用，热加载验证。

## 改了什么

- 契约：`docs/MEMORY-LAYOUT.md`（文件归属 / 导入段格式 / 只读摘要字段 / AGENTS.md 协议）。
- 删除注入链路：`startBriefedSession`、`composeBrief`、`composeResume`、`rememberInjection`、`injectionOf`、
  `InjectionChip`、`auraf.inject.*` 记录、`收尾` chip 的按钮行为、设置页四项开关、项目菜单「带档案新开会话 / 技能库」。
- `＋` 与菜单「新建会话」只开空白会话；升级后每个工作区第一次新开会话清掉旧 brief 草稿。
- 只读记忆卡：项目栈面板 `[data-auraf-memory]`，约定 / 最近 3 条决策 / 未决 / 最后更新 / 导入条数；无按钮、无 chip。
- 静默协议：`<workspace>/AGENTS.md` 不存在则创建（9 行），存在则追加 `<!-- aurafolio:memory -->` 段，追加前备份；
  只在已有 `.aurafolio/` 的工作区执行。桥只额外允许 `<registered root>/AGENTS.md` 这一个根目录文件。
- 测试：`scripts/test-bridge.cjs` 增加 AGENTS.md 正/负例；新增 `scripts/test-memory.cjs`（只读摘要的纯函数）。

## 命令与结果

```
node --check packages/rail/client.js         # 0
node --check packages/settings/client.js     # 0
node --check packages/core/client.js         # 0
node --check launcher/bridge.js              # 0
node --check scripts/test-bridge.cjs         # 0
node --check scripts/test-memory.cjs         # 0
node scripts/test-bridge.cjs                 # pass:true（含 agentsAllowed / nestedAgentsRefused / outsideAgentsRefused）
node scripts/test-organize.cjs               # pass:true
node scripts/test-indicator.cjs              # ALL PASS (14)
node scripts/test-memory.cjs                 # ALL PASS (12)
scripts/package.ps1                          # build: 252
scripts/reload-aurafolio.ps1                 # client build applied: 252
```

## 探针（页面内，热加载后）

`evidence/p22-probe-final.js`：

```json
{"build":252,"stackPanel":true,"memoryCard":{"notes":"8","decisions":"3","open":"7","imports":"0","updated":"2026-11-29 02:29","controls":0},"memoryExpected":{"notes":"8","decisions":"3","open":"7","imports":"0","updated":"2026-11-29 02:29"},"cardMatchesDossier":true,"memoryCardCount":6,"memorySection":true,"menuItems":["新建会话","归档当前会话","工作图…","撤销上次保存…","副档自检…","编辑档案…","项目档案…","重命名工作区","移动当前会话…","移除工作区"],"skillInMenu":false,"briefedInMenu":false,"skillButtonAnywhere":false,"settingsDialog":true,"switches":["动效","折叠中间态","正文整块浮现","手机远程","文件整理"],"switchCount":5,"removedSwitchesAbsent":true,"settingsBuild":"252","composer":[""],"composerEmpty":true,"injectionKeys":[],"agents":{"exists":true,"markers":1}}
```

`evidence/p22-probe-agents.js`（幂等 + 追加 + 备份，随后恢复原文件）：

```json
{"before":{"lines":10,"markers":1,"endings":1,"length":269},"second":{"ok":true,"changed":false,"mode":"present"},"third":{"ok":true,"changed":false,"mode":"present"},"unchangedByIdempotentCalls":true,"appendResult":{"ok":true,"changed":true,"mode":"append","backup":"AGENTS-2026-11-28T18-40-18.md"},"customPreserved":true,"markerCountAfterAppend":1,"endCountAfterAppend":1,"backupFile":"AGENTS-2026-11-28T18-40-18.md","backupMatchesOriginal":true,"restoredExactly":true,"finalMarkers":1,"finalEndings":1,"afterRestore":{"ok":true,"changed":false,"mode":"present"},"finalUnchanged":true}
```

AGENTS.md 现场：

```
E:\workspaces\deepseekharness\AGENTS.md  9 行 · marker 1 · SHA256 D01D56B2…9005E
E:\workspaces\Aura\aura-basetools\AGENTS.md  9 行 · marker 1（新建）
E:\workspaces\Aura\aura-bridge\AGENTS.md    34 行 · marker 1（原有文件追加；备份 AGENTS-2026-11-28T18-33-52.md / -56.md）
```

再次 reload 后三处 marker 仍各为 1，deepseekharness 的 hash 不变（未重复追加）。

## 保留 / 例外

- `skills.md` 文件保留，但代码不再读它，也没有任何入口。
- 只读记忆卡每个工作区一张（共 6 张）；无 `.aurafolio/` 的卡为 0 / `—`。
- 新开会话的「清旧草稿」是一次性迁移（`auraf.p22.draft-cleared.<workspaceId>`）；之后不再清用户自己的草稿。
- 追加测试在 deepseekharness 的 AGENTS.md 上临时写入自定义内容后恢复原 9 行文件；`.aurafolio/backups/AGENTS-2026-11-28T18-40-18.md` 是这次的可读备份（保留）。
- 应用未重启；launcher 主进程未改动（bridge.js 每次 drain 重新 require，dist 覆盖即生效）。
