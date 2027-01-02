# Windows 安装、更新与卸载（Folio Desktop 0.3.12）

本文适用于 **Folio Desktop 0.3.12**：`folio-desktop` 中的 Tauri 2 Windows x64 应用（产品名 **Folio**，应用标识 `dev.aurafolio.folio`）。它是官方 DeepSeek Harness（DSH）Web Host 的桌面入口，不是独立的聊天、任务或模型运行时。外观、与原版 DSH 的区别和安装价值见[项目 README](../README.md)；使用时各功能的边界见[桌面说明](../folio-desktop/README.md)；本版变更与验证范围见 [0.3.12 发布说明](../folio-desktop/RELEASE-0.3.12.md) 和[代码签名政策](CODE_SIGNING_POLICY.md)。公开版本与资产以 [folio-desktop-feed](https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed) 及对应的 GitHub Actions 记录为准；0.3.11 及更早的发布记录见各自发布说明。

## 1. 安装前

- **系统与 WebView2。** 面向 Windows x64，只产出 NSIS 安装包，没有当前便携 zip 或 macOS 入口。窗口用系统 Microsoft Edge WebView2；当前配置为 `downloadBootstrapper`，缺失时由 Tauri／安装器触发 Microsoft 获取机制，需要网络并适用 Microsoft 条款，不随包携带完整运行时。
- **官方 DSH 要另行准备。** 确认当前用户的官方 `dsh` 可运行（可查 `dsh --version`）。随包插件只兼容精确的 **`0.4.0-rc.2`**。Folio 不随包分发 DSH、Node、pnpm 或模型凭据。只有当前版本低于支持范围且命令入口经 npm 所有权与该前缀下 package.json 核对确认为 npm 管理的全局安装时，Folio 才会在启动时按锁定的 `0.4.0-rc.2` 自动准备；其余不兼容版本若满足 npm 所有权、精确目标与 Node 引擎要求，才在启动页显示「备份并升级 DSH」由用户确认。缺失、检测失败或由其他工具管理的入口只说明原因，不改写。不会在后台自动升级，也没有降级或跨通道切换。
- **两种签名不同。** 更新安装包由项目生产 Tauri minisign 密钥签名，由内置更新器以随包公钥验签；它不是 Windows Authenticode，Windows 仍可能显示未知发布者或 SmartScreen 警告。SignPath／其他 Authenticode 签名未被声称为本版已启用。

## 2. 安装

1. 以[下载说明](DOWNLOAD.md)与公开的 `folio-desktop-feed` Release 为准。当前安装器文件名为 `Folio_0.3.12_x64-setup.exe`，同页有分离 `.sig`、`latest.json`、`SHA256SUMS.txt` 与 `release-receipt.json`。`.sig` 由内置更新器核验，不是 Authenticode 签名，也不是需要单独运行的安装器。
2. 运行该 NSIS 安装器并按提示完成安装。`installMode` 是 `currentUser`，通常不需要管理员权限；缺少 WebView2 时可能进入上一节的 Microsoft 获取步骤。
3. 安装后的产品名是 **Folio**，Windows“设置 → 应用”中有卸载项。旧的 `AuraFolio-Setup-*.exe`、`AuraFolio-*.zip`、`aurafolio-feed` 与 `aurafolio-tauri-feed` 是历史分发物，不是当前下载或更新入口。

## 3. 首次启动会做什么

