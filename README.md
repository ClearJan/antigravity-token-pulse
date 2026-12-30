<p align="center">
  <img src="docs/images/hero-banner.png" alt="Token Pulse — Unified AI Token Heatmap & Analytics for macOS and Windows" width="100%" />
</p>

<p align="center">
  <strong>English</strong> ·
  <a href="docs/README.zh-CN.md">简体中文</a> ·
  <a href="docs/README.zh-TW.md">繁體中文</a> ·
  <a href="docs/README.ja.md">日本語</a> ·
  <a href="docs/README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c68cf?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/version-2.1.1-d97757?style=flat-square" alt="Version 2.1.1" />
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-2d8a59?style=flat-square" alt="macOS and Windows" />
  <img src="https://img.shields.io/badge/node-%3E%3D18%20(24%2B%20for%20Zstd)-5b76c9?style=flat-square" alt="Node.js 18+" />
</p>

---

**Token Pulse** is a native Google Antigravity plugin (MCP App) that aggregates your personal token usage across **Antigravity** and **Codex**, across **all local accounts**, and across **macOS and Windows** — rendered as a GitHub-style activity heatmap directly inside Antigravity.

No external web server, no browser extension, no account credentials, and no chat logs leaving your machine.

---

## Preview

<p align="center">
  <img src="docs/images/dashboard-dark.png" alt="Token Pulse Dark Mode Dashboard (Claude Clay palette)" width="100%" />
</p>

<details>
<summary><strong>Light Mode (Forest Emerald palette) & 2× Retina Share Card</strong></summary>

<br />

<p align="center">
  <img src="docs/images/dashboard-light.png" alt="Token Pulse Light Mode Dashboard (Forest Emerald palette)" width="100%" />
</p>

<p align="center">
  <img src="docs/images/share-card.png" alt="Token Pulse 2x Retina Share Card Export" width="100%" />
</p>

</details>

---

## Why Token Pulse

If you switch between multiple accounts or bounce back and forth between a Mac and a Windows desktop while using both Antigravity and Codex, your usage history ends up fragmented across local folders and compressed archive files.

Token Pulse reads local transcript logs directly on each machine, normalizes token accounting into a compact hourly ledger, and optionally merges devices through your own private GitHub repository:

- **Account-agnostic totals**: Reads local transcript directories regardless of which account you signed in with — no session cookies, no API quota scraping, no risk to your accounts.
- **Antigravity + Codex in one view**: Parses Antigravity `transcript.jsonl` logs alongside Codex `.jsonl` sessions and native Zstd-compressed `.jsonl.zst` archives (`sessions/` and `archived_sessions/`), deduplicated by session UUID.
- **Accurate token normalization**: Codex `input_tokens` includes `cached_input_tokens`, whereas Antigravity records them separately. Token Pulse normalizes both into `Fresh Input`, `Cache Read`, and `Output` so totals and cache hit rates stay accurate.
- **Fast & lightweight**: Incremental byte-offset streaming for active `.jsonl` logs, 4-worker parallel native `zlib.createZstdDecompress()` for `.jsonl.zst` archives, and checkpointed ledger persistence.
- **History survives local cleanup**: Once scanned into the local ledger and synced to GitHub, monotonic merging preserves your historical totals even if old transcripts are pruned or rotated.
- **Native Antigravity UI**: Opens from the left sidebar (`global`) or the side pane `+` menu (`aux_pane`), supports Light/Dark host themes, 3 heatmap palettes (*Claude Clay*, *Forest Emerald*, *Slate Indigo*), 5 UI languages (`EN`, `简体中文`, `繁體中文`, `日本語`, `한국어`), model series rollup, and 2× Retina PNG share card export.

---

## How It Works & Privacy

<p align="center">
  <img src="docs/images/architecture.svg" alt="Token Pulse Cross-Device Architecture" width="100%" />
</p>

### What stays local vs. what syncs

| Data | Stays on your disk | Synced to your private GitHub repo |
| --- | :---: | :---: |
| Prompts, code, tool outputs, file paths | Yes | **Never** |
| Account emails, cookies, OAuth sessions | Yes | **Never** |
| Anonymized hourly token counts (`YYYY-MM-DDTHH`, source, model, in/cache/out/calls) | Yes | Optional (only if you enable sync) |

Each device writes only to its own directory (`data/<deviceId>/<YYYY-MM>.json`), so macOS and Windows never overwrite each other or create merge conflicts. Pulling uses Git tree blob SHAs to skip unchanged months.

---

## Installation

> **Requirements**
> - **Node.js 18+** (Node.js **24+** recommended if you want built-in native Zstd decompression for older Codex `.jsonl.zst` archives; no extra binaries needed).
> - The repository ships prebuilt `dist/server.mjs` and `dist/index.html`, so end users do **not** need `npm install`.

### macOS

```bash
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
chmod +x scripts/install-mac.sh
./scripts/install-mac.sh
```

Installs to `~/.gemini/config/plugins/token-pulse/`.

### Windows (PowerShell)

