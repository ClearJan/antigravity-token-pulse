#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/token-pulse"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 18+ is required. Install from https://nodejs.org or via Homebrew (brew install node)." >&2
  exit 1
fi

if [[ ! -f "${REPO_ROOT}/dist/server.mjs" || ! -f "${REPO_ROOT}/dist/index.html" ]]; then
  echo "Built artifacts not found in dist/. Running npm run build..."
  (cd "${REPO_ROOT}" && npm install && npm run build)
fi

echo "Installing Token Pulse plugin to ${TARGET_DIR} ..."
rm -rf "${TARGET_DIR}"
mkdir -p "${TARGET_DIR}/dist" "${TARGET_DIR}/assets" "${TARGET_DIR}/skills/token-usage"

cp "${REPO_ROOT}/plugin.json" "${TARGET_DIR}/plugin.json"
cp "${REPO_ROOT}/mcp_config.json" "${TARGET_DIR}/mcp_config.json"
cp "${REPO_ROOT}/README.md" "${TARGET_DIR}/README.md"
[[ -f "${REPO_ROOT}/LICENSE" ]] && cp "${REPO_ROOT}/LICENSE" "${TARGET_DIR}/LICENSE"
cp "${REPO_ROOT}/assets/logo.svg" "${TARGET_DIR}/assets/logo.svg"
cp "${REPO_ROOT}/skills/token-usage/SKILL.md" "${TARGET_DIR}/skills/token-usage/SKILL.md"
cp "${REPO_ROOT}/dist/server.mjs" "${TARGET_DIR}/dist/server.mjs"
cp "${REPO_ROOT}/dist/index.html" "${TARGET_DIR}/dist/index.html"

echo "Done! Token Pulse installed to ${TARGET_DIR}."
echo "Open Antigravity -> Plugins -> Installed -> Token Pulse (or click Token Pulse in the left sidebar / side pane '+' menu)."