1. **先看有没有官方 Host。** 正常启动先只读探测已有官方 Host；若存在，Folio 只显示其回环端口的只读提示页，不接管、不停止、不重启、不修改或注入，也不会另起第二个 Host。回到原入口关闭它后，再启动 Folio 让它自建 Host。状态无法确认时同样停下。
2. **仅清理指定的已退役 Folio 插件。** 没有已有 Host 且由 Folio 准备启动时，受控启动路径会处理旧 manifest 中选择的 `@aurafolio/review`／`@aurafolio/loop` 与对应的 `packages/review`／`packages/loop` 链接：匹配的依赖／选择移除，链接本身解除（即使目标还在），真实文件／目录跳过，manifest 备份并原子写回。它不是全盘清理，也不删除官方会话或记忆。
3. **检查官方 DSH。** 只有找到可用且精确匹配 `0.4.0-rc.2` 的官方 `dsh` 才继续。缺失、版本无法读取或不匹配且无法确认归属时，启动页说明原因并停下。版本低于该精确候选且入口经确认是 npm 管理的全局安装时，按上一节的两条触发路径准备或提供「备份并升级 DSH」。
4. **准备并启动。** 通过官方 CLI 的插件机制把随包的 `@aurafolio/bundle` 与 13 个增强链接到共用的 `web` profile，启动并监管本进程拥有的官方 `dsh web` Host，随后同一窗口进入其回环界面。没有已有 Host 且由 Folio 自己准备时，还会：
   - 一次性选中官方可选 bundle `@deepseek-ai/dsh-timeline` 与 `@deepseek-ai/dsh-experimental-session-search`，按规范化 DSH home 记入 `%APPDATA%\dev.aurafolio.folio\dsh-default-bundles-v1.json`；之后你移除的选择不会被再加回；
   - 若 `<DSH_HOME>/config/cardea.json` 不存在，把随包示例原样写入该位置（官方中文价目、CNY、空汇率表）。已有文件绝不覆盖；要关闭计价请保留文件并把 `pricing` 设为 `null`。写入失败只记日志，不阻断启动。

   聊天、工具、权限、会话和模型仍由官方 Host 负责。准备或启动失败时留在 Folio 的本地恢复页。

5. **关闭、托盘与开机启动。** 第一次点主窗口关闭按钮会询问「最小化到托盘」还是「退出 Folio」，可勾选记住选择；直接关掉询问或按 Esc 会保持窗口打开。记住最小化后，关闭只隐藏窗口，Folio 及其拥有的官方 Host、手机远程继续运行；记住退出后，关闭先回收本进程拥有的 Host 与远程再退出。托盘「关闭窗口时重新询问」清除记忆，托盘「退出 Folio」始终直接退出。安装版的托盘「开机自动启动」默认关闭；勾选后写当前用户 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 的 `Folio Desktop` 值并清除同名 `StartupApproved\Run` 禁用记录，取消只删除 Run 值；Folio 按回读结果报告警告或失败。便携版没有这两个可写入口。

## 4. 更新与回滚边界

- **Folio 更新入口只属于安装版。** 可执行文件旁存在 NSIS `uninstall.exe` 时托盘「检查更新…」和自动检查才可用。安装版在启动后约 5 秒及之后每 6 小时只读请求配置的 `folio-desktop-feed/latest.json`；只刷新可用更新状态，不打开更新窗、不下载、不安装，检查失败不撤销已有的可用更新标记。官方主视图右下角据此主动显示可关闭的更新卡片（版本、净化的发布说明、「立即更新」），关闭后保留「新版本」入口；同版本在本次页面会话中不再自动展开，重新打开 Folio 或出现更高版本会再次主动提示，悬浮或键盘聚焦仍可查看。点击「立即更新」或「新版本」只打开既有更新窗；下载、验签与安装仍需在更新窗内分别明确确认。
- **下载和安装要分别确认。** 发现版本默认聚焦下载，下载后先显示无法按百分比计量的验签阶段；只有用内嵌公钥、密钥身份与版本绑定验证通过，才请求「立即重启并安装」，并默认把焦点放在「稍后」。已接收 100% 不表示已验签或已安装。已知总长时按真实字节显示确定百分比，未知时只显示已接收字节，不估算剩余时间；下载没有取消，忙碌时无操作按钮并忽略关闭。minisign 不是 Authenticode，不消除未知发布者提示。
- **交接不回滚已开始的 NSIS。** 确认安装后、安装器启动前只停止本次拥有并会恢复的 Host 与远程进程；如果 Windows 根本无法启动安装器，Folio 尝试重启其停掉的 Host。NSIS 一旦开始执行，其失败处理由安装器负责，不能承诺自动回退；保留上一版安装器是有用的手动恢复准备。
- **官方 DSH 升级先备份。** 无论由低版本自动准备，还是用户在升级 offer 中点击「备份并升级 DSH」，都会先再次确认没有官方 Host 运行且真实 `dsh --version` 仍是先前版本，再把 DSH 持久数据（顶层 `cache`、`logs`、`.tmp`、`tmp` 除外）连同旧程序树和 shim 复制到 `%APPDATA%\dev.aurafolio.folio\backups\dsh-upgrades`，清单记录文件、字节与 SHA-256；备份读回校验通过后才在同一 npm 前缀运行 `npm install --global … @deepseek-ai/dsh@<计划目标版本>`，再以真实 `dsh --version` 重探。安装开始后的失败（npm 安装失败、安装后版本不符、Host 就绪前准备失败）在确认没有其他官方 Host 且状态可确认时恢复旧程序与升级前的配置、会话数据并重探；若发现另一个官方 Host 或状态无法确认，则保留新程序、现场与完整备份并停止。Host 就绪后的写入不自动回退；升级成功后备份仍保留，未加密，可能含会话与凭据，保留与清理由用户决定。
- **历史验收不是本版验收。** 0.3.3／0.3.5 的公开验收记录只描述当时的发布物；0.3.12 的签名构建、独立验签、哈希／版本绑定、公开读回与收据以对应的 Actions 运行和 `folio-desktop-feed` 清单为准。自动化、隔离环境与影子测试不替代真实 Windows 麦克风／扬声器回声环境、真实 DSH 模型／语音 provider、真实手机与蜂窝链路、多显示器／DPI、UAC 或不同机器上的安装验收。

