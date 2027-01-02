# 发布档案：Folio Desktop

> 固定参数，来源于 `.github/workflows/folio-desktop-feed.yml`、`folio-desktop/scripts/*`、`docs/CODE_SIGNING_POLICY.md`、现有发布记录与 GitHub 仓库事实；2027-01-02 核对。
> 每个版本的交付范围、候选提交、V 计数和结果写在 `RELEASE.md`。

## 身份与位置

- 项目：Folio Desktop（`Ck-epsilon/aura-folio`，Windows 桌面入口与官方插件增强；本机是 `Ck-epsilon/aura` 父仓库的子模块）
- 交付对象 / 平台：Windows x64 用户；per-user NSIS 安装器，无需管理员权限；签名更新源为 GitHub 固定预发布 Release
- 规范 main 工作树（本机绝对路径）：`E:\aura\aura-folio`
- 主分支：`main`
- 维护者：Ck-epsilon

## 版本与标签

- 版本号来源（所有必须同步的文件）：
  - `folio-desktop/package.json` 的 `version`
  - `folio-desktop/src-tauri/Cargo.toml` 的 `[package] version`
  - `folio-desktop/src-tauri/Cargo.lock` 中 `name = "folio-desktop"` 的 `version`（其它第三方 crate 的 `0.3.7` 等不是桌面版本）
  - `folio-desktop/src-tauri/tauri.conf.json` 的 `version`
  - `folio-desktop/src/launcher.js` 的 `shellVersion`
  - `packages/core/client.js` 的 `VERSION`
  - `launcher/known-good.json` 的桌面版本说明、根 `README.md` 与 `folio-desktop/README.md` 的当前版本文档、`folio-desktop/RELEASE-<version>.md`、本版 `RELEASE.md`
- 下一版本规则：用户明确给出 `<version>` 时按该版本；否则从当前 main 六个版本声明与公开 `latest.json` 的 `version` 取较大者，只把 `PATCH` 加一；若存在非 PATCH 需求、目标版本 tag/资产已存在，或公开 feed 不是可读的正式清单，则停下请用户给出新版本与发布范围。
- 正式 tag 规则：轻量标签 `folio-desktop-vX.Y.Z`，指向包含版本元数据、发布说明、`RELEASE_PROFILE.md` 和本版初始 `RELEASE.md` 登记的 `main` 提交；只推一次，不得移动、删除或重写旧标签。固定的 `folio-desktop-feed` 是更新 Release 标签，不是版本 tag。
- 已保留的失败历史标签：`folio-desktop-v0.3.8` → `0511c4be1f8828d51b4cba2f785ea8a80c8e2042` 是 0.3.8 未发布 V1 失败（测试同步竞态）的记录，不是发布基线、更新来源或回滚点；不得移动、删除或在它上面发布。回滚点为上一公开版本 **0.3.12**。
- 已发布版本的查询方式：`git ls-remote --tags origin 'refs/tags/folio-desktop-v*'`；`gh release view folio-desktop-feed --json assets,publishedAt`；公开 `latest.json` / `release-receipt.json`。

## 全量验证

