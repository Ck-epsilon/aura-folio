# 发布记录：Folio Desktop

> 项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。本文件只记录当前交付版本；0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。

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
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次已成功，第 2 次已预登记，即将触发）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：`cargo test` 编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：影子 `folio-test-harness` debug 构建（`F:\FolioShadow\builds\folio-0.3.7-a5430b5-20270101-013728`）已在 rc.2 下真启官方 Host，详见 [rc.2 影子适配证据](docs/evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)。
- 验收：待正式构建与公开读回；生产机升级前另做静止备份。
- 冒烟：待 V1/V2 CI 的签名构建、装配校验和公开读回；本机影子 Host 冒烟已完成但不替代正式发布验收。

### 全量验证预算

已用次数：**1 / 2**（V1 通过；V2 已预登记，尚未触发，触发后即计 2 / 2）。0.3.8 的归档预算为 1 / 2（V1 失败，未再用 V2），不结转、不复用。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-01 02:44 +08:00（workflow createdAt 2026-12-31T18:44:03Z） | tag `folio-desktop-v0.3.9` → `69cd24a378e632ba8d0153146b7747436d155294`（main 记录提交 U2） | `git push origin main refs/tags/folio-desktop-v0.3.9` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53019279216](https://github.com/Ck-epsilon/aura-folio/actions/runs/53019279216) | **通过**：`desktop` job 9m34s，版本门、JS 桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验全部成功；`publish` job 因未设置 publish 而 skipped。 | 无；artifact `folio-desktop-53019279216`（37,420,286 bytes）已上传，公开 feed 未变。 |
| V2 | 2027-01-01 02:54 +08:00（预登记；即将触发） | tag `folio-desktop-v0.3.9` → `69cd24a378e632ba8d0153146b7747436d155294`（U2） | `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.9 -f publish=true` → `desktop`（V2）+ `publish` | **待运行** | V1 已通过，V 预算 1 / 2；V2 为本版本最后一次允许的全量验证 |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-01 02:44 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 `69cd24a378e632ba8d0153146b7747436d155294`（U2） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53019279216，desktop job 9m34s） | Actions artifact `folio-desktop-53019279216`（37,420,286 bytes）；仅上传 artifact，未发布 | 版本门、测试、签名/验签与装配校验全部通过；`publish` job skipped，公开 feed 仍为 0.3.6 | — |
| 2 | 2027-01-01 02:54 +08:00（预登记；即将触发） | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | tag 指向 `69cd24a378e632ba8d0153146b7747436d155294`（U2） | 同上 | **待运行** | — | — | 等待 V2；成功后执行 `publish` job |

### 回滚点

- 上一版产物：公开版本 0.3.6，`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，SHA-256 `d0525456bae511af1b36ed573d313363894b9defe7cc18976464908484157208`）及旧清单仍在 `folio-desktop-feed`；旧收据 sourceCommit `59ab727832182856487c34f7d9ba5bb6e50de9b0`。
- 上一版源码：当前仓库历史不包含 0.3.6 源码提交；不伪造旧 tag。回滚以保留的 0.3.6 公开签名产物与收据为准。0.3.3、0.3.5、0.3.6 的发布说明在仓库历史中保留。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.9 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：未执行（V1 已通过；等待 V2 发布后读回）。
- 用户更新入口及结果：待发布；本机生产升级尚未执行。

### 当前状态

**进行中**

说明：V1（run 53019279216）已通过并上传签名构建 artifact，未发布；V 预算 1 / 2。`main` 与 tag `folio-desktop-v0.3.9` 已推送，远端 main 为 `69cd24a`。现已预登记 V2 与第 2 次正式构建，接下来在精确 tag 上手动触发一次 `publish=true`（V2 + publish）；完成后回读公开 feed、更新本记录并进入生产机静止备份升级。生产机未改动。
