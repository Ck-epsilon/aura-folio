# 发布记录：Folio Desktop（0.3.9 归档）

> **归档：0.3.9 已发布，待用户更新验收。** 0.3.9 的公开产物、收据与读回记录见下；当前交付版本与发布记录见 [RELEASE.md](RELEASE.md)。0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。
>
> 以下为 0.3.9 原始记录，保持不改写。项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。

## 0.3.9

### 交付版本

- 版本号：**0.3.9**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 DSH 0.4.0-rc.2 精确配对适配、输入层（预填/对齐/工作区笔记）、Favilla 轻量记忆、大肥鱼交互更新、启动过渡动画与语义状态色；另含 `owned_process` 测试同步竞态修复（仅测试代码，产品行为不变）。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机修复态由用户另行明确授权走生产升级流程。

### 起点与发布候选

- 0.3.8 历史：V1 run [53014591275](https://github.com/Ck-epsilon/aura-folio/actions/runs/53014591275) 在 Rust 测试 `owned_process::tests::child_cannot_execute_during_the_pre_assignment_gap` 因测试同步竞态失败，未进入签名构建，未发布任何 0.3.8 资产；tag `folio-desktop-v0.3.8` 保留在 `0511c4be1f8828d51b4cba2f785ea8a80c8e2042`，不是回滚点或发布基线。0.3.9 是用户明确确认的新版本，验证预算独立从 0 / 2 起算。
- main-integrator 已验证的 main 提交 R2：`e65b78548b1bb23ad75c2b2ff652ac77edba7cc2`（`test: wait for owned process marker content`）。它相对 0.3.8 记录提交 `ca06a95585d0ebaa14de4eb0453da8b45238b00e` 只改动 `folio-desktop/src-tauri/src/owned_process.rs`（18 insertions, 11 deletions），测试等待 marker 文件内容完整后才断言；该测试连续 20 次通过，`owned_process::tests` 模块 5/5 通过。除该测试文件外，产品源码树与 0.3.8 候选 R `6d7050a` 一致。
- 发布候选提交 S2：`6c1e68134dbf7b56cc0f38466ed154236a36e3a6`（`Prepare Folio Desktop 0.3.9 release metadata`）。
- S2 相对 R2 只改动：`README.md`、`RELEASE-0.3.8.md`（由 `RELEASE.md` 重命名并加归档说明）、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.9.md`、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `F8E0044FAFE994591C31B45657BEBFBBD61A1E5AFDBBC860FA2949F17606DCD4`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.9` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 会再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在影子候选代码（`a5430b5`/`f0b614f`，与集成的 R 树一致）上：`node scripts/test-dsh-compat.cjs`（8 passed）、`DSH_INSTALL_DIR=<影子 rc.2> node scripts/test-handoff-presets.cjs`（三份 preset 与 bundle PASS）、`DSH_INSTALL_ROOT=<影子 rc.2> node scripts/test-favilla.cjs`（13/13）；19 个既有插件回归脚本全部 exit 0；`folio-desktop` 下 `pnpm test` 53 passed / 1 skipped；`folio-desktop/src-tauri` 下 `cargo test --locked --lib -- --test-threads=1` 234 passed / 1 ignored。
  - 测试修复（R2 的 `owned_process.rs`）：`cargo test --locked --lib owned_process::tests::child_cannot_execute_during_the_pre_assignment_gap -- --exact` 连续 20 次通过；`cargo test --locked --lib owned_process::tests -- --test-threads=16` 5/5 通过。
  - 在 S2 上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.9`、`FOLIO_PUBLISH=false/true`）下均输出 `Release identity checked: 0.3.9`；`node --test tests/release.test.mjs` 9 pass / 1 skipped；`git diff --check` 通过；`folio-desktop/package.json`、`folio-desktop/src-tauri/tauri.conf.json`、`launcher/known-good.json` 解析通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1、2 次均成功）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：`cargo test` 编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：影子 `folio-test-harness` debug 构建（`F:\FolioShadow\builds\folio-0.3.7-a5430b5-20270101-013728`）已在 rc.2 下真启官方 Host，详见 [rc.2 影子适配证据](docs/evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)。
- 验收：公开读回与独立验签已通过；本机生产升级与技术验证已通过，用户正常入口验收待完成。
- 冒烟：V1/V2 CI 的签名构建、装配校验与公开读回均通过；本机影子 Host 冒烟已完成但不替代正式发布验收。

### 全量验证预算

已用次数：**2 / 2**（V1、V2 均通过；0.3.9 预算已用尽）。0.3.8 的归档预算为 1 / 2（V1 失败，未再用 V2），不结转、不复用。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-01 02:44 +08:00（workflow createdAt 2026-12-31T18:44:03Z） | tag `folio-desktop-v0.3.9` → `69cd24a378e632ba8d0153146b7747436d155294`（main 记录提交 U2） | `git push origin main refs/tags/folio-desktop-v0.3.9` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53019279216](https://github.com/Ck-epsilon/aura-folio/actions/runs/53019279216) | **通过**：`desktop` job 9m34s，版本门、JS 桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验全部成功；`publish` job 因未设置 publish 而 skipped。 | 无；artifact `folio-desktop-53019279216`（37,420,286 bytes）已上传，公开 feed 未变。 |
| V2 | 2027-01-01 02:54 +08:00（workflow createdAt 2026-12-31T18:54:09Z） | tag `folio-desktop-v0.3.9` → `69cd24a378e632ba8d0153146b7747436d155294`（U2） | `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.9 -f publish=true` → `desktop`（V2）+ `publish`，run [53020676769](https://github.com/Ck-epsilon/aura-folio/actions/runs/53020676769) | **通过**：`desktop` job 6m12s 全部步骤成功，`publish` job 45s 成功；`headSha` 为 `69cd24a378e632ba8d0153146b7747436d155294`。 | 无；公开 feed 已发布并读回通过。V 预算已用 2 / 2，后续不得再发起本版本 V。 |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-01 02:44 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 `69cd24a378e632ba8d0153146b7747436d155294`（U2） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53019279216，desktop job 9m34s） | Actions artifact `folio-desktop-53019279216`（37,420,286 bytes）；仅上传 artifact，未发布 | 版本门、测试、签名/验签与装配校验全部通过；`publish` job skipped，公开 feed 仍为 0.3.6 | — |
| 2 | 2027-01-01 02:54 +08:00 | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | tag 指向 `69cd24a378e632ba8d0153146b7747436d155294`（U2） | 同上 | **成功**（run 53020676769，desktop job 6m12s，publish job 45s） | 公开 `folio-desktop-feed` 新增 `Folio_0.3.9_x64-setup.exe`（37,425,162 bytes，SHA-256 `acfc6cf23c220f737c1b78b14db8284ba570185e3fac96bb39b797661835dd11`）、`Folio_0.3.9_x64-setup.exe.sig`（432 bytes，SHA-256 `4a2c4250486718233d7e098a061b27c70a7895a2d4b33d512de39eb3939f3ef2`）；更新 `latest.json`（6,054 bytes，SHA-256 `1bbf1700b86f680ea7bd9d70e2f61752b2364b676f83eabf177796d51e0e9b01`）、`release-receipt.json`（476 bytes，SHA-256 `989de1397bb2e1f27e788415fc8eb691dba1561b7b5c8a0f213db5c56a635071`）、`SHA256SUMS.txt`（353 bytes，SHA-256 `097a4e7408d9821a3ce6721846073523959fb36f3da7a770d82a5757d45fca22`）；旧版资产（含 0.3.6）仍保留 | 版本门、测试、签名/验签与装配校验全部通过；公开读回与独立验签通过（见下） | — |

### 回滚点

- 上一版产物：公开版本 0.3.6，`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，SHA-256 `d0525456bae511af1b36ed573d313363894b9defe7cc18976464908484157208`）及旧清单仍在 `folio-desktop-feed`；旧收据 sourceCommit `59ab727832182856487c34f7d9ba5bb6e50de9b0`。
- 上一版源码：当前仓库历史不包含 0.3.6 源码提交；不伪造旧 tag。回滚以保留的 0.3.6 公开签名产物与收据为准。0.3.3、0.3.5、0.3.6 的发布说明在仓库历史中保留。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.9 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：**已执行并通过**。`folio-desktop-feed`（预发布 Release）包含 `Folio_0.3.9_x64-setup.exe`、其 `.sig`、`latest.json`、`release-receipt.json`、`SHA256SUMS.txt`，旧 0.3.6 安装器与签名仍在且摘要未变。公开 `latest.json` 的 `version` 为 `0.3.9`、`pub_date` 为 `2026-12-31T18:43:57.000Z`，URL 指向 `folio-desktop-feed/Folio_0.3.9_x64-setup.exe`；`release-receipt.json` 的 `sourceCommit` 为 `69cd24a378e632ba8d0153146b7747436d155294`（与 tag `folio-desktop-v0.3.9` 一致）、`updaterKeyId` 为 `49EF2EC97F20D12A`，与内嵌公钥 ID 及签名中的密钥 ID 一致。公开资产已下载到隔离目录 `F:\FolioRelease\public-0.3.9-20270101-0302`；`node folio-desktop/scripts/verify-release.mjs --directory <该目录> --version 0.3.9` 退出 0，返回 `updaterKeyId: 49EF2EC97F20D12A`；独立复核安装器 SHA-256、字节数、`latest.json` 签名与 `.sig` 一致、`SHA256SUMS.txt` 四行摘要均匹配下载文件。
- 本机生产升级与技术验证（2027-01-01）：按用户明确授权，`F:\AuraFolioUpgradeBackup\rollout-20270101-0310\upgrade.ps1` 由交互式计划任务 `FolioUpgrade-0.3.9-20270101` 在脱离 Host 的会话执行。03:10 停止旧 Folio 0.3.7（PID 12160）/ DSH Host 0.4.0-rc.1（PID 26400，20713）→ 静止备份 → npm 全局升级 DSH 到 0.4.0-rc.2 并重建原生依赖 → 静默安装官方签名 0.3.9 → WMI 启动。最终状态 `success`（2027-01-01 03:44:30 +08:00），回滚未触发。
  - 备份：`F:\AuraFolioUpgradeBackup\folio-0.3.7_dsh-0.4.0-rc.1_live_to_folio-0.3.9_dsh-0.4.0-rc.2_20270101-0310`。5 条记录全部 `ok=true`、`sourceStable=true`：dsh-home 6,632 files / 4,989,474,672 bytes；folio-appdata 96,430 / 9,471,075,801；folio-installed 87 / 122,459,858；folio-webview 470 / 75,095,984；global-dsh-package 44,056 / 680,357,052；制造于旧进程停止后的静止态，`junctionCount=11`，sessions 614 files / 1,450,020,315 bytes，`critical-sha256.json` 与注册表 `.reg` 导出存在。
  - 升级后实测：`folio-desktop.exe` FileVersion **0.3.9**，SHA-256 `6BEFBED0681A563D289551307245B63819654EB6DFC160A1F2C866832EE46E7D`；`uninstall.exe` 已存在；注册表 DisplayVersion 0.3.9；安装目录 14 个 `@aurafolio/*` 包；全局 `dsh --version` 为 **0.4.0-rc.2**；Folio PID 3480、官方 Host PID 13552 监听 `127.0.0.1:17233`。启动日志包含 `starting Folio 0.3.9`、`official profile ready: 4 linked entries, false created`、`spawned launcher-owned official dsh web host`、`official Host reported ready on loopback port 17233`，新启动段无 `launch stopped`；`dsh --profile web --dump-config` 退出 0，组合含 @aurafolio/bundle 与其下 13 个当前插件，共 14 个安装包。
  - 数据核验：新启动后 sessions 614 files / 1,450,085,999 bytes（不少于备份）；profile 现有 16 个 junction，其中 14 个指向新安装包、`dsh-bughunter-hackerone-mcp` 仍保留，另有升级前遗留的 `@aurafolio/memory` 悬空 junction；`workspace.json`、`schedule.json`、profile 的 `package.json`/`cordis.patch.yml`、Folio `settings.json` 均存在且可解析。`@aurafolio/memory` 残留及 `cordis.patch.yml` 中禁用的 `aurafolio-loop` 条目为旧 profile 遗留：`--dump-config` 仅报 `patch: entry "aurafolio-loop" not found` 警告并退出 0，组合配置不含它们，不阻断启动；另行清理。
  - 非阻断现象：升级后首次启动的 `cloudflared` 重试 3 次均 exit 1，日志显示 `tunnel retries exhausted; LAN fallback remains available`；Caddy LAN 防火墙与 14574 端口仍在，局域网通路可用。公网隧道未建立，本地窗口、Host 与插件均正常；手机/公网链路仍属于未通过项。
- 用户更新入口及结果：升级后的 0.3.9 已在本机正常运行并经上述技术验证；仍需用户通过正常入口确认验收。发布状态保持“已发布，待用户更新验收”。

### 当前状态

**已发布，待用户更新验收**

说明：V1（run 53019279216，desktop 9m34s）与 V2（run 53020676769，desktop 6m12s + publish 45s）均通过，V 预算已用 **2 / 2**。公开 `folio-desktop-feed` 已更新到 **0.3.9**，`latest.json`、`release-receipt.json`、`SHA256SUMS.txt` 与新安装器/签名已读回并独立验签通过；旧 0.3.6 资产与旧 tag 未移动或删除。tag `folio-desktop-v0.3.9` 指向 `69cd24a378e632ba8d0153146b7747436d155294`，记录提交后 main 将随本次读回记录继续前进。本机生产机已由旧 Folio 0.3.7 + DSH 0.4.0-rc.1 成功升级为 Folio 0.3.9 + DSH 0.4.0-rc.2，静止备份已校验、成对回滚脚本就绪但未触发；本地窗口、Host 与 14 个 `@aurafolio` 插件经实测正常。用户正常入口验收前状态保持“已发布，待用户更新验收”，不写“已通过”。已知后续：旧 profile 的 `@aurafolio/memory` / `aurafolio-loop` 残留清理，以及 `cloudflared` 公网隧道重连（当前 LAN 回退可用）。