- 全量验证的定义（什么算“整套”）：一次完整执行 `.github/workflows/folio-desktop-feed.yml` 的 **`desktop` job**。该 job 依次包含版本/发布身份门、官方 Caddy/cloudflared 准备、冻结锁文件安装、`pnpm test`、14 个列出的插件回归脚本、`cargo test --lib --locked`、隔离签名构建与验签、发布装配与独立校验，并上传带 `folio-desktop-<run_id>` 的构建产物。
- 全量验证命令 / CI job：`.github/workflows/folio-desktop-feed.yml` 的 `desktop` job。推送正式版本 tag 会触发一次；在精确版本 tag 上手动 `workflow_dispatch` 且 `publish=true` 会再次触发 `desktop` job，然后运行 `publish` job。**每个运行 `desktop` job 的 workflow run 各计一次 V**；`publish` job 不重复测试，不另计。
- 由谁执行（本地 / CI / 发布工作流自动包含）：GitHub Actions `windows-latest` 自动执行。
- 一次全量验证的边界：同一 run 的全部 `desktop` 步骤合计一次；同一 version tag 的 tag push run 与手动 publish run 是两个独立 run，分别计 V。不得用本地全套替代一次已登记 CI V，也不得把两次触发合并记成一次。
- 结果从哪里读：`gh run view <run-id>`、job/step 日志与 artifact；`headSha` 必须等于 `folio-desktop-vX.Y.Z` 指向的提交；正式构建必须为 `desktop` 成功、签名装配与独立校验成功。
- 最近结果与源码状态的对应方式：在 `RELEASE.md` 的 V 表逐行登记源码 tag 提交、发起时间、run/job、结果与失败后续。只改发布元数据/文档不重跑全量；若改产品源码、资源、依赖或构建脚本，须由功能会话重新提交并经 main 集成，再按预算重新验证。
- 定向测试映射（改动范围 → 定向命令）：
  - DSH 精确兼容与元数据 → `node scripts/test-dsh-compat.cjs`（从 main 锁文件/依赖环境运行）、`node scripts/test-handoff-presets.cjs`、`node scripts/test-favilla.cjs`
  - 插件行为与样式 → `scripts/test-*.cjs` 中受影响脚本（CI 清单含 rail、indicator、subagent、cardea、tools、theme、remote 等）
  - 桌面壳、更新门控和发布装配 → 在 `folio-desktop/` 运行 `pnpm test`；发布身份检查 `node scripts/check-release.mjs`
  - Rust 启动/升级/远程/存储 → 在 `folio-desktop/src-tauri/` 运行 `cargo test --locked --lib <过滤>`（必要时 `cargo check`）
  - 影子/隔离验证 → 按 `F:\FolioShadow\README.md` 的 `folio-test-harness` debug 构建与独立状态运行；只作为开发用，不是全量 V
- 不应被当作定向测试的情况：在本地或其它 worktree 再跑一遍 `pnpm test` + 全部 14 个插件回归 + `cargo test --lib` 的整套组合；再次触发完整 `folio-desktop-feed.yml`; 把整套拆到多个副本/job 后仍称其为局部检查。

## 发布入口

- 正式构建 / 发布命令：
  1. 在已登记的 main 提交上推送 `main` 和轻量 tag：`git push origin main refs/tags/folio-desktop-vX.Y.Z`。tag push 自动触发 `desktop` job，完成全量验证与签名构建，上传 Actions artifact，但**不发布**（`inputs.publish` 为空）。
  2. 该 run 成功后，在精确的 `folio-desktop-vX.Y.Z` tag 上手动触发：`gh workflow run folio-desktop-feed.yml --repo Ck-epsilon/aura-folio --ref folio-desktop-vX.Y.Z -f publish=true`。该 run 再次运行完整 `desktop` job（第二次全量验证与第二次正式签名构建），`publish` job 再校验 tag、上传不可变安装器/签名、重新下载核验、更新 `latest.json` / `SHA256SUMS.txt` / `release-receipt.json` 并编辑 Release notes。
- 该入口是否会自动跑全量验证（是 / 否）：是，两个触发都会运行完整 `desktop` job。
- 是否一次调用完成构建 → 签名 → 发布（是 / 否；若不是，写清各步骤及它们是同一次发布还是多个独立入口）：否。tag push 入口只做全量验证、签名构建和 artifact；手动 `publish=true` dispatch 是第二个独立入口，再做一次全量验证/签名构建并发布。按本项目预算，二者各消耗一次 V，因此发布前必须确认 V1/V2 预算并预先登记。
- 正式构建次数：不限；每次发出前都要先完成构建前检查并把本轮 V 行（若自动跑全量）和正式构建行写进 `RELEASE.md`。
- 构建、签名需要的运行环境或服务（只写变量/secret 名称或环境说明，不写值）：GitHub Actions `windows-latest`、Node 24、pnpm 11.22.0、Rust stable、Caddy/cloudflared 固定下载、repository secret `FOLIO_DESKTOP_SIGNING_PRIVATE_KEY`（由独立 Tauri signer 使用）；公钥内嵌在 `folio-desktop/src-tauri/tauri.conf.json`。更新签名是 Tauri updater minisign，不是 Windows Authenticode。
- 产物列表及路径：公开更新 Release `folio-desktop-feed` 上新增 `Folio_0.3.13_x64-setup.exe`、`Folio_0.3.13_x64-setup.exe.sig`，并更新 `latest.json`、`SHA256SUMS.txt`、`release-receipt.json`；既有旧版安装器/签名保留在同一个 Release 下。每个验证 run 的 `desktop` job 还会上传 Actions artifact `folio-desktop-<run_id>`，只用于读回/验收，不等同公开发布。
- 更新源 / 更新清单及地址：`https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed`；应用内 updater 读取 `https://github.com/Ck-epsilon/aura-folio/releases/download/folio-desktop-feed/latest.json`。仓库内 `folio-desktop/src-tauri/tauri.conf.json` 与 `folio-desktop/src-tauri/src/updater.rs` 指向同一地址。
- 发布后读回核验步骤：
  1. `gh run view <run-id>` / Actions 日志确认 `desktop` job 与 `publish` job 全部成功，`headSha` 为正式 tag 提交；核对版本、测试与装配步骤。
  2. `gh release view folio-desktop-feed --repo Ck-epsilon/aura-folio` 确认 `Folio_0.3.13_x64-setup.exe`、对应 `.sig` 存在，`latest.json` 的 `version` 为 `0.3.13`，`release-receipt.json.sourceCommit` 为正式 tag 提交。
  3. 将公开 assets 下载到隔离目录（保留旧版资产），用 `node folio-desktop/scripts/verify-release.mjs --directory <目录> --version 0.3.13` 校验哈希、版本、签名与清单；独立核对安装器 SHA-256 与 `release-receipt.json`、`SHA256SUMS.txt` 一致，不能把旧版资产或本地测试签名当新证据。
  4. 读回公开 `latest.json` 的 URL/signature/version 与 `.sig` 字节一致，确认未覆盖/移动旧 release 与旧 tag；记录结果到 `RELEASE.md`。
