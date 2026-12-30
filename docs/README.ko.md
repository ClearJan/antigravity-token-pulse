<p align="center">
  <img src="images/hero-banner.png" alt="Token Pulse — 크로스 디바이스 AI 토큰 사용량 히트맵 및 분석 플러그인" width="100%" />
</p>

<p align="center">
  <a href="../README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>한국어</strong>
</p>

<p align="center">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-4c68cf?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/version-2.1.1-d97757?style=flat-square" alt="Version 2.1.1" />
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-2d8a59?style=flat-square" alt="macOS and Windows" />
  <img src="https://img.shields.io/badge/node-%3E%3D18%20(24%2B%20Zstd%20지원)-5b76c9?style=flat-square" alt="Node.js 18+" />
</p>

---

**Token Pulse**는 Google Antigravity용 네이티브 플러그인(MCP App)입니다. 로컬에 기록된 모든 계정의 **Antigravity** 및 **Codex** 토큰 사용량을 하나로 합산하고, **macOS + Windows** 기기 간 사용량을 GitHub 스타일 히트맵으로 Antigravity 내부에 바로 보여줍니다.

별도의 웹 서버나 브라우저 확장 프로그램이 필요 없으며, 계정 인증 정보나 대화 본문은 절대 외부로 전송되지 않습니다.

---

## 미리보기

<p align="center">
  <img src="images/dashboard-dark.png" alt="Token Pulse 다크 모드 대시보드 (Claude Clay 테마)" width="100%" />
</p>

<details>
<summary><strong>라이트 모드 (Forest Emerald 테마) 및 2× Retina 공유 카드 보기</strong></summary>

<br />

<p align="center">
  <img src="images/dashboard-light.png" alt="Token Pulse 라이트 모드 대시보드 (Forest Emerald 테마)" width="100%" />
</p>

<p align="center">
  <img src="images/share-card.png" alt="Token Pulse 2x Retina 공유 카드" width="100%" />
</p>

</details>

---

## 주요 특징

Mac과 Windows를 오가며 Antigravity와 Codex를 함께 쓰고 여러 계정을 전환하다 보면 사용 기록이 여러 폴더와 압축 파일에 흩어집니다. Token Pulse는 로컬 로그를 직접 파싱해 가벼운 시간별 원장으로 정리하고, 원할 경우 본인의 GitHub 비공개 저장소를 통해 여러 기기를 자동으로 합산합니다.

- **계정 전환과 무관한 개인 합산**: 로컬 로그 디렉터리만 직접 읽으므로 쿠키 탈취나 클라우드 잔여량 API 호출 없이 안전하게 전체 사용량을 집계합니다.
- **Antigravity + Codex 통합 분석**: Antigravity `transcript.jsonl`과 Codex의 `.jsonl` 및 Zstd 압축 아카이브 `.jsonl.zst`(`sessions/`, `archived_sessions/`)를 세션 UUID 기준으로 중복 없이 파싱합니다.
- **정확한 토큰 정규화**: Codex는 `input_tokens`에 `cached_input_tokens`를 포함하고 Antigravity는 분리 기록합니다. 두 형식을 `신규 입력 / 캐시 읽기 / 모델 출력`으로 정확히 정규화합니다.
- **가볍고 빠른 스트리밍 스캔**: 활성 `.jsonl`은 바이트 오프셋 증분 읽기, 대량 `.jsonl.zst` 아카이브는 Node 내장 `zlib.createZstdDecompress()` 4-워커 병렬 스트리밍과 체크포인트 저장으로 UI를 막지 않습니다.
- **로그 삭제 후에도 이력 유지**: 단조 증가 병합(monotonic merge)을 적용해 오래된 로컬 로그가 정리되어도 누적 통계와 히트맵이 보존됩니다.
- **네이티브 Antigravity UI**: 좌측 사이드바(`global`) 및 우측 `+` 보조 패널(`aux_pane`) 지원, 라이트/다크 자동 연동, 히트맵 3종 팔레트, 5개 언어 UI, 모델 시리즈 합산 보기, 2× Retina PNG 공유 카드 내보내기를 제공합니다.

---

## 아키텍처 및 개인정보 보호

<p align="center">
  <img src="images/architecture.svg" alt="Token Pulse 크로스 디바이스 동기화 아키텍처" width="100%" />
