# Folio Desktop 0.3.12

这是 Folio Desktop 0.3.11 之后的一次公开更新。Folio 继续作为官方 DeepSeek Harness（DSH）Web 的 Windows 桌面入口：官方 Host 负责对话、工具、权限、会话、模型和插件加载，Folio 负责桌面窗口、生命周期、托盘、手机通路、更新与随包增强。本版保持与 **DSH 0.4.0-rc.2** 的精确兼容配对不变，不修改 DSH 宿主布局、主题边界或产品依赖。

## 输入层

- **「整理」更名为「说AI话」，恢复补全未说出口提示词的职责。** 输入区工具栏、弹窗、设置页、提示词、locale 与随包文档统一使用「说AI话」（英文 Speak AI）；内部包名 `@aurafolio/terminologize`、插件 id、`/auraf-terminologize` 路由与 `tidy` phase 保持不变。它在当前任务边界内补全用户没说出口、没想到的提示词，写成 AI 助手更容易执行的完整请求；护栏是不改变目标对象、任务类型与交付物类别，不新增目标或交付物，不编造事实，不替用户做价值取舍。仍是单次模型调用；空草稿或仅图片时按钮置灰，结果可预览修改，接受后整段替换输入框草稿且不自动发送，不读取或依赖工作区笔记。
- **历史读取覆盖全部可见正文，并由 Host 程序按草稿相关性排序。** 当前会话的全部可见用户与助手正文轮次都进入候选，不按相关性阈值筛除；Host 用确定性词元重合（中英文停用词、中文 Han 双字 bigram、词频对数加权）从高到低排序，同分时较新轮次优先。保留 12000 码点总预算、200 轮上限、每轮每条约 2000 码点裁剪、4000 码点摘要预算与历史图片数量 / 字节限制；超出时按相关性省略低相关轮次。历史标签同时给出相关性序号与原第 N 轮（如 `[历史 1 · 原第 1 轮 · 用户]`），历史图片随相关性顺序；提示词与历史头明确排序由程序完成，不交给模型自行排序。历史只作理解背景，不把历史中的新目标带入结果。
- **预填改为两条可选择的下一句候选，并修复宿主召回历史。** 预填只读取上一条助手最终回答正文，生成两条不同候选，默认选中第一条；空输入框聚焦时用 ↑/↓ 选择，按 Tab 或点击 ↑ 按钮发送选中项并立即隐藏，鼠标点击某条仅选中并保留输入焦点。对已接管的 ↑/↓/Tab 同时阻止默认行为与冒泡，避免官方 Lexical 输入框继续召回上一条用户消息、导致预填消失；Shift 组合、输入框外与输入法组合期间保持原生行为。仍不读取用户上一句、完整历史或工作区笔记，不读取也不改写输入框草稿，不回填草稿，发送后不闪回旧建议。

## 包版本与验证

- 本版桌面壳为 `0.3.12`；随包插件版本与 0.3.11 相同：`@aurafolio/bundle`、`@aurafolio/cardea`、`@aurafolio/core`、`@aurafolio/rail`、`@aurafolio/settings`、`@aurafolio/terminologize`、`@aurafolio/theme`、`@aurafolio/tools` 为 `0.1.4`，`@aurafolio/handoff` 为 `0.2.0`，`@aurafolio/alignment`、`@aurafolio/favilla`、`@aurafolio/notes`、`@aurafolio/prefill` 和 `@aurafolio/dafeiyu` 为 `0.1.0`。
- 候选上的定向验证：说AI话 Node 测试 **51/51**、预填 **34/34**；9 个改动 JS 文件 `node --check` 通过；`test-sound.cjs` 与 Favilla **13/13**、handoff 预设回归通过；10 个 JSON / 证据文件可解析；`git diff --check` 通过；7 份相关 Markdown 的 141 个本地链接缺失 0。候选提交前的隔离影子 DSH 0.4.0-rc.2 + 真实 Chrome + 本地 mock 验证 **93 项检查全部通过**，4 轮会话实际发送历史顺序为原第 **1 → 4 → 3 → 2** 轮、全部正文保留；证据见 [影子验证记录](../docs/evidence/2027-01-02-input-layer-shadow-verification.md)。这些影子检查在提交前工作树上执行，未在合并后的 main 或 Tauri 安装包上重跑。
- 正式发布版本的测试、签名、装配与公开读回以 `.github/workflows/folio-desktop-feed.yml` 在准确标签 `folio-desktop-v0.3.12` 上的运行和 `folio-desktop-feed` 清单为准。
- 验证边界：未接入真实外部模型 Provider，未验证「说AI话」的真实改写质量、预填候选质量、延迟、token 成本，也未验证模型是否遵守程序给定排序说明；影子验证使用本地确定性 mock 与独立 DSH Web 页面，未验收 Tauri/WebView2 安装包、设置热重载或历史图片的真实 Provider 重试路径。
- 更新器签名是 Tauri updater minisign，不是 Windows Authenticode，SmartScreen 仍可能显示未知发布者。自动化验证与隔离环境不能替代真实 Windows 麦克风/扬声器回声环境与真实 DSH 模型/语音 provider 的端到端验收，也不替代真实多显示器与 DPI、启动过渡性能门禁、真实 GPU/WebView 端到端、真实手机/公网链路、UAC 或不同机器上的安装验收。
