# AuraFolio 状态（唯一状态真源）

## 2026-12-06 · 独立审查（Review）宿主侧

- `/review` + `review_verdict` + `/review on|off`；结论落 `<DSH_HOME>/aurafolio/reviews.jsonl`；规则见 `docs/REVIEW-RUBRIC.md`。
- 验收门：pass 需 checkedArtifacts；fail 需 gaps+最小修复指令；blocked 需 ≥2 条路线——防止"看起来不错"和"轻易宣布做不到"。
- 回执：review 14/14、memory 20/20、loop 30/30；bundle/dist/profile 均已包含 review。
- 待生效：新装包需重启 Host；面板/设置开关/loop 集成未做。
## 2026-12-06 · 长会话记忆：上下文管家上线（①0丢失 ②不降推理）

- 运行期上下文已生效：模型每步能看到"记忆库 N 条 / 本会话已压缩 / 相关原文片段"，实测在会话里可见。
- 召回：用户消息命中指代（之前/上次/那个方案…）→ 检索 top-3 原文注入；检索不到不注入。
- 脚手架过滤：`<system-reminder>` 等 harness 注入消息不再入记忆（之前会污染召回）。
- 检索质量：停用词 + BM25 排序（时间只作同分次序）→ 转述提问 recall@3 **0.9**、中位 **0.54ms**。
- 回执：引擎 20/20、循环 30/30、指示灯 34/34；活体 734 条 verify broken=0；三工具正常。
- 文档：`docs/MEMORY.md`；已知缺口：模型级 A/B、冷热分层、手机端入口。

## 2026-12-06 · 记忆层 M1（工作区级，零依赖）

- 索引方案由实测定案：纯 JS 倒排 + 启动重建（10k 块：建 123ms、查 0.001ms），
  不用 `node:sqlite`；FTS5 数据留档（建 1576ms、查 0.49ms、recall 0.997）。
- 已交付：`packages/memory/core.cjs`（append-only journal + hash 链 + BM25）、
  `packages/memory/index.js`（`session/event` 捕获 + 两个工具）、`scripts/test-memory.cjs` 11/11。
- 已接线：bundle 第八行 + 依赖 link + profile 已 add；插件页开关重组后工具已注册。
- 包清单改为**目录派生**（package.ps1、launcher），消除"加包忘改清单"的启动崩溃类 bug。
- 待验：第一条真实捕获记录（下一轮）；待做：L0/L1/L2 brotli 分层（实测压缩 2.98×）。

## 2026-12-06 · 启动崩溃修复 + 插件异常 + 开关视觉

- **启动崩溃**（应用打不开）：`remote.js` 模块级导出引用了函数内局部 setter（ReferenceError）→
  `createRemote` 返回句柄缺 setter（TypeError）→ `package.ps1` 手写清单漏拷 `unread-store.js`
  （Cannot find module）。三处全修；`package.ps1` 改为全量拷贝 `launcher/*.js`。
- **插件页 AuraFolio 异常**：`packages/loop` 的 `inject` 缺 `'tools'` → 插件 reload 失败即 disabled。
  已补；用插件页开关重载生效（**不重启 Host**），`loop_delay` 工具已出现在会话中。
- **设置页开关**：去掉 success 绿（绿=未读语义冲突）、形状改用 `--auraf-r-pill`；
  on 态 track=`--auraf-ink`、knob=`--auraf-paper`。深色实测 token：`#ffffff / #24272c / 0px`。
- `packages/bundle/docs/DETAIL.md` 同步：七包、安装命令补 loop、热重载限制写实。
- 回执：`node --check` 三文件过、`test-loop` 30/30、`test-indicator` 34/34、client build applied 298、
  插件页「异常」徽章数 0（截图 `evidence/plugins-fixed-0.png`）。

## 2026-12-05 · 深色 display 字型 + aura-basetools 退场

