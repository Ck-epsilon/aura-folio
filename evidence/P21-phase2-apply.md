# P21 · 阶段二：dossier 写回（验收记录）

日期：2026-11-29 · 未重启应用 · 写路径只落在 `<workspace>/.aurafolio/`。

## 改了什么

- `scripts/import-history.mjs`
  - `--apply --batch <id> --extraction <json>`：校验 extraction；每个 session 生成一个顶层 `- ` 条目 + 下一行 `  来源: session-… · YYYY-MM-DD`；整批一个 `<!-- import:<id> -->` … `<!-- /import:<id> -->` 块，只追加到 `dossier.md` 的 `## 历史（导入）` 末尾，节不存在则在文件末尾创建。
  - 写入链路：备份 `.aurafolio/backups/dossier-<UTC ts>.md` → 同目录临时文件 + `rename` 原子替换 → 追加 `imports.jsonl`。
  - 幂等：同一 batch 已 applied 拒绝（exit 3，`batch-already-applied`）；dossier 已有该 `sessionId` 的 `来源:` 行则跳过该条；marker 已存在拒绝（`batch-marker-exists`）。
  - `--unapply <id>`：按 marker 删除整块；若该节由本批创建且删后为空，一并删节；写前候选 sha256 必须等于 applied 记录的 `dossierBefore`，否则 exit 3（`hash-mismatch`）且 dossier / ledger 零写入。
  - 账本记录：`{"type":"aurafolio.history-import-applied"|"aurafolio.history-import-unapplied","batchId","entries","dossierBefore","dossierAfter"}`。
  - `--rollback` 对已 applied 且未 unapply 的批次拒绝（`batch-applied`），避免留下无账本的 dossier 块。
- `docs/MEMORY-IMPORT.md`：新增 §12「写回 dossier」：extraction 校验、块格式、apply 幂等与备份、unapply 语义、失败时的不变量；§2 / §9 / §10 / §11 同步。
- `docs/MEMORY-LAYOUT.md` §2：把「本段由阶段三合并写入」改为阶段二 `--apply` 写入、`--unapply` 撤销。
- `scripts/test-import-history.mjs`：20 → 30 项，新增 16–25（见下）。

## 测试输出

`node --check scripts/import-history.mjs`、`node --check scripts/test-import-history.mjs` 均为 0。

```
ok 1 - DSH path encoding matches the observed store layout
ok 2 - session id segments round-trip
ok 3 - preview is read-only, paginates, and plans batches
ok 4 - listing is sorted newest first and latest/earliest span the store
ok 5 - third page is short, not truncated, and decodes ids / fallback titles
ok 6 - --since filters by local date
ok 7 - time budget truncates the scan instead of hanging
ok 8 - batch refuses an incomplete scan
ok 9 - batch writes candidates and one ledger line
ok 10 - preview marks imported sessions and shrinks the plan
ok 11 - second batch skips sessions already recorded (idempotency)
ok 12 - duplicate batch id is refused
ok 13 - rollback removes one ledger line and one batch file
ok 14 - rollback restores the rolled-back sessions to the eligible pool
ok 15 - rollback of an unknown batch changes nothing
ok 16 - apply appends one marked block to a newly created section
ok 17 - apply records hashes in the ledger and writes a dossier backup
ok 18 - a second apply of the same batch is refused without writes
ok 19 - entries whose 来源 line already exists are skipped
ok 20 - unapply restores the exact bytes of the newer block
ok 21 - unapply refuses and writes nothing when the hash cannot be restored
ok 22 - unapply removes a section created by apply and restores the original hash
ok 23 - apply appends inside an existing section without touching old entries
ok 24 - invalid extractions are refused without touching dossier or ledger
ok 25 - apply/unapply argument conflicts are usage errors
ok 26 - path traversal and read-only conflicts are refused
ok 27 - workspace without a projection cache still lists
ok 28 - workspace with no session directory lists zero and warns
ok 29 - help exits zero with usage text
ok 30 - the fake DSH store is byte-identical after every operation

30/30 checks passed
```

测试用的假 DSH home 在全部操作前后逐文件 SHA256 一致；dossier 用例全部在隔离临时目录。

## 机制试点（deepseekharness，synthetic）

**这不是真实历史提炼。** 3 条 entry 全部虚构：`sessionId` 以 `session-synthetic-` 开头，内容带 `[SYNTHETIC]`，JSON 顶层 `synthetic: true`。文件：`evidence/P21-phase2-synthetic-extraction.json`。目的只是验证 apply → unapply 的字节还原，不评价语义质量。

- batchId：`synthetic-p21-phase2-pilot`
- 工作区：`E:\workspaces\deepseekharness`（其 `.aurafolio/dossier.md` 原本没有 `## 历史（导入）`）

### 哈希证据

