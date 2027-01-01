# 手机远程全功能与自动切网复核（2027-01-01）

状态：**部分通过，自动切网关键验收被 Cloudflare Quick Tunnel 阻塞**。工作树为 Folio 0.3.9 基线（git 干净），本次只新增本证据文档，未修改应用代码，未重启正在使用的 Folio/Host。

## 结论

- 手机插入移动 SIM 后，**局域网真机链路全部通过**：真实 smart 入口配对、自动登录、工作区/会话列表、打开会话、WebSocket 双向收发、unread/candidates/ping、owner 登录链接与跨来源 token 登录。
- **自动切换机制本身已验证**：在 Wi‑Fi 下从 IPv6 来源断网到蜂窝再回 Wi‑Fi，手机页 watchdog 自动用 owner token 跨来源迁移回局域网，并重新完成 WebSocket 101 握手。
- **经公网隧道的 Wi‑Fi↔蜂窝切换未通过/未验证**：本次启动的隧道连续 4 次 `cloudflared exited with 1`；10:21 对 Quick Tunnel 创建端点单次探测得到 `429 Too Many Requests`。等到 10:57:33 经 Folio 产品只重试一次后，仍在约 69 秒内出现 4 次 exit 1，最终保持 `lanOnly=true`、`retryExhausted=true`，候选仅 `lan,lan`。因此不能宣称“移动网络自动切换”已通过。
- **direct6 不能替代蜂窝回退**：同一 Wi‑Fi 下手机能直连 PC 公网 IPv6，但切到联通蜂窝后该 IPv6 从手机不可达（页面 `ERR_ABORTED`/`AbortError`）。

## 环境

- 手机：HUAWEI OCE-AN50（Mate 40E），Android 12 / HarmonyOS，浏览器 `HuaweiBrowser/14.0.2.313`，内核报告 `Chrome/99.0.4844.88`；屏幕 1080×2376。
- SIM/移动网络：中国联通 5G NR SA，移动数据开启；蜂窝接口 `rmnet0` 获得 CGNAT IPv4（如 `10.8.122.49/32`）与联通 IPv6。
- Wi‑Fi：`epsilon`，手机 `192.168.3.11`，PC `192.168.3.2`；PC 监听 `:14574`（Caddy），Host 为 `127.0.0.1:51145`。
- Folio：0.3.9，`remoteMode=auto`、`remotePref=true`、`direct6=false`、无隧道；手机页 UA 走兼容层，未再注入调试脚本。
- USB 调试：通过 ADB 端口转发与手机浏览器 DevTools（临时工具在 `E:\temp\folio-phone-adb-fix`），未向用户的任何会话发送消息。

## 先决条件：ADB 修复（系统级改动，已备份）

插 SIM 后 USB 复合接口布局从旧 `MI_02`（ADB）改为 `MI_01`（ADB），Windows 把 `MI_01` 绑定为通用 WinUSB，但 `MI_01\Device Parameters` 缺少 ADB 设备接口 GUID，导致 `adb devices` 为空且无授权弹窗。

- 以本机自动提权方式在
  `HKLM\SYSTEM\CurrentControlSet\Enum\USB\VID_12D1&PID_107E&MI_01\6&1cb26c83&1&0001\Device Parameters`
  写入字符串值 `DeviceInterfaceGUID = {F72FE0D4-CBCB-407D-8814-9ED673D0DD6B}`，再 `pnputil /restart-device`。
- 随后 `adb devices` 列出 `8QM0221619016157`，用户在手机允许 USB 调试后为 `device`。
- 备份/脚本/日志：`E:\temp\folio-phone-adb-fix\mi01-backup.reg`、`fix-adb2.ps1`、`fix-adb2.log`。
- 回滚：提权删除上述 `DeviceInterfaceGUID` 值并重启该 PnP 设备。该修复位于系统注册表，后续换 USB 口/驱动更新若重新枚举，可能需要复核。

## 已验证通过

### 1. 局域网入口与页面功能

- 用 Folio 运行时真实 smart 入口（仅输出过脱敏地址）在手机上 `am start` 打开，完成 smart→claim→`/`，自动登录进入工作区首页；页面 UA 为华为浏览器，兼容层生效，`localStorage`/`sessionStorage` 可读写，`isSecureContext=false`。
- 首页展示工作区、项目栈、会话列表、收件箱与运行中状态；打开「大肥鱼交互和行为优化」会话成功显示会话面板、对话正文与正文内容。未发送输入，避免写入用户会话。
- 手机页持续轮询：`/__aura/candidates` 200（`mode=auto`，仅两条 LAN 候选：`192.168.3.2:14574` 与 WSL 虚拟网卡 `172.22.112.1:14574`）、`/__aura/unread` 200（`unread`,`updatedAt`）、`/__aura/ping` 204、`/api/remoteConnection/status`、`/api/remoteConnection/loginUrl`。
- 重要澄清：最初用无请求体的 GET 访问 `/api/remoteConnection/loginUrl` 与 `/status` 得到 404，**不是产品缺陷**。抓包确认 DSH 0.4.0-rc.2 使用 POST JSON-RPC（`client-request`/`remoteConnection/loginUrl`），实际响应 200 且 `result.ok=true`，返回进程 owner token 登录链接；`installTransportFailover` 只从链接提取 token，再拼到目标候选来源。
- owner token 可用：同一 LAN 来源重新 `/?token=…` 登录成功；PC 直接对 IPv6 来源带 token 请求得到 `303` 与 `Set-Cookie`，Location 为相对 `./`，不依赖 127.0.0.1 来源。手机手动在 IPv6 来源登录后页面可稳定使用。
- WebSocket 基线：`ws://192.168.3.2:14574/api/remote.mux` 握手 **101**，10 秒收到 35 帧、发出 21 帧（bytesRecv 约 1.29MB、bytesSent 2665）；打开会话后有持续双向帧。刷新后再次 101。

