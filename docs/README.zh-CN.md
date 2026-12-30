<p align="center">
  <img src="images/hero-banner.png" alt="Token Pulse — 跨设备 AI Token 使用热力图与统计插件" width="100%" />
</p>

<p align="center">
  <a href="../README.md">English</a> ·
  <strong>简体中文</strong> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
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

**Token Pulse** 是一个原生的 Google Antigravity 插件（MCP App），把你在本机所有账号下的 **Antigravity** 和 **Codex** 消耗汇总到一张个人总账里，支持 **macOS + Windows** 双端合并，在 Antigravity 侧边栏直接查看类似 GitHub 的年度使用热力图。

不需要额外开网页、不需要浏览器扩展、不碰账号登录态，也不上传任何聊天正文。

---

## 界面预览

<p align="center">
  <img src="images/dashboard-dark.png" alt="Token Pulse 深色模式仪表盘（陶土暖橙主题）" width="100%" />
</p>

<details>
<summary><strong>展开查看浅色模式（森系翡翠主题）与 2× 高清战绩卡</strong></summary>

<br />

<p align="center">
  <img src="images/dashboard-light.png" alt="Token Pulse 浅色模式仪表盘（森系翡翠主题）" width="100%" />
</p>

<p align="center">
  <img src="images/share-card.png" alt="Token Pulse 2x Retina 战绩分享卡" width="100%" />
</p>

</details>

---

## 解决什么问题

平时在 Mac 和 Windows 两台机器之间来回切换，同时用 Antigravity 和 Codex，偶尔还会切多个账号，时间一长根本不知道自己到底消耗了多少 Token——历史记录散落在不同目录里，Codex 还会把旧会话压缩成 `.jsonl.zst`。

Token Pulse 直接读取本机落盘日志，统一折算为紧凑的小时级账本，再通过你自己的 GitHub 私有仓库汇总多台设备：

- **无视切号，只算个人总账**：直接扫描本地会话日志目录，无论你切过几个号都自动合并，不抓 Cookie、不轮询云端接口、零封号风险。
- **Antigravity + Codex 双引擎统一统计**：同时解析 Antigravity 的 `transcript.jsonl` 和 Codex 的 `.jsonl` / `.jsonl.zst` 压缩归档（覆盖 `sessions/` 与 `archived_sessions/`，按会话 UUID 去重）。
- **口径严格对齐**：Codex 日志里的 `input_tokens` 已包含 `cached_input_tokens`，而 Antigravity 是分开记的；插件会自动归一化为「新鲜输入 / 缓存读取 / 模型输出」，避免重复计算。
- **轻量、不卡界面**：活跃 `.jsonl` 按字节偏移增量续读；海量 `.jsonl.zst` 归档通过 Node 原生 `zlib.createZstdDecompress()` 4 并发流式解压并分批落盘，后台静默完成，打开面板不卡顿。
- **删日志也不丢历史**：扫描入账并同步后采用单调合并策略，哪怕清理或重装了本地历史对话，累计统计和热力图依然保留。
- **原生融入 Antigravity**：支持左侧边栏全页和右侧 `+` 副面板打开，自动跟随宿主深/浅色，内置 3 套热力图配色（陶土暖橙 / 森系翡翠 / 深空靛蓝）、5 种界面语言、模型按系列合并/细分切换，以及一键导出 2× Retina PNG 战绩分享卡。

---

## 架构与隐私

<p align="center">
  <img src="images/architecture.svg" alt="Token Pulse 跨设备同步架构图" width="100%" />
</p>

### 什么留在本地，什么会同步

| 数据类型 | 留在本地磁盘 | 同步到你的 GitHub 私有仓库 |
| --- | :---: | :---: |
| 聊天正文、代码片段、工具输出、文件路径 | 是 | **永不上传** |
| 账号邮箱、Cookie、OAuth 凭据 | 是 | **永不上传** |
| 脱敏后的按小时聚合数字（小时、来源、模型、输入/缓存/输出/调用数） | 是 | 可选（仅在你开启同步后） |

每台设备只写自己的目录（`data/<deviceId>/<YYYY-MM>.json`），Mac 和 Windows 互不覆盖、不会冲突；拉取时对比 Git blob SHA，只下载发生变化的月份文件。

---

## 安装方法

> **环境要求**
> - **Node.js 18+**（如果需要扫描 Codex 历史 `.jsonl.zst` 压缩归档，推荐使用 **Node.js 24+**，内置原生 Zstd 解压，无需安装任何第三方解压工具）。
> - 仓库内已包含预编译好的 `dist/server.mjs` 和 `dist/index.html`，直接运行安装脚本即可，不需要 `npm install`。

### macOS

```bash
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
chmod +x scripts/install-mac.sh
./scripts/install-mac.sh
```

脚本会将插件安装到 `~/.gemini/config/plugins/token-pulse/`。

### Windows (PowerShell)