- 用户入口的更新验收方式：普通已安装用户从托盘“检查更新…”接收并确认更新（安装版也会在启动后及每 6 小时只读检查并在主视图主动提示），或从公开 Release 手动下载签名安装器；本机当前运行已发布的 0.3.12，本次发布不自动升级本机；用户另行明确授权本机升级时，须先制作新的静止快照并在升级后完成安装包/实启/数据读回验收。未完成用户验收前只写“已发布，待用户更新验收”。

## “进行发布”的授权范围

- 用户在当前 main 集成会话说“进行发布”时，允许执行的标准动作：修改并提交版本号、发布说明与随包/发布文档（发布元数据）；更新并提交 `RELEASE_PROFILE.md` 与本版 `RELEASE.md`；把发布所需提交 push 到 `origin` 的 `main`；创建并推送本次正式 tag；按标准入口触发已登记的验证/发布 workflow；下载并核验公开资产；读回公开更新源并回写记录；按另行明确的本机升级授权执行静止备份与生产机升级。
- 不得自动执行的动作：修改产品行为/依赖/构建脚本；合并未经此次授权的功能分支或解冲突；force push；移动/删除旧 tag 或旧 Release；改签名密钥、仓库权限、分支保护或 secret；覆盖已签名二进制；跳过失败或未读回的发布；未取得明确同意时发起第三次 V。
- 需要再次确认的例外：V2 后仍有阻断、发布读回不一致需重发、需改签名/权限/发布基础设施、发布工作流失败后超出本档案的自动重试条件、对已发布 Release 做非新增式修复。

## 回滚

- 上一版可用的产物 / 版本 / tag：上一公开版本 **0.3.12**（tag `folio-desktop-v0.3.12` 指向 `0df96062482bd00a788c13301fedf4ddedefa5a5`；`release-receipt.json` 记录 `sourceCommit` `0df96062482bd00a788c13301fedf4ddedefa5a5`，安装器 `Folio_0.3.12_x64-setup.exe` 37,355,115 bytes，SHA-256 `bbf00ec6d43d85ab712fcaa2bb98b56d9a5efd38cdc4d1dcac6686948f6c5e60`，仍在 `folio-desktop-feed` Release）。
- 回滚步骤：保留 0.3.13 Release、tag 与历史收据不重写；需要回退时使用保留的 0.3.12 签名安装器重装并核对版本/哈希/收据；是否把公开 `latest.json` 回退到 0.3.12 是额外发布决定，需再次确认。生产机的本轮回滚使用新做的静止快照恢复旧 Folio 安装目录、DSH 配置/用户会话、DSH 包与 shim、注册表和 junction，再启动旧版验证；不能只回滚安装包而留下新 DSH 数据。
- 是否已在隔离环境验证过回滚：0.3.13 尚未验证；此前 0.3.6→0.3.7 的本机回滚演练是历史证据，不能替代 0.3.13 的新静止快照和三数据域回滚验收。