- 字体角色：`#auraf-type-roles` 样式，深色 h1–h6 用 Sarasa Term（-0.01em），浅色 h1–h3 收紧 -0.02em；
  正文不动；按钮不换等宽（中文标签上等宽无收益）。实测 H2 = Sarasa Term SC，body = Saraga Gothic SC。
- 更正：我曾说“侧栏项目色点是马卡龙色”——不成立。`ProjectDot` 调色板是暖灰调且 rail 内无调用点，
  侧栏那些点属于 Host 自己的侧栏。
- aura-basetools 卸载：3 个 profile 引用清除、5 处安装副本删除、工作区 60MB 删除；
  删前已用 git bundle 备份（`E:\workspaces\Aura\aura-basetools-20261205-2328.bundle`，4.0MB，
  “complete history” 验证通过）。留 `aura-basetools-dev` 与 9 个历史会话未动。
- 后果：下次 host 启动后本会话不再有 `aura_basetools_*` 工具。

## 2026-12-05 · 阅读模式：正文占满视口

- 一个开关 `html[data-auraf-reading="1"]` 同时收掉：会话头（标题行 + 对话/轨迹行）、
  窄屏工作区页签带、输入框工具栏行与上留白；无新开关，由滚动位置驱动。
- 回退：页面最顶 10px 细线点击 / 滚回底部 / 聚焦输入框。
- 回执：横 1294 正文 639→**715**；横 946 正文 825→**901**；回退后均回原值。
- 边界：真机窄屏未实测（Electron 窗口最小宽 946），`_tabStrip` 仅确认存在且被选择器命中。

## 2026-12-05 · 输入框：粘贴剪尾 + 阅读时折叠（手机端反馈）

- 根因：可编辑层 `white-space: pre-wrap`，粘贴的 md 尾部空行被当真实行渲染
  （实测 5 个尾换行 = 84px）；卡片 98px 中只有 36px 是文本行。
- 修：粘贴时捕获阶段改写 `clipboardData.text/plain` 为去尾版本（不 preventDefault，
  否则 composer 自带 handler 会把文本插两遍——实测）；阅读时距底 >160px 折叠工具栏行、
  <40px 展开；点/聚焦即展开；标记用 1s 轮询（composer 随会话重建）。
- 回执：`98px → 36px`（dock `display:none`），回底 `→ 98px`；
  粘贴尾换行 5 个 → 文本框只留 `alpha\\nbeta`（高 76px 而非 148px）；
  测试文本已 reload 清空（`composerPresent:false`）。
- 手机刷新页面即生效（不需重启应用）。

## 2026-12-05 · 主题换型：浅色 Apple、深色 xAI（已上线）

- 调色板：浅 `#ffffff / #1d1d1f / #0066cc`；深 `#1f2228 / #ffffff / rgba(255,255,255,.10~.70)`（无强调色）。
- 形状令牌化：`--auraf-r-card|r-control|r-pill` + `--auraf-shadow-card|shadow-pop`；
  浅 14/10/999px + 软阴影，深全 0 + 无阴影。rail 里 15 处硬编码圆角已换令牌。
- 珊瑚橙退场：`--auraf-accent` = 描边色（浅近黑、深白 35%）；最新卡片只留 2px 环。
- 回执：活窗口两主题实测（深 `{bg:31,34,40; card:0px; search:0px; ghost:0px}`、
  浅 `{bg:#fff; card:14px; shadow:0 4px 24px rgba(0,0,0,.08)}`），截图
  `evidence/theme-xai-dark-0.png`、`theme-apple-light-0.png`、`theme-xai-final-0.png`；测试 34/34 + 30/30。
- 待做：深色标题字体（xAI 的等宽 display）、手机端复验、侧栏旧项目色点。

## 2026-12-05 · loop 去开关（取代“可开关”方案）

- 用户：“用户用的话就用，不用的话就不用，没有什么开关的概念。”
- 删干净：`loop.json` 开关文件、`/loop on|off`、`readSwitch/writeSwitch`、`FEATURE_DEFS.loopCap`、
  `loop-set` 桥操作、rail 的 `loopSwitchOn`。
