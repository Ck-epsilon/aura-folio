# 发布记录：Folio Desktop

> 项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。本文件只记录当前交付版本；0.3.9 的已发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。

## 0.3.10

### 交付版本

- 版本号：**0.3.10**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 0.3.9 之后合入的 5 个候选：大肥鱼窗口残影修复、角色卡 3.1、20 字回复上限与免按键半双工应用内通话；预填改为输入卡片上方纯提示行与 Tab 直接发送；启动过渡（三次检查期间主窗口可见、覆盖层与主窗口同边界、卡冈图雅透明抠图、呼吸周期 5600ms/振幅 0.04）与对齐只读当前会话上下文；Cardea 首次运行默认价目配置；手机远程/自动切网真机复核证据文档（仅文档，不改变产品行为）。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机升级不在本次授权内，需用户另行明确授权。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`9ff014644040b541284ef34b7aea4beef3fa4eb1`（`main` 集成会合入 5 个候选后的 `--ff-only` 结果；集成结果验证见上轮回执：alignment 32 通过、prefill 30 通过、桌面测试 57 通过 / 1 条件跳过、Rust 243 通过 / 1 忽略、Vite 构建成功、无冲突）。本次发布前公开 `latest.json` 的 `version` 为 `0.3.9`；当前 main 六个版本声明均为 `0.3.9`；按发布档案的下一版本规则（取较大者仅把 PATCH 加一）得到 `0.3.10`，目标 tag 与公开资产均不存在。
- 发布候选提交 S：`ec0ca175e5e04428d53cdc2aa46459c4efd06cf5`（`Prepare Folio Desktop 0.3.10 release metadata`）。
- S 相对 R 只改动：`README.md`、`RELEASE-0.3.9.md`（由 `RELEASE.md` 重命名并加归档说明）、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.10.md`（新增）、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `2C08BF1374F8DDB7839E662384876062F075AA76175804850AA06D71A621D810`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。
- 记录提交 U1：本文件本次提交，含 R/S 登记、交付范围与命令、回滚点与 V1/首次正式构建预登记；正式 tag `folio-desktop-v0.3.10` 将指向 U1。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.10` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 会再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在集成结果 R（`9ff0146`）上：`packages/alignment` 下 `node --test test/*.test.mjs`（32 通过 / 0 失败）；`packages/prefill` 下 `node --test test/*.test.mjs`（30 通过 / 0 失败）；`folio-desktop` 下 `pnpm test`（58 项中 57 通过 / 0 失败 / 1 项既有条件跳过）；`folio-desktop/src-tauri` 下 `cargo test --locked --lib`（243 通过 / 0 失败 / 1 项按设计忽略）；`folio-desktop` 下 `pnpm build`（Vite 构建成功）；`git diff --check` 通过；无冲突标记与未合并条目。
  - 在 S（`ec0ca17`）上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.10`）且 `FOLIO_PUBLISH=false` / `true` 时均输出 `Release identity checked: 0.3.10`；`node --test tests/release.test.mjs` 9 通过 / 1 项既有条件跳过；`folio-desktop/package.json`、`folio-desktop/src-tauri/tauri.conf.json`、`launcher/known-good.json` 解析通过；`git diff --check` 通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次已成功，第 2 次已预登记，即将触发）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：R 上 `cargo test --locked --lib` 的编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：R 上 `folio-desktop` 的 Vite 构建已成功；本轮未做本地 Tauri 安装包构建（正式签名构建由 CI 执行）。
- 验收：待正式构建与公开读回；本机生产升级未授权、未执行。
- 冒烟：待 V1/V2 CI 的签名构建、装配校验和公开读回。
- 发布前置核对：`gh secret list` 仅见 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`；`gh workflow list` 显示 `Folio Desktop signed release` 为 active；公开 `latest.json` 读回版本为 `0.3.9`。

### 全量验证预算

已用次数：**1 / 2**（V1 通过；V2 已预登记，尚未触发，触发后即计 2 / 2）。0.3.9 的预算为 2 / 2 已用尽，记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，不结转、不复用。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-01 16:28 +08:00（workflow createdAt 2027-01-01T08:28:11Z） | tag `folio-desktop-v0.3.10` → `1277274bdd39e5a65a315817a7d477ffa03c7fae`（main 记录提交 U1） | `git push origin main refs/tags/folio-desktop-v0.3.10` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53113136911](https://github.com/Ck-epsilon/aura-folio/actions/runs/53113136911) | **通过**：`desktop` job 12m33s，版本门、JS 桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验全部成功；`publish` job 因未设置 publish 而 skipped。 | 无；artifact `folio-desktop-53113136911`（37,251,363 bytes）已上传，公开 feed 未变。 |
| V2 | 2027-01-01 16:41 +08:00（预登记；即将触发） | tag `folio-desktop-v0.3.10` → `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.10 -f publish=true` → `desktop`（V2）+ `publish` | **待运行** | V1 已通过，V 预算 1 / 2；V2 为本版本最后一次允许的全量验证 |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-01 16:28 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53113136911，desktop job 12m33s） | Actions artifact `folio-desktop-53113136911`（37,251,363 bytes）；仅上传 artifact，未发布 | 版本门、测试、签名/验签与装配校验全部通过；`publish` job skipped，公开 feed 仍为 0.3.9 | — |
| 2 | 2027-01-01 16:41 +08:00（预登记；即将触发） | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | tag 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | 同上 | **待运行** | — | — | 等待 V2；成功后执行 `publish` job |

### 回滚点

- 上一版产物：公开版本 0.3.9，tag `folio-desktop-v0.3.9` 指向 `69cd24a378e632ba8d0153146b7747436d155294`；`release-receipt.json` 记录 `sourceCommit` `69cd24a378e632ba8d0153146b7747436d155294`；安装器 `Folio_0.3.9_x64-setup.exe`（37,425,162 bytes，SHA-256 `acfc6cf23c220f737c1b78b14db8284ba570185e3fac96bb39b797661835dd11`）与对应 `.sig` 及旧清单仍在 `folio-desktop-feed` Release。
- 上一版源码：tag `folio-desktop-v0.3.9` 指向 `69cd24a378e632ba8d0153146b7747436d155294`；0.3.9 的发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.10 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：未执行（V1 已通过；等待 V2 发布后读回）。
- 用户更新入口及结果：待发布；本机生产升级未执行（本机当前仍为 0.3.9）。

### 当前状态

**进行中**

说明：V1（run 53113136911）已通过并上传签名构建 artifact，未发布；V 预算 1 / 2。`main` 与 tag `folio-desktop-v0.3.10` 已推送，tag 指向 `1277274`（U1）。现已预登记 V2 与第 2 次正式构建，接下来在精确 tag 上手动触发一次 `publish=true`（V2 + publish）；完成后回读公开 feed 并更新本记录。本机生产机未改动，仍为 0.3.9。
