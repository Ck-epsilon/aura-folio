# 发布记录：Folio Desktop（0.3.8 归档）

> **归档：0.3.8 未发布，保留失败历史。** 0.3.8 的 V1（run [53014591275](https://github.com/Ck-epsilon/aura-folio/actions/runs/53014591275)）在 Rust 测试 `owned_process::tests::child_cannot_execute_during_the_pre_assignment_gap` 因测试同步竞态失败，未进入签名构建，未发布任何 0.3.8 资产。按不可变规则，tag `folio-desktop-v0.3.8` 保留在 `0511c4be1f8828d51b4cba2f785ea8a80c8e2042`，它不是回滚点或发布基线。当前交付版本与发布记录见 [RELEASE.md](RELEASE.md)；上一公开版本仍为 0.3.6。
>
> 以下为 0.3.8 原始记录，保持不改写。项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。

## 0.3.8

### 交付版本

- 版本号：**0.3.8**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 DSH 0.4.0-rc.2 精确配对适配、输入层（预填/对齐/工作区笔记）、Favilla 轻量记忆、大肥鱼交互更新、启动过渡动画与语义状态色。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机修复态由用户另行明确授权走生产升级流程。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`6d7050a2688f695ec3351af2fa0bd88d809c1f54`（合并 `folio-shadow` 的 rc.2 适配；融合双方后与候选 `f0b614f` 树一致：`git diff --exit-code f0b614f 6d7050a` 退出 0；无冲突，未使用 ours/theirs）。
- 发布候选提交 S：`c91ced78d037d78f7f576d75dec5ebe797ba5bf6`（`Prepare Folio Desktop 0.3.8 release metadata`）。
- S 相对 R 只改动：`README.md`、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.8.md`、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `C19831F7A84FC4052E945968C29BC8F6026D1D0E37E58EA61A6D6C98A71FEB2F`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.8` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 会再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在影子候选代码（`a5430b5`/`f0b614f`，与集成的 R 树一致）上：`node scripts/test-dsh-compat.cjs`（8 passed）、`DSH_INSTALL_DIR=<影子 rc.2> node scripts/test-handoff-presets.cjs`（三份 preset 与 bundle PASS）、`DSH_INSTALL_ROOT=<影子 rc.2> node scripts/test-favilla.cjs`（13/13）；19 个既有插件回归脚本全部 exit 0；`folio-desktop` 下 `pnpm test` 53 passed / 1 skipped；`folio-desktop/src-tauri` 下 `cargo test --locked --lib -- --test-threads=1` 234 passed / 1 ignored。
  - 在 S 上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.8`、`FOLIO_PUBLISH=false/true`）下均输出 `Release identity checked: 0.3.8`；`node --test tests/release.test.mjs` 9 pass / 1 skipped；`git diff --check` 通过；JSON 文件解析通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次失败：在测试阶段失败，尚未进入签名构建步骤）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：`cargo test` 编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：影子 `folio-test-harness` debug 构建（`F:\FolioShadow\builds\folio-0.3.7-a5430b5-20270101-013728`）已在 rc.2 下真启官方 Host，详见 [rc.2 影子适配证据](docs/evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)。
- 验收：待正式构建与公开读回；生产机升级前另做静止备份。
- 冒烟：待 V1/V2 CI 的签名构建、装配校验和公开读回；本机影子 Host 冒烟已完成但不替代正式发布验收。

### 全量验证预算

已用次数：**1 / 2**（V1 已触发并失败；V2 未使用）。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-01 02:11 +08:00（workflow createdAt 2026-12-31T18:11:03Z） | tag `folio-desktop-v0.3.8` → `0511c4be1f8828d51b4cba2f785ea8a80c8e2042`（main 记录提交 U） | `git push origin main refs/tags/folio-desktop-v0.3.8` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53014591275](https://github.com/Ck-epsilon/aura-folio/actions/runs/53014591275) | **失败**：版本门、JS 桌面测试与插件回归通过；`cargo test --lib --locked` 在 `owned_process::tests::child_cannot_execute_during_the_pre_assignment_gap` 失败（233 passed / 1 failed / 1 ignored）。断言读取 marker 文件内容为 `""`，期望 `"started"`；测试只等待文件存在，未等待 `cmd` 写出内容，属测试同步竞态。签名构建与装配步骤未执行。 | 阻断缺陷（测试失败）；V2 尚未使用。tag `folio-desktop-v0.3.8` 已按不可变规则保留，不能移动；需要用户决定以新版本（建议 0.3.9）修复测试后重新验证，或明确授权其它处理 |
| V2 | 未使用 | — | tag 上手动 `workflow_dispatch`、`publish=true` 的 `desktop` job | — | 仅 V1 成功后按预算登记 |
| V3（仅在停止报告后经用户明确同意时填） | 未使用 | — | — | — | — |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-01 02:11 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 `0511c4be1f8828d51b4cba2f785ea8a80c8e2042`（U） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **失败**（run 53014591275，desktop job 3m56s 在 Rust 测试步骤失败，exit 1） | 未进入签名构建；无安装器/签名/收据产物 | 测试阶段失败，未冒烟 | `owned_process` 测试同步竞态；tag 不可移动 |
| 2 | 未发起 | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | 同上 tag 提交 | 同上 | **未发起** | — | — | 仅在 V1 成功后登记 |

### 回滚点

- 上一版产物：公开版本 0.3.6，`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，SHA-256 `d0525456bae511af1b36ed573d313363894b9defe7cc18976464908484157208`）及旧清单仍在 `folio-desktop-feed`；旧收据 sourceCommit `59ab727832182856487c34f7d9ba5bb6e50de9b0`。
- 上一版源码：当前仓库历史不包含 0.3.6 源码提交；不伪造旧 tag。回滚以保留的 0.3.6 公开签名产物与收据为准。0.3.8 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：未执行（即将触发 V1）。
- 用户更新入口及结果：待发布；本机生产升级尚未执行。

### 当前状态

**停止，等待用户决定**

说明：本地 `main` 与远端 main 已包含集成提交 R、0.3.8 元数据提交 S 和记录提交 U；0.3.8 的签名 secret 已配置成功，V1 也已实际进入 CI 并跑完大部分测试。V1 失败于 `owned_process` 的测试同步竞态，产品功能代码尚未被证明有缺陷，但按发布门禁“命令不过即阻断缺陷”，V1 计一次已失败，预算为 **1 / 2**。tag `folio-desktop-v0.3.8` 已推送到 `0511c4b`，不可变规则要求不移动它；因此不要在同一个 tag 上做 V2 `publish=true`，因为那样既不能包含修复，也等于在已知失败测试未修复的源码上发布。需要用户确定：以新版本（例如 0.3.9）修复测试后重新走两次 V，或明确授权对未发布的 0.3.8 tag 采取其他处置。尚未发布，任何 0.3.8 资产都未上传；生产机未改动。
