<p align="center">
  <img src="images/hero-banner.png" alt="Token Pulse — 跨裝置 AI Token 使用熱力圖與統計外掛" width="100%" />
</p>

<p align="center">
  <a href="../README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>繁體中文</strong> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c68cf?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/version-2.1.1-d97757?style=flat-square" alt="Version 2.1.1" />
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-2d8a59?style=flat-square" alt="macOS and Windows" />
  <img src="https://img.shields.io/badge/node-%3E%3D18%20(24%2B%20原生%20Zstd)-5b76c9?style=flat-square" alt="Node.js 18+" />
</p>

---

**Token Pulse** 是一個原生的 Google Antigravity 外掛（MCP App），將你本機所有帳號下的 **Antigravity** 與 **Codex** 消耗整合成一份個人總帳，支援 **macOS + Windows** 雙端合併，直接在 Antigravity 側邊欄以 GitHub 風格熱力圖呈現。

無須額外啟動網頁伺服器、不需要瀏覽器擴充套件、不讀取帳號憑證，也不上傳任何對話內容。

---

## 介面預覽

<p align="center">
  <img src="images/dashboard-dark.png" alt="Token Pulse 深色模式儀表板（陶土暖橘主題）" width="100%" />
</p>

<details>
<summary><strong>展開檢視淺色模式（森系翡翠主題）與 2× 高清戰績卡</strong></summary>

<br />

<p align="center">
  <img src="images/dashboard-light.png" alt="Token Pulse 淺色模式儀表板（森系翡翠主題）" width="100%" />
</p>

<p align="center">
  <img src="images/share-card.png" alt="Token Pulse 2x Retina 戰績分享卡" width="100%" />
</p>

</details>

---

## 主要特色

在 Mac 與 Windows 兩台電腦之間切換，同時使用 Antigravity 與 Codex，又常切換多個帳號時，Token 紀錄往往分散在各個資料夾與壓縮檔裡。Token Pulse 直接解析本機紀錄檔並建立精簡的小時級帳本，再透過你自己的 GitHub 私有儲存庫合併多台裝置：

- **無關帳號切換**：直接讀取本機工作階段紀錄，無論切換幾個帳號都自動加總，不碰 Cookie、不輪詢雲端額度 API。
- **Antigravity + Codex 統一統計**：同時支援 Antigravity `transcript.jsonl` 與 Codex `.jsonl` / `.jsonl.zst` 壓縮封存（涵蓋 `sessions/` 與 `archived_sessions/`，依工作階段 UUID 去重）。
- **精準正規化計算**：自動處理 Codex（`input_tokens` 內含快取）與 Antigravity（分開記錄）的口徑差異，拆分為「新鮮輸入 / 快取讀取 / 模型輸出」，避免重複統計。
- **輕量高速**：活躍 `.jsonl` 採位元組偏移量增量讀取；大量 `.jsonl.zst` 封存透過 Node 原生 `zlib.createZstdDecompress()` 4 執行緒串流解壓並分段寫入快取，不卡住介面。
- **清理紀錄不遺失歷史**：採單調遞增合併策略，就算之後清除本機舊對話，已入帳的累計數據與熱力圖仍會完整保留。
- **原生 Antigravity 介面**：支援左側邊欄全頁與右側 `+` 副面板開啟，自動配合深/淺色主題，內建 3 套熱力圖配色、5 種介面語言、模型依系列合併/細分檢視，以及一鍵匯出 2× Retina PNG 分享卡。

---

## 架構與隱私保護

<p align="center">
  <img src="images/architecture.svg" alt="Token Pulse 跨裝置同步架構圖" width="100%" />
</p>

| 資料內容 | 保留於本機磁碟 | 同步至 GitHub 私有儲存庫 |
| --- | :---: | :---: |
| 對話正文、程式碼片段、工具輸出、檔案路徑 | 是 | **絕不上傳** |
| 帳號信箱、Cookie、OAuth 登入狀態 | 是 | **絕不上傳** |
| 去識別化的小時級統計數字（時間、來源、模型、輸入/快取/輸出/呼叫數） | 是 | 選用（僅在開啟同步時） |

每台裝置只寫入各自目錄（`data/<deviceId>/<YYYY-MM>.json`），Mac 與 Windows 互不覆蓋、零合併衝突；拉取時會比對 Git blob SHA，只下載有變動的月份。

---

## 安裝方式

> **環境需求**
> - **Node.js 18+**（若需解析 Codex 歷史 `.jsonl.zst` 封存檔，建議使用 **Node.js 24+**，內建原生 Zstd 解壓縮）。
> - 儲存庫已內含預先建置完成的 `dist/server.mjs` 與 `dist/index.html`，不需執行 `npm install`。

### macOS

```bash
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
chmod +x scripts/install-mac.sh
./scripts/install-mac.sh
```

安裝目標為 `~/.gemini/config/plugins/token-pulse/`。

### Windows (PowerShell)

```powershell
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

就地覆蓋安裝至 `%USERPROFILE%\.gemini\config\plugins\token-pulse\`（Antigravity 執行期間亦可直接覆蓋更新）。

安裝後重新整理外掛或重開 Antigravity，即可在左側邊欄或右側 `+` 選單開啟 **Token Pulse**。

### 升級更新

```bash
git pull origin main
# macOS:
./scripts/install-mac.sh
# Windows:
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

同步設定與歷史帳本儲存在獨立資料目錄（`~/.gemini/antigravity/plugin_data/token-pulse/`），升級不會清除既有資料。

---

## 設定 Mac + Windows 跨裝置同步

單機使用不需設定即可直接運作。若要合併多台電腦：

1. 在 GitHub 建立一個 **Private（私有）** 儲存庫（例如 `yourname/token-pulse-sync`，勾選初始化 README）。
2. 在兩台電腦開啟 **Token Pulse → 設定**，填入 `yourname/token-pulse-sync`。
3. 選擇認證方式：
   - **GitHub CLI (`gh`)（推薦，免寫入 Token）**：若本機已執行 `gh auth login`，直接切換為 `gh-cli` 模式，憑證由系統鑰匙圈讀取，磁碟不留明文 Token。
   - **Fine-grained PAT**：在 GitHub 建立僅授權該私有儲存庫 `Contents: Read and write` 的 Fine-grained Token，貼入兩台裝置後點擊 **儲存並立即同步**。

> **Windows WSL2 使用者**：若在 WSL2 內使用 Codex，或透過多個 `CODEX_HOME` 隔離多組帳號，可在 **設定 → 附加掃描目錄** 加入對應路徑（例如 `\\wsl$\<發行版>\home\<使用者>\.codex\sessions`）。

---

## 本機掃描路徑

| 工具 | 本機掃描目錄 |
| --- | --- |
| **Antigravity** | **macOS**：`~/.gemini/antigravity/brain/*/transcript.jsonl`<br>**Windows**：`%USERPROFILE%\.gemini\antigravity\brain\*\transcript.jsonl` |
| **Codex** | **macOS**：`~/.codex/sessions` 與 `~/.codex/archived_sessions`（`.jsonl` / `.jsonl.zst`）<br>**Windows**：`%USERPROFILE%\.codex\sessions` 與 `archived_sessions`（`.jsonl` / `.jsonl.zst`） |

---

## 本地開發與測試

```bash
npm install
npm run typecheck
npm run build
npm test
```

---

## 授權條款

[MIT](../LICENSE)
