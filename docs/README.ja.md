<p align="center">
  <img src="images/hero-banner.png" alt="Token Pulse — クロスデバイス AI トークン消費ヒートマップ＆分析プラグイン" width="100%" />
</p>

<p align="center">
  <a href="../README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <strong>日本語</strong> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c68cf?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/version-2.1.1-d97757?style=flat-square" alt="Version 2.1.1" />
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-2d8a59?style=flat-square" alt="macOS and Windows" />
  <img src="https://img.shields.io/badge/node-%3E%3D18%20(24%2B%20Zstd対応)-5b76c9?style=flat-square" alt="Node.js 18+" />
</p>

---

**Token Pulse** は、Google Antigravity 向けのネイティブプラグイン（MCP App）です。ローカル上の全アカウントにわたる **Antigravity** と **Codex** のトークン消費量を自動集計し、**macOS + Windows** をまたいだ個人合計を GitHub 風ヒートマップとして Antigravity 内に直接表示します。

外部 Web サーバーもブラウザ拡張も不要。アカウント認証情報や会話本文が端末外へ送信されることはありません。

---

## プレビュー

<p align="center">
  <img src="images/dashboard-dark.png" alt="Token Pulse ダークモード（Claude Clay 配色）" width="100%" />
</p>

<details>
<summary><strong>ライトモード（Forest Emerald 配色）＆ 2× Retina シェアカード</strong></summary>

<br />

<p align="center">
  <img src="images/dashboard-light.png" alt="Token Pulse ライトモード（Forest Emerald 配色）" width="100%" />
</p>

<p align="center">
  <img src="images/share-card.png" alt="Token Pulse 2x Retina シェアカード" width="100%" />
</p>

</details>

---

## 主な特徴

Mac と Windows を行き来しながら Antigravity と Codex を併用し、複数アカウントを切り替えて作業していると、トークン履歴は各フォルダや圧縮アーカイブに分散してしまいます。Token Pulse はローカルログを直接パースし、軽量な時間別台帳へ正規化したうえで、必要に応じ自身のプライベート GitHub リポジトリ経由で複数端末を統合します。

- **アカウント切り替えに依存しない個人合算**：ローカルのログディレクトリから直接集計するため、Cookie 取得やクラウド残高 API のポーリングは一切不要です。
- **Antigravity + Codex を一元集計**：Antigravity の `transcript.jsonl` に加え、Codex の `.jsonl` および Zstd 圧縮アーカイブ `.jsonl.zst`（`sessions/`・`archived_sessions/`）をセッション UUID 単位で重複排除して解析します。
- **正確なトークン正規化**：Codex の `input_tokens` には `cached_input_tokens` が含まれる一方、Antigravity は分離記録されます。両者を「新規入力 / キャッシュ読込 / モデル出力」へ正しく正規化します。
- **軽量・高速なストリーミング処理**：稼働中の `.jsonl` はバイトオフセットで差分読み取り、多数の `.jsonl.zst` は Node 標準の `zlib.createZstdDecompress()` による 4 並列ストリーム展開＋チェックポイント保存で UI をブロックしません。
- **ログ削除後も履歴を保持**：単調マージ設計により、古いセッションログを削除・ローテーションしても過去の集計値とヒートマップが維持されます。
- **Antigravity ネイティブ UI**：左サイドバー（`global`）または右ペイン `+` メニュー（`aux_pane`）から起動。ライト/ダーク自動追従、3 種類のヒートマップ配色、5 言語 UI、モデルシリーズ合算切替、2× Retina PNG シェアカード書き出しに対応しています。

---

## アーキテクチャとプライバシー

<p align="center">
  <img src="images/architecture.svg" alt="Token Pulse クロスデバイス同期アーキテクチャ" width="100%" />
</p>

| データ種別 | ローカル保存 | GitHub プライベートリポジトリ同期 |
| --- | :---: | :---: |
| プロンプト本文・コード・ツール出力・ファイルパス | あり | **一切送信しない** |
| メールアドレス・Cookie・OAuth セッション | あり | **一切送信しない** |
| 匿名化された時間別集計値（時刻・ソース・モデル・トークン数・呼出回数） | あり | 任意（同期有効化時のみ） |

各端末は固有ディレクトリ（`data/<deviceId>/<YYYY-MM>.json`）のみへ書き込むため、macOS と Windows 間でマージ競合は起きません。

---

## インストール

> **動作要件**
> - **Node.js 18+**（Codex の過去 `.jsonl.zst` アーカイブを解析する場合は、ネイティブ Zstd 対応の **Node.js 24+** を推奨）。
> - リポジトリにビルド済みの `dist/server.mjs` と `dist/index.html` を同梱しているため、`npm install` は不要です。

### macOS

```bash
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
chmod +x scripts/install-mac.sh
./scripts/install-mac.sh
```

`~/.gemini/config/plugins/token-pulse/` にインストールされます。

### Windows (PowerShell)

```powershell
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

`%USERPROFILE%\.gemini\config\plugins\token-pulse\` へ上書きインストールされます（Antigravity 起動中でもそのまま更新可能です）。

インストール後、Antigravity のプラグインを再読み込みまたは再起動すると、左サイドバーや右ペイン `+` メニューに **Token Pulse** が表示されます。

### アップデート

```bash
git pull origin main
# macOS:
./scripts/install-mac.sh
# Windows:
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

設定と履歴台帳はプラグインデータ領域（`~/.gemini/antigravity/plugin_data/token-pulse/`）に分離保存されているため、アップデートでデータが消えることはありません。

---

## macOS + Windows 同期設定

1 台のみで使う場合は設定不要です。複数端末を統合する場合：

1. GitHub で **Private** リポジトリ（例：`yourname/token-pulse-sync`、README 付き）を作成します。
2. 各端末の **Token Pulse → 設定** でリポジトリ名を入力します。
3. 認証方式を選択します：
   - **GitHub CLI (`gh`) モード（推奨・トークン保存なし）**：`gh auth login` 済みであれば OS キーチェーンから直接認証でき、`config.json` にトークンを書き出しません。
   - **Fine-grained PAT**：対象リポジトリのみに対し `Contents: Read and write` を付与した Fine-grained Token を発行し、両端末へ入力して **保存して今すぐ同期** をクリックします。

> **Windows WSL2・複数 `CODEX_HOME` を利用する場合**：**設定 → 追加スキャンディレクトリ** に `\\wsl$\<Distro>\home\<user>\.codex\sessions` や別の Codex セッションパスを追加できます。

---

## ローカルスキャン対象パス

| ツール | スキャン対象ディレクトリ |
| --- | --- |
| **Antigravity** | **macOS**: `~/.gemini/antigravity/brain/*/transcript.jsonl`<br>**Windows**: `%USERPROFILE%\.gemini\antigravity\brain\*\transcript.jsonl` |
| **Codex** | **macOS**: `~/.codex/sessions` & `~/.codex/archived_sessions` (`.jsonl`, `.jsonl.zst`)<br>**Windows**: `%USERPROFILE%\.codex\sessions` & `archived_sessions` (`.jsonl`, `.jsonl.zst`) |

---

## 開発・テスト

```bash
npm install
npm run typecheck
npm run build
npm test
```

---

## ライセンス

[MIT](../LICENSE)
