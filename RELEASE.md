# 发布记录：Folio Desktop

> 项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。本文件只记录当前交付版本 **0.3.13**。0.3.12 的已发布记录归档于 [RELEASE-0.3.12.md](RELEASE-0.3.12.md)，0.3.11 的已发布记录归档于 [RELEASE-0.3.11.md](RELEASE-0.3.11.md)，0.3.10 的已发布记录归档于 [RELEASE-0.3.10.md](RELEASE-0.3.10.md)，0.3.9 的已发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。

## 0.3.13

### 交付版本

- 版本号：**0.3.13**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含 0.3.12 之后合入的自动更新发现候选 `session-fbd0091f-c005-44e3-b1a8-da9ef4b6b591`（分支 `fix/auto-update-card`，候选 `16f54b24a50abae9acb8a592a8a14c7acbf67c2e`）：安装版在启动约 5 秒后及之后每 6 小时只读检查签名更新源，只刷新或清除更新徽标；官方主视图发现可用更新后自动展开可关闭的更新卡片，关闭后保留「新版本」浮签且同版本本次页面会话不重新自动展开；下载、验签与安装仍由用户在既有更新窗内分别确认。本次发布元数据只增加版本号、发布说明、文档与发布记录，不修改产品行为、随包插件版本、依赖或构建脚本；Silex 不在本版范围。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机生产升级不在本次授权内，需用户另行明确授权。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`1d4bf5c28d203126548d4aca08a4399a2339952a`（从 T0 `2243d7e00321668833af4e09c909fb7bd0527e2f` 以 `merge --no-ff` 合入候选 `16f54b2`，无冲突；临时集成分支与 worktree 已清理，原功能分支保留）。集成后定向验证：Node 4 个测试文件 36 通过 / 1 项既有条件跳过 / 0 失败；Rust `updater::` 21 项、`update_entry::` 2 项、`update_badge::` 17 项全部通过；真实 Chrome CDP 完整交互 66 项、窄窗 17 项、reduced-motion 17 项、展示 14 项共 114 项全部通过（展示模式首轮在 harness 中曾停在 `loading` 超时，确认无残留进程后完整重跑四模式全部通过）；8 份相关 Markdown 的 81 个本地链接缺失 0；`git diff --check` 通过。尚未在真实 Tauri 安装包／WebView2 中验证完整端到端启动、联网检查与徽标刷新流程。
- 本次发布前公开 `latest.json` 的 `version` 为 `0.3.12`（`pub_date=2027-01-02T07:48:01Z`）；当前 main 六个版本声明在 S 后均为 `0.3.13`；按发布档案的下一版本规则（取较大者仅把 PATCH 加一）得到 `0.3.13`，目标 tag 与公开资产均不存在。
- 发布候选提交 S：`69b7c91266eb687f2a45f40b1d9308f46fa17b85`（`Prepare Folio Desktop 0.3.13 release metadata`）。
- S 相对 R 只改动：`README.md`、`README.en.md`（当前版本 0.3.13、发布说明链接、安装器文件名与 0.3.13 变更节，保留 0.3.12 历史与截图说明）、`RELEASE.md` → `RELEASE-0.3.12.md`（归档改名并加归档说明）、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`（版本与发布身份同步，并把仍写“仅手动、启动不检查”的旧说明改为只读启动检查与每 6 小时检查，文档性修正）、`docs/DOWNLOAD.md`、`docs/INSTALL-windows.md`、`docs/PRODUCT.md`、`folio-desktop/README.md`（含新增功能的验证边界）、`folio-desktop/RELEASE-0.3.13.md`（新增）、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`（未变）；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `9F50BD809FC393B372076900C808A5E37E96E4E1B7D65667A3E066809BED7C13`（仅 `folio-desktop` 包版本由 0.3.12 改为 0.3.13）；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`（未变）。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。
- 记录提交 U1：本提交（`Register Folio Desktop 0.3.13 V1 and first signed build`），含 R/S 登记、交付范围与命令、回滚点与 V1/首次正式构建预登记、V2 预登记；正式 tag `folio-desktop-v0.3.13` 将指向 U1，只推一次、不移动。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.13` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在集成结果 R（`1d4bf5c`）上：Node 4 个测试文件 36 通过 / 1 项既有条件跳过 / 0 失败；Rust `updater::` 21 项、`update_entry::` 2 项、`update_badge::` 17 项全部通过；真实 Chrome CDP 完整交互 66 项、窄窗 17 项、reduced-motion 17 项、展示 14 项共 114 项全部通过（展示模式首轮停在 loading 超时，确认无残留进程后完整重跑四模式通过，期间未修改产品代码）；8 份相关 Markdown 的 81 个本地链接缺失 0；`git diff --check` 通过。Chrome 测试使用真实浏览器注入脚本并模拟 Tauri invoke，不启动真实下载或安装。
  - 在 S（`69b7c91`）上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.13`）且 `FOLIO_PUBLISH=false` / `true` 时均输出 `Release identity checked: 0.3.13`；`node --test tests/release.test.mjs` 9 通过 / 0 失败 / 1 项既有条件跳过；`pnpm test` 68 项中 66 通过 / 1 失败 / 1 跳过，失败为既有 `tests/dafeiyu-ui.test.mjs` 的关闭确认用例等待 `.pet-tap` 超时（test at `tests/dafeiyu-ui.test.mjs:220`，`openScenario`），随后单独重跑 `node --test tests/dafeiyu-ui.test.mjs` 为 1 通过 / 0 失败；`node --check packages/core/client.js`、`node --check folio-desktop/src/launcher.js` 退出 0；三份 JSON 文件解析通过；`git diff --check` 与 `git diff --cached --check` 通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次为 tag push 触发的 `desktop` job，只上传 artifact；第 2 次为精确 tag 上的 `publish=true` dispatch，同时发布公开更新源，并消耗 V2）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试；S 上 `pnpm test` 首轮含 1 项既有浏览器 UI 用例超时，已如实记录并单独重跑通过，未改动产品代码。
- 开发用（不计 V）——类型检查 / lint：S 上运行 `node --check` 与 `pnpm test`（含 Node 测试与 dafeiyu 浏览器测试）；未运行完整 lint 或本地 Tauri 安装包构建。
- 开发用（不计 V）——调试构建 / 本地运行：R 上候选验证覆盖 Node、Rust 与真实 Chrome CDP（mock Tauri invoke）；本轮未做本地 Vite 或 Tauri 安装包构建，正式签名构建由 CI 执行。
- 验收：V1 通过（run `53276768720`）；V2 与公开读回待执行；本机生产升级未授权、未执行。
- 冒烟：V1 的 CI 签名构建、签名验证与装配校验通过；发布后公开读回待 V2 完成。
- 发布前置核对：`gh secret list` 仅见 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`；`gh workflow list` 显示 `Folio Desktop signed release` 为 active；公开 `latest.json` 读回版本为 `0.3.12`（`pub_date=2027-01-02T07:48:01Z`），公开收据 `sourceCommit=0df96062482bd00a788c13301fedf4ddedefa5a5`；公开 `folio-desktop-feed` 有 33 个资产（含 0.3.10、0.3.11、0.3.12 的安装器与 `.sig`，旧资产保留），`publishedAt` 仍为 2026-12-28T12:37:20Z；远端 `main` 为 `2243d7e`，远端 `folio-desktop-v0.3.12` 指向 `0df9606`，公开无 `folio-desktop-v0.3.13` tag，本地也无该 tag；本地 `main` 为 R 后接 S。

