# 发布记录：Folio Desktop

> 项目级固定参数见 [RELEASE_PROFILE.md](RELEASE_PROFILE.md)。本文件只记录当前交付版本 **0.3.12**。0.3.11 的已发布记录归档于 [RELEASE-0.3.11.md](RELEASE-0.3.11.md)，0.3.10 的已发布记录归档于 [RELEASE-0.3.10.md](RELEASE-0.3.10.md)，0.3.9 的已发布记录归档于 [RELEASE-0.3.9.md](RELEASE-0.3.9.md)，0.3.8 的未发布失败记录归档于 [RELEASE-0.3.8.md](RELEASE-0.3.8.md)。

## 0.3.12

### 交付版本

- 版本号：**0.3.12**
- 交付范围：Windows x64 per-user NSIS 签名安装器及 updater 资产；包含输入层候选 `session-ef993cab-9e7b-411e-933e-1d4bf8c082fd`（分支 `dsh-ef993cab-abd8`，候选 `801b25d836a41e20a3953ead1fa0bd2c5a3ca8e6`）：说AI话更名并恢复任务边界内补全提示词的职责、当前会话全部可见正文由 Host 程序按草稿相关性排序、预填两条可选下一句候选与 ↑/↓/Tab/↑ 按钮交互，并修复官方 Lexical 输入框召回上一条用户消息。合并时保留了 `main` 的 0.3.11 文档、截图与安装说明并同步术语。没有其他功能候选，Silex 不在本版范围。
- 交付对象：Windows x64 用户；普通安装版用户经签名更新通道或 Release 页升级；本机生产升级不在本次授权内，需用户另行明确授权。

### 起点与发布候选

- main-integrator 已验证的 main 提交 R：`9134c0c4388784ea3decd7f3fefa51212ac669a3`（输入层候选以 `merge --no-ff` 合入为 `67bb6ec`，再追加文档同步提交 `9134c0c`；上轮集成验证：说AI话 Node 51/51、预填 34/34、9 个改动 JS 文件语法检查通过、`test-sound.cjs` PASS、Favilla 13/13、handoff 预设回归 PASS、10 个 JSON 可解析、7 份相关 Markdown 的 141 个本地链接缺失 0、`git diff --check` 通过；候选提交前影子 DSH 0.4.0-rc.2 + 真实 Chrome + 本地 mock 93 项检查通过，影子检查未在合并后重跑）。本次发布前公开 `latest.json` 的 `version` 为 `0.3.11`；当前 main 六个版本声明均为 `0.3.11`；按发布档案的下一版本规则（取较大者仅把 PATCH 加一）得到 `0.3.12`，目标 tag 与公开资产均不存在。
- 发布候选提交 S：`75cfa2cf01905114fe6220d3b568bfeb18ac9142`（`Prepare Folio Desktop 0.3.12 release metadata`）。
- S 相对 R 只改动：`README.md`、`README.en.md`（当前版本 0.3.12、发布说明链接与 0.3.12 变更节，保留 0.3.11 历史与截图说明）、`RELEASE.md` → `RELEASE-0.3.11.md`（归档改名并加归档说明）、`RELEASE_PROFILE.md`、`docs/CODE_SIGNING_POLICY.md`、`docs/DOWNLOAD.md`、`docs/INSTALL-windows.md`、`docs/PRODUCT.md`、`folio-desktop/README.md`、`folio-desktop/RELEASE-0.3.12.md`（新增）、`folio-desktop/package.json`、`folio-desktop/src-tauri/Cargo.lock`（仅 `folio-desktop` 包版本）、`folio-desktop/src-tauri/Cargo.toml`、`folio-desktop/src-tauri/tauri.conf.json`、`folio-desktop/src/launcher.js`、`launcher/known-good.json`、`packages/core/client.js`。没有产品行为、依赖或构建脚本改动。
- 候选锁文件：`folio-desktop/pnpm-lock.yaml` SHA-256 `FAF421C10332EC12A9DC8C5459EC49BCE4CDC1FCF33D98748303EA0DC5C5D681`；`folio-desktop/src-tauri/Cargo.lock` SHA-256 `A2CDE371BFD1FF00BF5A1876969EF15477FEC7B8F6A59A4CBAA552D3D24BD91D`；根 `pnpm-lock.yaml` SHA-256 `E827933D29D9E053480E4A5D15EF8F0F5C118E710B23D802323FD8D158F4285F`。正式 CI 使用 `folio-desktop/pnpm-lock.yaml` 与 `folio-desktop/src-tauri/Cargo.lock`。
- 构建工具链（记录时本机）：Node `v24.22.3`、pnpm `11.22.0`、cargo/rustc `1.100.1`；正式 CI 固定 `windows-latest`、Node 24、pnpm 11.22.0、Rust stable。
- 记录提交 U1：`0df96062482bd00a788c13301fedf4ddedefa5a5`（`Register Folio Desktop 0.3.12 V1 and first signed build`），含 R/S 登记、交付范围与命令、回滚点与 V1/首次正式构建预登记；正式 tag `folio-desktop-v0.3.12` 指向 U1，已推送，未移动。

