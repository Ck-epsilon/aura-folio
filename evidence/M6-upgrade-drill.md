# M6 升级演练（真实版本：rc.5 → 0.2.3-alpha.2）

> 上一版 `M6.md` 写的是 dry run（当时 npm 最新 = 基线）。本轮发现 npm 的 `alpha` 标签指向
> **0.2.3-alpha.2**，于是做了一次真实升级演练。

## 演练对象

| 项 | 值 |
|---|---|
| 起点 | `@deepseek-ai/dsh@0.2.2-rc.5`（本机基线） |
| 目标 | `@deepseek-ai/dsh@0.2.3-alpha.2`（npm `alpha` 标签） |
| 方式 | 装到隔离前缀 `%TEMP%\dsh-upgrade`，用同一个 AuraFolio profile 启动 |
| 机器 | Node **v24.15.0** |

## 指南通读（命中判定）

目标版本自带 `docs/upgrade-guide/`，从 rc.5 起的两个版本段共 **15 条**：

- `v0.2.3-alpha.1`：1 条 —— **Node.js 24.22.3 / 26.13.1 起**；
- `v0.2.2-rc.5`：14 条 —— 归档清理 / 压缩摘要预览 / CUA ×3 / action cards / list_agents /
  office 单技能 / 个性化推荐 bundle 移除 / 图片字节上限 / PTC REPL / SDK 时区 /
  `sessionQuery.inspectSession` 移除 / system-prompt integrations。

**对 AuraFolio 六个表面**（`theme.overrideTokens`、`shell.overlay`、`tool.call.toolview`、
`main`、`sidebar.panellist`、`settings.section`）的命中：**0 条**。
→ **代码改动文件数 = 0**。

基础设施命中 1 条：**Node 下限升到 24.22.3**，本机是 24.15.0。

## 真实启动结果（这是本轮最值钱的发现）

用新版本直接起同一个 profile：

```
node %TEMP%\dsh-upgrade\...\lib\bin.js --profile aurafolio --no-open --port 1831
→ 打印了 dsh web: URL，Host 日志干净
→ 页面空白：/assets/index-*.js、/assets/vendor-*.css、/plugins/??… 全部加载失败
```

根因（已核实）：**npm 包 `0.2.3-alpha.2` 的 `dsh-web-frontend` 没有 `dist/`**
（rc.5 安装里有 155 个文件，alpha.2 里 0 个）。也就是说：

> `npm i -g @deepseek-ai/dsh@0.2.3-alpha.2` 装出来的是一个**没有前端产物**的 web 界面。

进一步交叉验证：把 rc.5 的 `dist` 拷进 alpha.2 再启动 → 页面 HTML 能拿到，但应用仍不启动，
因为客户端的 release 身份（包版本 + commit）必须与 Host 一致，混版必然失败。

## 结论（D5 交付物）

1. **AuraFolio 代码对 0.2.3-alpha.2 是兼容的**（15 条指南 0 命中六个表面）。
2. **升级不能走裸 npm 通道**：alpha 包缺前端构建产物。升级必须用包含前端产物的分发物
   （官方安装器 / 源码 `pnpm build` 后的产物）。
3. **Node 下限**：24.22.3（本机 24.15.0 → 升级前必须先换 Node）。
4. 启动器侧动作：`known-good.json` 只在"能真正起页面"的版本上更新；版本不一致时告警不阻断。

## 下次升级的执行清单（已同步 docs/compat.md）

```
1. 拿到含前端产物的目标版本
2. 读 docs/upgrade-guide/v<当前>/ 命中六表面的条目（本轮 0 条）
3. 换 Node 到 >=24.22.3（或 26.13.1+）
4. 用新版本跑 docs/acceptance.md（先看 settings 的 build 标记）
5. 通过后更新 known-good.json 与本表
```

## 变更半径记录（供下次估算）

| 维度 | 本轮实测 |
|---|---|
| 指南条目 | 15 |
| 命中 AuraFolio 表面 | 0 |
| 代码改动文件 | 0 |
| 需要改的 profile 行 | 0 |
| 需要改的基础设施 | 1（Node 版本） |
| 升级阻断点 | 上游 npm 包缺 `dsh-web-frontend/dist` |
