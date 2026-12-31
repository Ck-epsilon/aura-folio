# 发布记录：Folio Desktop

> 项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。本文件只记录当前交付版本。

## 0.3.8

### 交付版本

- 版本号：**0.3.8**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 DSH 0.4.0-rc.2 精确配对适配、输入层（预填/对齐/工作区笔记）、Favilla 轻量记忆、大肥鱼交互更新、启动过渡动画与语义状态色。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机修复态由用户另行明确授权走生产升级流程。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`6d7050a2688f695ec3351af2fa0bd88d809c1f54`（合并 `folio-shadow` 的 rc.2 适配；双方树与候选 `a5430b5`/文档后的 `f0b614f` 无冲突，集成树经 `git diff --exit-code f0b614f R` 验证一致）。
- 发布候选提交 S：`c91ced78d037d78f7f576d75dec5ebe797ba5bf6`（`Prepare Folio Desktop 0.3.8 release metadata`）。
- S 相对 R 只改动：`README.md`、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.8.md`、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `C19831F7A84FC4052E945968C29BC8F6026D1D0E37E58EA61A6D6C98A71FEB2F`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。

### 命令

- 全量验证（V，计次数）：尚未触发。按发布档案，推送 `folio-desktop-v0.3.8` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 会再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在影子候选代码（`a5430b5`/`f0b614f`，与集成的 R 树一致）上：`node scripts/test-dsh-compat.cjs`（8 passed）、`DSH_INSTALL_DIR=<影子 rc.2> node scripts/test-handoff-presets.cjs`（三份 preset 与 bundle PASS）、`DSH_INSTALL_ROOT=<影子 rc.2> node scripts/test-favilla.cjs`（13/13）；19 个既有插件回归脚本全部 exit 0；`folio-desktop` 下 `pnpm test` 53 passed / 1 skipped；`folio-desktop/src-tauri` 下 `cargo test --locked --lib -- --test-threads=1` 234 passed / 1 ignored。
  - 在 S 上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.8`、`FOLIO_PUBLISH=false/true`）下均输出 `Release identity checked: 0.3.8`；`node --test tests/release.test.mjs` 9 pass / 1 skipped；`git diff --check` 通过；JSON 文件解析通过。
- 正式构建（不计次数，每次须登记）：尚未触发；见正式构建记录与阻塞说明。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：`cargo test` 编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：影子 `folio-test-harness` debug 构建（`F:\FolioShadow\builds\folio-0.3.7-a5430b5-20270101-013728`）已在 rc.2 下真启官方 Host，详见 [rc.2 影子适配证据](docs/evidence/2027-01-01-folio-dsh-0.4.0-rc.2-shadow-adaptation.md)。
- 验收：待正式构建与公开读回；生产机升级前另做静止备份。
- 冒烟：待 V1/V2 CI 的签名构建、装配校验和公开读回；本机影子 Host 冒烟已完成但不替代正式发布验收。

### 全量验证预算

已用次数：**0 / 2**（V1/V2 均尚未触发；等待签名 secret）。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 未发起 | 计划为正式 tag `folio-desktop-v0.3.8` 指向的 main 记录提交 | `git push origin main refs/tags/folio-desktop-v0.3.8` → `.github/workflows/folio-desktop-feed.yml` / `desktop` | **未发起** | 新仓库没有签名 secret，触发将必然在签名步骤失败；不消耗 V |
| V2 | 未使用 | — | tag 上手动 `workflow_dispatch`、`publish=true` 的 `desktop` job | — | 仅 V1 成功后按预算登记 |
| V3（仅在停止报告后经用户明确同意时填） | 未使用 | — | — | — | — |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 未发起 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | 计划为正式 tag 提交 | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **未发起** | — | — | 等待新仓库的 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY` secret |
| 2 | 未发起 | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | 同上 tag 提交 | 同上 | **未发起** | — | — | 仅在 V1 成功后登记 |

### 回滚点

- 上一版产物：公开版本 0.3.6，`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，SHA-256 `d0525456bae511af1b36ed573d313363894b9defe7cc18976464908484157208`）及旧清单仍在 `folio-desktop-feed`；旧收据 sourceCommit `59ab727832182856487c34f7d9ba5bb6e50de9b0`。
- 上一版源码：当前仓库历史不包含 0.3.6 源码提交；不伪造旧 tag。回滚以保留的 0.3.6 公开签名产物与收据为准。0.3.8 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：未执行（尚未触发构建/发布）。
- 用户更新入口及结果：待发布；本机生产升级尚未执行。

### 当前状态

**停止，等待用户决定**

说明：本地 `main` 已包含集成提交 R、元数据提交 S 和本记录提交，但尚未 push、未创建 0.3.8 tag、未触发任何 Actions run，V 预算为 **0 / 2**。阻塞原因是 GitHub 仓库 `Ck-epsilon/aura-folio` 的 Actions secrets 为 **0**，缺少正式签名所需的 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`（旧父仓库 `Ck-epsilon/aura` 仍有此 secret，但 GitHub API 不能读取或复制其值，本机也没有该私钥）。需要用户在 `Ck-epsilon/aura-folio` 仓库的 Actions secrets 中直接写入该生产密钥（不要把私钥发到对话），再继续触发 V1。不能改用未签名构建或把 secret 值写入仓库/日志。