```powershell
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

脚本会将插件就地覆盖安装到 `%USERPROFILE%\.gemini\config\plugins\token-pulse\`（即使 Antigravity 正在运行也能顺利安装）。

安装完成后，刷新插件列表或重启一次 Antigravity，就能在左侧边栏或右侧栏 `+` 菜单看到 **Token Pulse**；也可以直接在对话里问：「帮我看看近 30 天的 Token 消耗」。

<details>
<summary><strong>或者让 Antigravity 一键帮你自动安装并配好同步（Mac / Windows 通用提示词）</strong></summary>

把下面这段提示词分别复制发给你的 Mac 和 Windows 反重力即可：

```text
请帮我在当前电脑安装并配置开源的 Token Pulse 插件（Antigravity + Codex 统一 Token 统计与热力图），并打通跨设备同步：
1. 检查 node -v（需要 18+，扫描 Codex .jsonl.zst 历史归档建议 24+）和 git。
2. 克隆（或 git pull）https://github.com/ClearJan/antigravity-token-pulse.git 到 ~/antigravity-token-pulse（macOS）或 %USERPROFILE%\antigravity-token-pulse（Windows），仓库内已包含预编译 dist/，不需要 npm install。
3. 按系统运行 ./scripts/install-mac.sh 或 powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1，不要动已有 plugin_data 数据目录。
4. 刷新 token-pulse_token-pulse MCP 服务初始化 config.json。
5. 如果本机 gh CLI 已登录，帮我新建（或复用已有的）私有仓库 <我的GitHub用户名>/token-pulse-sync，将 config.json 设为 authMode: "gh-cli" 并保留原 deviceId/deviceName，再次刷新并等待 15 秒验证同步；若未登录 gh，不要让我把 Token 发在聊天里，先验证单机统计生效并告知我在面板「设置」里配置。
6. 调用 get_usage_summary(range="all") 验证并汇报安装与同步状态。
```

</details>

### 后续升级

```bash
git pull origin main
# macOS:
./scripts/install-mac.sh
# Windows:
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

你的同步配置和历史账本独立存放在插件数据目录（macOS：`~/.gemini/antigravity/plugin_data/token-pulse/`，Windows：`%USERPROFILE%\.gemini\antigravity\plugin_data\token-pulse\`），升级覆盖插件文件不会影响已有数据。

---

## 配置 Mac + Windows 跨设备同步

单机使用无需任何配置，装完就能看。如果你有 Mac 和 Windows 多台设备，按下面三步即可合并统计：

1. 在 GitHub 上新建一个 **Private（私有）** 仓库（例如 `yourname/token-pulse-sync`，勾选初始化 README）。
2. 在每台电脑打开 **Token Pulse → 设置**，填入 `yourname/token-pulse-sync`。
3. 选择一种认证方式：

#### 方式 A：GitHub CLI (`gh`) 免填 Token（推荐）

如果本机已经登录过 [GitHub CLI](https://cli.github.com/)（`gh auth login`），认证方式直接选 **GitHub CLI (gh 免填 Token)**。插件会直接复用系统钥匙串/凭据管理器里的登录态，不在 `config.json` 中落盘任何明文 Token。

#### 方式 B：Fine-grained Personal Access Token (PAT)

1. 打开 **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**。
2. **Repository access** 选择 **Only select repositories**，仅勾选刚才新建的私有仓库。
3. **Repository permissions → Contents** 设置为 **Read and write**。
4. 把生成的 Token 粘贴到 Mac 和 Windows 的插件设置中，点击 **保存并立即同步**。

> **Windows WSL2 提示**：如果你的 Codex 跑在 WSL2 里，可以在 **设置 → 附加扫描目录** 中填入 `\\wsl$\<发行版名>\home\<用户名>\.codex\sessions`。

---

## 本地扫描路径

| 工具 | 本地扫描目录 |
| --- | --- |
| **Antigravity** | **macOS**：`~/.gemini/antigravity/brain/*/transcript.jsonl`<br>**Windows**：`%USERPROFILE%\.gemini\antigravity\brain\*\transcript.jsonl` |
| **Codex** | **macOS**：`~/.codex/sessions` 与 `~/.codex/archived_sessions`（`.jsonl` / `.jsonl.zst`）<br>**Windows**：`%USERPROFILE%\.codex\sessions` 与 `archived_sessions`（`.jsonl` / `.jsonl.zst`） |

同一系统用户下无论切换多少个 Antigravity 或 Codex 账号，都会写入上述目录并自动合并统计；如果通过自定义 `CODEX_HOME` 隔离了多个 Codex 账号目录，或使用 WSL2 / 其他 Antigravity 配置目录，直接在 **设置 → 附加扫描目录** 里按行填入即可。

---

## 本地开发与测试

```bash
npm install
npm run typecheck   # TypeScript 类型检查
npm run build       # 构建单文件 dist/index.html 与 dist/server.mjs
npm test            # 运行 MCP stdio 端到端与扫描/合并测试
```

---

## 开源协议

[MIT](../LICENSE)