### 命令

- 全量验证（V，计次数）：按发布档案，推送 `folio-desktop-v0.3.12` 后自动触发 `.github/workflows/folio-desktop-feed.yml` 的 `desktop` job，计 V1；该 run 成功后，在精确 tag 上手动 `workflow_dispatch` 且 `publish=true` 再次运行完整 `desktop` job，计 V2 并由 `publish` job 发布。
- 定向测试（不计 V；实际执行时记录）：
  - 在集成结果 R（`9134c0c`）上：说AI话 51/51、预填 34/34；`node --check` 9 个改动 JS 文件；`test-sound.cjs` PASS；Favilla 13/13；handoff 预设回归 PASS；10 个 JSON 可解析；7 份 Markdown 的 141 个本地链接缺失 0；`git diff --check` 通过。影子 93 项检查为候选提交前工作树证据，未在合并后重跑。
  - 在 S（`75cfa2c`）上：`folio-desktop` 下 `node scripts/check-release.mjs` 在 tag 身份（`GITHUB_REF_TYPE=tag`、`GITHUB_REF_NAME=folio-desktop-v0.3.12`）且 `FOLIO_PUBLISH=false` / `true` 时均输出 `Release identity checked: 0.3.12`；`node --test tests/release.test.mjs` 9 通过 / 0 失败 / 1 项既有条件跳过；`pnpm test` 66 项中 65 通过 / 1 跳过 / 0 失败（`dafeiyu-ui` 本次通过）；`node --check packages/core/client.js`、`node --check folio-desktop/src/launcher.js` 退出 0；三份 JSON 解析通过；`git diff --check` 与 `git diff --cached --check` 通过。
- 正式构建（不计次数，每次须登记）：见正式构建记录（第 1 次为 tag push 触发的 `desktop` job，只上传 artifact；第 2 次为精确 tag 上的 `publish=true` dispatch，同时发布公开更新源，并消耗 V2）。
- 开发用（不计 V）——检查：版本声明、tag 身份与 `git diff --check` 如上。
- 开发用（不计 V）——测试：见定向测试。
- 开发用（不计 V）——类型检查 / lint：S 上运行 `node --check` 与 `pnpm test`（含 Node 测试）；未运行完整 lint 或本地 Tauri 安装包构建。
- 开发用（不计 V）——调试构建 / 本地运行：R 上候选验证覆盖 Node 与影子浏览器；本轮未做本地 Vite 或 Tauri 安装包构建，正式签名构建由 CI 执行。
- 验收：V1 通过（run `53268238671`）；V2 与公开读回待执行；本机生产升级未授权、未执行。
- 冒烟：V1 的 CI 签名构建、签名验证与装配校验通过；发布后公开读回待 V2 完成。
- 发布前置核对：`gh secret list` 仅见 `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`；`gh workflow list` 显示 `Folio Desktop signed release` 为 active；公开 `latest.json` 读回版本为 `0.3.11`；本地 `main` 为 R 后接 S；公开无 `folio-desktop-v0.3.12` tag。

### 全量验证预算

已用次数：**1 / 2**（V1 已使用；新交付版本 0.3.12；0.3.11 的 3 / 2 已随其归档，不结转、不复用）。V2 已在发起前预登记如下。

