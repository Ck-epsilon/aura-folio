# AuraFolio 交付说明

> 一页读完：交付了什么、怎么用、验证到什么程度、还剩什么。

## 1 产物

| 产物 | 位置 | 说明 |
|---|---|---|
| 便携包 | `dist/AuraFolio/` | build 10 · electron 33.4.11 · 268.1 MB · `AuraFolio.cmd` 启动 |
| 客户端插件 | `packages/`（6 个） | theme · core · rail · tools · settings · bundle |
| 启动器源码 | `launcher/` | Electron 主进程（自举 / 窗口 / 进程树 / 托盘 / 单实例 / 版本门禁） |
| 打包脚本 | `scripts/package.ps1` | 源码 → dist 的唯一路径（含 build 号与 build-info.json） |
| 文档 | `docs/` | 验收表 · 兼容映射 · 内层循环 · 状态真源 |
| 证据 | `evidence/` | 每个里程碑的实测记录与截图路径 |

## 2 怎么用

1. 双击 `dist\AuraFolio\AuraFolio.cmd`；
2. 首次启动自动：选 home（有 `%USERPROFILE%\.dsh` 就共享）→ 建 `aurafolio` profile →
   安装 6 个插件 → 拉起 dsh → 开窗。**无浏览器、无 URL、无端口选择**；
3. 首次使用需登录（沿用 home 里的凭据，或在应用内设置里填 Key）；
4. 侧栏多出 **项目栈**：项目即纸堆、会话即卡片，滚轮/方向键翻卡（仅预览），单击开顶卡，
   双击或 ▸ 摊开全部；
5. 设置 → **AuraFolio**：主题（跟随系统/浅色/深色）、卡片层数、动效、诊断（版本/端口/build）。

## 3 验收现状（详见 `docs/acceptance.md`）

| D | 状态 | 一句话 |
|---|---|---|
| D1 一条命令装齐 | ✅ | 打包产物在全新 home 自举完成（`evidence/M6-D8.md`） |
| D2 双击即可对话 | 🟡 | 窗口/登录态链路已证；**"真实对话"需你在有凭据的 home 里点一次** |
| D3 工具卡 + 左栏形态 | 🟡 | 工具卡 ✅；左栏为**加法式「项目栈」面板 + 侧栏入口**（官方 `sidebar` 只给 3 个 props 且内置座位随替换消失，见 `evidence/M3-contract.md`） |
| D4 无孤儿 + 崩溃恢复 | ✅ | 关窗 1s 归零；kill dsh 1s 退避重启 + 本地重连页 |
| D5 升级演练 | ✅ | rc.5 → 0.2.3-alpha.2：15 条指南 0 命中、代码 0 改动；发现 npm 包缺前端产物、Node 下限 24.22.3（`evidence/M6-upgrade-drill.md`） |
| D6 文档 | ✅ | README + docs/* |
| D7 证据包 | ✅ | evidence/ 全量 |
| D8 全表终跑 | ✅ | 打包产物 build 10 全流程（`evidence/M6-D8.md`） |

## 4 必须知道的四件事

1. **不要用裸 npm 包升级 dsh**：`0.2.3-alpha.2` 的 npm 包缺 `dsh-web-frontend/dist`，装完是空白页；
   升级要走含前端产物的分发物，且 Node ≥ 24.22.3。
2. **同一 home 不要同时开浏览器版 `dsh web` 与 AuraFolio**（存储争用）。
3. **硬杀启动器**会留下 dsh，下次启动自动清理（`cleanupStale`）。
4. **验证先看 build 标记**（设置页底部），否则可能在测旧副本。

## 5 已知未做（非阻塞）

- 深链 `auraf"..."://` 已注册，但只聚焦窗口，未按 `cwd` 路由；
- 项目栈未做虚拟化（大量会话时按需再加）；
- 安装器/代码签名未做（当前为便携目录）；
- 打包体积 268 MB（Electron 运行时为主），高于原始设想 150 MB。

## 6 复验命令（照抄可跑）

```powershell
# 打包产物
E:\workspaces\aura-folio\dist\AuraFolio\AuraFolio.cmd

# 源码安装
$r = 'E:\workspaces\aura-folio\packages'
dsh plugin --profile aurafolio add "$r\core" "$r\rail" "$r\tools" "$r\theme" "$r\settings" "$r\bundle"

# 回滚
dsh plugin --profile aurafolio remove '@aurafolio/bundle'
```

## 7 跨平台打包（B 方案）

- **一个适配层**：launcher/platform/{index,win32,darwin}.js 承担全部平台差异——启动 dsh、杀进程树、扫描其它 Host、注意力提示、home/app-data 目录。主进程不再出现 cmd / powershell / USERPROFILE / APPDATA / setOverlayIcon。
- **路径统一为 /**：rail 的文件操作走 joinPath()，Windows 与 macOS 都能解析；brief 里也不再出现机器绝对路径（工具链表改成 scripts/...）。
- **打包交给 electron-builder**（launcher/package.json 的 uild 字段）：
pm run dist:win / 
pm run dist:mac，产物在 dist/installers/；packages/ 作为 xtraResources 进 esources/packages，主进程按 AURAFOLIO_PACKAGES → pp/../packages → esources/packages 顺序查找。
- **CI**：.github/workflows/build.yml 在 windows-latest 与 macos-14 上各出一份 zip（未签名），mac 图标用 sips 从 256 图放大到 512 作 icns 源图。
- **接收方说明**：mac 见 docs/INSTALL-macOS.md（quarantine 三步）；Windows 直接解压运行 AuraFolio.exe，SmartScreen 选“仍要运行”。
- **未验证**：本机没有 macOS 真机，darwin.js 只做了语法与接口冒烟；启动器的适配层要等下一次应用重启才真正生效（当前运行实例仍是旧主进程）。- **平台测试**：
ode scripts/test-platform.cjs 在两平台跑同一组断言——mac 的三个解析器（ps/lsof/进程树）、spawnHost（用桩 dsh 证明命令行到达 OS）、killTree（父进程+孙进程都要死）。Windows 上 6 项全过；mac 由 CI 跑。- **自检**：
px electron . --self-check 打印平台、home/app-data、packages 解析结果后退出——不启 dsh、不开窗，可用来验证打包布局。已实测：源码目录解析到 dist/AuraFolio/packages（继承 AURAFOLIO_PACKAGES），打包目录解析到 esources/packages。