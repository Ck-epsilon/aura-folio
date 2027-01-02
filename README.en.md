# AuraFolio · Folio Desktop 0.3.12

[简体中文](README.md) | **English**

> **Take DSH out of the browser tab and put it on a real Windows desktop.**
>
> AuraFolio is a Windows desktop entry and plugin enhancement layer for the official [DeepSeek Harness (DSH)](https://github.com/deepseek-ai) Web: Tauri 2 + React + Rust. The official Host keeps chats, tools, permissions, sessions, models and plugin loading. Folio owns the frameless native window, supervised startup, tray, phone access, manual signed updates, and 14 bundled `@aurafolio/*` packages.

**Current product:** [`folio-desktop/`](folio-desktop/README.md) · **Current version:** 0.3.12 · **Public update feed currently serves:** 0.3.12 · **Exact pairing:** DSH 0.4.0-rc.2

**Go deeper:** [Windows install notes](docs/INSTALL-windows.md) · [Design](folio-desktop/DESIGN.md) · [0.3.12 release notes](folio-desktop/RELEASE-0.3.12.md) · [Update feed](https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed) · [Privacy Policy](docs/PRIVACY.md) · [Code signing policy](docs/CODE_SIGNING_POLICY.md)

**Past releases:** [0.3.10](folio-desktop/RELEASE-0.3.10.md) · [0.3.9](folio-desktop/RELEASE-0.3.9.md) · [0.3.6](folio-desktop/RELEASE-0.3.6.md) · [0.3.5](folio-desktop/RELEASE-0.3.5.md) · [0.3.3](folio-desktop/RELEASE-0.3.3.md)

> **Read this first:** AuraFolio is a community project, not an official DeepSeek product, and has no affiliation with DeepSeek. It supports Windows x64 only and requires the official DSH, with exact pairing `0.4.0-rc.2`. Some enhancements make additional model calls that can incur costs. License: [MITNC-1.0](LICENSE) (not OSI open source).

## What does it look like?

**It looks like a dark workbench made for DSH, not another chat app.**

Folio's own surfaces exist only for startup, recovery and updates: a near-black page with a Gargantua black-hole transition while it waits for the official Host. Once the Host is ready, the same window opens the official DSH interface with the bundled Constructivist theme. You will see:

- Industrial black, bone white, vermilion primary actions and copper micro-labels; right-angle panels, fine grids and condensed display type instead of large rounded cards.
- A frameless Windows window with drawn minimize / maximize / close controls at the top right; drag the empty part of the top bar to move it, double-click to maximize. The official sidebar stays, with extra entries for Project Stack, Phone Remote, Handoff and Notes.
- Chat, composer, model picker, tool calls and settings keep the official DSH layout. Two light next-sentence suggestions can appear above the composer; Speak AI and Align sit below it.
- The theme follows the official light / dark switch only. Motion, cue volume and paper-stack thickness live under Settings → AuraFolio.
- The tray offers Check for updates…, Launch at startup, Open diagnostics… and more. An optional Dafeiyu desktop pet can live in a corner of your desktop.

The four images below come from isolated verification or shadow environments: conversation content is test data, and versions and dates are in the captions. The installed build is authoritative for the current UI.

![Folio 0.3.11 main window: the official DSH interface with the Constructivist theme, drawn window controls at top right, sidebar entries for Project Stack, Phone Remote, Handoff and Notes, and Tidy (now Speak AI) / Align in the composer](docs/evidence/2027-01-02-folio-0.3.11-main-window.png)

*Main view (a real 0.3.11 window): the official DSH interface under the Constructivist theme, with drawn minimize / maximize / close controls at the top right and Tidy (now Speak AI) / Align below the composer. Captured from the debug build of 0.3.11 in the isolated shadow environment (source commit 52212c8, 2027-01-02); conversation content is test data from the isolated test state.*

![Folio 0.3.11 Project Stack: session cards grouped by workspace with a "pick up where you left off" overview and the official sidebar with Folio entries](docs/evidence/2027-01-02-folio-0.3.11-project-stack.png)

*Project Stack (a real 0.3.11 window): sessions laid out as cards per workspace, opening first on the "pick up where you left off" overview. Captured from the same isolated 0.3.11 shadow environment (2027-01-02); the workspace and session are test data.*

![Folio startup transition: a Gargantua black hole on a dark background](docs/evidence/2027-01-02-folio-gargantua-hina-webgl2.png)

*Startup wait: the Gargantua transition before the Host is ready, drawn live with WebGL2 and falling back to Canvas2D when unavailable; skipped when the system reduces motion (measured 2027-01-02).*

![Dafeiyu desktop pet: a blue-haired whale character with a speech bubble](docs/evidence/2026-12-26-dafeiyu-whale.png)

*The optional Dafeiyu desktop pet: scalable, chatty, able to take calls and greet you; display, call and reply-reading options are adjustable in settings, with reply reading off by default (character art, 2026-12-26).*

## How is it better than the original?

"Original" here means opening the official DSH Web directly in a browser. **Folio does not replace DSH:** chat, tools, permissions, sessions, model selection and the plugin mechanism stay with the official Host; Folio bundles the desktop shell and the enhancements the official Web leaves out.

| What you do every day | Official DSH Web in a browser | With Folio Desktop |
|---|---|---|
| Getting in | Run `dsh web` yourself in a terminal, then open the local address it prints; closing the terminal stops the Host. | Double-click Folio (or enable launch at startup from the tray): it first looks for an existing Host read-only; if there is none, it prepares plugins and starts and supervises its own official Host. On failure it stays on a local recovery page and explains why. If a Host is already running, it only shows a notice and never takes over or restarts it. |
| Window and background | Lives in a browser tab next to dozens of others; no tray. | A standalone frameless Windows window with drawn controls; on close you choose Minimize to tray or Exit Folio and Folio remembers; the tray stays available to show the window, open diagnostics or exit. |
| Pick up on your phone | The official Web can be reached from a browser; another device means arranging the entry address, LAN / public reachability and login yourself. | Phone Remote in the sidebar pops a QR code; `auto` prepares LAN and a Cloudflare tunnel together. Login, sessions and device revocation stay with the official Host; fixed routes remain under Advanced. The first LAN firewall rule may prompt UAC. |
| Updates | Watch the release page, download and replace by hand. | On an installed build, Check for updates… in the tray opens a dedicated update window; download, signature verification and install each have their own stage, with download and install confirmed separately. When an update is available, the tray / taskbar icon shows a red dot and the official main view gains a New version entry. |
| Upgrading DSH | Run npm yourself and deal with failures by hand. | For a confirmable npm-managed global install, Folio prepares the pinned target, or you explicitly confirm Backup and upgrade DSH on the startup page. It snapshots and verifies with SHA-256 first, and rolls back within its stated boundary if installation fails; writes after Host readiness are not rolled back. |
| Continuing earlier work | Search the official session list; cross-session context lives in your head or in manual copying. | Project Stack lays sessions out per workspace and returns first to an overview of recent activity and progress before you open the top card. Handoff edits `HANDOFF.md` / `AGENTS.md`, and qualifying local top-level turns auto-write `HANDOFF.md` when they finish; `favilla` keeps settled conclusions in `.favilla/`; `notes` stores structured workspace notes. |
| Writing prompts | Write the goal, constraints and acceptance criteria yourself. | With focus in an empty composer, two next-sentence suggestions appear above it, the first selected by default; use ↑/↓ to choose, and Tab or the ↑ button sends the selection and hides it immediately. Speak AI fills in prompts left unsaid or not thought of within the current task boundary (with images) and previews the result before refilling; Align asks five stages of questions with optional controlled web search to clarify goal, constraints and acceptance, then lets you edit the result and fill the composer without sending. |
| Process and cost | Tool calls and raw output mix into the conversation; cost must be summed by hand. | Tool cards cover read / bash / pwsh / edit / write / apply_patch; Cardea groups tools, reasoning, context and failures and aggregates calls and process records against the pricing you configure, without guessing CNY when pricing is missing. |
| Look and feel | The official default UI. | Constructivist theme, wood-mallet tri-tone cues and an optional Dafeiyu pet; chat, tools, permissions, sessions, models and the plugin mechanism stay official. |

## Why is it worth installing?

**If you use official DSH on Windows every day, Folio puts the chores around the conversation—starting, windows, phone access, updates—into one desktop entry, and brings project context, input help and a process ledger with it.**

- **Fewer repeated actions.** No terminal and port bookkeeping each time, no manual chase for releases; close the window to keep things running and come back from the tray. The first close asks and can remember your choice, so later closes do what you chose.
- **Context breaks less often.** Project Stack gives each workspace a "pick up where you left off" entry; `HANDOFF.md` lets a new session continue from the previous goal and next steps; Favilla keeps only conclusions and Notes keeps structured notes, so the model does not have to guess from scratch every time.
- **Clearer before you send.** Prefill, Speak AI and Align only change the draft or offer advice; they never send for you. Align reads only the current session and controlled search results, and does not write the session history.
- **Process and cost leave a trail.** Cardea groups tools, reasoning, context and failures; tool cards are easier to read than raw logs. You configure the pricing; it does not assume CNY when pricing is missing.
- **A restrained but real sense of safety.** The official Host is still the only runtime. The permissions Folio grants the official page are narrow and itemised; the local bridge has no workspace writes and no generic shell. There is no Folio account, first-party telemetry or advertising by default; updates are user-initiated, with download and install confirmed separately.

**Who it is not for:**

- You are not on Windows x64, or official DSH is not installed.
- You want a chat product with a built-in model that works out of the box.
- You do not want plugins to make additional model calls: automatic handoff, prefill, Speak AI, Align and Dafeiyu conversations all consume tokens.
- You need a strong sandbox or cryptographic local tamper protection.

**Costs and limits worth knowing before installing:**

- These enhancements make additional calls to the model provider you configure, counted against your usage; what can be turned off and what is on by default is documented in the settings page and each package's docs.
- Logs and pre-upgrade backups stay local and unencrypted; they may contain sessions, configuration or credentials, so inspect them before sharing.
- The update signature is Tauri updater minisign, not Windows Authenticode; SmartScreen may still warn about an unknown publisher. Once the installer starts, the app does not roll back its failure.
- Tray updates and launch at startup are available only on installed builds; portable builds have neither.
- The current exact pairing is DSH `0.4.0-rc.2`. Real phone / cellular paths, real microphone / speaker calls, multi-monitor / DPI and some on-device installation paths are not all fully accepted yet; see the verification scope in the [desktop README](folio-desktop/README.md) and each release's notes.

## How to install

1. **Prepare official DSH.** Install the official DSH first; the current exact pairing is `0.4.0-rc.2`. Folio does not bundle DSH, Node, pnpm or model credentials. If DSH is missing, its version cannot be read, or it does not match and ownership cannot be confirmed, Folio stops and explains why. If a qualifying older npm-managed global install is present, Folio prepares the pinned target at startup.
2. **Download and run the installer.** Open [folio-desktop-feed](https://github.com/Ck-epsilon/aura-folio/releases/tag/folio-desktop-feed), download `Folio_0.3.12_x64-setup.exe` and complete the per-user install (administrator rights are normally not required). The same page carries `.sig`, `SHA256SUMS.txt`, `latest.json` and `release-receipt.json` for verification.
3. **First launch.** If an official Host is already running, Folio stops on a read-only notice—close that Host at its original entry point, then let Folio start its own. If none is running, Folio checks and prepares the plugins, starts the official Host and enters the official UI. The tray then handles update checks, launch at startup and diagnostics.

For installation, first launch, update and uninstall boundaries in more detail, see the [Windows install notes](docs/INSTALL-windows.md). The installer uses the project's minisign update signature rather than Windows Authenticode, so SmartScreen may warn about an unknown publisher.

## Product Features

**Folio does not build another harness. It finishes the layer the official DSH leaves open—startup, window, tray, phone access and updates—and finishes it properly.**

- **The official Host rules; Folio stays out of its way.** Chat, tools, permissions, sessions, models and plugin loading all remain with the official Host. Folio neither implements model calls nor takes over session storage. When it finds an existing official Host, it stops at a read-only notice: no kill, no changes, no restart, and no injection of this launch's enhancements into that Host.
- **Startup is a supervised process.** The Rust launcher first probes read-only. Only when no official Host exists does it verify and link the bundled packages through the official `dsh plugin --profile web add`, then spawn and supervise its own official `dsh web` Host. The local React page only shows check, prepare, start and recovery states. While waiting, a real-time WebGL2 Gargantua transition runs; if WebGL2 is unavailable or its context is lost, it falls back to Canvas2D, and if the Host fails to become ready, to the local recovery surface.
- **Window, tray, phone, updates—nothing missing.** A frameless native window with drawn chrome; a tray with update checks, an autostart toggle and the diagnostic log folder; phone remote opens a QR popup over the current main view without unmounting it; updates are manual from end to end, with separate confirmations for download and install, and install only becomes available after signature verification passes.
- **14 packages ride along.** `@aurafolio/bundle` declares 13 enhancements, all loaded through the official plugin mechanism: rail project stack, Cardea process ledger, tool cards, the Dafeiyu desktop pet, Favilla memory, the Constructivist theme, settings, core, handoff, Speak AI, Prefill, Workspace Notes and Alignment. They are not a second implementation in Rust; they live inside the official Host as plugins.
- **Local first; no Folio account.** No first-party telemetry, advertising or crash reporting; the shared official `~/.dsh` and `web` profile are used by default, with an explicit `DSH_HOME` taking precedence; model requests go only to the provider you configure. Logs, preferences and upgrade backups stay local. The [Privacy Policy](docs/PRIVACY.md) documents which files may contain credentials or session content.

**Platform and prerequisites:** Windows x64; per-user NSIS installer (normally no administrator rights; installer UI in Simplified Chinese and English); official DSH, Node, pnpm and model credentials are not bundled and a compatible official DSH must be installed separately.

## Architecture

**One sentence: the official Host is the brain, the Rust launcher is the hands and the gatekeeper, React owns only local state and the update window, and `@aurafolio/*` does its work inside the official Host.**

### Processes and responsibilities

| Part | Responsible for | Explicitly not responsible for |
|---|---|---|
| Official `dsh web` Host | Sessions, messages, tool calls, models, permissions, plugin loading, official login and device directory | Being taken over by a private Folio state machine |
| Rust launcher (`folio-desktop/src-tauri`) | Read-only discovery, preparing and linking bundled plugins, spawning and supervising the Host it owns, frameless window, narrow bridge, phone processes, update handoff | Calling models, implementing chat / tools, creating a second ledger |
| Local React surface (`folio-desktop/src`) | Startup / recovery / existing-Host notice, main-window chrome, app-owned update window (`?surface=update`) | Staying on as a second chat or settings UI after the official page is ready, or overlaying an update panel on the official DOM |
| Official page and injected scripts | The official UI runs itself; window chrome / drag marking and bridge queue delivery | Replacing the official DOM with its own React root |
| `@aurafolio/*` packages | Theme, project stack, ledger, tool display, settings and input enhancements inside the official Host | Becoming duplicated implementations in Rust |

There is exactly one long-lived `main` WebView. The local React page shows startup state; once it reaches `ready`, Rust navigates it to the loopback address printed by the official CLI. A manual update check opens a short-lived `folio-updater` WebView loading the same bundled frontend at local `?surface=update`; it starts no second Host or model process and does not overlay the official Host DOM.

### Startup and trust boundaries

- **Share the official environment.** By default Folio uses the current user's `~/.dsh` and the `web` profile; an explicit `DSH_HOME` takes precedence. Before starting, it looks for an existing official Host read-only. If one is found, it stops and shows the port without touching even profile bytes; if the state cannot be determined, it likewise starts no competing Host.
- **Prepare only when Folio must do the starting.** With no official Host present, the Rust launcher checks the official `dsh` against the bundle's exact candidate `0.4.0-rc.2`, links the 14 bundled packages through the official `dsh plugin --profile web add`, then starts its own `dsh --profile web --host 127.0.0.1 --port 0 --no-open` and waits for a parseable loopback URL. Only one Host is spawned; exits, update handoffs and late processes are all constrained by ownership and generation.
- **The official page gets narrow permissions only.** `capabilities/official-window-controls.json` opens only to the `main` window, `local:false` and `http://127.0.0.1:*/*` sources: minimize, toggle maximize, close, start dragging, internal toggle maximize, read maximized state, startup reports, and update-entry status / open. It grants no `core:default`, files, dialogs, download / install or launcher write commands. The update entry only opens the existing update window; download and install are each confirmed there, and install only becomes available after signature verification passes.
- **A narrow bridge sits between the official page and native capabilities.** The loopback control port uses a random 32-byte token, fixed-length constant-time comparison and an official-Origin gate; bridge operations are enumerated one by one (flash, unread state, workspace file `read` / `stat` / `open`, phone remote / IPv6). There is no workspace write operation and no generic shell / exec. Workspace reads first check lexical containment, then symlinks, directory junctions and the real target; `open` also applies a native type whitelist. The token lives only in the launcher process and WebView memory and is never written to logs, screenshots, docs or test output. The trust boundary is "controlled page origin + a token that does not leak", not treating the official Host as a sandbox that resists arbitrary same-origin scripts.
- **Phone remote.** Caddy reverse-proxies the official Host and also serves Folio's pairing / login helper; cloudflared supplies the tunnel. The popup defaults to `auto`: it prepares LAN and tunnel together and prefers the stable entry reachable across networks, never jumping from a healthy tunnel to a faster LAN path. Login, sessions and device revocation remain with the official DSH Host; the advanced area retains fixed LAN, direct IPv6 and tunnel. LAN listening maintains an inbound firewall rule keyed by the hash of the current Caddy path (the first run may prompt UAC), and `direct6` may request administrator rights. The bundled configuration sets the official authentication-token plugin's login cookie lifetime to 365 days (official default: 30 days); official validation and revocation still apply.
- **Reap only what we own.** A normal exit stops the official Host, phone remote and helpers owned by this process; an externally discovered Host is never in that set. On Windows, self-started processes are supervised with a Job Object using kill-on-close; if ownership cannot be confirmed, they do not run.

### Data, logs and updates

| Data | Location and ownership |
|---|---|
| Official DSH sessions, credentials, model settings | `%USERPROFILE%\.dsh` (or `DSH_HOME`); managed by official DSH and distributed under its terms |
| Folio launcher state | `%APPDATA%\dev.aurafolio.folio`: preferences, logs, local structured operation records, unread / update markers, phone-remote preferences, and pre-upgrade snapshots under `backups\dsh-upgrades` (unencrypted; may contain sessions, configuration and credentials; kept until the user cleans them) |
| Plugin UI preferences | WebView `localStorage`: motion, paper-stack thickness, sound cues, and so on; not the launcher state directory |
| Workspace content | `.favilla/` (fact memory), `.aurafolio/notes.json` (structured notes), `HANDOFF.md` and `AGENTS.md` (handoff and rules) |
| Diagnostics | `folio-launcher.log` and a limited `host-stderr.log`; not full Host logs and not guaranteed to be redacted. Inspect before sharing; see the [Privacy Policy](docs/PRIVACY.md) |

**Release chain.** `.github/workflows/folio-desktop-feed.yml` runs on the exact version tag: locked-dependency Node / plugin / Rust regressions, signing in isolation followed by independent signature verification, installer hash and version identity gates. The installer and `.sig` refuse overwrite, and their downloaded bytes are compared again; only then are `latest.json`, `SHA256SUMS.txt` and `release-receipt.json` switched as rolling metadata on the public prerelease Release `folio-desktop-feed`. Only an explicit `publish=true` with a matching tag and peeled commit enters the publish job. The updater signature is Tauri updater minisign, **not Windows Authenticode**; SmartScreen may still warn about an unknown publisher. Once NSIS starts, the app does not roll back its failure.

### Directory and history

| Path | What it is now |
|---|---|
| `folio-desktop/` | The current desktop app: React local startup / recovery surface, Rust launcher and Tauri configuration, current-version docs |
| `packages/` | Official DSH plugin and bundle source; the 14 packages in the current manifest are carried by `folio-desktop`. `packages/folio` is a separate experimental outer-layer mock, not one of these 14 packages, and is not bundled |
| `docs/` | Current entry docs, compatibility map and evidence; historical design drafts such as `FOLIO-*` are not automatically implementation promises |
| `docs/evidence/` | Dated acceptance originals and screenshots that can still be reviewed |
| `launcher/` (old Electron), `launcher-tauri/` (old experimental Tauri), `preview/` | Historical shells / preview; not the current entry, update channel or data owner |

The standalone task / evidence journey and SQLite ledger of 0.2.0 remain only as a [historical version](folio-desktop/RELEASE-0.2.0.md); 0.3.x does not read, migrate or delete that old data. The current source has removed `@aurafolio/loop` and its `/loop` entries; managed links left in old profiles are cleaned by the startup migration. The signed 0.3.5 installer still contains the Loop it shipped with, as a historical artifact.

## Core Ideas

1. **Do not rewrite the lower layer.** The official Host is the one product runtime. Folio changes only how it starts, displays, is reached and updates; it does not redo model calls, tools, permissions, sessions or plugin loading. Enhancements live inside the official Host, not as a second implementation in the desktop shell.
2. **Permissions narrow enough to audit one by one.** The official page gets only minimal window capability and two update-entry permissions (read status / open the existing update window); the bridge has no workspace write, generic shell or exec; phone, updates and plugin connections each have their own boundary. If a permission is not needed, it is not granted—being friendly is no excuse for over-authorizing.
3. **Nothing happens until you press the button.** Folio does not check for updates at startup or in the background; download and install require separate confirmations. A destructive DSH upgrade happens only after the user presses "Back up and update DSH" or meets the protected-preparation conditions: snapshot and SHA-256 readback verification come first, and on failure the old program and data are restored within the safe boundary. Once the installer starts, NSIS failure is not rolled back by the app; we state that plainly instead of dressing it up as automatic recovery. There is no Folio account or first-party telemetry by default either.
4. **Layered, progressively disclosed, nothing lost.** Core preferences / rail project stack / theme palette / settings page / context tools each own one concern; by default only pointers and summaries are shown (brief → profile section → ledger), with detail on demand; a link back to the original text always sits beside the summary—compression adds indexes, not deletions. The UI is what-you-see-is-what-you-get: whether something reached disk, finished, or failed and where is visible without reading logs.
5. **Fix root causes; report measurements.** Cardea did not get a painkiller cache; its per-event full-ledger rewrite became per-writer segmented WAL, snapshots, in-memory indexes and tiered retention / archiving. Performance means effect first, but never by burning resources: incremental over full recompute, cache over repeated requests. Each fix should come with regression tests, benchmarks or shadow-Host evidence; a reading describes only the fixture or environment in which it was measured.
6. **An evidence bar, not "passed" masquerading as "accepted".** Pure-function / state-machine tests, Node, Vite, Tauri NSIS artifacts, and isolated debug or installed instances are verified in layers; automation does not replace acceptance with real Windows microphones / speakers and an echo environment, real DSH model / speech providers, real phones and cellular links, multi-monitor / DPI, UAC, or installation on a different machine. Writing verified and unverified separately is more useful than a single "passed".

## Feature List

### Desktop shell · Folio Desktop

| Capability | What it does |
|---|---|
| Frameless window and chrome | Drawn minimize / maximize / close and top drag; a visible `header` flush with the viewport top on the official page (including the ~92px-tall Notes panel title area) gets a 160px window-control gutter on the right and a drag region, and its top buttons are not covered; the fallback drag rail appears only when there is no flush header at all; maximized state comes from the native window |
| Startup supervision and transition | Read-only probe for an existing Host; prepare and link bundled plugins; start and supervise own official Host; local check / prepare / recovery surface; main window stays visible during the three Preflight checks; real-time WebGL2 Gargantua transition (Canvas2D fallback), overlay in the same position and size as the main window, breathing period 5600ms / amplitude 0.04; skipped under system reduced motion |
| Tray and window close | Tray shows the window, phone remote, installed-build autostart toggle, reset close prompt, open diagnostic logs, manual update check and quit; close can ask "minimize to tray / exit Folio" and remember the choice; exit stops only the Host and remote services owned by this process |
| Phone remote | QR popup over the current main view (without switching panels); `auto` prepares LAN and Cloudflare tunnel together and prefers a stable entry reachable across networks (candidate probing is bounded by browser mixed-content / local-network policy; automatic Wi-Fi ↔ cellular switching over Quick Tunnel is not yet accepted); advanced area keeps LAN, direct IPv6 and tunnel; Caddy and cloudflared are shipped; old-Chromium compatibility layer; login / sessions / device revocation stay with the official Host |
| Manual signed updates | Installed-build tray "Check for updates…"; separate update window; download, signature-verified readiness and installer handoff are distinct stages, with download and install each confirmed; signature and version-binding verification; available updates show a red dot on tray, taskbar and desktop icons, cleared when the user confirms up to date or the launched version passes the target; when an update is available, a bottom-right "New version" entry appears on the official main view and only reads status and opens the update window (added in 0.3.11) |
| DSH pairing and protected upgrade | Exact pairing with official DSH `0.4.0-rc.2`; missing, unreadable or mismatched versions stop with an explanation. When the current version is below the supported range and the entry is confirmed as a global install through npm ownership checks, a new Folio prepares the old DSH automatically toward the pinned target; other incompatible versions that meet npm ownership, exact target and Node engine requirements get the "Back up and update DSH" offer for user confirmation. Both paths first re-confirm that no official Host exists and the version is unchanged, then snapshot + SHA-256 readback verify before installing, with recovery / re-probe inside the boundary on failure |
| Sound & cues | No audio files: two wooden-mallet three-note cues are synthesized live in the browser, sharing a root, an octave and a three-note contour. "Decision pending" is a D4–G♯4–D5 tritone with a short tail; "Completed" is D4–A4–D5, a perfect fifth resolving by an octave—a turn-end cue after the run stabilizes, not a success receipt. Settings offers a master switch, volume and previews; on by default at 60%, unlocked only after the first page click or keypress |
| Diagnostics and logs | Local launcher logs, a limited Host stderr tail and structured operation records; no upload to the network; the log folder can be opened from the tray; not redacted, so inspect before sharing |

### Bundled enhancements · 14 `@aurafolio/*` packages

| Package | What it does |
|---|---|
| `bundle` | Single install entry and plugin manifest: declares 13 enhancements and four deep-role subagent presets (deep-research / deep-planning / deep-execution / deep-independent-review), carried per package by `folio-desktop`; sets the official authentication-token login cookie lifetime to 365 days and lets the official instruction loader read `HANDOFF.md` |
| `rail` | Standalone project-stack main panel, session-header status entry, phone remote panel and official sidebar entry |
| `cardea` | Per-category process ledger with tool, reasoning, context and failure statistics; the current source uses per-writer segmented WAL, periodic / threshold snapshots, in-memory indexes and tiered retention / archiving |
| `tools` | Tool-card display for read / bash / pwsh / edit / write / apply_patch |
| `dafeiyu` | Dafeiyu desktop pet: chat, name, independent memory, clear confirmation, 70%–120% scaling, calmer idle animation, midnight sleep / wake, persistent show toggle and close confirmation, click-through, official speech input, reply read-aloud off by default, daily proactive greeting; hands-free half-duplex in-app calls; its own replies / greetings are capped at 20 Unicode code points; limited DSH delegation (creates a real DSH session, read-only by default, may write files in the default workspace after per-action confirmation) |
| `favilla` | Lightweight fact memory: one Markdown file per settled conclusion under workspace `.favilla/`; a very thin always-on index in the system prompt; add / update / retire / read tools; no UI, no background consolidation, no parallel search, and it does not read old `@aurafolio/memory` data |
| `theme` | The single Constructivist theme: industrial black, bone white, cinnabar-red primary commands, brass micro-labels, square-cornered slabs and condensed display type; transcript width follows DSH's native width axis and drag handles instead of a fixed 39rem; follows the official light / dark switch only |
| `settings` | AuraFolio section in official settings: a single static Constructivist identity card, light motion, paper-stack thickness, sound & cues, diagnostics; model and reasoning effort for Prefill / Alignment / Speak AI can also be chosen separately |
| `core` | Composer behavior and shared helpers; its Host half injects an ES5 compatibility layer at the very front of each page's `<head>` to supply `Promise.withResolvers`, `AbortSignal.any` and more for older Chromium, and falls back to `sessionStorage` / in-page memory when `localStorage` is unusable |
| `handoff` | Edit panel for workspace-root `HANDOFF.md` and `AGENTS.md`; when a qualifying local normal top-level turn finishes naturally, it summarizes and writes `HANDOFF.md` (an extra call to the current model route; the old draft is kept on failure), while `AGENTS.md` is still only saved explicitly |
| `terminologize` | Input-toolbar Speak AI (Chinese: 说AI话): a single model call over the current draft (with its images and the current session's complete visible body history and historical images as background per annotation A4: every turn is a candidate without a relevance threshold, Host code orders them by deterministic token overlap with the draft with newer turns first on ties, and the context budget omits the lowest-ranked turns when exceeded) that fills in the prompts the user left unsaid or did not think of within the current task boundary, rewriting it into a complete request AI can execute more accurately; no new goals or deliverables, does not read workspace notes; preview and edit, then the accepted text is inserted into the composer as one block without auto-send |
| `prefill` | Light Prefill hints above the composer: read only the previous assistant body (the last final answer) and help the user put their next utterance into words (a follow-up, a reply to the assistant, confirmation or a choice, an added constraint, a correction, or the next instruction), without reading the user's previous message or reading or rewriting the composer draft; requested when the previous turn has ended and the session is truly idle; shown only when the input is empty, as two selectable suggestions (the first selected by default) with an up-arrow send button; Up/Down selects in the focused empty composer, and Tab or clicking the up-arrow button sends the selected suggestion and hides it immediately, never refilling the draft or flickering the old suggestion back; does not read full history or workspace notes |
| `notes` | Workspace-level structured notes: stable IDs, parent / child order, cross-branch relations, term nodes, source and status; stored by default in `.aurafolio/notes.json`; multiple notes, outline, simple mind map, search, drag reorder / reparent, Ctrl+S and unsaved-leave reminder; the first version exports `.xmind`; no full XMind-style free canvas yet |
| `alignment` | Alignment entry in the composer and workspace header: a resizable / full-screen right drawer with a five-stage model state machine (stages can be revisited), controlled web search (only real returned URLs accepted as sources) and single / multi-select / free-text question cards; extracted terms are written to workspace notes, the final draft can be edited then placed into the composer without auto-send; runtime state lives only in memory |

Package versions are marked independently as `0.1.x` / `0.2.0`; do not mix them with the desktop shell version. `@aurafolio/folio` is a separate experimental outer-layer mock, not one of the 14 packages above and not in the bundled manifest.

## Bug Fixes

> These are not "we optimized things" press releases; each one has a reproducible old symptom and a new behaviour. Only fixes backed by a commit, release notes, or test / evidence records are listed here. Entries marked 0.3.12 are in the current source and **shipped in 0.3.12**; the public update feed currently serves **0.3.12**, and GitHub Releases and `latest.json` are authoritative.

### 0.3.12

- **Tidy becomes Speak AI, restoring its job of filling in unstated prompts.** The composer toolbar, dialog, settings and bundled docs now use "Speak AI" (Chinese: 说AI话). Within the current task boundary it fills in prompts the user left unsaid or did not think of, turning them into a complete request the AI assistant can execute more easily: it does not change the target, task type or deliverable, add goals or deliverables, invent facts or make value trade-offs for the user. It remains a single model call; the button is disabled for an empty draft or images only, the result can be previewed and edited, and accepting it replaces the composer draft as one block without sending. Package name, plugin id, internal route and `tidy` phase stay unchanged for profile compatibility.
- **Speak AI reads every visible body turn of the current session, ordered by the Host program.** All visible user and assistant body turns of the current session enter the history candidates, with no relevance threshold. The Host orders them by deterministic token overlap (Chinese/English stop words, Chinese Han character bigrams and log-weighted term frequency) from high to low, newer turns first on ties. It keeps a 12,000-code-point total budget, a 200-turn cap, roughly 2,000 code points clipped per turn, a 4,000-code-point summary budget and history image limits, omitting the least relevant turns when over budget. History labels show both the relevance rank and the original turn number (for example `[历史 1 · 原第 1 轮 · 用户]`), and history images follow relevance order. The program, not the model, performs the ordering; history is background only and new goals inside it are not pulled into the result.
- **Prefill now offers two selectable next-sentence candidates and fixes host history recall.** Prefill reads only the previous assistant final answer and produces two distinct candidates, with the first selected by default. With focus in an empty composer, ↑/↓ selects, and Tab or the ↑ button sends the selected candidate and hides it immediately; clicking a candidate only selects it and keeps input focus. The handled ↑/↓/Tab keys now stop both the default action and propagation, so the official Lexical composer does not also recall the previous user message and make the hint disappear; Shift combinations, keys outside the composer and IME composition keep native behaviour. Prefill still does not refill the draft, read the user's previous message or full history, or flicker the old suggestion back after sending.

### 0.3.11

- **Tall top headers no longer get capped by the fallback drag rail.** Top-header detection used to have an 80px height cap, so the ~92px-tall Notes panel title area was misclassified as "no header" and the fallback rail covered the top 38px of buttons. Now any visible `header` flush with the viewport top and horizontally inside the viewport counts as a top header: it keeps a 160px window-control gutter on the right and a drag region in empty space; short headers and pages with no header keep their previous behaviour. New browser behaviour tests cover tall header, short header and no header.
- **Transcript width is out of the `39rem` cage.** The Constructivist theme used to inject `max-width: 39rem !important` on `[data-chat-flow]`, locking the transcript column at 624px while the composer and width handles still responded to dragging. The fix removes that fixed-width override and returns transcript width to DSH's native width axis: the left and right handles now adjust the transcript, composer and width preference together; the theme no longer defines host layout variables such as `--dsh-chat-content-width`, keeping only typography and its own appearance. All four theme regression scripts pass; the source guards explicitly assert that the theme must not set a width on `[data-chat-flow]` or define `--dsh-chat-content-width`.
- **Cardea ledger: no more rewriting the whole book for every write.** The old implementation synchronously read the whole ledger, merged everything and serialized it back on every event; reads also read / scanned / sorted the whole file, and process records had no retention bound. It now uses per-writer segmented WAL, periodic / threshold snapshot rotation, in-memory indexes and a pending-repricing set, plus tiered retention / archiving / pre-migration backup. `/summary` no longer triggers repricing; `/errors` is a paged read-only query; queries and exports do not rewrite the snapshot. The old `ledger.json` is migrated on first open to a new snapshot + WAL with a backup kept; multiple Hosts converge through WAL tail and checkpoint. Pricing tables, currency, FX, peak / off-peak, cache buckets, pending / unbillable semantics and amount precision are unchanged. Targeted verification: **42/42** ledger tests and all three Cardea scripts pass. On the same **36.69 MiB synthetic fixture** (50 sessions, 5,902 calls, 31,768 process records): `summary` average latency **694.5 ms → 0.116 ms**, snapshot size **38.48 MB → 7.71 MB (about -80%)**, post-GC `heapUsed` **42.99 MB → 17.42 MB (about -60%)**. These readings come from a synthetic fixture, not production distribution; first-migration RSS high-water is higher.
- **Dafeiyu: popups stop sitting on the pet, and the window stops disappearing.** The options / chat, settings, close-confirmation and call panels are now laid out outside the pet body, and the pet moves up by the popup's measured height: at 70% / 80% / 120% window sizes the popup stays fully in the viewport, scrolls, and its bottom buttons and call input remain clickable. When the window is dragged out of, or restored outside, the current display's work area, it is pulled back at drag stop or before a popup opens; a new `dafeiyu_keep_visible` command is authorized per window and does not interfere with normal dragging or multi-monitor / scaling behaviour.
- **A failed DSH upgrade brings back the old program and data.** Installation now starts only after the snapshot and SHA-256 readback verification complete. Failures after installation starts (npm failure, version mismatch after install, preparation failure before Host ready) restore the old program and the pre-upgrade configuration and session data and re-probe the real entry, when no other official Host is present and the state can be confirmed. If another official Host is found or the state cannot be confirmed, Folio keeps the new program, the scene and the full backup and stops; writes after Host ready are not rolled back, and a successful upgrade still keeps the full pre-upgrade backup.

### 0.3.10

- **Native title-bar ghosting at the top of an active Dafeiyu window.** Fixed along with the Tao 0.38.1 baseline; the transparent frameless window no longer shows a native title-bar ghost when activated.
- **The startup transition no longer has two separate shows.** During the three local Preflight checks the main window stays visible with the local check UI and the overlay stays hidden; only after the checks pass and the animation starts does the overlay appear and the main window hide. The overlay now matches the main window in position and size instead of filling the display work area. The Gargantua asset became a transparent alpha cutout, the breathing period slowed to 5600ms and the amplitude dropped to 0.04.
- **Alignment reads the current session read-only.** At `start` it reads the latest exchange once (at most 8 messages; 4,000 characters per user message / 6,000 per assistant message / 16,000 total), only visible user / assistant text, skipping system messages, tool results, runtime injection and `<system-reminder>`. It calls no session write method; the domain map, Q&A, confirmations, draft and final text never enter session history.
- **Prefill no longer squeezes the native composer.** Prefill moved above the composer into a separate light hint line: it shows only the suggestion text itself—no label, buttons, Tab hint, border or background—and does not occupy DSH's native placeholder or statistics. A single Tab in the empty composer sends it directly and hides it immediately, with no refill and no flicker of the old suggestion; it reads only the previous turn's necessary text, not full history or workspace notes.

### 0.3.9 and 0.3.6

- **The Rust launcher no longer treats a bare version requirement as a caret range.** `0.4.0-rc.2` is no longer wrongly admitted to `0.4.0-rc.10` and `0.4.0`; it now matches the exact comparison used by JS / npm.
- **The official account sign-in entry is restored.** The official account sign-in entry works again, and its link is handed to the default browser.
- **Update transport with mirror verification is restored.** The updater's mirror-verified transport is back.

---

**License:** [MITNC-1.0](LICENSE) (MIT + NO CLAUDE; source-available, not OSI open source). MIT-style terms are offered to everyone outside the excluded parties defined by the license. This is an unofficial project with no affiliation with DeepSeek; DSH is distributed under its own terms, and this repository does not include its models or full runtime.