```powershell
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

Installs to `%USERPROFILE%\.gemini\config\plugins\token-pulse\`. The Windows installer updates files in-place so it works even while Antigravity is open.

After installing on either OS, refresh plugins or restart Antigravity, then open **Token Pulse** from the left sidebar or the side pane `+` menu. You can also ask the assistant directly (for example: *"Show my token usage for the last 30 days"*).

<details>
<summary><strong>Or let Antigravity install &amp; configure sync for you (one prompt for macOS &amp; Windows)</strong></summary>

Paste this prompt into Antigravity on your Mac, and again on your Windows machine:

```text
Install and configure the open-source Token Pulse plugin on this machine:
1. Check Node.js (18+ required; 24+ recommended for Codex .jsonl.zst archives) and git.
2. Clone (or git pull) https://github.com/ClearJan/antigravity-token-pulse.git into ~/antigravity-token-pulse (macOS) or %USERPROFILE%\antigravity-token-pulse (Windows). Prebuilt dist/ files are included — no npm install needed.
3. Run ./scripts/install-mac.sh (macOS) or powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1 (Windows), keeping any existing plugin_data untouched.
4. Refresh the token-pulse_token-pulse MCP server to initialize config.json.
5. If GitHub CLI (gh) is logged in, create (or reuse) a PRIVATE repo <my-github-username>/token-pulse-sync, configure config.json sync with authMode "gh-cli" (preserving my existing deviceId/deviceName), refresh token-pulse_token-pulse again, and wait 15s for initial sync. If gh is not logged in, do not ask for a PAT in chat — just verify local stats and tell me how to enable sync in Settings.
6. Run get_usage_summary(range="all") and report the install status, sync status, and totals.
```

</details>

### Upgrading

```bash
git pull origin main
# macOS:
./scripts/install-mac.sh
# Windows:
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

Your sync settings and historical ledger live outside the plugin install folder (`~/.gemini/antigravity/plugin_data/token-pulse/` on macOS, `%USERPROFILE%\.gemini\antigravity\plugin_data\token-pulse\` on Windows), so upgrading never erases your data.

---

## Cross-Device Sync Setup (macOS + Windows)

Sync is completely optional — Token Pulse works out of the box on a single machine. To combine macOS and Windows into one unified view:

1. Create a **Private** repository on GitHub (for example `yourname/token-pulse-sync`) initialized with a README.
2. Open **Token Pulse → Settings** on each machine and enter `yourname/token-pulse-sync`.
3. Pick an authentication mode:

#### Option A: GitHub CLI (`gh`) — recommended, zero token on disk

If you already use [GitHub CLI](https://cli.github.com/) (`gh auth login`), select **GitHub CLI (gh · zero-token)**. Token Pulse reads your active session token from the OS keychain on demand and never writes a secret to `config.json`.

#### Option B: Fine-grained Personal Access Token (PAT)

1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and select your private sync repo.
3. Under **Repository permissions → Contents**, set **Read and write**.
4. Paste the token into Token Pulse Settings on both machines and click **Save & Sync Now**.

> **WSL2 Codex users on Windows**: If you run Codex inside WSL2, add `\\wsl$\<Distro>\home\<user>\.codex\sessions` under **Settings → Extra Scan Directories**.

---

## Data Paths Scanned Locally

| Source | Local Paths |
| --- | --- |
| **Antigravity** | **macOS**: `~/.gemini/antigravity/brain/*/transcript.jsonl`<br>**Windows**: `%USERPROFILE%\.gemini\antigravity\brain\*\transcript.jsonl` |
| **Codex** | **macOS**: `~/.codex/sessions` & `~/.codex/archived_sessions` (`.jsonl`, `.jsonl.zst`)<br>**Windows**: `%USERPROFILE%\.codex\sessions` & `archived_sessions` (`.jsonl`, `.jsonl.zst`) |

Multiple Antigravity or Codex accounts under the same OS user share these directories and are aggregated automatically. If you isolate separate Codex accounts with custom `CODEX_HOME` directories, run Codex in WSL2, or use additional Antigravity profiles, add those paths under **Settings → Extra Scan Directories**.

---

## Development

```bash
npm install
npm run typecheck   # TypeScript strict check
npm run build       # Builds single-file dist/index.html + bundled dist/server.mjs
npm test            # End-to-end MCP stdio & scanner/ledger tests
```

Project layout:

```text
src/
├── server/
│   ├── index.ts          # MCP Server + MCP App resource & tool registration
│   ├── scanner.ts        # Antigravity transcript.jsonl scanner
│   ├── codexScanner.ts   # Streaming Codex .jsonl & parallel .jsonl.zst parser
│   ├── ledger.ts         # Compact v2 hourly ledger + monotonic merge
│   ├── aggregator.ts     # KPI, heatmap quantiles, trends, rhythm & breakdowns
│   ├── githubSync.ts     # Per-device GitHub Contents/Tree sync (gh CLI & PAT)
│   └── config.ts         # Local plugin configuration storage
├── shared/
│   ├── types.ts          # Shared RPC/dashboard payload types
│   └── pricing.ts        # Public API reference pricing & model normalization
└── ui/
    ├── main.ts           # MCP App view entrypoint & state loop
    ├── i18n.ts           # EN / 简中 / 繁中 / 日本語 / 한국어 translations
    ├── styles.css        # Warm editorial theme & 3 heatmap palettes
    └── components/       # KPI cards, heatmap, trend SVG, models, share card, settings
```

---

## License

[MIT](LICENSE)
