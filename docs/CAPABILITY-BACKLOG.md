# Capability Backlog（让 agent 更好用的功能）

> v2 · 2026-11-28。判据：**用户为了完成任务自己发明的绕路 + 他们公开发起的功能请求，就是该产品化的能力。**
> 缺陷清单在 [PAIN-BACKLOG.md](./PAIN-BACKLOG.md)，回答「修什么」；这份回答「加什么」。两层不混。

## 方法：找 workaround 与功能请求，不找 bug

- 信号来源：GitHub `label:enhancement`（按 reactions 排序）+ HN 评论里的 workaround 句（`I wrote a script…`、`I keep a notes…`、`I switched to…`）。
- 抓取器：`scripts/capability-signals.mjs`（确定性 API，可重跑）。
- **精度实测**：机器粗筛出 63 条需求 + 21 条 workaround；人工核验后只有 16 条需求 + 5 条 workaround 真正指向能力（需求精度 ≈25%，workaround ≈24%）。所以下面只列核验过的，原始计数留在 `evidence/capability-signals/`。
- 另一条发现：缺陷语料里 workaround 句为 0——绕路都写在 HN 评论和功能请求里，不在 bug 里。

## 六个候选（按证据强度 × 杠杆排序）

| ID | 能力 | 用户现状（workaround / 请求） | 产品化形态 | 验收句 | 量化证据 |
|---|---|---|---|---|---|
| F1 | **项目记忆自动续接** | 每次重新交代；自己维护 NOTES/AGENTS.md；把上轮结论复制进来 | 打开项目即生成「上次停在哪 / 未决 / 最近决策」续接卡，一键带进新会话；agent 用 context 工具读写同一份副档 | 新会话第一屏给出 3 条最近决策 + 2 条未决，用户不用粘贴任何东西 | **强**：3 条请求合计 647 reactions（rewind checkpoint / 续接会话 / 跨端同步历史）+ 2 条 HN 原话（planning .md 会腐烂、代码旁边该有 journal） |
| F2 | **证据回执** | 让 agent 贴 diff；自己 `git diff` 核对；不信「已完成」 | 每条断言挂对象：文件+行、命令+退出码、截图；无对象的「完成」显示为「未验证」 | 任一「已完成」都能一键展开到具体对象；没有对象的状态不允许显示为完成 | **强**：3 条请求合计 506 reactions（diff review UI / 完成时给 view diff / READ 不说是哪个文件） |
| F3 | ~~范围化审批~~（**取消**） | 用户使用 YOLO 模式（完全权限、无沙箱），审批范围化不适用 | — | — | 2026-11-28 决定不做 |
| F4 | **计划先行** | 口头要求「先给计划」；改完才发现方向不对 | 会话级「计划模式」：先出改动清单（文件+理由+风险），批准后才写；执行中实时对照计划，偏离标红 | 任何写入前都有计划项；计划与实际的偏差在界面上标出 | **强**：Plan Mode 请求 506 + 204 reactions（codex / gemini-cli），/undo 560，另有一条 3492 reactions 的事故帖（被要求重启服务器却摧毁 systemd） |
| F5 | **技能库** | 每次重复描述同一套流程；写脚本 / 提示词模板 | 把一段可复用流程（步骤 + 工具 + 验收）存成 skill，一键运行，带逐步回执；可版本化、可晋升 | 同一流程第二次运行只需一次点击；运行后有逐步回执与失败点 | **强**：3 条请求合计 998 reactions（支持 AGENTS.md/.agents/skills、跨端同步 skills、用仓库当组织级 skill 源） |
| F6 | **成本与失败仪表** | 猜这次花了多少；卡住时不知道在等什么 | 每个任务/会话的 token 与成本读数 + 预算上限；工具调用状态机，失败给下一步 | 接近预算时能停；失败状态一行说清「哪一步、什么错、下一步」 | **中强**：5 条请求合计 774 reactions（多行 status line 109、可定制 status line 243、省 token 的工具检索 167、上下文用量指示消失 253、agent-trace 2）+ 1 条「自己写 token 压缩工具省 30%」原话 |

## 证据明细（核验过的原文）