### 2. 仅 LAN 的断网边界与自愈

- 手机 `svc wifi disable` 后，默认网络切到蜂窝（`MOBILE[NR]`，`rmnet0=10.8.122.49`，页面 `navigator.connection.type=cellular`），手机 `ping 223.5.5.5` 正常。说明蜂窝数据通路正常，不是手机断网。
- 页面仍停在 `http://192.168.3.2:14574/`：`/__aura/ping` 超时、`/api/remote.mux` 断开（`ERR_CONNECTION_ABORTED` 等），没有误跳到不可达的 WSL 候选；旧 DOM 仍显示缓存内容，未见明显断线横幅（体验观察）。
- `svc wifi enable` 后 Wi‑Fi 立即重连 `epsilon`；约 35.6 秒处页面重新建立 `ws://192.168.3.2:14574/api/remote.mux`，状态 **101**，页面 ping 恢复 `basic`，无需刷新或重新扫码。抓包 `badResponses=0`。
- 证据：`net-lan-boundary.json`、`phone-02-cellular-only.png`。

### 3. 跨来源自动迁移（watchdog + owner token）

- 趁 Wi‑Fi 可用，手动把手机活动页登录到 PC 公网 IPv6 来源 `http://[2408:8270:1032:b2a4:62ca:c073:7dca:a046]:14574/`；页面稳定、WS 正常。
- 关闭 Wi‑Fi（页面来源 IPv6 不可达/WS 失败），再开启 Wi‑Fi。约 41.4 秒处页面由 watchdog 自动 `location.replace` 到 `http://192.168.3.2:14574/`（带 owner token 重新登录，地址栏不含 token），WS 在 LAN 来源重新 **101**，会话列表/页面正常。这验证了 `installTransportFailover` 的跨来源 token 迁移路径在当前 DSH 版本实际可用。
- 证据：`net-ipv6-cellular.json`。

### 4. IPv6 直连边界（非隧道回退）

- 同一 Wi‑Fi 下手机用 `no-cors fetch` 访问 PC 两个公网 IPv6 地址的 `:14574/__aura/ping` 均返回 opaque（约 24–48ms），说明同网段 IPv6 可达。
- 手机关闭 Wi‑Fi 进入联通蜂窝后，页面从其 IPv6 来源请求 `/__aura/ping` 超时（`AbortError`），即 PC 公网 IPv6 从蜂窝不可达；direct6 只适合同一 Wi‑Fi IPv6 网络，不能解决离开家庭网络后的切换。
- 现有 `AuraFolio IPv6` 防火墙规则仍启用：程序 `folio-desktop.exe`，Inbound/Allow/Profile=Any，协议 TCP，本地/远程地址与端口均 Any，Service Any。这是早期 direct6 留下的宽松入站放行；不用 direct6 时建议撤销或收窄，避免对公网 IPv6 暴露 Folio 进程的全部 TCP 端口。

### 5. 隧道核查记录（未通过）

- 09:49:32–09:50:41（Folio 启动自动恢复）：`cloudflared exited with 1`，重试 1/3 在 5s、2/3 在 15s、3/3 在 45s，随后 `tunnel retries exhausted; LAN fallback remains available`。
- 10:21 左右单次直接探测 `https://api.trycloudflare.com/tunnel` 得到 **429 Too Many Requests**；之后按用户要求不再反复探测/重启。
- 10:57:33 只通过 Folio 产品接口调用一次 `remote-retry`：首次立即失败，随后自动 5s/15s/45s 三次，至 10:58:42 全部 `cloudflared exited with 1`；状态回到 `phase=connected`、`lanOnly=true`、`retryExhausted=true`、`reconnectAttempt=3`、`retryAt=0`、候选只剩 `lan,lan`。期间手机 LAN 页 WS 保持正常，没有可升级的隧道候选。
- 失败时 `launch_tunnel` 虽然收集了 cloudflared 的 stdout/stderr 到缓冲区，但错误只返回 `cloudflared exited with 1`，丢弃 stderr 内容；因此无法从产品日志确认每次 exit 的具体 HTTP 状态（只见到 10:21 的 429 与后续持续失败）。日志见 `%APPDATA%\dev.aurafolio.folio\logs\folio-launcher.log`。
- 证据：`net-tunnel-upgrade.json`。

