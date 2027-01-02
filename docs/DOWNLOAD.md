# Download Folio Desktop

## Current app: 0.3.13

**Folio Desktop 0.3.13** is the current Tauri 2 + React + Rust Windows x64 desktop launcher for the official DeepSeek Harness (DSH) Web Host. It provides a frameless window, native tray, phone remote and signed updates while the separately installed official Host remains authoritative for chats, tools, permissions, sessions, models and plugins. See the [project README](../README.md) for what it looks like and why to install it, the [desktop README](../folio-desktop/README.md) for the current feature and boundary details, [0.3.13 release notes](../folio-desktop/RELEASE-0.3.13.md) and the [signing policy](CODE_SIGNING_POLICY.md).

The signed update channel is the GitHub Release tagged **`folio-desktop-feed`** in <https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed>. Public availability is established by the assets on that release, not by a source checkout or a locally built installer. 0.3.1 was a local-only signed staging build; it was never the public feed version. The older Electron (`aurafolio-feed`), experimental Tauri (`aurafolio-tauri-feed`) feeds, portable `AuraFolio-*` archives and `AuraFolio-Setup-*.exe` names are historical and are not this download or update path. The current public feed serves **0.3.13**.

| Asset in `folio-desktop-feed` | Purpose |
|---|---|
| `Folio_<version>_x64-setup.exe` | Per-user NSIS installer and the in-app update payload; for 0.3.13 this is `Folio_0.3.13_x64-setup.exe` |
| `Folio_<version>_x64-setup.exe.sig` | Detached Tauri minisign signature checked against the installed app's embedded public key and signed version |
| `latest.json` | Tauri updater manifest with version, notes, signature and download URL for the feed |
| `SHA256SUMS.txt` | SHA-256 transport checksums, not a replacement for signature verification |
| `release-receipt.json` | Machine-readable version, installer hash, signature digest, updater key id and source-commit record; not itself a signature |

For 0.3.13 these are emitted and checked by the tag-gated `.github/workflows/folio-desktop-feed.yml` pipeline. The installer and signature are immutable once published; metadata describes the currently offered version. Check the public release page and `release-receipt.json` for the authoritative version, hashes and source commit.

## Install and remove

The NSIS package is per-user and does not normally require administrator rights. The installed product is **Folio** (`folio-desktop.exe`), with an uninstall entry in Windows Settings. It needs WebView2 and a separately installed compatible official DSH CLI; the current exact pairing is DSH `0.4.0-rc.2` and official DSH, Node, pnpm and model credentials are not included. The first close asks whether to minimize to tray or exit Folio and can remember the choice; an installed build also offers launch at startup from the tray (off by default). Uninstall removes the app, not the official DSH home, old 0.2.0 ledger or user sessions. Step-by-step guidance is in the [Windows install, update and uninstall notes](INSTALL-windows.md).

## Updates and signatures

Only an installed NSIS build enables updates. Shortly after startup and about every six hours while running, an installed build checks the configured manifest read-only; it only refreshes local availability state and never opens the update window, downloads or installs. Choosing “检查更新…” also checks immediately. When an update is available, a dismissible update card appears proactively in the bottom-right of the official main view (with a “New version” trigger remaining after dismissal); its “立即更新” button and the trigger only open the update window, where download, signature verification and install still require explicit confirmation. The updater verifies the installer's Tauri minisign signature against its embedded public key and requires the signed version to match the manifest. The signature protects the update channel; it does **not** Authenticode-sign the installer or remove an unknown-publisher SmartScreen warning.

Before installer handoff, only the Host and phone-remote processes owned by this Folio are stopped. If Windows cannot launch the installer, the launcher restores the Host it stopped. Once NSIS actually starts, its own failure behavior applies and the application cannot roll that back. Actual download, installer launch and UAC confirmation are user actions; publishing an update is not evidence that this user's installation completed.

The endpoint is `https://github.com/Ck-epsilon/aura-folio/releases/download/folio-desktop-feed/latest.json`. For 0.3.1 historical details — a local production-key signature, verification, installation and rollback drill, without a public upload — see [its release notes](../folio-desktop/RELEASE-0.3.1.md). That history is not the provenance of 0.3.13.

## Build from source

Use the Windows x64 toolchain described in the [Folio Desktop README](../folio-desktop/README.md). From `aura-folio/folio-desktop`, run the locked Node/Rust tests, `pnpm build`, and the gated `pnpm desktop:build` only on a release build machine that provides `TAURI_SIGNING_PRIVATE_KEY` (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if set). The build script compiles the unsigned NSIS bundle without signing variables, passes the key only to the dedicated Tauri signer child, verifies its output against the shipped public key and refuses to overwrite a same-version installer or signature. Never put a private key or password into this repository, command line, log or bug report. Tag pushes build Actions artifacts only; publishing to the feed requires the explicit tag-gated dispatch described in the signing policy.
