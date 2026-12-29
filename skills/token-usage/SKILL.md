---
name: token-usage
description: >-
  View unified Antigravity + Codex token usage statistics, GitHub-style activity
  heatmaps, model breakdowns, and cross-device (macOS & Windows) GitHub sync
  summaries via the Token Pulse MCP App.
---

# Token Pulse — Usage Analytics & Heatmap

Use this skill whenever the user asks about their Antigravity token consumption,
usage heatmap, cache hit rate, model breakdown, estimated API spend, or
cross-device (macOS + Windows) usage sync.

## Tools

- **`open_dashboard`**: Opens the interactive Token Pulse MCP App dashboard
  (heatmap, KPIs, daily trend chart, model breakdown, 24-hour rhythm, and GitHub
  private repo sync controls). Use this whenever the user asks to view, open,
  or inspect their heatmap or usage dashboard.
- **`get_usage_summary`**: Returns a concise, text-only token usage report for a
  given range (`today`, `7d`, `30d`, `90d`, `365d`, `all`). Use this when the
  user wants a quick textual answer in chat without opening a full panel.

## Guidelines

- All local accounts on the machine are aggregated automatically from local
  Antigravity and Codex transcript logs; do not ask the user for account
  credentials.
- If the user asks to configure GitHub Private Repo sync, open the dashboard
  (`open_dashboard`) and guide them to click the Settings gear icon inside the
  panel (either GitHub CLI `gh` zero-token mode or Fine-grained PAT) so
  credentials stay private to the app and never enter the chat transcript.