| 阶段 | dossier sha256 | 字节 |
|---|---|---|
| apply 前 | `0bad1a0fb90d8a22d87f19b21d9810d4b593f7eb1a3198ada0e4f629347b4603` | 6961 |
| apply 后 | `ad8f9984413ef46606af6d5c6bfe19cf0308c6c430424899cfd1ccb50a3a27e8` | 7485 |
| unapply 后 | `0bad1a0fb90d8a22d87f19b21d9810d4b593f7eb1a3198ada0e4f629347b4603` | 6961 |

`HASH_RESTORED=True`、`BYTES_RESTORED=True`（逐字节比较）；最终 `has_section=False`、`has_marker=False`、`来源:` 行 0。mtime 变更为 `2026-11-29 02:49:45`——契约只承诺内容字节还原，不保 mtime。

### apply 输出（关键字段）

```json
{
  "command": "apply",
  "batchId": "synthetic-p21-phase2-pilot",
  "entries": 3,
  "skipped": 0,
  "importDate": "2026-11-29",
  "dossierBefore": "0bad1a0fb90d8a22d87f19b21d9810d4b593f7eb1a3198ada0e4f629347b4603",
  "dossierAfter": "ad8f9984413ef46606af6d5c6bfe19cf0308c6c430424899cfd1ccb50a3a27e8",
  "sectionCreated": true,
  "backup": "E:\\workspaces\\deepseekharness\\.aurafolio\\backups\\dossier-2026-11-28T18-49-45-165.md",
  "synthetic": true,
  "warnings": [
    "batch file not found (...\\imports\\synthetic-p21-phase2-pilot.json); applying an extraction without phase-1 session check",
    "extraction is marked synthetic; its contents are not real history"
  ]
}
```

写入后的 dossier 尾部（节由空创建）：

```markdown
## 历史（导入）

<!-- import:synthetic-p21-phase2-pilot -->
- [SYNTHETIC] dossier 的导入段必须可整块撤销；[SYNTHETIC] 写入前必须备份并原子替换
  来源: session-synthetic-p21-001 · 2026-11-29
- [SYNTHETIC] 来源行用于同一 session 去重
  来源: session-synthetic-p21-002 · 2026-11-29
- [SYNTHETIC] unapply 以 batchId 标记为唯一边界；[SYNTHETIC] 多批交错后的还原顺序？
  来源: session-synthetic-p21-003 · 2026-11-29
<!-- /import:synthetic-p21-phase2-pilot -->
```

### unapply 输出（关键字段）

```json
{
  "command": "unapply",
  "batchId": "synthetic-p21-phase2-pilot",
  "entries": 3,
  "dossierBefore": "ad8f9984413ef46606af6d5c6bfe19cf0308c6c430424899cfd1ccb50a3a27e8",
  "dossierAfter": "0bad1a0fb90d8a22d87f19b21d9810d4b593f7eb1a3198ada0e4f629347b4603",
  "expectedBefore": "0bad1a0fb90d8a22d87f19b21d9810d4b593f7eb1a3198ada0e4f629347b4603",
  "restored": true,
  "backup": "E:\\workspaces\\deepseekharness\\.aurafolio\\backups\\dossier-2026-11-28T18-49-45-314.md"
}
```

### 备份与账本

- 备份保留：`dossier-2026-11-28T18-49-45-165.md`（6961 B，apply 前）与 `dossier-2026-11-28T18-49-45-314.md`（7485 B，unapply 前）。
- `imports.jsonl` 追加两行（保留作审计，未清理）：

```json
{"type":"aurafolio.history-import-applied","batchId":"synthetic-p21-phase2-pilot","entries":3,"dossierBefore":"0bad1a0f…4603","dossierAfter":"ad8f9984…27e8"}
{"type":"aurafolio.history-import-unapplied","batchId":"synthetic-p21-phase2-pilot","entries":3,"dossierBefore":"ad8f9984…27e8","dossierAfter":"0bad1a0f…4603"}
```

- 该工作区 `.aurafolio/` 在 git 中未跟踪：`git status -- .aurafolio` → `?? .aurafolio/`，没有 tracked 文件被改。

## 边界 / 未做

- 只写 `deepseekharness/.aurafolio/`；apply/unapply 不解析 DSH home，`~/.dsh` 未被读取或修改。测试用假 DSH home，结尾对整棵假存储做 SHA256 前后比对。
- 不改 `.aurafolio/imports/<batchId>.json`，不改阶段一字段；未重启应用。
- 批次文件存在时校验 extraction 的 `sessionId` 归属；不存在时放行并记 warning（synthetic 试点需要）。
- 零可写条目：仍写 `entries:0` 的 applied 记录（`dossierBefore===dossierAfter`），随后 unapply 只追加 unapplied、不改文件；该分支有实现，未加入 30 项测试。
- dossier 若在 apply 后被手工改动，unapply 以 `hash-mismatch` 拒绝而不是猜测；这是 §12.5 的显式不变量。