- 现在：命令建任务 → 调度器执行；`/loop stop` 删任务；没任务时每秒扫空表，no-op。
- 回执：四文件 `node --check` 过；`test-loop` 30/30、`test-indicator` 34/34；热载
  `{onStack:true, cards:8, loopBand:false, errors:[]}`；旧开关标识零残留。
- `LOOP-SPEC.md` 的“可开关”一节已改为“无开关”并写明理由。

## 2026-12-05 · loop M2 + M3（与 M1 一起待重启激活）

- **M2**：维护提示词（续未完 → PR → 清理）；`loop.md`（项目级优先，其次 `<DSH_HOME>`，
  25KB 截断，每轮重读）；动态间隔（注前要求调用 `loop_delay(seconds, reason)`，
  clamp 60–3600s，未调则按 60 分钟上限继续）。
- **M3**：`FEATURE_DEFS.loopCap`（默认开，只管 UI）+ 项目栈循环条 + 卡片 `◔` 徽标；
  数据：桌面 `loop-read` 桥、手机 `GET /__aura/loop`；`loop-set` 已备好但设置页尚未接线。
- 回执：`test-loop` 30/30、`test-indicator` 34/34、四文件 `node --check`、重打 + 热载
  `{cards:8, loopBand:false, loopBadges:0, errors:[]}`。
- **待重启**：插件进 profile / host 加载 / 两个读接口生效，然后跑五项验收。

## 2026-12-05 · loop 能力 M1（默认开，待重启激活）

- 新包 `@aurafolio/loop`（Host 侧）：`packages/loop/index.js`。语义逐条见 `docs/LOOP-SPEC.md`。
- 命令：`/loop <间隔> <提示词>` / `/loop` / `/loop stop <id|all>` / `/loop on|off`；
  间隔 `s/m/h/d` 与 `every 2 hours`，秒向上一分钟、非整齐步长取整并告知实际值。
- 调度：1s tick；只向 `idle` 的 agent 投递（忙则 pending，结束后补一次不堆叠）；
  50/会话、30 天过期；开关与任务表在 `<DSH_HOME>/aurafolio/{loop,loop-tasks}.json`。
- 依赖约束：只 import Node 内置（profile 链进来的包没有 node_modules），用户消息自构造。
- 回执：`test-loop.cjs` 21/21、`node --check` 过、重打后 dist 与 bundle patch 行均在。
- **待重启**：启动器链包 + host 加载行；验收脚本见 `plan.md`。

## 2026-12-05 · 未读统一：一份存储，两个客户端（待重启生效）

- **落点**：`launcher/unread.json`。Host 无客户端 KV，启动器是桌面（文件桥）与手机（LAN 代理）
  都能到达的唯一进程。
- **四个端点**：`unread-store.js`（原子写 / mark+ack 单步 / 只收字符串 / 上限 500 / 损坏读空）；
  桥操作 `unread-read`·`unread-apply`；代理路由 `GET/POST /__aura/unread`（配对后可达）；
  rail 的同步缓存 + 双传输选路 + v2 上推迁移 + 4s 轮询 + 30s 退避。
- **回执**：`test-unread-store.cjs` 8/8、`test-indicator.cjs` 34/34、四文件 `node --check`；
  热载后 `{route:'/__aura/unread', setSize:0, dots:0}`，本地镜像 `[]` 未变。
- **待验**（需重启启动器）：桌面标已读→手机消失；手机标已读→桌面消失；两端计数一致。

## 2026-12-05 · 手机远程：端口固定 + 吊销（待重启生效）

- **更正**：插件 URL 的 `rev` 是内容哈希，手机本来就没代码；“手机跑旧代码”不成立，撤回。
  规矩：手机验收必须用新 URL 强制新文档。
- **`completionUnread` 已量**：`UiSession` 的客户端实例状态（`completionUnread = new Set()`），
  103 个会话都带 status；但**每端各算一份**，不能当跨端真相。