## 5. 数据与卸载

Folio 自己的偏好设置、启动器文本日志、本机结构化操作记录、未读标记、手机远程偏好、默认官方插件一次性 ledger、更新标记与 DSH 升级备份位于 `%APPDATA%\dev.aurafolio.folio`；其中 `backups\dsh-upgrades` 是未加密的 DSH 持久数据与旧程序快照，可能含会话和凭据，保留到用户清理。远程启用期间会临时写 Caddy／helper 配置；cloudflared 缺失的例外回退可下载并校验固定版本到其 `tools\`。配对材料不落盘。官方 DSH 默认仍用当前用户的 `%USERPROFILE%\.dsh`（尊重显式 `DSH_HOME`），不是 Folio 私有副本。

在 Folio「交接」面板可编辑工作区根 `HANDOFF.md` 与 `AGENTS.md`；合格的本机普通顶层轮次自然收尾时，`handoff` 会额外调用当前模型路由，只把存储的角色／来源为 `user/user` 和 `assistant/model` 的文字块及已有交接发给所配提供方，并自动写入 `HANDOFF.md`（`user` 是来源类别，不代表亲手输入；不发送其他来源注入的规则、运行时上下文、system、推理或工具结果）。`AGENTS.md` 仍只在用户显式保存时写入。两份都是未加密的普通 Markdown，写入内容会进入官方指令上下文。详见[隐私政策](PRIVACY.md)。

从 Windows“设置 → 应用”中的 **Folio** 卸载，或运行安装目录的 NSIS 卸载器。默认只移除程序文件，不删除官方 DSH home、会话、凭据、工作区内容或 0.2.0 旧账本。非更新的交互式卸载若选择删除应用数据，会递归删除 `%APPDATA%\dev.aurafolio.folio` 与 `%LOCALAPPDATA%\dev.aurafolio.folio`，含其中的偏好、日志和自定义数据；不想删除就不要勾选。带 `/UPDATE` 的更新卸载保留这两棵树。日志不是脱敏附件，不要公开整个数据目录。

## 6. 核对来源

版本、产品名、标识、NSIS／currentUser、WebView2 与资源在 [tauri.conf.json](../folio-desktop/src-tauri/tauri.conf.json)；发布门控在生产 workflow（`.github/workflows/folio-desktop-feed.yml`）与 `folio-desktop/scripts/build-signed-release.mjs`、`prepare-release.mjs`、`verify-release.mjs`。Host 探测、兼容门禁与官方 CLI 链接在 `folio-desktop/src-tauri/src/launcher.rs`，旧引用迁移在 `profile_migration.rs`，受保护升级在 `dsh_upgrade.rs`，所属进程监管在 `owned_process.rs`，只读后台检查与用户确认的签名更新器在 `updater.rs`。源码和自动化证据说明实现边界，不等同于每台机器的实机验收；历史 0.3.0／0.3.1 记录另见 `folio-desktop/RELEASE-0.3.1.md` 与 `docs/evidence/2026-12-20-folio-desktop-0.3.0.md`。旧 Electron／`launcher-tauri` 的安装、更新、隐藏行为不适用于当前应用。