## 发现的问题与建议

1. **P1（阻塞自动切网验收）Quick Tunnel 失败不可诊断且无 429 退避**：`folio-desktop/src-tauri/src/remote.rs` 的 `launch_tunnel` 丢弃 stderr，只报 exit code；`schedule_reconnect_locked` 固定 5s/15s/45s，约 69 秒内最多 4 次创建请求；429/1015 不识别、不进入冷却；耗尽后 `retryAt=0`。这会掩盖 rate-limit 原因，并可能在限流窗口内连续请求加重/延长限流。建议先保留 stderr 末几行并识别 `429`/`1015`，命中时进入明确 cooldown 并在 UI 显示原因与下次可重试时间；再安排真机验收。
2. **P2 手机页 Cardea 摘要接口 404**：Caddy 将全部 `/__aura/*` 先转给 helper，而 Cardea 在 Host 注册的是 `/__aura/cardea`；手机打开会话时 `/__aura/cardea/summary?sessionId=…` 404 并每 2.5s 轮询失败。Cardea 客户端把非 200 当作 null，不会崩溃，但手机端缺失会话摘要/Cost/错误统计并产生控制台噪声。建议 Caddy 只把 helper 实际路由（`/__aura/{ping,smart,claim,unread,candidates}`）转 helper，或把 `/__aura/cardea/*` 先转回 Host。
3. **P3 手机页「手机远程」面板停在「二维码准备中…」**：该面板依赖桌面 bridge 的 remote-status；手机页没有 `window.__aurafBridge`，打开面板一直显示占位，不提供手机端实际状态。不是主流程阻塞，但建议手机页隐藏/只读展示或复用 helper 状态。
4. **P3 仅 LAN 断网期间保留旧页面且无醒目的断线提示**：缓存内容仍可读、操作无响应；可考虑显示连接中断状态。不是本次核心失败。
5. **环境噪声（非手机远程缺陷）**：页面反复尝试 `ws://127.0.0.1:9230/ingest` 被拒（experimental inspector 插件，在手机上指向手机回环），未修改用户 profile 插件；只在报告中记录，避免与远程 WebSocket 混淆。
6. **安全提示**：现有 `AuraFolio IPv6` 规则过宽（见上），且 Caddy 监听 `::`。不用 direct6 时建议通过 UI 的 IPv6 撤销或手动收窄。

## 未验证 / 阻塞项

- 经 Quick Tunnel 的 Wi‑Fi→蜂窝→Wi‑Fi 全程不换原点/不重扫（核心验收）——被 429/隧道创建失败阻塞。
- 隧道可用后 LAN 页 60 秒内的自动升级、蜂窝下重新打开 smart 入口自动选隧道、隧道→LAN 回退、以及“一个二维码”跨网络实测。
- 固定模式（`lan`/`tunnel`/`direct6`）实时切换：为避免重启/重建隧道、消耗 Cloudflare 额度，本次未在活动会话上切换模式；仅静态核对代码路径。direct6 只验证了同 Wi‑Fi 可达与蜂窝不可达。
- 桌面端「手机远程」弹窗的视觉截图/点击操作：为避免打断用户正在使用的 Folio 窗口，本次通过 Folio 的 bridge `remote-status`/`remote-retry` 读取与操作，并核对了 `packages/rail/client.js` 的 UI 状态文案；未用 CUA 点击其窗口。

## 后续建议

1. 先修复隧道错误诊断与 429 退避，再在更长冷却窗口后通过产品只重试一次；不要连续点重试。成功判据：`candidateKinds` 含 `tunnel`，手机 LAN 页自动切到 `https://<tunnel>/` 且不带 token 地址栏，WS 101；再执行 Wi‑Fi 关/开与蜂窝打开 smart 入口。
2. 修复 Cardea 路由前缀冲突与手机端远程面板占位；不用 direct6 时撤销过宽 IPv6 规则。

## 证据与临时工具

临时取证目录：`E:\temp\folio-phone-adb-fix\`

- `net-lan-boundary.json`（LAN 断网/恢复）
- `net-ipv6-cellular.json`（IPv6 来源断网→自动迁回 LAN）
- `net-tunnel-upgrade.json`（隧道重试期间手机保持 LAN）
- `net-click.json`、`net-session-reload.json`（会话与 404 抓包）
- `phone-01-entry.png`、`phone-02-cellular-only.png`、`phone-03-after-ipv6-nav.png`、`phone-04-remote-panel-mobile.png`
- `cdp-eval.mjs`、`cdp-net.mjs`、`cdp-rpc.mjs`、`cdp-nav.mjs`、`bridge-call.ps1`、ADB 修复备份脚本
