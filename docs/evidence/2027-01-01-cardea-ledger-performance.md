# AuraCardea 账本写入与内存修复（2027-01-01）

状态：**分支源码已提交，并通过定向测试、合成基准与隔离影子 Host 验证；未合入 main、未发布、未改版本元数据。** 分析报告见 `E:\workspaces\deepseekharness\reports\auracardea-ledger-20270101\AuraCardea-账本问题与修复建议.md`。

## 对应关系

| 报告项 | 本次落地 |
|---|---|
| P1 / R1：每次事件整本同步重写 | 每写者分段追加 WAL（`ledger-wal/<writer>-g<代号>.jsonl`，每行带写者与递增序号）；默认每 60 秒或累计 1000 操作写紧凑快照，另有显式 `persist()` 与 Host 卸载 `close()`；写入热路径不再读回整本账本；事件后的 `repricePending()` 改为不阻塞的 `maintainPricing()`。 |
| P2 / R2：全量扫描与重复序列化 | 内存索引 `callsBySession`/`callsBySeq`/`pendingPricing`/`pricedIds`/按会话统计与错误索引；`sameUsage` 逐字段比较替代 `JSON.stringify`，`preferCallRecord` 减少序列化；待重价集合与 FX 配置缓存，热路径不再每次全量 reprice。 |
| P3 / R3：无界增长 | 快照维护执行默认保留：每会话最近 50 条 `info`，`warn`/`error` 90 天，调用 365 天，空闲会话临时字段 7 天；超限记录追加到 `archive/process-YYYY-MM-DD.jsonl` / `archive/calls-YYYY-MM.jsonl`；首次破坏性迁移前备份 `ledger.json.pre-retention.bak`；阈值可由 `cardea.json` 的 `ledger` 段覆盖。 |
| P4 / R4：读路径全量读盘/扫描 | `summary()` 使用增量统计（含归档计数与金额）；`summary` 路由不再触发 `repricePending`；`/errors` 改用 `queryErrors(filters,{limit,offset})` 分页并返回 `{total,limit,offset,items,filters}`；CSV 沿用同筛选；读请求只做必要的 WAL 增量 tail。 |
| P5 / R5：多 Host 共享目录 | 各 Host 只写自己的 WAL 段；读取先比对 `ledger.json` 签名，外部快照变化时重载快照并按 checkpoint 重放各段，否则按文件字节 offset tail 完整行；快照本身仍用短时文件锁 + 原子临时文件替换；写快照后写者轮换到新代号段文件，避免其他 Host 的字节偏移失效；截断尾行与重复 seq 重放安全。 |

## 代码改动

- `packages/cardea/lib/ledger.js`
  - WAL 追加/分块、快照原子写、checkpoint、旧 WAL 清理、损坏快照改名保留（`.corrupt-*`）。
  - 多 Host 的 `syncExternal()`、`refreshAuthoritativeIfChanged()`、`trimOwnWal()` 与按文件名记录的 tail 偏移。
  - `refreshAuthoritativeIfChanged()` 只裁剪到**已加载快照的 checkpoint**，自身 WAL 中更新于该 checkpoint 的行保留并计入 `pendingOps`，避免领先行被删后永久丢数据。
  - 自动快照定时器可在到达 `snapshotMaxOps` 时抢占较长的间隔定时器；最后一次写入后仍会按间隔触发快照（定时器 `unref`）。
  - 远端（其他 Host WAL 或快照）新出现的 pending 调用通过 `pendingPricingDirty` 在新鲜价目可用时重价一次；`maintainPricing()` 在首次 FX 初始化分支后继续检查缺失/过期价目并按 5 分钟退避刷新。
  - 保留/归档、错误分页与 CSV、`ledger` 配置段、价格与 FX 缓存维护。
- `packages/cardea/lib/index.js`
  - `afterEvents()` 异步调用 `maintainPricing()`；账本实例在 Cordis `ctx.effect` 中 `close()`；`/summary` 移除重价；`/errors` 使用 `queryErrors` 分页（limit 1–500 默认 200，offset 0–100000，越界夹取）。
- `packages/cardea/config.example.json`：补充 `ledger` 默认段。
- `packages/cardea/README.md`：说明 WAL + 快照、保留归档（含已归档 pending 不再自动重价）、分页接口、价格维护与测试覆盖；`engines.dsh` 标明 `0.4.0-rc.2`。
- `scripts/test-cardea-ledger.mjs`：新增 5 项回归（自动快照阈值与定时器竞争、最后一次写入后的定时快照、落后 checkpoint 保留自身 WAL、跨 Host pending 重价、首次 FX 初始化刷新价目），并保留既有的 WAL 尾行/重放与轮换收敛、保留归档与摘要一致、分页只读测试。

## 定向测试

Node：`v24.22.3`。

- `node --test scripts/test-cardea-ledger.mjs`：**42 passed / 0 failed**。
- `node scripts/test-cardea.cjs`：EXIT 0（PASS）。
- `node scripts/test-cardea-layout-browser.cjs`：EXIT 0（PASS）。
- `node scripts/test-cardea-rows.cjs`：临时 Junction 指向 `E:\aura\aura-folio\folio-desktop\node_modules` 后 EXIT 0（PASS）；测后已删除 Junction，未提交。

## 合成基准

方法：生成一个 36.69 MiB 的旧格式 pretty JSON 账本夹具（50 会话、5,902 calls = 5,310 priced / 296 pending / 296 unbillable、31,768 process 记录（31,657 info、111 问题）、1,579 条旧调用待归档），在相同夹具上分别运行旧实现与本次新实现；新实现数值是最终代码（含调度器修正）的复跑结果。计时与计数脚本为临时文件，验证后已删除。

