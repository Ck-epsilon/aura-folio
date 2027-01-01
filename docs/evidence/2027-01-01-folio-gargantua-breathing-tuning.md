# 卡冈图雅呼吸周期与幅度调整（2027-01-01）

本轮按用户当次要求调整启动覆盖层中卡冈图雅的呼吸动画；只改前端视觉参数与测试，不改 Rust 状态机、阶段时长、覆盖层时机与尺寸。**以下为源码级验证，不是 live 验收。**

## 用户要求

> 卡冈图雅的呼吸频率降低为现在的一半，幅度降低1/3

## 改动

- `folio-desktop/src/splash.js`：`BREATH_PERIOD_MS` 由 `2800` 改为 `5600`（频率与周期成反比，周期翻倍即频率减半）；新增 `BREATH_AMPLITUDE = 0.04`，缩放与亮度调制由 `0.06` 改为 `0.04`（相对原幅度降低 1/3，即原来的 2/3）。`ring` 的相位调制也改用同一常量（当前 WebGL2/Canvas2D 渲染器不消费该参数）。
- `folio-desktop/tests/startup.test.mjs`：更新周期断言，并锁定 `BREATH_AMPLITUDE = 0.04` 及其在缩放/亮度上的乘法关系。
- `docs/evidence/2026-12-30-folio-startup-transition.md`：顶部说明补充本次参数变化及指向本记录的链接。

等价结果：呼吸周期 2.8 秒 → 5.6 秒；缩放与亮度振幅 ±6% → ±4%。

## 验证

在候选来源树的 `folio-desktop` 下运行：

- `node --test tests/startup.test.mjs` → **7 passed / 0 failed**。
- `node --test tests/startup.test.mjs tests/launcher.test.mjs tests/updater.test.mjs tests/window-actions.test.mjs tests/speech-output.test.mjs tests/pet-motion.test.mjs tests/pet-behavior.test.mjs tests/release.test.mjs` → **55 tests / 54 pass / 0 fail / 1 skipped**。

## 未验证

- 未重跑 Vite 前端构建与无头 Chrome 渲染（该 worktree 未安装 `node_modules`），参数变化仅由源码断言测试覆盖；视觉节奏与幅度未在 live 覆盖层上人工确认。
- 未在 live 0.3.9 安装上验证；候选集成、正式构建与发布仍走单独流程。