</p>

| 데이터 항목 | 로컬 디스크 보관 | GitHub 비공개 저장소 동기화 |
| --- | :---: | :---: |
| 프롬프트 본문, 코드, 도구 출력, 파일 경로 | 예 | **절대 업로드 안 함** |
| 계정 이메일, 쿠키, OAuth 세션 | 예 | **절대 업로드 안 함** |
| 익명화된 시간별 집계 수치(시각, 도구, 모델, 입력/캐시/출력/호출 수) | 예 | 선택(동기화 활성화 시에만) |

각 기기는 고유 폴더(`data/<deviceId>/<YYYY-MM>.json`)에만 기록하므로 macOS와 Windows 간 병합 충돌이 발생하지 않습니다.

---

## 설치 방법

> **요구 사항**
> - **Node.js 18+** (Codex의 과거 `.jsonl.zst` 아카이브를 스캔하려면 네이티브 Zstd가 내장된 **Node.js 24+** 권장)
> - 저장소에 미리 빌드된 `dist/server.mjs`와 `dist/index.html`이 포함되어 있어 별도 `npm install` 없이 바로 설치됩니다.

### macOS

```bash
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
chmod +x scripts/install-mac.sh
./scripts/install-mac.sh
```

`~/.gemini/config/plugins/token-pulse/`에 설치됩니다.

### Windows (PowerShell)

```powershell
git clone https://github.com/ClearJan/antigravity-token-pulse.git
cd antigravity-token-pulse
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

`%USERPROFILE%\.gemini\config\plugins\token-pulse\`에 제자리 덮어쓰기로 설치됩니다(Antigravity가 실행 중이어도 업데이트 가능).

설치 후 플러그인을 새로고침하거나 Antigravity를 재시작하면 좌측 사이드바 또는 우측 `+` 메뉴에서 **Token Pulse**를 열 수 있습니다.

### 업그레이드

```bash
git pull origin main
# macOS:
./scripts/install-mac.sh
# Windows:
powershell -ExecutionPolicy Bypass -File .\scripts\install-win.ps1
```

동기화 설정과 원장 데이터는 별도 데이터 폴더(`~/.gemini/antigravity/plugin_data/token-pulse/`)에 보관되므로 업그레이드 시 데이터가 유지됩니다.

---

## macOS + Windows 동기화 설정

단일 기기에서는 별도 설정 없이 바로 동작합니다. 여러 기기를 합산하려면:

1. GitHub에서 **Private** 저장소(예: `yourname/token-pulse-sync`, README 초기화)를 만듭니다.
2. 각 기기의 **Token Pulse → 설정**에서 저장소 이름을 입력합니다.
3. 인증 방식을 선택합니다:
   - **GitHub CLI (`gh`) 모드(권장 · 토큰 미저장)**: `gh auth login`이 되어 있으면 OS 키체인 세션을 바로 사용해 `config.json`에 토큰을 저장하지 않습니다.
   - **Fine-grained PAT**: 해당 저장소에만 `Contents: Read and write` 권한을 부여한 Fine-grained Token을 발급해 양쪽 기기에 입력 후 **저장 후 지금 동기화**를 누릅니다.

> **Windows WSL2 또는 다중 `CODEX_HOME` 사용 시**: **설정 → 추가 스캔 경로**에 `\\wsl$\<배포판>\home\<사용자>\.codex\sessions` 또는 별도 Codex 세션 경로를 추가할 수 있습니다.

---

## 로컬 스캔 경로

| 도구 | 로컬 경로 |
| --- | --- |
| **Antigravity** | **macOS**: `~/.gemini/antigravity/brain/*/transcript.jsonl`<br>**Windows**: `%USERPROFILE%\.gemini\antigravity\brain\*\transcript.jsonl` |
| **Codex** | **macOS**: `~/.codex/sessions` & `~/.codex/archived_sessions` (`.jsonl`, `.jsonl.zst`)<br>**Windows**: `%USERPROFILE%\.codex\sessions` & `archived_sessions` (`.jsonl`, `.jsonl.zst`) |

---

## 개발 및 테스트

```bash
npm install
npm run typecheck
npm run build
npm test
```

---

## 라이선스

[MIT](../LICENSE)
