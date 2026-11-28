# 打不开的原因与回退（build 20）

## 症状

用户双击后看到「正在重新连接 dsh…」，一直回不来。

## 根因

build 19 里我把工具开关接到启动器上，起 Host 的命令变成了：

```
dsh --profile aurafolio --no-open --port 1830 --patch "…\tools.patch.yml"
```

实测这条命令直接失败：

```
error: unknown option '--patch'
```

`--patch` 是 **dsh CLI 的选项**，而 `--no-open` / `--port` 是交给 web app 的**应用参数**。
参数顺序错了，CLI 把 `--patch` 当成应用参数转给 web app，后者不认识 → Host 立即退出 →
启动器按退避策略重启 → 用户看到的永远是"重新连接"。

正确顺序（已实测能起）：

```
dsh --profile aurafolio --patch "<file>" --no-open --port 1831
[dsh web: http://127.0.0.1:1831/?token=…]
```

## 处理（按用户要求：先不做工具开关）

1. **移除 `--patch`**：启动命令退回 build 18 之前那条能起的形式；
2. **移除控制面启动调用**（`startControlServer()` 不再调用），控制面服务不再监听 1837；
3. **设置页删掉「工具」区**，避免出现"开关存在但不生效"的界面；
4. 删掉遗留的 `tools.patch.yml`（用户目录）；
5. 修掉窗口标题前缀重复：busy 页标题是 "AuraFolio"，之前会被拼成 "AuraFolio · AuraFolio"。

保留：
- 模型命名（profile 的 `llm-deepseek` / `agent-default-model`）——手动起 Host 验证过能正常启动；
- 窗口标题 `AuraFolio · 会话名`。

## 验证

build 20 启动日志：

```
[aurafolio] dsh home: C:\Users\cxk\.dsh
[aurafolio] protocol aurafolio registered: true
[aurafolio] tray ready
[aurafolio] another dsh host is running on port(s) 3080; not starting a second one
```

- 不再有 reconnect 循环（因为不再起第二个 Host）；
- 窗口标题是 `AuraFolio`（不再重复）；
- 独占守卫正确地指出：浏览器版 dsh 正在 3080 上跑，关掉它才能起 AuraFolio。

## 计划 A

用户明确表示先不做。CRUD 设计停留在 `evidence/M6g-model-title-tools.md` 的讨论稿，不进入实现。
