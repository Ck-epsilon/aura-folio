# AuraFolio 状态（唯一状态真源）

## 当前（build 22 + 一键切换脚本）

- **一键切换** `scripts/switch-to-aurafolio.ps1` + `.cmd`（`evidence/M6j-switch-script.md`）：
  停掉正在跑的 dsh Host → 启动 AuraFolio → 等窗口；带 `-DryRun` / `-Restart`；
  AuraFolio 已在跑时默认不动。已验证 `-DryRun` 与 cmd 包装，破坏性路径未实测。
- **项目栈**（build 22）：40px 单行卡 + 纸堆边 + 页码 `36 / 41` + 最新会话左侧品牌色条
  （`evidence/M6i-rail-layout.md`）。
- 需要重启应用才生效（`dist/AuraFolio` 已打包）。

## 上一轮（build 21）

## 上一轮（build 20）

- **已修复"打不开"**（`evidence/M6h-patch-arg-break.md`）：build 19 把 `--patch` 放在
  `--no-open/--port` 之后，dsh 把它当应用参数 → `error: unknown option '--patch'` → Host
  秒退 → 启动器无限重连。现移除 `--patch`，启动命令回到已验证形式。
- **工具开关按用户要求搁置**：设置页「工具」区已删、控制面不再启动、遗留 patch 文件已删。
- **保留**：模型命名（`deepseek-flash`）、窗口标题 `AuraFolio · 会话名`（重复前缀已修）。
- **计划 A 不做**：预设层 CRUD 设计仅留讨论稿。

## 上一轮（build 19）

- **用户三条**（`evidence/M6g-model-title-tools.md`）：
  1. 模型名 → profile 里覆盖 `llm-deepseek.models` 的 `name: deepseek-flash` + 默认模型
     `reasoningEffort: max`（dump-config 校验通过，Host 重启生效）；
  2. 窗口标题 → 监听 `page-title-updated`，显示 `AuraFolio · 会话名`；
  3. 工具开关 → 启动器控制面 `127.0.0.1:1837` + `tools.json` + `tools.patch.yml` + 设置页开关；
     **但查清：会话工具由 agent preset 决定，顶层 disable 对 preset 挂载的工具无效**，
     office/schedule/cordis 连行都找不到。预设层改造是下一步设计决策。

## 上一轮（build 18）

- **自查修复（不是用户提的）**：见 `evidence/M5f-self-audit.md`
  1. 卡片堆里被压住的卡片仍是 Tab 停靠点 → `tabIndex=-1` + `aria-hidden`（实测 focusable=1）
  2. 独占守卫会被自己上次崩溃留下的 host 误触发 → 先回收自家残留再判外部
  3. `cleanupStale` 按命令行批量杀，可能误杀在用的 host → 改为按记录 pid + 命令行核对
  4. 每次启动都重跑包安装 → 六包已链接则跳过
  5. "已有 dsh 在运行"页是死胡同 → 托盘加「重新检测并启动」
  6. `formatRelative` 把 47 小时前说成「昨天」→ 改按日历日（9 用例全过）
- **新增测试页**：`preview/rail-wheel-test.html`、`preview/core-relative-test.html`。

## 上一轮（build 16）

- 用户反馈三项已按机制根因修复，详见 `evidence/M5e-rail-deep-fix.md`：
  1. 侧栏图标忽略 owner 的 `size` → 已按 `{size, active}` 渲染；
  2. 滚轮下滑带动面板 → React 的 wheel 是 passive，改为原生 `{passive:false}` 监听；
  3. 折叠"失效" → 项目头整行单击即切换（原来只有双击/12px 小箭头）。
- 对齐策略改为"继承 owner 的 inset"，面板不再自己加横向内边距。
- 打包脚本改为只替换 app/ 与 packages/（运行中的应用会锁住 runtime）。
- 冒烟测试：core/theme/rail/tools/settings 五个 client bundle 均能加载并导出 `{inject, apply}`。

## 生效方式

托盘菜单「退出」→ 重新双击 `AuraFolio.cmd`。客户端 bundle 的 revision 只在 Host 启动时
重算，刷新页面不够。

## 诚实标注

面板的渲染与交互未做真机验证：用户已在应用内（唯一 host），浏览器桥不可用，第二 host 会被
独占守卫拦下。机制层面的根因与改法已写明；若仍有偏差，需要一张"项目栈打开状态"的截图定位。

## 里程碑

| 里程碑 | 状态 |
|---|---|
| M0–M2 | ✅ |
| M3 左栏 | 🟡（面板主体完成；本轮修对齐/滚轮/折叠） |
| M4 设置 | ✅ |
| M5 启动器 | ✅（独占守卫、托盘、home 策略） |
| M6 交付 | ✅（打包、升级演练、验收表） |

## 坑列表（补充）

13. React 的 `onWheel` 在根监听器上是 passive：`preventDefault` 无效，必须原生绑定。
14. 槽位 ownerProps 必须读（`size`/`active`），写死尺寸就是对齐问题的来源。
15. 运行中的 Electron 会锁住 `runtime/`：打包只能替换 `app/` 与 `packages/`。
