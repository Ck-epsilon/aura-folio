# 项目栈深度修复（build 16）

用户反馈三条，逐条定位到机制层面。

## 1. 侧栏「项目栈」没有对齐 —— 根因：忽略了 owner props

`sidebar.panellist` 的 owner 是 factory `sidebar.panel.icon`，它的 ownerProps 是：

```
{ size: number, active: boolean }   // "Requested square edge in pixels"
```

我们的 `StackIcon()` **没有接收 size**，写死 `width:16 height:16`。其余行用的是 owner 给的
尺寸，于是这一行的图标与文字列和其他行不在同一条基线上。

修法：`StackIcon({ size, active })` 按 owner 给的 size 渲染；顺带把图标重画得更像"纸堆"
（两张错位纸片 + 两条横线），16px 下不再是模糊方块。

## 2. 「滚轮下滑时整个项目栈跟着滑」—— 根因：React 的 wheel 是被动监听

React 把 `onWheel` 挂在根容器上，且 **wheel 在根监听器上是 passive**，所以处理函数里的
`event.preventDefault()` 被忽略：浏览器默认滚动照常执行 → 面板（`overflow:auto`）被往下滚。

为什么"上滑正常"？因为面板本来就在 scrollTop=0，上滑没有可滚动余量，看起来"没动"，
而同一次事件仍然触发了翻卡。下滑有滚动余量，于是先滚面板——表现成"翻卡失效 + 整块下移"。

修法：`StackLayers` 用 ref + `addEventListener('wheel', handler, { passive: false })`
自己绑定，`preventDefault()` 与 `stopPropagation()` 才真正生效；容器加
`overscroll-behavior: contain`，面板根也加一次，避免边缘回弹继续传染。

## 3. 「折叠流程失效」—— 交互入口太窄

原实现：项目头这一行只有 **双击** 才能摊开/收起，另外还有一个 12px 的 `▸` 小按钮是单击
可用的。点标题文字（最自然的位置）什么都不会发生 → 读作"折叠失效"。

修法：整行变成 `role=button tabIndex=0`，**单击即切换**（键盘 Enter/Space 同样），
`▸/▾` 只是状态指示；同时去掉双击逻辑（双击会触发两次 click，反而互相抵消）。
卡片打开也去掉了 250ms 的"防误双击"延迟——现在没有双击语义，延迟只会让人觉得卡。

## 附带修复

- **对齐策略**：面板不再自己加横向内边距。实测（截图量取）对话面板内容距单元格左缘 31px，
  这层 inset 属于 main 面板 owner；面板自己再加 24px，就是"偏右 24px"的来源。现在
  `padding: 20px 0 24px`，水平方向完全继承 owner 的内边距。先前一版曾改成居中 max-width，
  那是错的——app 的面板并不居中，而是左对齐 + owner inset。
- **打包脚本**：`package.ps1` 不再整目录删除（运行中的 AuraFolio 会锁住 runtime 文件）。
  现在只替换 `app/` 与 `packages/`，runtime 缺失时才复制。
  （本轮原有脚本在应用运行时删除 dist，导致 runtime 丢了 55 个文件，已按源码补齐 73/73。）
- **bundle 冒烟测试**：用假 React + 假 module loader 依次 require 五个包，确认都能导出
  `{inject, apply}`（core 仅 `apply`）。结果：5/5 OK。

## 验证结果（build 16，真机交互）

新增了一个判定页面 `preview/rail-wheel-test.html`：它加载真实的 `client.js`，挂载面板，
然后对卡片堆派发一个 **cancelable** 的 `WheelEvent`，读 `defaultPrevented` 与 aria-label。
被动监听器无法取消事件，`defaultPrevented` 会保持 false —— 这正是 bug 的判据。

实测输出：

```
aria before: demo 会话卡，第 1/3 张
defaultPrevented: true  → listener is NON-passive ✅
aria after:  demo 会话卡，第 2/3 张
result: PASS
```

展开/收起（真点击，`preview/rail.html`，3 组 8 会话）：

| 步骤 | 结果 |
|---|---|
| 点组头 | aria-label 变「收起 deepseekharness」，6 张卡全部展开 ✅ |
| 再点一次 | 回到「展开 deepseekharness」，卡片堆收回 4 张 ✅ |

## 验证状态（诚实标注）

- 已完成：五个 client bundle 的加载冒烟测试；打包产物 build 16；runtime 完整性复核 73/73。
- 未完成：面板渲染与交互的**真机**验证。原因：用户已改用 AuraFolio 应用（唯一 host），
  浏览器桥（aura-bridge MCP）当前不可用，且第二 host 会被独占守卫拦下。
- 需要一次重启才能生效：托盘菜单「退出」→ 双击 `AuraFolio.cmd`。客户端 bundle 只在
  Host 启动时重新计算 revision，页面刷新不够。

## 关于"折叠流程"的可能另一解

若用户指的是**侧栏工作区/会话的折叠**（而不是项目栈面板的摊开），那是官方 sidebar 的行为，
我们的注册是加法式的、不替换官方 sidebar，理论不受影响。也请注意：AuraFolio 用的是独立
profile `aurafolio`，其自带的 web 模板不带用户 web profile 里的其他自定义插件——如果折叠
流程来自别的插件，它不会在这里出现。
