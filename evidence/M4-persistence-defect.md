# M4 持久化：结论（已通过）

## 真正的根因（本轮查明）

前几轮“刷新就回到 dark”**不是缓存问题，也不是 Host 设置有问题**，而是：

- 验证用的 home（`%TEMP%\auraf-dist-home`）里，profile 的 6 个包链接指向
  `E:/workspaces/aura-folio/dist/AuraFolio/packages/*`（打包副本），
- 而我一直在改 `E:/workspaces/aura-folio/packages/*`（源码）。

所以那个页面从头到尾跑的都是**旧的 dist 副本**；`console.info` 又不在桥的采集范围（只收
error/warning），两条线索一起把方向带偏了。

## 修复与验证

1. 同步源码到 dist（`Copy-Item packages\* dist\...\packages`）。
2. 设置页加**可见 build 标记**（`build: 9`）与 `偏好: {...}` 诊断行——验证“新代码确实在跑”。
3. 固定端口 1830 保证 localStorage 的 origin 稳定；设置页点主题时先 `prefs.set({theme})`；
   主题插件启动时按 `prefs.theme` 恢复（有界重试 8×250ms，避免 Host 快照后到覆盖）。

实测（`auraf-dist-home` + `--port 1830`）：

```
诊断
AuraFolio v0.1.0
当前主题: dark
端口: 1830
偏好: {"railLayers":4,"motion":true}
build: 9              ← 新代码确认在跑
```

点「浅色」→ 刷新页面 → 像素采样：

| 采样点 | 值 | 含义 |
|---|---|---|
| 画布 (0.55w, 0.33h) | `#F7F4EE` | AuraFolio 纸白浅色 |
| 侧栏 (0.06w, 0.50h) | `#EFE9DE` | AuraFolio 浅色侧栏 |

即：**主题偏好在刷新后保持**。截图 `smwxu2ttt`。

## 沉淀的两条硬规则

1. **验证前先证明“新代码在跑”**：页面必须显示 build 标记；dist 分发副本与源码是两棵树，
   打包后要重新同步（否则验的是旧副本）。
2. **`console.info` 不算证据**：桥只采集 error/warning。

## 遗留

- 主题恢复依赖 localStorage + 固定端口；启动器回退到临时端口时偏好会重置（日志已明说）。
- 未验证：同一 home 下重启 Host（而非刷新页面）后偏好是否保持——localStorage 与端口不变，
  预期保持，留给下一轮 D8 全表复跑时一并确认。