- **永不断连**：阻碍只有端口——`server.listen(0)` 每次换端口。已改 `listen(server, host, preferredPort)`
  （占用降级为随机）+ `persistedLanPort/rememberLanPort` 持久化；配对秘密本来就持久。
- **吊销**：新桥操作 `remote-revoke` → `forgetPairing()` + 停代理，下次启动生新码。
- **生效需重启启动器**（host 是它的子进程）；面板按钮与 Host 侧未读存储未做。

## 2026-12-05 · 手机端缺陷修复（hydrate 竞态）

- **根因**：手机在会话摘要到位前就绘制；`groups` 把未解析的 id 填成占位会话，无 `blank`
  标记→绕过草稿过滤，且无标题/时间。这就是“未命名会话 / —”+“计数 12 vs 8”的来源。
- **修法**：未解析的 id 不再渲染成卡片；有 id 未解析时组头说「载入中…」而不是「空」。
- **回执（S25 真机）**：冷帧不再出现假卡（`evidence/phone-cold.png`），暖帧全对
  （`evidence/phone-warm.png`：1 / 1 / 2）。桌面不变：9 workspace、计数 6/56/1/2。
- **探针**：`window.__aurafStackProbe()` / `?probe=aur` 覆盖层（桌面可用，手机疑因 bundle 缓存未显示）。
- **更正**：“刷新后停在首页”不是 bug——`auraf.desk.auto` 在 sessionStorage，每标签页只自动打开一次。

## 2026-12-05 · 快照契约（34/34）+ 手机端缺陷

- **快照契约**：`evolveClock` + `stopsToCheck` 两个纯函数；测试 24 → **34**。
  守住四件事：`running` 非布尔不算证据、子秒间隙不算起跑、已跑不给起点、静置停止才销时钟。
- **秒表真数据验证**：登记表 `2395261b→15:49:14`、`e5097976→15:54:02`（恰为用户发消息那一刻）；
  卡片实测 `运行 9:57` 对应 599s 前的起点。“看见它开跑”这条路已准。
- **手机（S25）验收发现缺陷**：项目栈计数与桌面不一致（12 vs 8、2 vs 1）、卡片全为「未命名会话 / —」，
  刷新后不再落到项目栈；同一手机 14:14 旧截图正常。证据 `evidence/phone-stack.png` vs
  `evidence/phone-s25-single-column.png`。假设：手机链路 `byId` 为空壳摘要 + `sessionIds` 含子会话；
  下次先加只读探针再改。
- 验收时临时开过 LAN 代理（3841），**已关**。

## 2026-12-05 · 分片快照：假绿灯 + 假秒表（根因同一处）

- **根因**：会话列表分片到达，某帧 `running` 是 `undefined`（不是 false）。旧代码当“空闲”
  → ① 给两轮同时盖起点（两张卡一起 `运行 0:15`）；② 把仍在跑的会话判成“刚结束”。
- **撤回**：15:04 那个“自然亮灯”是**假**的。复盘：turn 16 结束与 turn 17 开始都在 07:02:57，
  之后连续在跑；刷新后出现 mark 属②。前文“自然亮灯已观测”一句作废。
- **修法**：登记表升 `auraf.running.v3`（v1/v2 丢弃）；只认布尔值；状态须持续 ≥2s 才算证据；
  秒表起点只在“空闲≥2s 后转为在跑”时记，取最后一帧空闲（误差≤一轮询）；绿灯改为停止后
  2s 回读活状态再 mark（仍在跑/正在看 → 不计）。
- 回执（刷新后 9s、7 帧）：`{store:'[]', registry:null, dots:0}` 每帧一致，卡片 `['运行中','运行中']`。
- **未完成**：加载时已在跑的轮次只给词不给数；精确数字需读转写 `turn/start`（文件桥）。

## 2026-12-05 · 胶囊秒表与状态色（“时间不对”）

