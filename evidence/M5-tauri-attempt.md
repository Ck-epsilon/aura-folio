# M5 / C5.1 起步：Tauri 构建失败与启动器栈切换（记录）

## 事实

Tauri 2 脚手架（`launcher-tauri/`：Cargo.toml、build.rs、tauri.conf.json、src/main.rs、ui/index.html）
已按官方最小形态写好，`cargo build` 在**链接阶段**失败：

```
error: could not compile `serde_core` (build script) due to 1 previous error
error: linking with `x86_64-w64-mingw32-gcc` failed
  = note: lld: error: unable to find library -lgcc_eh
  = note: lld: error: unable to find library -lgcc
```

## 根因（已核实）

| 项 | 实测 |
|---|---|
| 默认 Rust toolchain | `stable-x86_64-pc-windows-gnu` |
| 该 toolchain 的 gcc 实现 | **LLVM-MinGW**（`MartinStorsjo.LLVM-MinGW.UCRT`，winget 安装）→ 用 compiler-rt，**不提供 libgcc/libgcc_eh** |
| 替代 toolchain | `stable-x86_64-pc-windows-msvc` 已安装，但**没有 link.exe**（无 Visual Studio Build Tools / Windows SDK） |
| 系统里的真实 MinGW gcc | 未找到（`gcc.exe` 只有 LLVM-MinGW 一个） |

两条路都不可用；修好需要安装 VS Build Tools（数 GB、可能需要管理员）或补一套 MinGW 运行时。

## 决策：改用 Electron（按计划的降级精神）

- Tauri 工程保留在 `launcher-tauri/` 作为记录，不再作为交付物。
- `launcher/` 改为 Electron：Node 侧已有运行时，零工具链风险；体积换稳定性。
- 交付定义 D2/D4 不变（双击即用、无孤儿、可恢复），M5 检查点 C5.1–C5.6 不变。

## 影响

- D2 的“无 WebView2 裸机”约束不再适用（Electron 自带 Chromium），卸载了一项风险。
- 包体上升（Electron ~150–200MB），与规格 §13.1 的“安装包含 Node sidecar ≤150MB”同量级；M6 打包时记录实际值。
