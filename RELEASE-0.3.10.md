# 发布记录：Folio Desktop（0.3.10 归档）

> **归档：0.3.10 已发布，待用户更新验收。** 0.3.10 的公开产物、收据与读回记录见下；当前交付版本与发布记录见 [RELEASE.md](RELEASE.md)。0.3.9 的已发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。
>
> 以下为 0.3.10 原始记录，保持不改写。项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。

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

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.10` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。两次均已通过，V 预算已用尽。
- 定向测试（不计 V；实际执行时记录）：
  - 在集成结果 R（`9ff0146`）上：`packages/alignment` 下 `node --test test/*.test.mjs`（32 通过 / 0 失败）；`packages/prefill` 下 `node --test test/*.test.mjs`（30 通过 / 0 失败）；`folio-desktop` 下 `pnpm test`（58 项中 57 通过 / 0 失败 / 1 项既有条件跳过）；`folio-desktop/src-tauri` 下 `cargo test --locked --lib`（243 通过 / 0 失败 / 1 项按设计忽略）；`folio-desktop` 下 `pnpm build`（Vite 构建成功）；`git diff --check` 通过；无冲突标记与未合并条目。
  - 在 S（`ec0ca17`）上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.10`）且 `FOLIO_PUBLISH=false` / `true` 时均输出 `Release identity checked: 0.3.10`；`node --test tests/release.test.mjs` 9 通过 / 1 项既有条件跳过；`folio-desktop/package.json`、`folio-desktop/src-tauri/tauri.conf.json`、`launcher/known-good.json` 解析通过；`git diff --check` 通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1、2 次均已成功；第 2 次同时发布公开更新源）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：R 上 `cargo test --locked --lib` 的编译期检查已覆盖当前 Rust 源码；未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：R 上 `folio-desktop` 的 Vite 构建已成功；本轮未做本地 Tauri 安装包构建（正式签名构建由 CI 执行）。
- 验收：公开读回与独立验签通过；用户更新验收待用户执行；本机生产升级未授权、未执行。
- 冒烟：V1/V2 CI 的签名构建、装配校验和公开读回均通过。
- 发布前置核对：`gh secret list` 仅见 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`；`gh workflow list` 显示 `Folio Desktop signed release` 为 active；公开 `latest.json` 读回版本为 `0.3.9`。

### 全量验证预算

已用次数：**2 / 2 已用尽**（V1、V2 均通过；本版本不得再发起全量验证）。0.3.9 的预算为 2 / 2 已用尽，记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，不结转、不复用。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-01 16:28 +08:00（workflow createdAt 2027-01-01T08:28:11Z） | tag `folio-desktop-v0.3.10` → `1277274bdd39e5a65a315817a7d477ffa03c7fae`（main 记录提交 U1） | `git push origin main refs/tags/folio-desktop-v0.3.10` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53113136911](https://github.com/Ck-epsilon/aura-folio/actions/runs/53113136911) | **通过**：`desktop` job 12m33s，版本门、JS 桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验全部成功；`publish` job 因未设置 publish 而 skipped。 | 无；artifact `folio-desktop-53113136911`（37,251,363 bytes）已上传，公开 feed 未变。 |
| V2 | 2027-01-01 16:41 +08:00（workflow createdAt 2027-01-01T08:41:29Z） | tag `folio-desktop-v0.3.10` → `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.10 -f publish=true` → `desktop`（V2）+ `publish`，run [53114539557](https://github.com/Ck-epsilon/aura-folio/actions/runs/53114539557) | **通过**：`desktop` job 6m4s 全部成功（版本门、JS 桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验）；`publish` job 39s 成功；整体 success，completedAt 2027-01-01T08:48:20Z。 | 无；artifact `folio-desktop-53114539557`（37,248,885 bytes）已上传；公开 feed 更新到 0.3.10。V 预算用尽（2 / 2）。 |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-01 16:28 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53113136911，desktop job 12m33s） | Actions artifact `folio-desktop-53113136911`（37,251,363 bytes）；仅上传 artifact，未发布 | 版本门、测试、签名/验签与装配校验全部通过；`publish` job skipped，公开 feed 仍为 0.3.9 | — |
| 2 | 2027-01-01 16:41 +08:00 | 精确 tag 上手动 `workflow_dispatch`、`publish=true`（run 53114539557） | tag 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`（U1） | 同上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（`desktop` job 6m4s；`publish` job 39s） | Actions artifact `folio-desktop-53114539557`（37,248,885 bytes）；公开 `Folio_0.3.10_x64-setup.exe`（37,252,021 bytes，SHA-256 `6d0e6a26c0b934a3528e4a5c55486710a9e3077b4c23687c3cbda5a110b3adc9`）、`.sig`（436 bytes，SHA-256 `4db4676085497adbebac97245597a75315172143ae1e3f23235f092315d9c38a`）、`latest.json`（7,841 bytes，SHA-256 `16225ac6d4ea223abdac97421b98915155268dda37ade0787700233466336003`）、`release-receipt.json`（479 bytes，SHA-256 `adfb9cad97af095d217a9bbfbf1274a1db57d8777b8cb250176a210d409cfd3f`）、`SHA256SUMS.txt`（355 bytes，SHA-256 `a34792842dd3603c5145915dbb06ed134fd11604de36b7df9d799b2d59f9f076`） | 版本门、测试、签名/验签与装配校验全部通过；发布后公开读回与独立验签通过（见下） | — |

### 回滚点

- 上一版产物：公开版本 0.3.9，tag `folio-desktop-v0.3.9` 指向 `69cd24a378e632ba8d0153146b7747436d155294`；`release-receipt.json` 记录 `sourceCommit` `69cd24a378e632ba8d0153146b7747436d155294`；安装器 `Folio_0.3.9_x64-setup.exe`（37,425,162 bytes，SHA-256 `acfc6cf23c220f737c1b78b14db8284ba570185e3fac96bb39b797661835dd11`）与对应 `.sig` 及旧清单仍在 `folio-desktop-feed` Release。
- 上一版源码：tag `folio-desktop-v0.3.9` 指向 `69cd24a378e632ba8d0153146b7747436d155294`；0.3.9 的发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.10 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：**已通过（2027-01-01 16:50–16:55 +08:00）**。公开 Release `folio-desktop-feed`（`gh api` 读回 assets 的 size/digest/updated_at）显示 `Folio_0.3.10_x64-setup.exe`（37,252,021 bytes，SHA-256 `6d0e6a26…b3adc9`，updated 08:48:09Z）与 `.sig`（436 bytes，SHA-256 `4db46760…d9c38a`）已发布，`latest.json`（7,841 bytes，SHA-256 `16225ac6…336003`）、`release-receipt.json`（479 bytes，SHA-256 `adfb9cad…9cfd3f`）、`SHA256SUMS.txt`（355 bytes，SHA-256 `a3479284…9f076`）已更新。把上述 5 个公开资产下载到 E 盘隔离目录 `E:\aura\FolioRelease\public-0.3.10-20270101-1650` 后独立计算 SHA-256 与字节数，与 GitHub API digest 及 `SHA256SUMS.txt` 四行全部一致。`latest.json` 的 `version` 为 `0.3.10`、`pub_date` 为 `2027-01-01T08:27:53Z`、`platforms.windows-x86_64.url` 指向 `.../folio-desktop-feed/Folio_0.3.10_x64-setup.exe`，其 `signature` 与下载的 `.sig` 文件内容字节一致。`release-receipt.json` 的 `version` 为 `0.3.10`、`installer`/`bytes`/`sha256` 与安装器一致、`signatureSha256` 与 `.sig` 一致、`updaterKeyId` 为 `49EF2EC97F20D12A`、`signedVersion` 为 `0.3.10`、`signedTimestamp` 为 `1798793249`、`sourceCommit` 为 `1277274bdd39e5a65a315817a7d477ffa03c7fae`（正式 tag 提交 U1）。从 `E:\aura\aura-folio` 运行 `node folio-desktop/scripts/verify-release.mjs --directory <下载目录> --version 0.3.10` 退出 0，输出 `version 0.3.10`、`sha256 6d0e6a26…`、`bytes 37252021`、`updaterKeyId 49EF2EC97F20D12A`。旧资产保留且未改动：`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，`d0525456…`）及其 `.sig`（`978d3d2a…`）、`Folio_0.3.9_x64-setup.exe`（37,425,162 bytes，`acfc6cf2…`）及其 `.sig`（`4a2c4250…`）仍在同一 Release；`git ls-remote` 复核 tag `folio-desktop-v0.3.10` 指向 `1277274…`，`folio-desktop-v0.3.9` 指向 `69cd24a…`，`folio-desktop-v0.3.8` 指向 `0511c4b…`，旧 tag 未移动。
- 用户更新入口及结果：普通已安装用户从托盘“检查更新…”接收并确认更新，或从公开 Release 页 https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed 手动下载 `Folio_0.3.10_x64-setup.exe`。**用户更新验收尚未执行**；本机生产升级不在本次授权内、未执行（本机当前仍为 Folio 0.3.9）。

### 当前状态

**已发布，待用户更新验收**

说明：本地 `main` 包含 main-integrator 验证过的提交 R（`9ff0146`）、元数据提交 S（`ec0ca17`）和登记提交 U1（`1277274`，正式 tag `folio-desktop-v0.3.10` 指向该提交，已推送且未移动）。V1（run 53113136911，desktop 12m33s）与 V2（run 53114539557，desktop 6m4s + publish 39s）均通过；V 预算 **2 / 2 已用尽**，正式构建第 1、2 次均成功。公开 `folio-desktop-feed` 的安装器、`.sig`、`latest.json`、`release-receipt.json`、`SHA256SUMS.txt` 均已更新为 0.3.10，并完成下载、独立哈希核对与 `verify-release.mjs` 验签；旧 0.3.6/0.3.9 资产与旧 tag 保留。本记录回写后随 `main` 推送；tag 保持在 `1277274`。**用户尚未通过正常入口更新验收，因此状态为“已发布，待用户更新验收”，不是“已通过”。** 本机生产机未改动，仍为 0.3.9。