### 全量验证预算

已用次数：**1 / 2**（V1 已执行并通过；V2 已预登记、待触发；0.3.12 的 2 / 2 已随其归档，不结转、不复用）。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 预登记 2027-01-02 17:11:38 +08:00；实际于 17:12:03 +08:00 推送 tag，run 创建于 17:12:10 +08:00 | tag `folio-desktop-v0.3.13` → U1 `458b42393a0bbcefa714b39a0f02b4da6f355e77`（父提交 S `69b7c91266eb687f2a45f40b1d9308f46fa17b85`） | `git push origin main refs/tags/folio-desktop-v0.3.13` → `.github/workflows/folio-desktop-feed.yml` / `desktop` | **通过**：`desktop` 17:12:14–17:24:40 +08:00 成功（12m26s），`publish` 按预期跳过；运行更新于 17:24:41 +08:00 | 无；artifact `folio-desktop-53276768720`（37,357,222 bytes，id `18457482370`） |
| V2 | 预登记 2027-01-02 17:11:38 +08:00；进行中 | tag `folio-desktop-v0.3.13` → U1 `458b42393a0bbcefa714b39a0f02b4da6f355e77`（`headSha` 已核对） | 精确 tag 上 `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.13 -f publish=true` → `desktop`（V2）+ `publish` | 待执行 | — |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 预登记 2027-01-02 17:11:38 +08:00；实际由 tag push 于 17:12:03 +08:00 推送（V1，run `53276768720`） | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag `folio-desktop-v0.3.13` → U1 `458b42393a0bbcefa714b39a0f02b4da6f355e77`（父提交 S `69b7c91266eb687f2a45f40b1d9308f46fa17b85`） | 见上；CI `windows-latest`、Node 24、pnpm 11.22.0、Rust stable；`folio-desktop/pnpm-lock.yaml` 未变，`Cargo.lock` 仅桌面包版本变更 `9F50BD809FC393B372076900C808A5E37E96E4E1B7D65667A3E066809BED7C13` | **成功**（desktop 17:12:14–17:24:40 +08:00，12m26s；publish skipped） | artifact `folio-desktop-53276768720`（37,357,222 bytes，id `18457482370`）；artifact 内产物哈希未单独下载计算，公开资产由第 2 次构建生成 | CI 构建、签名验证与装配校验通过；公开读回待 V2 后执行 | — |
| 2 | 预登记 2027-01-02 17:11:38 +08:00；进行中（V2，`workflow_dispatch`、`publish=true`） | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | tag `folio-desktop-v0.3.13` → U1 `458b42393a0bbcefa714b39a0f02b4da6f355e77`（`headSha` 已核对） | 同上；CI `windows-latest`、Node 24、pnpm 11.22.0、Rust stable；锁文件哈希同上 | 待执行 | 待执行 | 待执行 | — |