- **秒表为什么会错**：它量的不是 turn 时长，而是“这一页第一次看见它在跑”的时刻，且活不过刷新。
  重载后两个项目同时从 `0:00` 起跳、并排显示同一个数；aura-mural 那一轮实际已跑 9 分钟。
  Host 的 session summary 里没有 turn 起点，所以只能诚实到“本客户端看见开始之后”。
- **修法**：起点持久化到 `auraf.running.v2`（v1 丢弃）；只给“看见它从空闲变在跑”的那一轮记时；
  加载时已在跑的那一轮只说「运行中」。回执：重载后 `{registry:null, clock:null×2}`；
  持久化分支（写起点 + 重载）→ `{registry:{…3fcf195e…}, clock:'4:09'}`，刷新不再归零。
- **胶囊整枚上色**：`data-state` → running 蓝 / ask 黄 / new 绿；蓝色不再兼表示“当前会话”
  （当前用边框）。回执 `aura-mural {state:'running', labelColor:'rgb(124,184,255)'}`。
- **叠片 -10px → -4px**：状态点原本被前一枚盖掉一半（点在 7px 处）；秒表与名字间补 4px。
  回执 `dotRect.x=758 > prev.pillRight=755`。截图 `evidence/pills-honest-0.png`。
- 质量门：`node --check` 过；`test-indicator.cjs` 24/24；重打 + reload。
- **未动**：无 workspace 的会话胶囊按 id 前缀显示（`e50979`）。

## 2026-12-05 · 边界复核：浅色主题 + 组头灯 + 自然亮灯

- **浅色主题（原写“未验”）**：状态色进 token（`--auraf-state-new|run|ask`、`--auraf-lamp-ring|glow`），
  深/浅各一套（浅色绿 #17803c，对奶油底 5.1:1）。用 `aurafolio.prefs.theme=light` + 刷新实证：
  `{bg:'rgb(247,244,238)', dotColor:'rgb(23,128,60)', chipColor:'rgb(23,128,60)',
  runningColor:'rgb(31,111,178)'}`，popover `{popBg:'rgb(255,255,255)', rowColor:'rgb(42,38,34)',
  rowDot:'rgb(23,128,60)'}`；验完写回 `system`（`bg:'rgb(20,20,22)'`）。截图 `evidence/lamp-light-0.png`。
- **组头灯**：项目名后 6px 绿灯 + `aria-label` 带 `，N 待查看`，解决“未读不在牌堆顶就看不见”。
  回执 `{lamps:1, headAria:'展开 aura-mural，1 待查看'}`；`evidence/lamp-dark-0.png`。
- ~~**自然亮灯已观测（非注入）**~~ → **已于 15:20 撤回**：那次 mark 是分片快照造成的假阳性，
  该会话当时一直在跑（见第一节）。
- 质量门：`node --check` 两个包过；`test-indicator.cjs` 24/24；重打 + reload。
- **唯一剩下的**：决策卡 Escape 需真实待决策态（只能用户在场时制造）。

## 2026-12-05 · 待查看绿灯 + 收件箱列表（10b）

- **卡片绿灯**：项目栈卡片右上角那个点原本绑 `latest`（每个项目一个 accent 橙点，既不代表未读
  也不代表完成），现在只表示**待查看**（`unseen` 且不在主视图），色 `#34c759`，深色晕圈 + 辉光；
  “最新”仍由橙色边框表示。点开卡片即清位、灯灭。
- **收件箱列表（10b）**：「待查看 N」成为 `aria-haspopup="menu"` 触发器，点开是 `role="menu"`
  浮层（时间 + 绿点 + 标题，≤8 行，超出报数）。行、chip 计数、chip title 同出 `unreadRowsFor()`，
  三处不可能互相矛盾。键盘：第一行自动聚焦、↑/↓ 循环、Escape 收起并回焦 chip、点外收起。
- **运行标签**：卡片「运行 0:39」深绿 `#3d6b3f` → `#7cb8ff`（蓝=运行，绿只留给待查看）。
- **验收工具**：`aura-input.ps1` 的坐标换算在本机就是 CSS 像素（`innerWidth` 1294 ≈
  `GetClientRect` 1293，不能乘 DPR）；判定方法写进脚本注释，`-Click` 接受 `"480 87"`。
  正向对照：真实点搜索框 → `activeElement=INPUT/search`。
