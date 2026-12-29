$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$TargetDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\token-pulse"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js 18+ is required. Please install Node.js from https://nodejs.org and re-run this script."
    exit 1
}

$ServerBundle = Join-Path $RepoRoot "dist\server.mjs"
$UiBundle = Join-Path $RepoRoot "dist\index.html"

if (-not (Test-Path $ServerBundle) -or -not (Test-Path $UiBundle)) {
    Write-Host "Built artifacts not found in dist\. Building..."
    Push-Location $RepoRoot
    try {
        npm install
        npm run build
    } finally {
        Pop-Location
    }
}

Write-Host "Installing Token Pulse plugin to $TargetDir ..."
# Do NOT remove $TargetDir itself because a running Antigravity MCP server may hold a handle to it on Windows.
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "dist") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "assets") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $TargetDir "skills\token-usage") | Out-Null

Copy-Item -Force (Join-Path $RepoRoot "plugin.json") (Join-Path $TargetDir "plugin.json")
Copy-Item -Force (Join-Path $RepoRoot "mcp_config.json") (Join-Path $TargetDir "mcp_config.json")
Copy-Item -Force (Join-Path $RepoRoot "README.md") (Join-Path $TargetDir "README.md")
if (Test-Path (Join-Path $RepoRoot "LICENSE")) { Copy-Item -Force (Join-Path $RepoRoot "LICENSE") (Join-Path $TargetDir "LICENSE") }
Copy-Item -Force (Join-Path $RepoRoot "assets\logo.svg") (Join-Path $TargetDir "assets\logo.svg")
Copy-Item -Force (Join-Path $RepoRoot "skills\token-usage\SKILL.md") (Join-Path $TargetDir "skills\token-usage\SKILL.md")
Copy-Item -Force $ServerBundle (Join-Path $TargetDir "dist\server.mjs")
Copy-Item -Force $UiBundle (Join-Path $TargetDir "dist\index.html")

Write-Host ""
Write-Host "Done! Token Pulse installed to $TargetDir."
Write-Host "Restart or refresh Antigravity, then open Token Pulse from the left sidebar or side pane '+' menu."