### 回滚点

- 上一版产物：公开版本 0.3.12，tag `folio-desktop-v0.3.12` 指向 `0df96062482bd00a788c13301fedf4ddedefa5a5`；`release-receipt.json` 记录 `sourceCommit` `0df96062482bd00a788c13301fedf4ddedefa5a5`；安装器 `Folio_0.3.12_x64-setup.exe`（37,355,115 bytes，SHA-256 `bbf00ec6d43d85ab712fcaa2bb98b56d9a5efd38cdc4d1dcac6686948f6c5e60`）与对应 `.sig` 及旧清单仍在 `folio-desktop-feed` Release。
- 上一版源码：tag `folio-desktop-v0.3.12` 指向 `0df96062482bd00a788c13301fedf4ddedefa5a5`；0.3.12 的发布记录归档于 [RELEASE-0.3.12.md](RELEASE-0.3.12.md)。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.13 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：待 V2 与 `publish` 完成后填写。
- 用户更新入口及结果：普通已安装用户从托盘“检查更新…”接收并确认更新（安装版也会在启动后及每 6 小时只读检查并在主视图主动提示），或从公开 Release 页 https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed 手动下载 `Folio_0.3.13_x64-setup.exe`（下载、验签与安装分别在更新窗内确认；minisign 不是 Authenticode，SmartScreen 可能提示未知发布者，NSIS 开始后的失败不回滚）。**用户更新验收尚未执行**；本机生产升级不在本次授权内、未执行。本记录状态只到“已发布，待用户更新验收”。

### 当前状态

**进行中**

说明：R `1d4bf5c`，S `69b7c91`；U1 为 `458b42393a0bbcefa714b39a0f02b4da6f355e77`，正式 tag `folio-desktop-v0.3.13` 指向 U1 且远端一致；V1（run `53276768720`）已通过并上传 artifact，`publish` 按预期跳过，公开版本仍为 0.3.12。V2 与第二次正式构建已预登记、待触发。本机生产升级未授权、未执行；回滚尚未演练，上一公开版本 0.3.12 的资产与 tag 保留。
