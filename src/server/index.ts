import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { ConfigManager } from './config.js';
import { UsageLedger } from './ledger.js';
import { buildDashboardPayload } from './aggregator.js';
import { syncWithGithub, testGithubConnection } from './githubSync.js';
import type { MetricMode, SourceFilter, TimeRange } from '../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_RESOURCE_URI = 'ui://token-pulse/dashboard.html';

function parseDataDirArg(): string {
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith('--data-dir=')) {
      const v = arg.slice('--data-dir='.length).trim();
      if (v) return v;
    } else if (arg === '--data-dir' && process.argv[i + 1]) {
      return process.argv[i + 1].trim();
    }
  }
  if (process.env.TOKEN_PULSE_DATA_DIR?.trim()) {
    return process.env.TOKEN_PULSE_DATA_DIR.trim();
  }
  return path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'token-pulse');
}

function loadUiHtml(): string {
  const overridePath = process.env.TOKEN_PULSE_UI_HTML?.trim();
  const candidates = [
    overridePath,
    path.resolve(__dirname, 'ui.html'),
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, '..', 'dist', 'index.html'),
    path.resolve(__dirname, '..', 'dist', 'ui.html'),
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf8');
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Token Pulse</title></head>
<body style="font-family:system-ui,sans-serif;padding:24px;color:#191918;background:#FAF9F5;">
  <h2>Token Pulse UI bundle not found</h2>
  <p>Run <code>npm run build</code> to generate the self-contained UI bundle.</p>
</body>
</html>`;
}

function formatCompactNum(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function formatUsd(n: number): string {
  if (n < 0.01 && n > 0) return '<$0.01';
  return `$${n.toFixed(2)}`;
}

async function main(): Promise<void> {
  const dataDir = parseDataDirArg();
  const configManager = new ConfigManager(dataDir);
  const ledger = new UsageLedger(dataDir);

  // Fast Antigravity scan immediately + non-blocking background Codex cold scan
  try {
    const initCfg = configManager.get();
    ledger.refreshAntigravity(initCfg.extraScanDirs, initCfg.preferences.sources.antigravity);
    if (initCfg.preferences.sources.codex) {
      ledger.triggerCodexScan(initCfg.extraScanDirs, true).catch((err) => {
        console.error('[token-pulse] codex startup scan warning:', err);
      });
    }
  } catch (err) {
    console.error('[token-pulse] initial scan warning:', err);
  }

  let syncInFlight: Promise<Awaited<ReturnType<typeof syncWithGithub>>> | null = null;
  let syncIntervalTimer: NodeJS.Timeout | null = null;

  const runSyncSafely = () => {
    if (syncInFlight) return syncInFlight;
    syncInFlight = syncWithGithub(configManager, ledger).finally(() => {
      syncInFlight = null;
    });
    return syncInFlight;
  };

  const isSyncConfigured = () => {
    const cfg = configManager.get();
    return Boolean(
      cfg.sync.enabled &&
        cfg.sync.repo &&
        (cfg.sync.authMode === 'gh-cli' || cfg.sync.token),
    );
  };

  const scheduleAutoSync = () => {
    if (syncIntervalTimer) {
      clearInterval(syncIntervalTimer);
      syncIntervalTimer = null;
    }
    const cfg = configManager.get();
    if (!isSyncConfigured() || cfg.sync.autoSyncMinutes <= 0) {
      return;
    }
    const ms = cfg.sync.autoSyncMinutes * 60 * 1000;
    syncIntervalTimer = setInterval(() => {
      runSyncSafely().catch((err) => console.error('[token-pulse] auto-sync error:', err));
    }, ms);
    syncIntervalTimer.unref?.();
  };

  scheduleAutoSync();

  // Gentle non-blocking startup sync after 3 seconds if configured
  if (isSyncConfigured()) {
    const t = setTimeout(() => {
      runSyncSafely().catch((err) => console.error('[token-pulse] startup sync error:', err));
    }, 3000);
    t.unref?.();
  }

  const server = new McpServer({
    name: 'token-pulse',
    version: '2.1.1',
  });

  // 1. Register MCP App HTML UI Resource
  registerAppResource(
    server,
    'Token Pulse Dashboard',
    APP_RESOURCE_URI,
    {
      description: 'Interactive Antigravity token usage heatmap and cross-device analytics dashboard.',
      _meta: {
        ui: {
          prefersBorder: false,
        },
        'com.google.antigravity/ui': {
          scrollable: false,
        },
      },
    },
    async () => ({
      contents: [
        {
          uri: APP_RESOURCE_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: loadUiHtml(),
          _meta: {
            ui: {
              prefersBorder: false,
            },
            'com.google.antigravity/ui': {
              scrollable: false,
            },
          },
        },
      ],
    }),
  );

  // 2. Primary Dashboard Tool (visible to Model + App + Global Sidebar + Aux Side Pane)
  const RangeSchema = z.enum(['7d', '30d', '90d', '365d', 'all']);
  const MetricSchema = z.enum(['total', 'nonCache', 'cost']);
  const SourceFilterSchema = z.enum(['all', 'antigravity', 'codex']);

  registerAppTool(
    server,
    'open_dashboard',
    {
      title: 'Token Pulse',
      description:
        'Open the interactive Token Pulse usage dashboard and activity heatmap combining Antigravity and Codex across all accounts and synced devices (macOS & Windows).',
      inputSchema: {
        range: RangeSchema.optional().describe('Time range window: 7d, 30d, 90d, 365d, or all'),
        metric: MetricSchema.optional().describe('Primary display metric: total, nonCache, or cost'),
        deviceFilter: z.string().optional().describe('Device ID filter or "all"'),
        sourceFilter: SourceFilterSchema.optional().describe('Source filter: all, antigravity, or codex'),
        heatmapYear: z.string().optional().describe('"rolling" (last 12 months) or a 4-digit year'),
        timeZone: z.string().optional().describe('IANA timezone name (e.g. Asia/Shanghai)'),
      },
      _meta: {
        ui: {
          resourceUri: APP_RESOURCE_URI,
        },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'global', title: 'Token Pulse' },
            { type: 'aux_pane', title: 'Token Pulse', hideFloatingComposer: true },
          ],
        },
      },
    },
    async (args) => {
      const cfg = configManager.get();
      await ledger.refreshLocalSmart(cfg.extraScanDirs, cfg.preferences.sources, false);

      const payload = buildDashboardPayload(configManager, ledger, {
        range: args.range as TimeRange | undefined,
        metric: args.metric as MetricMode | undefined,
        deviceFilter: args.deviceFilter,
        sourceFilter: args.sourceFilter as SourceFilter | undefined,
        heatmapYear: args.heatmapYear,
        timeZone: args.timeZone,
      });

      const r = payload.kpis.range;
      const cachePct = (payload.kpis.cacheHitRate * 100).toFixed(1);
      const sourceText = payload.sources
        .map((s) => `${s.label} ${formatCompactNum(s.totalTokens)}`)
        .join(' + ');
      const summaryText = [
        `Token Pulse (${payload.range.toUpperCase()} · ${payload.devices.length} device${payload.devices.length === 1 ? '' : 's'}${sourceText ? ` · ${sourceText}` : ''}):`,
        `• Total Tokens: ${formatCompactNum(r.totalTokens)} (Fresh Input ${formatCompactNum(r.inputTokens)} · Cache Read ${formatCompactNum(r.cacheReadTokens)} · Output ${formatCompactNum(r.outputTokens)})`,
        `• Non-Cache Tokens: ${formatCompactNum(r.nonCacheTokens)} · Cache Hit Rate: ${cachePct}%`,
        `• Today: ${formatCompactNum(payload.kpis.today.totalTokens)} (${payload.kpis.today.calls} calls) · Streak: ${payload.kpis.currentStreakDays}d`,
        `• Est. API Equivalent Value: ${formatUsd(r.estimatedCostUsd)}`,
      ].join('\n');

      return {
        content: [{ type: 'text', text: summaryText }],
        structuredContent: payload as unknown as Record<string, unknown>,
      };
    },
  );

  // 3. Text-only summary tool for conversational queries without popping open UI
  server.registerTool(
    'get_usage_summary',
    {
      title: 'Get Token Usage Summary',
      description:
        'Return a concise text summary of combined Antigravity + Codex token usage across all local accounts and synced devices (macOS & Windows).',
      inputSchema: {
        range: z
          .enum(['today', '7d', '30d', '90d', '365d', 'all'])
          .optional()
          .describe('Reporting window (default: 7d)'),
        sourceFilter: SourceFilterSchema.optional().describe('Optional source filter: all, antigravity, or codex'),
        timeZone: z.string().optional().describe('IANA timezone name'),
      },
    },
    async (args) => {
      const cfg = configManager.get();
      await ledger.refreshLocalSmart(cfg.extraScanDirs, cfg.preferences.sources, true);

      const isToday = args.range === 'today';
      const rangeArg: TimeRange =
        !args.range || args.range === 'today' ? '7d' : args.range;
      const payload = buildDashboardPayload(configManager, ledger, {
        range: rangeArg,
        sourceFilter: args.sourceFilter as SourceFilter | undefined,
        timeZone: args.timeZone,
      });

      const metrics = isToday ? payload.kpis.today : payload.kpis.range;
      const promptTotal =
        metrics.inputTokens + metrics.cacheReadTokens + metrics.cacheWriteTokens;
      const cachePct =
        promptTotal > 0 ? ((metrics.cacheReadTokens / promptTotal) * 100).toFixed(1) : '0.0';

      const lines = [
        `### Personal AI Token Usage (${isToday ? 'Today' : rangeArg.toUpperCase()})`,
        `- **Total Tokens**: ${formatCompactNum(metrics.totalTokens)} (${metrics.totalTokens.toLocaleString()})`,
        `- **Breakdown**: Input ${formatCompactNum(metrics.inputTokens)} | Cache Read ${formatCompactNum(metrics.cacheReadTokens)} | Output ${formatCompactNum(metrics.outputTokens)}`,
        `- **Non-Cache Tokens**: ${formatCompactNum(metrics.nonCacheTokens)} · **Cache Hit Rate**: ${cachePct}%`,
        `- **Model Calls**: ${metrics.calls.toLocaleString()} · **Est. API Value**: ${formatUsd(metrics.estimatedCostUsd)}`,
        `- **Active Streak**: ${payload.kpis.currentStreakDays} days (Longest: ${payload.kpis.longestStreakDays} days)`,
      ];

      if (payload.sources.length > 0 && !isToday) {
        lines.push('', '**Sources:**');
        for (const s of payload.sources) {
          lines.push(
            `- ${s.label}: ${formatCompactNum(s.totalTokens)} (${(s.share * 100).toFixed(1)}%, ${(s.cacheHitRate * 100).toFixed(1)}% cache, ${formatUsd(s.estimatedCostUsd)})`,
          );
        }
      }

      if (payload.models.length > 0 && !isToday) {
        lines.push('', '**Top Models:**');
        for (const m of payload.models.slice(0, 6)) {
          lines.push(
            `- ${m.displayName}: ${formatCompactNum(m.totalTokens)} (${(m.share * 100).toFixed(1)}%, ${formatUsd(m.estimatedCostUsd)})`,
          );
        }
      }

      if (payload.devices.length > 0) {
        lines.push('', '**Devices:**');
        for (const d of payload.devices) {
          lines.push(
            `- ${d.deviceName} (${d.platform}): ${formatCompactNum(d.totalTokens)} (${(d.share * 100).toFixed(1)}%)`,
          );
        }
      }

      return {
        content: [{ type: 'text', text: lines.join('\n') }],
      };
    },
  );

  // 4. App-only tools (hidden from model, called interactively by the MCP App UI)
  registerAppTool(
    server,
    'app_get_dashboard',
    {
      title: 'Refresh Dashboard Data',
      description: 'Internal app tool to scan local transcripts and return dashboard analytics.',
      inputSchema: {
        range: RangeSchema.optional(),
        metric: MetricSchema.optional(),
        deviceFilter: z.string().optional(),
        sourceFilter: SourceFilterSchema.optional(),
        heatmapYear: z.string().optional(),
        timeZone: z.string().optional(),
      },
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async (args) => {
      const cfg = configManager.get();
      await ledger.refreshLocalSmart(cfg.extraScanDirs, cfg.preferences.sources, false);
      const payload = buildDashboardPayload(configManager, ledger, {
        range: args.range as TimeRange | undefined,
        metric: args.metric as MetricMode | undefined,
        deviceFilter: args.deviceFilter,
        sourceFilter: args.sourceFilter as SourceFilter | undefined,
        heatmapYear: args.heatmapYear,
        timeZone: args.timeZone,
      });
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: payload as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    'app_sync_github',
    {
      title: 'Sync With GitHub',
      description: 'Internal app tool to pull remote devices and push local device usage to GitHub.',
      inputSchema: {
        range: RangeSchema.optional(),
        metric: MetricSchema.optional(),
        deviceFilter: z.string().optional(),
        sourceFilter: SourceFilterSchema.optional(),
        heatmapYear: z.string().optional(),
        timeZone: z.string().optional(),
      },
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async (args) => {
      const syncResult = await runSyncSafely();
      const dashboard = buildDashboardPayload(configManager, ledger, {
        range: args.range as TimeRange | undefined,
        metric: args.metric as MetricMode | undefined,
        deviceFilter: args.deviceFilter,
        sourceFilter: args.sourceFilter as SourceFilter | undefined,
        heatmapYear: args.heatmapYear,
        timeZone: args.timeZone,
      });
      return {
        content: [{ type: 'text', text: syncResult.message }],
        structuredContent: {
          syncResult,
          dashboard,
        } as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    'app_test_github',
    {
      title: 'Test GitHub Connection',
      description: 'Internal app tool to verify GitHub repository access and PAT permissions.',
      inputSchema: {
        repo: z.string(),
        branch: z.string().optional(),
        authMode: z.enum(['pat', 'gh-cli']).optional(),
        token: z.string().optional(),
      },
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async (args) => {
      const savedToken = configManager.get().sync.token;
      const effectiveToken = args.token?.trim() ? args.token.trim() : savedToken;
      const authMode = args.authMode ?? configManager.get().sync.authMode;
      const result = await testGithubConnection(
        args.repo,
        args.branch?.trim() || 'main',
        effectiveToken,
        authMode,
      );
      return {
        content: [{ type: 'text', text: result.message }],
        structuredContent: result as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    'app_save_settings',
    {
      title: 'Save Plugin Settings',
      description: 'Internal app tool to persist GitHub sync settings, scan dirs, and UI preferences.',
      inputSchema: {
        deviceName: z.string().optional(),
        extraScanDirs: z.array(z.string()).optional(),
        sync: z
          .object({
            enabled: z.boolean().optional(),
            repo: z.string().optional(),
            branch: z.string().optional(),
            authMode: z.enum(['pat', 'gh-cli']).optional(),
            token: z.string().optional(),
            autoSyncMinutes: z.number().optional(),
          })
          .optional(),
        preferences: z
          .object({
            palette: z.enum(['claude', 'emerald', 'indigo']).optional(),
            locale: z.enum(['auto', 'zh', 'zh-TW', 'en', 'ja', 'ko']).optional(),
            showCost: z.boolean().optional(),
            defaultMetric: MetricSchema.optional(),
            defaultRange: RangeSchema.optional(),
            sources: z
              .object({
                antigravity: z.boolean(),
                codex: z.boolean(),
              })
              .optional(),
          })
          .optional(),
        viewRange: RangeSchema.optional(),
        viewMetric: MetricSchema.optional(),
        viewDeviceFilter: z.string().optional(),
        viewSourceFilter: SourceFilterSchema.optional(),
        viewHeatmapYear: z.string().optional(),
        timeZone: z.string().optional(),
      },
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async (args) => {
      configManager.update({
        deviceName: args.deviceName,
        extraScanDirs: args.extraScanDirs,
        sync: args.sync,
        preferences: args.preferences,
      });
      scheduleAutoSync();
      const nextCfg = configManager.get();
      await ledger.refreshLocalSmart(nextCfg.extraScanDirs, nextCfg.preferences.sources, false);

      const dashboard = buildDashboardPayload(configManager, ledger, {
        range: args.viewRange as TimeRange | undefined,
        metric: args.viewMetric as MetricMode | undefined,
        deviceFilter: args.viewDeviceFilter,
        sourceFilter: args.viewSourceFilter as SourceFilter | undefined,
        heatmapYear: args.viewHeatmapYear,
        timeZone: args.timeZone,
      });

      return {
        content: [{ type: 'text', text: 'Settings saved.' }],
        structuredContent: {
          ok: true,
          dashboard,
        } as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    'app_export_data',
    {
      title: 'Export Usage Snapshot',
      description: 'Internal app tool to export aggregated multi-device monthly usage JSON.',
      inputSchema: {},
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async () => {
      const cfg = configManager.get();
      await ledger.refreshLocalSmart(cfg.extraScanDirs, cfg.preferences.sources, true);
      const { monthlyFiles, deviceMetas } = ledger.getAllDevicesData(cfg);
      return {
        content: [{ type: 'text', text: 'Export ready.' }],
        structuredContent: {
          exportedAt: new Date().toISOString(),
          pluginVersion: '2.1.1',
          devices: Array.from(deviceMetas.values()),
          monthlyFiles,
        } as unknown as Record<string, unknown>,
      };
    },
  );

  registerAppTool(
    server,
    'app_save_share_card',
    {
      title: 'Save Share Card PNG',
      description:
        'Internal app tool to save a rendered PNG share card directly to the user Desktop or Downloads folder.',
      inputSchema: {
        pngBase64: z.string().max(8_000_000),
        filename: z.string().optional(),
      },
      _meta: {
        ui: { visibility: ['app'] },
      },
    },
    async (args) => {
      try {
        const cleanedB64 = args.pngBase64.replace(/^data:image\/png;base64,/, '').trim();
        const buf = Buffer.from(cleanedB64, 'base64');
        // Verify valid PNG magic header (\x89PNG\r\n\x1a\n)
        if (
          buf.length < 24 ||
          buf[0] !== 0x89 ||
          buf[1] !== 0x50 ||
          buf[2] !== 0x4e ||
          buf[3] !== 0x47
        ) {
          return {
            content: [{ type: 'text', text: 'Invalid PNG payload.' }],
            structuredContent: { ok: false, message: 'Invalid PNG payload.' },
          };
        }

        const safeName = (args.filename || `token-pulse-card-${new Date().toISOString().slice(0, 10)}.png`)
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .replace(/^\.+/, '');
        const finalName = safeName.endsWith('.png') ? safeName : `${safeName}.png`;

        const desktopDir = path.join(os.homedir(), 'Desktop');
        const downloadsDir = path.join(os.homedir(), 'Downloads');
        const outDir = fs.existsSync(desktopDir)
          ? desktopDir
          : fs.existsSync(downloadsDir)
            ? downloadsDir
            : path.join(dataDir, 'exports');
        fs.mkdirSync(outDir, { recursive: true });

        let targetPath = path.join(outDir, finalName);
        if (fs.existsSync(targetPath)) {
          const stem = finalName.slice(0, -4);
          targetPath = path.join(outDir, `${stem}-${Date.now().toString().slice(-4)}.png`);
        }

        fs.writeFileSync(targetPath, buf);
        return {
          content: [{ type: 'text', text: `Saved PNG to ${targetPath}` }],
          structuredContent: {
            ok: true,
            filePath: targetPath,
            message: `Saved to ${targetPath}`,
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          content: [{ type: 'text', text: `Failed to save PNG: ${msg}` }],
          structuredContent: { ok: false, message: msg },
        };
      }
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[token-pulse] fatal error:', err);
  process.exit(1);
});
