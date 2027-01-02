# 发布记录：Folio Desktop（0.3.11 归档）

> **归档：0.3.11 已发布，待用户更新验收。** 0.3.11 的公开产物、收据与读回记录见下；当前交付版本与发布记录见 [RELEASE.md](RELEASE.md)。0.3.10 的已发布记录归档于 [RELEASE-0.3.10.md](RELEASE-0.3.10.md)，0.3.9 的已发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。
>
> 以下为 0.3.11 原始记录，保持不改写。项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。

## 0.3.11

### 交付版本

- 版本号：**0.3.11**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 0.3.10 之后合入的 6 个候选：高顶栏避让（候选 `77c604b`）、Cardea 账本写放大与无界增长修复（候选 `a9c6bdc`）、大肥鱼弹窗越界与窗口出界修复（候选 `24041f3`，含 `865305a`）、主题移除正文列固定 `39rem` 并交还宿主宽度轴（候选 `a4e47b6`）、启动过渡 WebGL2 卡冈图雅（候选 `7cafa37`）、官方主视图「新版本」入口与 DSH 升级失败恢复（候选 `df12989`）；以及根 README 重写为五部分并新增英文 `README.en.md`（仅文档）。候选 `session-ca6bf2ca-484f-4d80-98f2-a7ceb7235e90`（Silex）按用户要求排除，不在本版范围。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机生产升级不在本次授权内，需用户另行明确授权。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`80430c7507bee256d0b6788bfe145db06532faa5`（6 个候选逐个 `--no-ff` 合入并 `--ff-only` 更新 main 的结果；集成验证见上轮回执：Node 66 项中 64 通过 / 1 跳过 / 1 既有随机失败 `dafeiyu-ui`，Rust 定向测试 78 项通过，Vite 构建成功，主题 4 个脚本 PASS，Cardea 账本 42/42 及 3 个脚本 PASS）。本次发布前公开 `latest.json` 的 `version` 为 `0.3.10`；当前 main 六个版本声明均为 `0.3.10`；按发布档案的下一版本规则（取较大者仅把 PATCH 加一）得到 `0.3.11`，目标 tag 与公开资产均不存在。
- 发布候选提交 S：`28af432215dd70459b2deb3d63bd60ce39f1afb3`（`Prepare Folio Desktop 0.3.11 release metadata`）。
- S 相对 R 只改动：`README.md`（重写为五部分）、`README.en.md`（新增）、`RELEASE.md` → `RELEASE-0.3.10.md`（归档改名并加归档说明）、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.11.md`（新增）、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `281C84A777C02890C05366F193054C82D1AA990DB835A3CC91C5335963D45101`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。
- 记录提交 U1：`794760a6c91f3e47e60c131fb730cc53a26be51b`（本文件初始登记提交，含 R/S 登记、交付范围与命令、回滚点与 V1/首次正式构建预登记）；正式 tag `folio-desktop-v0.3.11` 指向该提交。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.11` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在集成结果 R（`80430c7`）上：见上一轮集成回执（Node 66 项 64 通过 / 1 跳过 / 1 既有随机失败 `dafeiyu-ui`；Rust 定向 78 通过；Vite 构建、主题 4 个脚本、Cardea 42/42 与 3 个脚本通过；`git diff --check` 通过）。
  - 在 S（`28af432`）上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.11`）且 `FOLIO_PUBLISH=false` / `true` 时均输出 `Release identity checked: 0.3.11`；`node --test tests/release.test.mjs` 9 通过 / 0 失败 / 1 项既有条件跳过；`folio-desktop/package.json`、`folio-desktop/src-tauri/tauri.conf.json`、`launcher/known-good.json` 解析通过；`git diff --check` 与 `git diff --cached --check` 通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次为 tag push 触发的 `desktop` job，只上传 artifact；第 2 次为精确 tag 上的 `publish=true` dispatch，失败；第 3 次为经用户明确同意后在精确 tag 上的 `publish=true` 重试，同时发布公开更新源）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：R 上已跑 Rust 定向测试（含编译期检查）；本轮未额外运行完整 lint。
- 开发用（不计 V）——调试构建 / 本地运行：R 上 `folio-desktop` 的 Vite 构建已成功；本轮未做本地 Tauri 安装包构建（正式签名构建由 CI 执行）。
- 验收：V1 通过；V2 在 `desktop` job 的 UI 测试步骤失败，未进入签名构建与发布；V3 通过并完成公开读回与独立验签；用户更新验收待用户执行；本机生产升级未授权、未执行。
- 冒烟：V1 CI 的签名构建与装配校验已通过；V2 未产出签名安装包；V3 的签名构建、装配校验与发布后公开读回均已通过。
- 发布前置核对：`gh secret list` 仅见 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`；`gh workflow list` 显示 `Folio Desktop signed release` 为 active；公开 `latest.json` 读回版本为 `0.3.10`；本地 `main` 为 R 后接 S；公开无 `folio-desktop-v0.3.11` tag。

