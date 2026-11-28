# 用户报障复盘：「双击没反应」

## 现象

用户执行：

```powershell
PS C:\Users\cxk> E:\workspaces\aura-folio\dist\AuraFolio\AuraFolio.cmd
PS C:\Users\cxk>
```

窗口没出现。实测当时：

| 观察 | 值 |
|---|---|
| electron 进程 | 3 个，`MainWindowHandle = 0`（无可见窗口） |
| dsh 进程 | 1 个，`--profile aurafolio --no-open --port …` 已在跑 |
| 用户日常 GUI | pid 11912 @ :3080，正常 |

也就是说：启动器**成功**起了 dsh，但**窗口从未显示**。

## 根因（两层，都是真问题）

### 1. 窗口只在页面 ready 后才显示 → 失败时用户面对空气

`showWindow()` 用 `show: false` 建窗，等 `ready-to-show` 才 `show()`。若页面因为任何原因迟迟
ready 不了，用户看到的就是"双击没反应"。这一条本身就是 UX 设计缺陷。

### 2. 触发这次 ready 不了的原因：两个 Host 抢一个 home

当轮启动器默认 home = `%USERPROFILE%\.dsh`（共享会话/凭据），而用户的浏览器版 dsh 正跑在
同一个 home 上。**两个 Host 同 home/同机**会退化 API 网关：

```
新建会话失败：gateway/internal: client api: session/create failed:
  transport failure for /api/session/create: HTTP 403
```

A/B 实测确认这不是我们的插件造成的：

| 场景 | session/create |
|---|---|
| `aurafolio` profile + 隔离 home | 403 |
| **纯 `web` profile + 全新隔离 home**（零 AuraFolio 代码） | **403** |
| 用户日常 GUI（唯一 host） | 正常 |

→ 结论：**同机第二个 dsh Host 会让 `session/create` 返回 403**（同一族现象还有
`dynamicCordisRunner/*` 的 403）。所以哪怕窗口能开，用户也发不出消息。

## 修复（build 13）

1. **窗口立即可见**：启动即建窗并加载 `ui/starting.html`（"正在启动 AuraFolio…"），
   dsh 就绪后在同一窗口 `loadURL`；`did-fail-load` / `render-process-gone` 落到重连页。
   实测：双击后 **1 秒**内出现窗口。
2. **独占守卫**：启动前扫描本机已在监听的 dsh Host（含正斜杠/反斜杠两种命令行写法）。
   检测到就**不再起第二个**，改为显示 `ui/busy.html`：

   ```
   [aurafolio] another dsh host is running on port(s) 3080; not starting a second one
   ```

   页面直接告诉用户先退出已运行的 dsh、再重启 AuraFolio。
3. **默认 home 改为 app 自有**（`%APPDATA%\AuraFolio\dsh-home`），共享 `~/.dsh` 改为显式
   `AURAFOLIO_HOME` 选择。理由：默认共享会让"浏览器版 + AuraFolio"同时跑，必踩上面的 403。

## 验证

| 用例 | 结果 |
|---|---|
| 全新 app home（无其他 Host） | 窗口 1s 出现 → 16s 后标题变 `DeepSeek Harness`，profile 与 6 包自举完成 |
| 用户 GUI 占着 :3080 时双击 | 窗口 1s 出现（busy 页），**没有起第二个 dsh**，日志写明端口 3080 |
| 检测脚本单测 | 对正斜杠命令行（`dsh/lib/bin.js`）与反斜杠命令行都能取到端口 |

## 遗留

- 该"第二个 Host 一律 403"是否属于 dsh 的设计约束，未在文档里找到明文；已按**必须独占**
  处理。若上游将来支持多 Host，守卫可以放宽。
- 用户若想共享会话：关闭浏览器版 dsh，然后 `set AURAFOLIO_HOME=%USERPROFILE%\.dsh` 再启动。
