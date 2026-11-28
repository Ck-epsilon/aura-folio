# macOS 安装说明（未签名版）

产物来自 `electron-builder` 的 zip；**没有签名、没有公证**。下面的步骤就是绕过 Gatekeeper 的全部操作，不需要开发者账号。

## 1 前置

- 已安装 Node ≥ 24 和 dsh：`npm i -g @deepseek-ai/dsh@0.2.2-rc.5`
  - 注意：**不要用裸 npm 包升级到 0.2.3-alpha.2**——该版本缺前端产物，装完是空白页（见 `DELIVERY.md` §4）。
- `dsh --version` 能在终端里跑通。

## 2 安装

1. 从仓库的 Actions 页面（或 `gh run download <run-id>`）取对应架构的 zip：
   - Apple Silicon（M 系列）用 `AuraFolio-*-arm64-mac.zip`；
   - Intel 用 `AuraFolio-*-x64-mac.zip`。
   解压后把 `AuraFolio.app` 拖进 `/Applications`。
2. 首次运行前，清掉 quarantine 标记（终端）：
   ```bash
   xattr -dr com.apple.quarantine /Applications/AuraFolio.app
   ```
3. 双击打开。若仍提示“无法验证开发者”：右键 → 打开 → 再点“打开”，或到
   系统设置 → 隐私与安全性 → 点“仍要打开”。

Apple Silicon 上如果提示“已损坏”，说明包内的可执行文件缺少有效签名，按第 2 步清理后仍失败时请反馈（这是打包侧的 ad-hoc 签名问题，不是你的操作问题）。

## 3 首次启动做什么

与 Windows 相同：选择 DSH home → 建 `aurafolio` profile → 安装 7 个插件 → 启动 dsh → 开窗。
启动器会在登录 shell 里解析 `dsh` 的位置（GUI 应用不继承终端 PATH），所以 dsh 装在 npm 全局目录也能找到。

## 4 已知差异

- 任务栏注意力提示：macOS 用 Dock 角标（红色 ●）代替 Windows 的 overlay 图标。
- 托盘图标在菜单栏显示为彩色图片，未做 Template 适配（深浅色菜单栏下观感一般）。
- 未做自动更新；升级 = 替换 `/Applications/AuraFolio.app`。
- 未做公证：每次分发新版本，接收方都要重复一次第 2 步。

## 5 构建（在有 macOS 的机器或 CI 上）

```bash
cd launcher
npm ci
mkdir -p build
sips -z 512 512 assets/folio-plate-256.png --out build/icon.png   # icns 源图
npx electron-builder --mac --publish never
```

产物在 `dist/installers/`。Windows 侧命令相同，把 `--mac` 换成 `--win`。
