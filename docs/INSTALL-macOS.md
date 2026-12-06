# macOS 安装说明（未签名版）

产物来自 `electron-builder` 的 zip；**没有签名、没有公证**。下面的步骤就是绕过 Gatekeeper 的全部操作，不需要开发者账号。
产品定位与隐私边界见同目录的 [PRODUCT.md](PRODUCT.md)；两个平台的差异只在安装/卸载与系统提示，首次启动流程相同。

## 1 前置

- macOS（Apple Silicon 或 Intel）。按 CPU 选包：Apple Silicon（M 系列）用 arm64，Intel 用 x64。
- **Node ≥ 24.9.0**（dsh 0.2.2 系列的运行要求）。
- **dsh 已全局安装**，并且 `dsh --version` 能在终端里跑通：

  ```bash
  # 先看包内基线：AuraFolio.app/Contents/Resources/app/known-good.json 的 dsh 字段
  npm install -g @deepseek-ai/dsh@<known-good 里的 dsh 版本>
  dsh --version
  ```

  GUI 应用不继承终端 PATH，启动器会通过登录 shell（`/bin/zsh -lc`）解析 `dsh` 的位置，所以 npm 全局目录也能找到。
  版本与基线不符时启动器会弹「AuraFolio 版本不匹配」并给出安装命令；**不要**用裸 npm 包升级到缺前端产物的 dsh 版本（见仓库 `docs/DELIVERY.md` §4）。
- **pnpm 可用（首次启动必需）**。启动器首次初始化会让 dsh 把随包插件链接进 `aurafolio` profile，这条命令（`dsh plugin add`）由 dsh 转发给 pnpm；只有 Node 与 dsh、没有 pnpm 的机器会停在「初始化失败」。启动器会通过登录 shell 解析 `dsh`，并把登录 shell 的 PATH 一并交给 dsh，所以终端里能用的 pnpm 在应用里也能用。先确认：

  ```bash
  npm install -g pnpm
  # 或者用 Node 自带的 corepack：
  corepack enable pnpm
  pnpm --version
  ```

  启动器遇到缺 pnpm（dsh 退出码 127）时，弹窗会直接给出上面的安装命令。
- 手机远程（可选）的网络要求与 Windows 相同，见 [INSTALL-windows.md](INSTALL-windows.md) §5。

## 2 安装

1. 从仓库的 **Releases** 页面取对应架构的 zip。CI 在每次 `main` 构建后用 `gh release` 发布**预发布**，标签形如 `ci-mac-<commit-sha>`（就是工作流里的 `github.sha`，40 位十六进制）；资产就是下面两个文件名：
   - Apple Silicon 用 `AuraFolio-<ver>-mac-arm64.zip`；
   - Intel 用 `AuraFolio-<ver>-mac-x64.zip`。

   在仓库克隆里也可以直接用命令行取（`<sha>` 换成该标签里的提交号）：

   ```bash
   gh release list --limit 20                     # 找最新的 ci-mac-<sha> 预发布
   gh release download ci-mac-<sha> --pattern 'AuraFolio-*-mac-arm64.zip'
   ```

   构建产物只通过 Releases 分发，**不再**上传到 Actions artifacts（该账号的 artifact 配额会让上传失败），所以不要用 `gh run download` 找 zip。
   解压后把 `AuraFolio.app` 拖进 `/Applications`。
2. 首次运行前，清掉 quarantine 标记（终端）：

   ```bash
   xattr -dr com.apple.quarantine /Applications/AuraFolio.app
   ```

3. 双击打开。若仍提示「无法验证开发者」：右键 → 打开 → 再点「打开」，或到
   系统设置 → 隐私与安全性 → 点「仍要打开」。

Apple Silicon 上如果提示「已损坏」，说明包内的可执行文件缺少有效签名；按第 2 步清理后仍失败时请反馈（这是打包侧的 ad-hoc 签名问题，不是你的操作问题）。

zip 内的 `AuraFolio.app/Contents/Resources/docs/` 同样有本说明、`PRODUCT.md` 与 `THIRD-PARTY.md`，不依赖仓库即可阅读。

**包内已含 cloudflared**：`AuraFolio.app/Contents/Resources/cloudflared/darwin-arm64/cloudflared`（Intel 包为 `darwin-x64`），许可证 Apache-2.0，见 `THIRD-PARTY.md`。CI 在打包前对副本做 ad-hoc 签名（`codesign --force --sign -`），打包后再对 `.app` 内的同一文件做 `codesign --verify --strict` 校验。

## 3 首次启动

与 Windows 相同：选 home → 建 `aurafolio` profile → 安装随包插件 → 拉起 dsh → 开窗口。
完整流程与 home 规则见 [INSTALL-windows.md](INSTALL-windows.md) §3。macOS 侧补充：

- `%USERPROFILE%\.dsh` 对应 `~/.dsh`；回退 home 在 `~/Library/Application Support/AuraFolio/dsh-home`。
- 启动器数据（日志、窗口状态、回退下载的 `cloudflared`）在 `~/Library/Application Support/aurafolio-launcher/`。
- 关窗 = 收进菜单栏托盘；真正退出用托盘菜单的「退出」。
- 任务栏注意力提示用 Dock 角标（红色 ●）代替 Windows 的 overlay 图标。