- 回执：`node --check` 过；`test-indicator.cjs` 24/24；`package.ps1` 重打 + reload；活窗口
  `{dots:1, dotColor:'rgb(52, 199, 89)'}`、`{rows:2, role:'menu', label:'待查看会话'}`、
  Escape `{open:false, exp:'false', focusChip:'new'}`、点行 `{store:['session-a25d…']}`。
  截图 `evidence/inbox-pop-0.png` · `evidence/inbox-final-0.png`。
- ~~未验：浅色主题、“自然完成→亮灯”~~ → 已于 15:05 关闭（见上一节）。

## 2026-12-05 · attention 重写 + 交付修复（build 号未变，热加载验证）

- **绿点换模型**（不再打补丁）：存储换 `auraf.unread.v2`，启动清掉旧 `auraf.unseen`（119 条假绿）与
  `auraf.seen.*`；置位排除主视图（`retainedBy.mainView > 0`），确认改为"会话成为主视图"这一事实，
  并在写入时通知头部重渲染；删掉 `seenAtOf/markSeen/freshnessStatus/workspaceStatus` 整套时间戳模型。
  工作区行带 `· N 待查看`，点击打开第一个未读子会话。契约测试重写：`node scripts/test-indicator.cjs` 19/19。
- **主题字体**改走官方 `theme.setFontFamily`（只写一次）：原先写在 `<html>` 的 `--dsw-font-family` 被
  DSH 在 `<body>` 的声明覆盖，等于从未生效；实测 body 现在是 Sarasa。
- **设置页**：开关 on 色改用真实 token `--dsw-alias-state-success-primary`；字体诊断改读 body；
  HMR 重跑 apply 时 locale 重复注册不再报红。
- **tools** 耗时判空（`callTime`/`time` 可为 null，原先会打印 epoch 当秒）；**cardea** 空轮次不再
  整行消失；**launcher** `files` 改 `*.js` 通配（发布包曾缺 `lan.js`，`main.js:19 → remote.js:21`
  require 链会在启动时崩），版本提示明确写"不拦截"。
- **bundle** 去掉已删除的 `@aurafolio/organizer` 与未随包发布的 `@aurafolio/context`；
  README 与 bundle DETAIL 的安装命令对齐 patch 的 6 行；`docs/compat.md` 补到 9 个槽位。
- 回执：`.aurafolio/bugs/BUG-20261205-01.md`、`docs/REVIEW-2026-12-05.md` §7。
- **未验**：真实轮次下"本会话结束不出绿"与"刷新后未读保留"；启动器进程生命周期、渲染器信任边界、
  调试通道按 `app.isPackaged` 关闭——都需要能重启窗口的时段，逐条留前后回执。

## 当前（build 22 + 一键切换脚本）

- **一键切换** `scripts/switch-to-aurafolio.ps1` + `.cmd`（`evidence/M6j-switch-script.md`）：
  停掉正在跑的 dsh Host → 启动 AuraFolio → 等窗口；带 `-DryRun` / `-Restart`；
  AuraFolio 已在跑时默认不动。已验证 `-DryRun` 与 cmd 包装，破坏性路径未实测。
- **项目栈**（build 22）：40px 单行卡 + 纸堆边 + 页码 `36 / 41` + 最新会话左侧品牌色条
  （`evidence/M6i-rail-layout.md`）。
- 需要重启应用才生效（`dist/AuraFolio` 已打包）。

## 上一轮（build 21）

## 上一轮（build 20）

- **已修复"打不开"**（`evidence/M6h-patch-arg-break.md`）：build 19 把 `--patch` 放在
  `--no-open/--port` 之后，dsh 把它当应用参数 → `error: unknown option '--patch'` → Host
  秒退 → 启动器无限重连。现移除 `--patch`，启动命令回到已验证形式。
