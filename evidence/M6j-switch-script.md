# 一键切换脚本（外部脚本，不用每次手点）

用户的原话：每次自己去关浏览器版、再起 AuraFolio 效率太低。于是提供两个文件：

- `scripts/switch-to-aurafolio.ps1`（逻辑）
- `scripts/switch-to-aurafolio.cmd`（双击入口，绕过执行策略）

## 行为

```
.\switch-to-aurafolio.ps1 -DryRun    # 只报告会做什么
.\switch-to-aurafolio.ps1            # 停掉正在跑的 dsh Host → 启动 AuraFolio → 等窗口
.\switch-to-aurafolio.ps1 -Restart   # AuraFolio 已在跑时：关掉它再来一遍
```

## 安全约束（故意写死的）

1. 只杀 `node.exe` 且命令行匹配 `dsh[\\/]lib[\\/]bin\.js` 的进程，`taskkill /T /F` 连子进程；
2. **AuraFolio 已在运行时默认什么都不做**（避免把自己的 host 杀掉再起第二个实例撞单实例锁），
   要重启必须显式 `-Restart`；
3. 停 Host 后轮询 15s 确认真的没了；如果还有存活（比如被 watchdog 拉起），直接告警退出，
   不会盲目启动 AuraFolio；
4. 启动后最多等 60s 找窗口标题 `AuraFolio*`，超时告警。

## 已验证 / 未验证

- 已验证：脚本可解析执行、`-DryRun` 输出正确（当前机器上 AuraFolio 正在跑 + 一个
  aurafolio host 在 1830，脚本正确判定"nothing to do"），cmd 包装器可用。
- 未验证：真正"杀 Host 再启动"这条破坏性路径 —— 现在机器上唯一的 host 就是
  正在服务本次对话的那个，跑一次会把会话打断。它的杀进程动作与启动器退出时用的是
  同一条 `taskkill /T /F`，但这一步没有在真实切换中跑过。

## 反方向：`scripts/switch-to-browser.ps1` + `.cmd`

行为：关掉 AuraFolio（它的 host 随进程树一起消失）→ 停掉其余 dsh Host →
`dsh --profile web --no-open --port 3080` → 从输出里解析 `dsh web: <url>` → 浏览器打开该 URL。

参数：`-DryRun`、`-NoOpen`（只打印 URL）、`-NoKill`（只启动不杀）、`-Port`、`-DshHome`、
`-Profile`（默认 web）、`-WaitSeconds`。

实测：

```
# 端口已被占用时直接复用
port 1839 already serves http://127.0.0.1:1839/

# 冷启动：起进程 → 解析出带 token 的 URL
started: dsh --profile railpoke --no-open --port 1839 > "…\auraf-web-...log" 2>&1
URL: http://127.0.0.1:1839/?token=2rhZtvlkJ9xtC_HicUYcngRdNc4MAwaKNU5NVjtj8k0
```

（用临时 home + `railpoke` profile 测的，避免在真实 home 上开第二个 Host；测完已杀掉。）
踩到两个 PowerShell 保留变量：`$Host`、`$Home`、`$Error` —— 分别改名 `$entry`、`$DshHome`、`$failure`。

## 延迟切换：`scripts/switch-later.ps1`（给 agent 自己用）

用户明确：切换由我来做，他不需要记路径。但切换会杀掉**正在服务当前窗口的 host**，
在回合中途执行会把正在流式输出的回复掐断。所以包一层延迟执行：

```
.\switch-later.ps1 -Target app|browser -DelaySeconds 10 [-DryRun]
```

- 先睡 `DelaySeconds`（回复先落地），再调用对应的切换脚本；
- 日志写到 `%TEMP%\auraf-switch-later.log`（谁、何时、切到哪、子脚本输出、退出码）；
- 子脚本失败不影响日志落盘，事后可查。

smoke 实测（`-Target app -DelaySeconds 0 -DryRun`）日志：

```
[21:55:15] running switch-to-aurafolio.ps1
[21:55:24] == switch to AuraFolio ==
running dsh Hosts: pid=4464 profile=aurafolio port=1830
AuraFolio is already running (window 'AuraFolio').
nothing to do; use -Restart to restart it, or -DryRun to inspect.
[21:55:24] done (exit 0)
```

约定：只在用户要求、或某个改动必须重启 Host 才生效时使用；执行前先告知"N 秒后切换"。

## 副作用（写清楚）

脚本会杀掉**当前正在使用的那个 GUI 的 host**（浏览器版或 AuraFolio 自身）。会话在磁盘上，
切过去之后同一会话还在，但当前窗口会立刻断开。
