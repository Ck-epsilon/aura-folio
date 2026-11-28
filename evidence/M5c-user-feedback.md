# 用户反馈三项（build 14）

截图：AuraFolio 已能正常出窗（app 自有 home、无历史、项目栈空）。

## 1. 没有继承原有会话历史 — 已修

**原因**：build 13 的默认 home 改成了 app 自有 `%APPDATA%\AuraFolio\dsh-home`（为了避开
"同机双 Host → 403"）。代价是历史为空。

**修法**：默认 home 改回 `%USERPROFILE%\.dsh`（存在时），把"不能双开"交给独占守卫处理。

实测日志（用户的浏览器版还在跑时）：

```
[aurafolio] dsh home: C:\Users\cxk\.dsh
[aurafolio] another dsh host is running on port(s) 1834,3080; not starting a second one
```

→ 关掉浏览器版后再启动，就会带着你的全部会话进来。

## 2. 项目栈没有对齐 — 已改一处，需用户确认具体位置

已改动：**侧栏图标从 20×20 改为 16×16**，与官方 `插件`/`自动化任务` 行同一光学尺寸
（20px 会把这一行的文字挤出其它行的列）。

面板本体（卡片堆叠、组头、空态）的渲染在三项目测试 home 里看起来是齐的；若你指的是别处
（卡片左缘与组头不齐 / 卡片高度不一 / 侧栏文字缩进），告我一句"哪一处对不齐"我就能精确修。

## 3. 关掉直接退出，没有缩到托盘 — 已修

**原因**：`win.on('closed')` 里直接 `app.quit()`。

**修法**：关窗改为 `preventDefault()` + `win.hide()`；只有托盘菜单「退出」（或 `app.quit`）
才真正结束进程并回收 dsh 子进程。

实测：关闭窗口后 electron 进程仍在（4 个），可见窗口为 0（已缩进托盘）。

## 附带说明

- 用户此时已重启浏览器版（:3080 现为 pid 14004）。
- 托盘菜单：显示 AuraFolio / 开机自启（勾选）/ 退出。
- 想共享历史：确保浏览器版没在跑，然后直接双击即可（默认 home 已是 `~/.dsh`）。

## 复验

```powershell
# 确认 home 与守卫
E:\workspaces\aura-folio\dist\AuraFolio\runtime\electron.exe E:\workspaces\aura-folio\dist\AuraFolio\app
# 关窗后应仍在托盘（任务管理器可见 electron），托盘右键 → 退出 才结束
```