### 全量验证预算

已用次数：**3 / 2**（V1 通过；V2 失败；V3 经用户明确同意后通过。按 release-gate 如实记 `3 / 2`，不重置）。0.3.10 的预算为 2 / 2 已用尽，不结转、不复用。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 2027-01-02 12:51:16 +08:00（workflow createdAt `2027-01-02T04:51:16Z`） | tag `folio-desktop-v0.3.11` → `794760a6c91f3e47e60c131fb730cc53a26be51b`（记录提交 U1；父提交 S `28af432215dd70459b2deb3d63bd60ce39f1afb3`） | `git push origin main refs/tags/folio-desktop-v0.3.11` → `.github/workflows/folio-desktop-feed.yml` / `desktop`，run [53250514385](https://github.com/Ck-epsilon/aura-folio/actions/runs/53250514385) | **通过**：`desktop` job 12m33s（`04:51:19Z`–`05:03:52Z`），版本/发布身份门、桌面测试、插件回归、Rust 库测试、隔离签名构建与验签、装配与独立校验全部成功；`publish` job 因未设置 publish 而 skipped。 | 无；artifact `folio-desktop-53250514385`（37,357,868 bytes）已上传，公开 feed 未变。 |
| V2 | 2027-01-02 13:05:44 +08:00（workflow createdAt `2027-01-02T05:05:44Z`） | 同上（tag 仍指向 U1 `794760a`） | 精确 tag 上 `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.11 -f publish=true` → `desktop`（V2）+ `publish`，run [53251939677](https://github.com/Ck-epsilon/aura-folio/actions/runs/53251939677) | **失败**：`desktop` job 1m50s（`05:05:47Z`–`05:07:37Z`）在「Launcher, window-control and release-assembly tests」步骤失败；测试 66 项中 64 通过 / 1 失败 / 1 跳过。失败为 `tests/dafeiyu-ui.test.mjs:220`「DafeiyuApp keeps in-flight operator and draft state across close confirmation」，断言 `tests/dafeiyu-ui.test.mjs:254` `headless browser opened a debug target`（约 10 秒轮询内未取得 headless 浏览器调试目标）。`publish` job skipped；无 artifact、无 0.3.11 公开资产，公开 feed 仍为 0.3.10。 | 阻断：V 预算已用尽，停止并等待用户决定；未自行重试。此前同一提交的 V1 已通过同一测试步骤；该用例在上一轮本地集成中也出现过既有波动（单跑通过、重复运行一次通过一次超时，并在干净基线复现），但本次 CI 失败的具体根因未进一步定位。 |
| V3 | 2027-01-02 13:19:33 +08:00（workflow createdAt `2027-01-02T05:19:33Z`；登记时间 13:18） | 同上（tag 仍指向 U1 `794760a`） | 精确 tag 上 `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.11 -f publish=true` → `desktop`（V3）+ `publish`，run [53253349594](https://github.com/Ck-epsilon/aura-folio/actions/runs/53253349594) | **通过**：`desktop` job 5m39s（`05:19:36Z`–`05:25:15Z`）全部步骤成功；`publish` job 47s（`05:25:18Z`–`05:26:05Z`）成功；整体 success，completedAt `2027-01-02T05:26:06Z`。经用户明确同意记为 `3 / 2`。 | 无；artifact `folio-desktop-53253349594`（37,354,335 bytes）已上传；公开 feed 更新到 0.3.11。 |

### 超过上限的授权（只在 V3 时填）

- 停止报告后用户同意的原话 / 选项：**“同意开始第三次全量验证，重试 0.3.11 发布；如果这次又在同一个 UI 测试用例上失败，就停止并让功能会话排查根因。”**（对应停止报告中的选项①“同意开始第三次全量验证”，并附加“同一 UI 测试再次失败即停止并让功能会话排查”的条件）
- 同意出处与记录时间：本会话（main 集成/发布会话）的用户消息，2027-01-02 13:17:59 +08:00（本文件登记时间 2027-01-02 13:18 +08:00）；该同意发生在 V2 停止报告之后。计数如实记 `3 / 2`，不重置。

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 2027-01-02 12:51:16 +08:00 | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job（V1） | tag 指向 `794760a6c91f3e47e60c131fb730cc53a26be51b`（记录提交 U1） | 锁文件哈希见上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53250514385，`desktop` job 12m33s） | Actions artifact `folio-desktop-53250514385`（37,357,868 bytes，created `2027-01-02T05:03:06Z`）；仅上传 artifact，未发布 | 版本/发布身份门、测试、签名/验签与装配校验全部通过；`publish` job skipped，公开 feed 仍为 0.3.10 | — |
| 2 | 2027-01-02 13:05:44 +08:00 | 精确 tag 上手动 `workflow_dispatch`、`publish=true`（V2） | 同上（tag 指向 U1 `794760a`） | 同上；CI Node 24、pnpm 11.22.0、Rust stable | **失败**（run 53251939677，`desktop` job 1m50s 在 UI 测试步骤失败；`publish` job skipped） | 无（未进入签名构建与装配，未上传 artifact；公开 feed 仍为 0.3.10） | 未执行（发布前即失败） | `tests/dafeiyu-ui.test.mjs:254` `headless browser opened a debug target`；V 预算已用尽，停止并等待用户决定 |
| 3 | 2027-01-02 13:19:33 +08:00 | 精确 tag 上手动 `workflow_dispatch`、`publish=true`（V3，用户明确同意） | 同上（tag 指向 U1 `794760a`） | 同上；CI Node 24、pnpm 11.22.0、Rust stable | **成功**（run 53253349594，`desktop` job 5m39s；`publish` job 47s） | Actions artifact `folio-desktop-53253349594`（37,354,335 bytes，created `2027-01-02T05:25:11Z`）；公开 `Folio_0.3.11_x64-setup.exe`（37,357,790 bytes，SHA-256 `0db4cfbce1d625c9872b40d100549e98475b89612a39b64e395ec182ee7290ca`）、`.sig`（436 bytes，SHA-256 `a1f7a65ccf3be88c33f632ba9dbd300e1bba9f879a4b3b8cc3845785b459a01b`）、`latest.json`（7,028 bytes，SHA-256 `f3de2ffc8b87614970803acde8e1f581c2393e6b2b35a2b534ee1c5319209238`）、`release-receipt.json`（479 bytes，SHA-256 `86afda429afad1a9b5318a9d6e4d30d54a49c103f9f180cbce939ac4e679e9ec`）、`SHA256SUMS.txt`（355 bytes，SHA-256 `eda3fd462ea4e3d0d991621a10cc90a318a325f887a49bcb15cfd8986077fbdf`） | 版本门、测试、签名/验签与装配校验全部通过；发布后公开读回与独立验签通过（见下） | — |

### 回滚点

- 上一版产物：公开版本 0.3.10，tag `folio-desktop-v0.3.10` 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`；`release-receipt.json` 记录 `sourceCommit` `1277274bdd39e5a65a315817a7d477ffa03c7fae`；安装器 `Folio_0.3.10_x64-setup.exe`（37,252,021 bytes，SHA-256 `6d0e6a26c0b934a3528e4a5c55486710a9e3077b4c23687c3cbda5a110b3adc9`）与对应 `.sig` 及旧清单仍在 `folio-desktop-feed` Release。
- 上一版源码：tag `folio-desktop-v0.3.10` 指向 `1277274bdd39e5a65a315817a7d477ffa03c7fae`；0.3.10 的发布记录归档于 [RELEASE-0.3.10.md](RELEASE-0.3.10.md)。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.11 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：**已通过（2027-01-02 13:27–13:34 +08:00）**。V3 run [53253349594](https://github.com/Ck-epsilon/aura-folio/actions/runs/53253349594) 整体 success（createdAt `2027-01-02T05:19:33Z`，updatedAt `2027-01-02T05:26:06Z`），`desktop` job 5m39s、`publish` job 47s 全部成功。公开 Release `folio-desktop-feed` 的 assets 显示 `Folio_0.3.11_x64-setup.exe`（37,357,790 bytes，SHA-256 `0db4cfbc…90ca`，updated `05:25:53Z`）与 `.sig`（436 bytes，SHA-256 `a1f7a65c…a01b`，updated `05:25:40Z`）已发布，`latest.json`（7,028 bytes，SHA-256 `f3de2ffc…9238`，updated `05:25:57Z`）、`release-receipt.json`（479 bytes，SHA-256 `86afda42…e9ec`，updated `05:25:58Z`）、`SHA256SUMS.txt`（355 bytes，SHA-256 `eda3fd46…fbdf`，updated `05:26:00Z`）已更新。把 5 个公开资产下载到 E 盘隔离目录 `E:\aura\FolioRelease\public-0.3.11-20270102-1327` 后独立计算 SHA-256 与字节数，与 GitHub API digest 及 `SHA256SUMS.txt` 四行全部一致。`latest.json` 的 `version` 为 `0.3.11`、`pub_date` 为 `2027-01-02T04:47:16.000Z`、`platforms.windows-x86_64.url` 指向 `.../folio-desktop-feed/Folio_0.3.11_x64-setup.exe`，其 `signature` 与下载的 `.sig` 文件内容字节一致。`release-receipt.json` 的 `version` 为 `0.3.11`、`installer`/`bytes`/`sha256` 与安装器一致、`signatureSha256` 与 `.sig` 一致、`updaterKeyId` 为 `49EF2EC97F20D12A`、`signedVersion` 为 `0.3.11`、`signedTimestamp` 为 `1798867509`、`pubDate` 为 `2027-01-02T04:47:16.000Z`、`sourceCommit` 为 `794760a6c91f3e47e60c131fb730cc53a26be51b`（正式 tag 提交 U1）。从 `E:\aura\aura-folio` 运行 `node folio-desktop/scripts/verify-release.mjs --directory <下载目录> --version 0.3.11` 退出 0，输出 `version 0.3.11`、`sha256 0db4cfbc…90ca`、`bytes 37357790`、`updaterKeyId 49EF2EC97F20D12A`。旧资产保留且未改动：`Folio_0.3.6_x64-setup.exe`（36,628,535 bytes，`d0525456…`）及其 `.sig`（`978d3d2a…`）、`Folio_0.3.9_x64-setup.exe`（37,425,162 bytes，`acfc6cf2…`）及其 `.sig`（`4a2c4250…`）、`Folio_0.3.10_x64-setup.exe`（37,252,021 bytes，`6d0e6a26…`）及其 `.sig`（`4db46760…`）仍在同一 Release；`git ls-remote` 复核 tag `folio-desktop-v0.3.11` 指向 `794760a`，`folio-desktop-v0.3.10` 指向 `1277274`，`folio-desktop-v0.3.9` 指向 `69cd24a`，`folio-desktop-v0.3.8` 指向 `0511c4b`，旧 tag 未移动。
- 用户更新入口及结果：普通已安装用户从托盘“检查更新…”接收并确认更新，或从公开 Release 页 https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed 手动下载 `Folio_0.3.11_x64-setup.exe`。**用户更新验收尚未执行**；本机生产升级不在本次授权内、未执行（本机当前仍为 Folio 0.3.10）。

### 当前状态

**已发布，待用户更新验收**

说明：S `28af432`，记录提交 U1 `794760a`（tag `folio-desktop-v0.3.11` 指向 U1，已推送且未移动），后续记录提交 U2 `68795ea`、U3 `f6a20db`、U4 `a2148ab` 与本记录提交 U5 依次随 `main` 推送；`main` 当前为 U4，本记录回写后提交为 U5。V1 run 53250514385 的 `desktop` job 12m33s 通过（`publish` skipped）；V2 run 53251939677 的 `desktop` job 1m50s 在 `tests/dafeiyu-ui.test.mjs:254` 的 headless 浏览器调试目标断言失败（`publish` skipped，未产生产物或公开资产）；停止报告后，用户于 2027-01-02 13:17:59 +08:00 明确同意开始第三次全量验证并重试发布，V 计数如实记为 **3 / 2**；V3 run 53253349594 的 `desktop` job 5m39s 与 `publish` job 47s 均通过，公开 `folio-desktop-feed` 的安装器、`.sig`、`latest.json`、`release-receipt.json`、`SHA256SUMS.txt` 均已更新为 0.3.11，并完成下载、独立哈希核对与 `verify-release.mjs` 验签；旧 0.3.6/0.3.9/0.3.10 资产与旧 tag 保留。**用户尚未通过正常入口更新验收，因此状态为“已发布，待用户更新验收”，不是“已通过”。** 本机生产机未改动，仍为 0.3.10。

### 停止报告（2027-01-02）

- 已确认与完成：父仓库中文 README 已补齐 5 个子模块条目（未提交、未推送父仓库）；S `28af432215dd70459b2deb3d63bd60ce39f1afb3` 已提交，仅含版本元数据、发布说明与文档；U1 `794760a6c91f3e47e60c131fb730cc53a26be51b` 已提交并推送，tag `folio-desktop-v0.3.11` 指向 U1 且未移动；U2 `68795ea9741d66a336e0806cb9671eaa674a3b58` 已提交并推送；V1 通过（`desktop` 12m33s，artifact `folio-desktop-53250514385` 37,357,868 bytes）。
- 实际排除：发布身份与版本门、桌面测试与插件回归在 V2 中已于失败步骤之前完成；本次失败发生在 `Launcher, window-control and release-assembly tests` 中的 headless UI 测试，不是版本元数据或发布身份校验失败。公开 `latest.json` 读回仍为 `0.3.10`，`folio-desktop-feed` 下没有 `0.3.11` 资产；未发布任何 0.3.11 产物。
- 还缺什么：一次能完成 `desktop` 与 `publish` 的全量验证/发布 run（当前 V 已 2 / 2）。V2 失败的直接断言是 10 秒内未取得 headless 浏览器调试目标（`tests/dafeiyu-ui.test.mjs:254`），具体根因尚未定位；同一提交的 V1 已通过同一测试步骤，该用例此前也有不稳定记录。
- 继续需要什么条件：用户明确同意发起第三次全量验证（记录为 `3 / 2`），然后在精确 tag `folio-desktop-v0.3.11` 上重新 `workflow_dispatch`、`publish=true`；或者由用户决定先以功能会话排查/修复该 UI 测试不稳定问题，再经 main-handoff → main-integrator 与新的明确授权回来。未经同意不自行触发第三次全量验证。

### V3 授权与重试（2027-01-02）

- 用户在本会话对停止报告明确答复：“同意开始第三次全量验证，重试 0.3.11 发布；如果这次又在同一个 UI 测试用例上失败，就停止并让功能会话排查根因。”据此记录 `3 / 2`，不移动 tag `folio-desktop-v0.3.11`（仍指向 U1 `794760a`），重新在精确 tag 上 `workflow_dispatch`、`publish=true`。
- 停止条件：若 V3 再次在 `tests/dafeiyu-ui.test.mjs:254`（或同一用例）失败，停止重试，把根因排查交给功能会话，不自行发起下一次全量验证。
- V3 结果：run 53253349594 的 `desktop` job 5m39s 与 `publish` job 47s 均成功，未触发上述停止条件；公开更新源已更新为 0.3.11 并读回验签通过（见上）。
