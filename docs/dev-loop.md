# 内层循环（实测 + 待测）

## 已实测

1. **改链接包源码，页面免刷新即时生效**（M0/C0.2）：Host 运行中修改 `packages/rail/client.js`，数秒后页面文本更新，无需 reload、无需重启 Host。HMR 以 artifact 的 mtime/ctime/size 计算 revision 后换 row。
2. **profile 级变更需要重启 Host**（M0/C0.3）：安装/移除包只改磁盘与 `dsh.profile.bundles`，运行中的 Host 不会重载组合。
3. **安装语义**：`dsh plugin --profile <p> add <目录>` = pnpm 链接安装 + 写入 `dsh.profile.bundles`；`remove` 两者同时撤销。
4. **启动与抓 URL**（每次用唯一日志名，否则会读到上一次的旧 URL）：
   ```powershell
   $log = "$env:TEMP\spike-$([int][double]::Parse((Get-Date -UFormat %s))).log"
   cmd /c "dsh --profile aurafolio --no-open --port 0 > `"$log`" 2>&1"
   # 日志首行：dsh web: http://127.0.0.1:<port>/?token=<token>
   ```
   页面用 token 换签名 cookie 后重定向到 `/`。
5. **不要用 PowerShell `*>` 重定向长驻进程**（输出会被缓冲到进程退出）；用 `cmd /c` 的 `>`。
6. **官方暗色基准值**：画布 `#151517`、侧栏 `#1B1B1C`——用于区分「我们的覆盖」与「官方默认」。
7. 幂等引导：`dsh --profile aurafolio --from-default-profile web --dump-config` 可重复执行。

## 待测

1. 关闭/启用单包（不重装、仅改 bundles 选择）是否免重启 —— 预期需要重启（组合级）。
2. 浏览器对 `/plugins` 的 `cache-control: immutable` 是否会让同名文件新内容无法加载；当前靠 HMR 换 revision 规避。
3. 冷启动耗时精测（M5 perf mark：进程 start → 首屏可交互）。
4. `pnpm run dev:web --no-serve` 真 HMR 是否需要（当前不需要）。

## 验收动作模板

- 结构：`cordis_inspect_query` client `Slots.listSubTree` / `Theme.listTokens`
- 视觉：`aura_bridge_navigate` → `aura_bridge_screenshot`；采样像素比对覆盖值
- 环境：隔离 `DSH_HOME`；结束前杀进程、确认端口无监听、确认用户 GUI（:3080）存活