- F1：[codex#11626](https://github.com/openai/codex/issues/11626)（rewind 同时回滚聊天上下文与代码改动）、[claude-code#13354](https://github.com/anthropics/claude-code/issues/13354)、[claude-code#28791](https://github.com/anthropics/claude-code/issues/28791)；HN [47090608](https://news.ycombinator.com/item?id=47090608)（planning-mode .md 会腐烂）、[47214399](https://news.ycombinator.com/item?id=47214399)（代码旁该有 journal）。
- F2：[claude-code#33932](https://github.com/anthropics/claude-code/issues/33932)、[Roo#10976](https://github.com/RooCodeInc/Roo-Code/issues/10976)、[claude-code#21151](https://github.com/anthropics/claude-code/issues/21151)。
- F3：[claude-code#16561](https://github.com/anthropics/claude-code/issues/16561)、[Roo#12040](https://github.com/RooCodeInc/Roo-Code/issues/12040)、[Roo#11095](https://github.com/RooCodeInc/Roo-Code/issues/11095)；HN [49214825](https://news.ycombinator.com/item?id=49214825)（把整个开发环境搬进 QEMU 来隔离 agent）。
- F4：[codex#2101](https://github.com/openai/codex/issues/2101)（Plan Mode，506）、[gemini-cli#4666](https://github.com/google-gemini/gemini-cli/issues/4666)（写工具前强制计划，204）、[codex#9203](https://github.com/openai/codex/issues/9203)（/undo，560）、[codex#59060](https://github.com/openai/codex/issues/59060)（被要求重启服务器却摧毁 systemd，3492）、[claude-code#50246](https://github.com/anthropics/claude-code/issues/50246)（消息排队 255）。
- F5：[claude-code#31005](https://github.com/anthropics/claude-code/issues/31005)、[claude-code#20697](https://github.com/anthropics/claude-code/issues/20697)、[claude-code#28729](https://github.com/anthropics/claude-code/issues/28729)。
- F6：[codex#21653](https://github.com/openai/codex/issues/21653)、[codex#17827](https://github.com/openai/codex/issues/17827)、[codex#23794](https://github.com/openai/codex/issues/23794)、[claude-code#12836](https://github.com/anthropics/claude-code/issues/12836)、[Roo#11185](https://github.com/RooCodeInc/Roo-Code/issues/11185)；HN [49902442](https://news.ycombinator.com/item?id=49902442)。

## 先做哪两个

**F1 + F2 是「更好用」的地基**：一个解决「每次重新交代」，一个解决「不敢信」。这两条恰好是 AuraFolio 副档与回执已经在做、但没产品化的部分——补最后一公里，不是新造轮子。

F4 决定「敢不敢放手让它干」，F5 是复利（越用越快），F6 是护栏。F3 取消（YOLO / 无沙箱），见 [FEATURE-PLAN.md](./FEATURE-PLAN.md)。

## 最小可做版本（一周内能验证的那一刀）

| ID | 最小版 | 落点 | 验收 | 估算（墙钟 + 瓶颈） |
|---|---|---|---|---|
| F1 | 打开项目时从 dossier 的「决策/未决」+ journal 末尾生成 3+2 续接卡，点一下把摘要塞进新会话输入框 | rail（卡片）+ context（读数据） | 新会话第一屏出现卡片，内容与 dossier 一致 | 约 3 小时，瓶颈是输入框注入的时机 |
| F2 | 工具调用回执里显示对象：写文件→路径+行数；跑命令→命令+退出码+输出行数；无对象的完成标「未验证」 | rail | 任一回执可展开到对象；无对象的状态不显示为完成 | 约 4 小时，瓶颈是从工具结果里抽结构化字段 |
| F4 | 会话级开关「先出计划」：打开后第一次写入前必须出计划卡（文件+理由），点「执行」才继续 | rail + context | 开关打开时，写入前一定有计划卡 | 约 3 小时，瓶颈是拦截写入的时机 |
| F5 | 把 `.aurafolio/skills/*.md` 存成流程，rail 列出，点一下把内容注入输入框 | context + rail | 新建一个 skill，第二次一键运行 | 约 2 小时，瓶颈是列表 UI 与注入 |
| F6 | 会话头部显示本会话 token 用量 + 当前工具状态；失败显示错误码 | rail | 会话里能看到 token 数与失败状态 | 约 3 小时，瓶颈是 DSH 是否暴露 usage（待确认） |

F1/F2 先做：它们不依赖任何待确认的 DSH API，副档与回执的数据已经在我们手里。

## 下一步（未做）

1. 确认 F6 依赖的 usage 是否可从现有 API 读到；F4/F5 的注入与目录 API 待确认。
2. 把「人工核验」判据写进 `capability-signals.mjs` 的注释（现在只标 `title_hit`，核验仍是人工）。
3. F1 最小版先落地，用本会话验证「续接卡」内容与 dossier 一致。

## 落地修订（2026-11-28）

- **F6 取消**：DSH 已经显示 token 用量与工具失败计数（✓/✗、退出码），「会话仪表」是重复造轮子，不进路线图。
- **F2 收缩**：界面回执已有（工具卡 + 回执 chip），剩下真正缺的是 agent 侧引用证据；改为 brief 级约定「每条结论附对象（文件+行 / 命令+退出码），拿不出对象的完成标未验证」。
- **F1 / F4 / F5 已落地**：见 [FEATURE-PLAN.md](./FEATURE-PLAN.md) 的「落地状态」；构建 200 在运行窗口验证过设置页、菜单、开关联动。
- 端到端「开新会话」仍待可信输入验证（合成事件驱动不了 DSH 的会话导航）。