| 指标 | 旧实现 | 新实现 |
|---|---|---|
| 启动/迁移 | 294.8 ms（load） | 1,026.5 ms（首次迁移，含压缩、归档、备份写盘） |
| `summary` 延迟 | 694.5 ms 平均 / 759.2 ms p95（8 次，每次整本读回） | 0.116 ms 平均 / 0.149 ms p95（200 次） |
| 错误查询 | 688.4 ms 平均（5 次） | 0.109 ms 平均 / 0.139 ms p95（200 次分页查询）；`filterErrors` 0.095 ms |
| 单次辅助调用写入（含自动快照期间的 2,000 次） | 1,108.0 ms 平均（5 次） | 0.575 ms 平均 / 0.535 ms p50 / 0.868 ms p95；自动快照 3 次（1.85 次/秒），WAL 690,333 bytes |
| 连续 1,000 次同步写入 / 显式 persist | — | 530.1 ms（0.530 ms/次），WAL 1,385,673 bytes；persist 119.7 ms，快照 8.46 MB |
| `ledger.json` 快照体积 | 38,475,921 bytes | 7,705,337 bytes（约 -80%；最终写后 8.83 MB） |
| GC 后 `heapUsed` | 42.99 MB | 17.42 MB（约 -60%） |
| GC 后 RSS | 131.4 MB | 283.4 MB（迁移一次性解析/统计高水位未即时回落，见局限） |

数据正确性：新实现 50/50 会话的 `summary` 与夹具原始统计完全一致（`mismatch: null`）；保留 calls 4,323、process 2,550、归档 calls 1,579、归档 errors 61；备份文件存在；快照含 `checkpoints.includedThrough`。旧实现基准的读取/写入数值沿用同一夹具在同一 Node 版本的测量结果。

## 影子 Host 验证

环境：隔离影子根 `F:\FolioShadow`；未改 `run/active.json` 或 `active-build.json`，未触碰生产 Folio PID 19800 / Host PID 4828，也未读取或复制真实账户凭据。临时复制既有不可变构建为 `builds/folio-0.3.10-cardea-ledger-20270101`，仅用工作树的 `packages/cardea` 覆盖；独立状态 `states/cardea-ledger-fix`，使用影子运行时 `runtimes/dsh-0.4.0-rc.2`。

- 配置：影子 profile 的 `cordis.patch.yml` 将 `llm-pi-ai` 指向 `http://127.0.0.1:18080/v1` 的无凭据本地 mock（`shadow-mock` / `mock-model`），默认模型也切到该 mock；用启动日志中的本地 launch token 换取 HttpOnly 会话 Cookie。
- 真实链路：先以影子 `folio-desktop.exe` 启动并完成 bootstrap（profile 链接、`cardea.json` 从随包示例创建、`ledger.json` 新格式生成、WAL 目录创建、Host ready）。随后用同一影子 DSH 运行时启动隔离的 `dsh --profile web --port 0 --no-open` 以捕获 launch URL（CUA 授权未完成，未再请求桌面授权），用自建 headless Chrome/CDP 打开 UI、点击继续/新会话、向真实 composer 输入测试提示词并点击发送。mock 经由真实 `llm/stream` 与持久事件产生调用；UI 显示“本次会话费用 0.00￥、待确认 0 条、不可计费 3 条”，与账本一致（本地 mock 提供方不是官方计费提供方，因此调用按设计记为 `unbillable`）。
- 账本与恢复：每次调用/事件后 `ledger.json` 不重写，WAL 段持续追加；在最终代码的 Host 上，重启后 `summary` 仍返回既有 3 条调用、`errorCount` 与价格簿元数据；最终一次 60 秒快照把 writer checkpoint 推进到最新（示例 `23508-...:27`），`calls=13 process=28 sessions=3`，`ledger-wal` 被清空，证明定时快照与旧 WAL 裁剪实际生效。
- 错误路径：一次 mock 请求超时在账本中产生真实 `error / TIMEOUT` 问题记录（`errorCount: 1`）；`GET /__aura/cardea/errors?severity=problem` 返回 `total`、`items`、`filters` 分页结构，`errors.csv` 返回带 UTF-8 BOM 与中文表头的 CSV；`summary`/`errors`/CSV 连续调用前后 `ledger.json` 的 mtime 与大小不变。分页边界 `limit=501` 夹到 500、`offset=100001` 夹到 100000、非法负数回退默认值。
- 最终卡片：验证后已停止本次启动的影子 Folio、隔离 DSH Host 与 mock 服务；清理了临时构建副本、测试状态、影子日志及工作树内基准/探针临时文件；生产进程与影子 `run/active.json` 未改动。

## 局限与已知边界

- 影子验证使用非官方 mock 提供方，只验证了真实 Host 的 WAL/快照/汇总/错误路由链路；官方 CNY 计价、汇率、峰谷与归档数值主要由 42 项单测和合成基准覆盖，未在影子中进行真实官方计费对照。
- 合成基准为人工构造分布，不代表本机生产账本的精确分布；Node 24 下一次迁移的 RSS 高水位高于旧实现（完整解析与一次性归档/序列化），GC 后 `heapUsed` 明显更低；长期私有内存与 CPU 净值未做启用/停用 Cardea 的对照采样。
- 归档是单向离开主明细：已归档的 pending/旧版未确认记录不会自动重价（README 已说明）；归档追加与快照写入之间的崩溃窗口在极端情况下可能重复追加同一归档行，重开主状态本身幂等。
- 快照锁沿用 30 秒 stale 判定；超大账本序列化时间若异常超过该阈值，理论上存在锁被其他 Host 抢占的窗口，本次未改为租约续期。
- 本次只做定向测试与影子验证，未跑全量测试，未重新构建/签名/安装 Folio，未提交到 main、未推送或发布。