- **工具开关按用户要求搁置**：设置页「工具」区已删、控制面不再启动、遗留 patch 文件已删。
- **保留**：模型命名（`deepseek-flash`）、窗口标题 `AuraFolio · 会话名`（重复前缀已修）。
- **计划 A 不做**：预设层 CRUD 设计仅留讨论稿。

## 上一轮（build 19）

- **用户三条**（`evidence/M6g-model-title-tools.md`）：
  1. 模型名 → profile 里覆盖 `llm-deepseek.models` 的 `name: deepseek-flash` + 默认模型
     `reasoningEffort: max`（dump-config 校验通过，Host 重启生效）；
  2. 窗口标题 → 监听 `page-title-updated`，显示 `AuraFolio · 会话名`；
  3. 工具开关 → 启动器控制面 `127.0.0.1:1837` + `tools.json` + `tools.patch.yml` + 设置页开关；
     **但查清：会话工具由 agent preset 决定，顶层 disable 对 preset 挂载的工具无效**，
     office/schedule/cordis 连行都找不到。预设层改造是下一步设计决策。

## 上一轮（build 18）

- **自查修复（不是用户提的）**：见 `evidence/M5f-self-audit.md`
  1. 卡片堆里被压住的卡片仍是 Tab 停靠点 → `tabIndex=-1` + `aria-hidden`（实测 focusable=1）
  2. 独占守卫会被自己上次崩溃留下的 host 误触发 → 先回收自家残留再判外部
  3. `cleanupStale` 按命令行批量杀，可能误杀在用的 host → 改为按记录 pid + 命令行核对
  4. 每次启动都重跑包安装 → 六包已链接则跳过
  5. "已有 dsh 在运行"页是死胡同 → 托盘加「重新检测并启动」
  6. `formatRelative` 把 47 小时前说成「昨天」→ 改按日历日（9 用例全过）
- **新增测试页**：`preview/rail-wheel-test.html`、`preview/core-relative-test.html`。

## 上一轮（build 16）

- 用户反馈三项已按机制根因修复，详见 `evidence/M5e-rail-deep-fix.md`：
  1. 侧栏图标忽略 owner 的 `size` → 已按 `{size, active}` 渲染；
  2. 滚轮下滑带动面板 → React 的 wheel 是 passive，改为原生 `{passive:false}` 监听；
  3. 折叠"失效" → 项目头整行单击即切换（原来只有双击/12px 小箭头）。
- 对齐策略改为"继承 owner 的 inset"，面板不再自己加横向内边距。
- 打包脚本改为只替换 app/ 与 packages/（运行中的应用会锁住 runtime）。
- 冒烟测试：core/theme/rail/tools/settings 五个 client bundle 均能加载并导出 `{inject, apply}`。

## 生效方式

托盘菜单「退出」→ 重新双击 `AuraFolio.cmd`。客户端 bundle 的 revision 只在 Host 启动时
重算，刷新页面不够。

## 诚实标注

面板的渲染与交互未做真机验证：用户已在应用内（唯一 host），浏览器桥不可用，第二 host 会被
独占守卫拦下。机制层面的根因与改法已写明；若仍有偏差，需要一张"项目栈打开状态"的截图定位。

## 里程碑

| 里程碑 | 状态 |
|---|---|
| M0–M2 | ✅ |
| M3 左栏 | 🟡（面板主体完成；本轮修对齐/滚轮/折叠） |
| M4 设置 | ✅ |
| M5 启动器 | ✅（独占守卫、托盘、home 策略） |
| M6 交付 | ✅（打包、升级演练、验收表） |

## 坑列表（补充）

13. React 的 `onWheel` 在根监听器上是 passive：`preventDefault` 无效，必须原生绑定。
14. 槽位 ownerProps 必须读（`size`/`active`），写死尺寸就是对齐问题的来源。
15. 运行中的 Electron 会锁住 `runtime/`：打包只能替换 `app/` 与 `packages/`。