| 轮次 | 发起时间 | 源码提交 / 哈希 | 全量验证命令或 CI job | 结果 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|
| V1 | 预登记 2027-01-02 15:47:49 +08:00；实际由 tag push 于 15:48:17 +08:00 创建 run `53268238671` | tag `folio-desktop-v0.3.12` → U1 `0df96062482bd00a788c13301fedf4ddedefa5a5`（父提交 S `75cfa2cf01905114fe6220d3b568bfeb18ac9142`） | `git push origin main refs/tags/folio-desktop-v0.3.12` → `.github/workflows/folio-desktop-feed.yml` / `desktop` | **通过**：`desktop` 15:48:19–16:00:10 +08:00 成功（11m51s），`publish` 按预期跳过；运行更新于 16:00:11 +08:00 | 无；artifact `folio-desktop-53268238671`（37,349,838 bytes，id `18454685411`） |
| V2 | 预登记时间 2027-01-02 15:47:49 +08:00；V1 成功后，在精确 tag 上 `workflow_dispatch`、`publish=true` | 同上 | 精确 tag 上 `gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-v0.3.12 -f publish=true` → `desktop`（V2）+ `publish` | 待执行 | — |

### 正式构建记录（次数不限，每次发出前先增加一行并填写输入）

| 序号 | 发起时间 | 构建命令 | 源码提交 / 哈希 | 锁文件哈希 / 工具链 | 结果 | 产物与哈希 | 验收 / 冒烟 | 阻断缺陷 / 后续 |
|---|---|---|---|---|---|---|---|---|
| 1 | 预登记 2027-01-02 15:47:49 +08:00；实际由 tag push 于 15:48:17 +08:00 触发（V1，run `53268238671`） | 标签 push 自动触发 `folio-desktop-feed.yml` 的 `desktop` job | tag 指向 U1 `0df96062482bd00a788c13301fedf4ddedefa5a5`（父提交 S `75cfa2c`） | 见上；CI `windows-latest`、Node 24、pnpm 11.22.0、Rust stable；锁文件哈希未变 | **成功**（desktop 15:48:19–16:00:10 +08:00，11m51s；publish skipped） | artifact `folio-desktop-53268238671`（37,349,838 bytes，id `18454685411`）；artifact 内产物哈希未单独下载计算，公开资产由第 2 次构建生成 | CI 构建、签名验证与装配校验通过；公开读回待 V2 后执行 | — |
| 2 | 预登记时间 2027-01-02 15:47:49 +08:00；V1 成功后（V2，`publish=true`） | 精确 tag 上手动 `workflow_dispatch`、`publish=true` | 同上 | 同上；CI Node 24、pnpm 11.22.0、Rust stable | 待执行 | 待执行 | 待执行 | — |

### 回滚点

- 上一版产物：公开版本 0.3.11，tag `folio-desktop-v0.3.11` 指向 `794760a6c91f3e47e60c131fb730cc53a26be51b`；`release-receipt.json` 记录 `sourceCommit` `794760a6c91f3e47e60c131fb730cc53a26be51b`；安装器 `Folio_0.3.11_x64-setup.exe`（37,357,790 bytes，SHA-256 `0db4cfbce1d625c9872b40d100549e98475b89612a39b64e395ec182ee7290ca`）与对应 `.sig` 及旧清单仍在 `folio-desktop-feed` Release。
- 上一版源码：tag `folio-desktop-v0.3.11` 指向 `794760a6c91f3e47e60c131fb730cc53a26be51b`；0.3.11 的发布记录归档于 [RELEASE-0.3.11.md](RELEASE-0.3.11.md)。
- 0.3.8 tag 仅为未发布失败历史，不是回滚点；0.3.12 的任何回滚尚未演练。

### 公开读回与用户更新验收

- 公开更新源 / 版本 / 源码提交号 / 产物哈希核验：待发布后执行。
- 用户更新入口及结果：普通已安装用户从托盘“检查更新…”接收并确认更新，或从公开 Release 页 https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed 手动下载 `Folio_0.3.12_x64-setup.exe`。**用户更新验收尚未执行**；本机生产升级不在本次授权内、未执行。

### 当前状态

**进行中**

说明：R `9134c0c`，S `75cfa2c`；U1 为 `0df96062482bd00a788c13301fedf4ddedefa5a5`，正式 tag `folio-desktop-v0.3.12` 指向 U1 且远端一致。V1 已通过并计 1 / 2（run `53268238671`，artifact `folio-desktop-53268238671`）；V2 已在发起前预登记，在精确 tag 上 `workflow_dispatch` 且 `publish=true`。若 V2 出现阻断缺陷（包括 `tests/dafeiyu-ui.test.mjs` 同一用例失败），将按 release-gate 停止并报告，不自行发起第三次全量验证。公开读回与用户更新验收未完成前，不写成“已发布”或“已通过”。
