# 我自己发现并修掉的（build 18）

> 用户指出"你只修了我说的内容"。这一份只记录**不是用户提出**的问题，以及我怎么判定它们真的是问题。

## 1. 卡片堆里被压住的卡片仍是 Tab 停靠点（可访问性缺陷）

**发现方式**：读 `StackLayers` 的渲染参数，注意到 `depth > 0` 的卡片只设了
`pointerEvents: 'none'` 与透明度，但仍是 `<button>`，因此键盘 Tab 会走进**看不见的卡片**，
读屏也会把它们当成可操作项。

**修法**：`SessionCard` 接受 `hidden`，非顶层卡片 `tabIndex=-1` + `aria-hidden=true`。

**判定**（`preview/rail-wheel-test.html` 运行时输出）：

```
cards: #0 tabIndex=-1 aria-hidden=true | #1 tabIndex=-1 aria-hidden=true | #2 tabIndex=0 aria-hidden=-
focusable cards: 1 ✅
```

## 2. 启动器的独占守卫会被**自己**上次崩溃留下的 host 触发

**发现方式**：读 `whenReady` 的顺序——先 `findOtherHosts()` 判守卫，之后才 `cleanupStale()`。
也就是说：硬杀/崩溃后遗留的自家 dsh 会被守卫误判成"另一个 dsh 在运行"，于是应用永远停在
"已有 dsh 在运行"页面，直到用户手工去杀进程。

**修法**：调整顺序——先回收自己的残留（精确 pid），再判外部 host。

## 3. `cleanupStale` 用命令行模式批量杀进程，可能误杀正在运行的 AuraFolio

**发现方式**：旧实现是 `Get-CimInstance … CommandLine -like '*--profile aurafolio*'` 全杀。
只要用户从**另一个目录/另一个 userData** 启动过 AuraFolio（比如升级期间新旧两份 dist 并存），
单实例锁就挡不住，新实例的"清理"会把**正在使用中的那个 host** 杀掉。

**修法**：启动器在 spawn 后把 `{pid, port}` 写进 `%APPDATA%\aurafolio-launcher\host.json`；
清理只按记录的 pid 处理，并且先核对该 pid 的命令行仍带本 profile 才动手。

## 4. 每次启动都重跑一遍包安装

**发现方式**：`bootstrap()` 无条件执行 `dsh plugin --profile … add`。这在启动路径上每次
都要拉起一次 npm/pnpm，既慢又会改写 profile 的 lockfile——一个能正常启动的安装不需要被改。

**修法**：先读 profile 的 `package.json`，六个 `@aurafolio/*` 都已链接就跳过安装（日志打印
`packages already linked (6)`）。

## 5. "已有 dsh 在运行"页面是死胡同

**发现方式**：守卫命中后应用进入 busy 页，而重新检测只在 `whenReady` 里跑一次；用户随后关掉
浏览器版 dsh，AuraFolio 仍停在那一页，只能整个退出再开。

**修法**：托盘菜单加「重新检测并启动」（`tryStart()` 抽出复用）；busy 页文案改为指向这条路径。

## 6. `formatRelative` 把 47 小时前说成「昨天」

**发现方式**：老规则是 `delta < 2 * DAY → 昨天`。但"昨天"是**日历**断言，不是时长断言：
47 小时前可能是前天。

**修法**：按本地日历日比较——今天给"x 分钟/小时前"，1 天给"昨天"，2–6 天给"x 天前"，
更早给"MM-DD"。

**判定**（`preview/core-relative-test.html`，固定时钟 2026-11-27 20:00，9 个用例全过）：

```
OK 今天 00:30 → 19 小时前
OK 昨天 08:00（36 小时前） → 昨天
OK 前天 09:00（59 小时前） → 2 天前     ← 老规则会输出"昨天"
OK 10 天前 → 11-17
result: PASS
```

## 7. 测试基建自身的两个坑（不是产品缺陷，但会误导验证）

1. **PowerShell 写 storage JSON 时，空数组会变成 `null`**
   （`ConvertTo-Json` 对 `[string[]]@()` 输出 `null`）→ workspaceRegistry 直接判定
   `expected array, received null`，整块服务 pending。用 Node 生成才正确。
2. **session 文件不可迁移**：`session.v4.jsonl.zstd` 的头部内嵌 cwd 身份，把文件复制到别的
   workspace 目录会报 `corrupt session log … header id … and cwd identify …`。
   → 对产品的含义：AuraFolio 永远不能搬移会话文件；换 home 只能整目录搬。

## 复盘

这六条里，1、5、6 是用户直接能感受到的（Tab 序、卡在 busy 页、时间文案错），
2、3、4 是稳定性/启动质量问题（误杀、误判、每次启动重装）。判定都落在可复现的输出上，
不是"我觉得应该"。