## 4 手机远程

入口：侧栏「手机远程」→ 开启手机访问。链路与网络要求两个平台一致：
`手机 → Cloudflare 隧道 → 本地代理(127.0.0.1) → dsh`，需要外网 HTTPS 443 到 `*.trycloudflare.com`。

`cloudflared` **已随包提供**，首次开启**不需要下载**；只有包内副本缺失、过小或不可执行时，才回退到从 GitHub Releases 下载（日志 `remote: downloading cloudflared`）。

**macOS 拒绝子进程时**：包内 cloudflared 已在 CI 做 ad-hoc 签名，但覆盖安装的旧包可能仍带 quarantine 标记。先对整个应用清一次：

```bash
xattr -dr com.apple.quarantine /Applications/AuraFolio.app
```

只清子进程也可以（Intel 包把 `darwin-arm64` 换成 `darwin-x64`）：

```bash
xattr -d com.apple.quarantine "/Applications/AuraFolio.app/Contents/Resources/cloudflared/darwin-arm64/cloudflared"
```

仍失败时可在终端自查签名，并把输出附在反馈里：

```bash
codesign --verify --strict "/Applications/AuraFolio.app/Contents/Resources/cloudflared/darwin-arm64/cloudflared"
codesign -dv "/Applications/AuraFolio.app/Contents/Resources/cloudflared/darwin-arm64/cloudflared"
```

**授权边界**：任何拿到二维码/链接的人都能操作这台机器；把它当密码保管，不用时立即「断开手机访问」。详见 [INSTALL-windows.md](INSTALL-windows.md) §5。

## 5 卸载

1. 托盘 → 退出（确认 `AuraFolio` 不在活动监视器里，也没有残留的 `dsh`）；
2. 删除 `/Applications/AuraFolio.app`。

可选清理（不影响系统）：

- `~/Library/Application Support/aurafolio-launcher/`：启动器日志、窗口状态、缓存、回退下载的 `cloudflared`（包内副本随 `AuraFolio.app` 一起删除）；
- `~/Library/Application Support/AuraFolio/dsh-home/`：**只有**在没用过 `~/.dsh` 的回退 home 时才存在，删掉会丢失该 home 的会话。

**不要**顺手删 `~/.dsh`：那里面是你的 DSH 会话、凭据和插件配置。

## 6 故障排查

先看日志：

- 启动器：`~/Library/Application Support/aurafolio-launcher/launcher.log`（超过 5 MB 轮转为 `launcher.log.1`）；
- dsh Host：`~/.dsh/logs/startup-*.log`（回退 home 时在 `~/Library/Application Support/AuraFolio/dsh-home/logs/`）。

症状与处理与 Windows 相同（版本不符、已有 dsh 在运行、重连页、手机远程失败、端口被占用），见 [INSTALL-windows.md](INSTALL-windows.md) §8；把日志路径换成上面的 macOS 路径即可。

缺 pnpm 是第一启动最容易被忽略的一条：启动器弹「初始化失败」并在日志写出 `pnpm was not found`（dsh 退出码 127）时，按 §1 的 `npm install -g pnpm`（或 `corepack enable pnpm`）装好再重启，弹窗里也有同样的命令。

## 7 已知差异

- 任务栏注意力提示：macOS 用 Dock 角标（红色 ●）代替 Windows 的 overlay 图标。
- 托盘图标在菜单栏显示为彩色图片，未做 Template 适配（深浅色菜单栏下观感一般）。
- 未做自动更新；升级 = 退出后用新 zip 替换 `/Applications/AuraFolio.app`（保留 `~/Library/Application Support/` 与 `~/.dsh`）。
- 未做公证：每次分发新版本，接收方都要重复一次 §2 第 2 步。包内 `cloudflared` 为 ad-hoc 签名（非公证），覆盖安装后若子进程被拒，按 §4 清一次 quarantine。

## 8 构建（在有 macOS 的机器或 CI 上）

```bash
cd launcher
npm ci
# 先准备随包 cloudflared（CI 自动执行；产物不进 git）
node ../scripts/prepare-cloudflared.cjs darwin-arm64 darwin-x64
# 每个副本必须在打包前 ad-hoc 签名，打包后 CI 会再验一次
codesign --force --sign - ../launcher/assets/cloudflared/darwin-arm64/cloudflared
codesign --force --sign - ../launcher/assets/cloudflared/darwin-x64/cloudflared
npx electron-builder --mac --arm64 --x64 --publish never
```

在一个 runner 上同时交叉打出两个架构（Electron 自带交叉打包）。产物在 `dist/installers/`，
electron-builder 的默认名是 `AuraFolio-<ver>-arm64-mac.zip` 与 `AuraFolio-<ver>-mac.zip`；
CI（`.github/workflows/build.yml`）会把它们重命名为发布名 `AuraFolio-<ver>-mac-arm64.zip` / `AuraFolio-<ver>-mac-x64.zip`。
文档由 `launcher/package.json` 的 `extraResources` 自动进入 `Contents/Resources/docs`，构建后无需手工拷贝。
