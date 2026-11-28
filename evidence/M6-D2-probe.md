# D2 探针：stub 模型端到端（结论：被隔离 home 的会话创建 403 挡住）

## 目标

不借用用户凭据、不花钱，验证「AuraFolio 客户端能发出一条消息并渲染出助手回复」。
做法：起一个本地 OpenAI 兼容的 stub 模型服务，用 `llm-pi-ai` 的 `openai-completions`
路由接进来，在隔离 home 里发一句话。

## 已完成的半边

`%TEMP%\auraf-stub-llm.js`（Node，零依赖）：

```
GET  /v1/models            → {"data":[{"id":"stub-model",…}]}
POST /v1/chat/completions  → 非流式 JSON 与流式 SSE 都实现
```

实测通过（本机 1848）：

```
/v1/models → {"object":"list","data":[{"id":"stub-model",…}]}
/v1/chat/completions → {"choices":[{"message":{"content":"AuraFolio 测试回复：对话链路正常…"}}]}
```

profile patch（隔离 home）：

```yaml
- id: llm-pi-ai
  name: '@deepseek-ai/dsh-llm-pi-ai'
  config:
    providers:
      auraf-stub:
        api: openai-completions
        baseURL: http://127.0.0.1:1848/v1
        headers:
          Authorization: Bearer stub-key      # pi-ai 对无 key 本地服务要求占位凭据
        models:
          - id: stub-model
            name: Stub Model
```

Host 启动正常（`dsh web:` URL 打印、日志无 pi-ai / credential 报错）→ **路由被接受**。

## 卡住的地方

点「新建会话」（或工作区的「新建会话」）时：

```
新建会话失败：gateway/internal: client api: session/create failed:
  transport failure for /api/session/create: HTTP 403
```

排查过的原因（均排除）：

| 假设 | 检查 | 结论 |
|---|---|---|
| 工作区目录不存在 | `C:\Users\cxk\Documents\deepseek-harness\default-workspace` | 存在 |
| 工作区注册表损坏 | `storages/workspace.json` 结构完整、`updatedAt` 齐全 | 正常 |
| pi-ai 配置被拒 | Host 日志无 `INVALID_CREDENTIAL` / `MISSING_CREDENTIAL` / `refus` | 未被拒 |
| 端口/令牌 | token 换 cookie 后页面与其它 `/api` 均正常 | 不是令牌问题 |

结论：**隔离 home 里 `session/create` 被 Host 侧的网关挡掉（403）**，这与早前在 spike home
观察到的同一族 403（`dynamicCordisRunner/*`）性质相同。该 home 是给验证准备的、没有真实登录态。

## 因此 D2 的终判只能由用户完成

用户日常 home（`C:\Users\cxk\.dsh`）里会话创建是正常的（他们每天在用）。AuraFolio 的默认 home
已经共享它，所以：

```powershell
E:\workspaces\aura-folio\dist\AuraFolio\AuraFolio.cmd
```

登录 → 发一句话 → **D2 转绿**。这是唯一需要人来做的一步；我不会把用户的
`.credentials.yaml` 复制到测试 home（那等于搬运密钥）。

## 顺带留下的资产

- `%TEMP%\auraf-stub-llm.js`：可复用的本地 OpenAI 兼容 stub（流式/非流式），以后验证客户端
  对话渲染可直接用；
- profile patch 样例（上面那段 yaml）可复用到任何"无凭据 home"。
