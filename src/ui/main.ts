import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import type {
  DashboardPayload,
  HeatmapPalette,
  MetricMode,
  SaveShareCardResult,
  SourceFilter,
  SyncActionResult,
  TestGithubResult,
  TimeRange,
} from '../shared/types.js';
import { getTranslations, resolveLocale, type Translations } from './i18n.js';
import {
  escapeHtml,
  formatRelativeTime,
  ICONS,
} from './utils/format.js';
import { renderKpiCards } from './components/kpiCards.js';
import { bindHeatmapEvents, renderHeatmapCard } from './components/heatmap.js';
import { bindTrendEvents, renderTrendCard } from './components/trendChart.js';
import {
  renderModelPanel,
  type ModelGroupMode,
} from './components/modelPanel.js';
import {
  bindRhythmAndDeviceEvents,
  renderRhythmAndDevices,
} from './components/rhythmAndDevices.js';
import {
  createSettingsDraft,
  readSettingsForm,
  renderSettingsDrawer,
  type SettingsDrawerState,
} from './components/settingsDrawer.js';
import {
  generateShareCardDataUrl,
  renderShareModal,
  type ShareCardState,
} from './components/shareCard.js';
import { hideTooltip } from './components/tooltip.js';
import './styles.css';

interface ViewState {
  data: DashboardPayload | null;
  loading: boolean;
  syncing: boolean;
  range: TimeRange;
  metric: MetricMode;
  deviceFilter: string;
  sourceFilter: SourceFilter;
  heatmapYear: string;
  selectedDate: string | null;
  modelGroupMode: ModelGroupMode;
  modelsExpanded: boolean;
  hostLocale: string | undefined;
  timeZone: string;
  toast: string | null;
  settings: SettingsDrawerState;
  share: ShareCardState;
}

const state: ViewState = {
  data: null,
  loading: true,
  syncing: false,
  range: '30d',
  metric: 'total',
  deviceFilter: 'all',
  sourceFilter: 'all',
  heatmapYear: 'rolling',
  selectedDate: null,
  modelGroupMode: 'series',
  modelsExpanded: false,
  hostLocale: undefined,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  toast: null,
  settings: {
    open: false,
    testing: false,
    saving: false,
    testResult: null,
    draft: null,
  },
  share: {
    open: false,
    theme: 'dark',
    showCost: true,
    saving: false,
    previewDataUrl: '',
  },
};

const app = new App({ name: 'Token Pulse', version: '2.1.1' }, {});
let connected = false;
let toastTimer: number | null = null;
let scanPollTimer: number | null = null;

function showToast(msg: string): void {
  state.toast = msg;
  render();
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toast = null;
    render();
  }, 3200);
}

function applyPalette(palette: HeatmapPalette): void {
  document.documentElement.setAttribute('data-palette', palette);
}

function applyThemeFromHost(ctx: ReturnType<App['getHostContext']>): void {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    document.documentElement.setAttribute('data-theme', ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  if (ctx.locale) {
    state.hostLocale = ctx.locale;
  }
  if (ctx.timeZone) {
    state.timeZone = ctx.timeZone;
  }
}

function ingestPayload(payload: DashboardPayload): void {
  state.data = payload;
  state.loading = false;
  state.range = payload.range;
  state.metric = payload.metric;
  state.deviceFilter = payload.deviceFilter;
  state.sourceFilter = payload.sourceFilter;
  state.heatmapYear = payload.heatmapYear;
  applyPalette(payload.preferences.palette);
  render();

  // If background Codex cold-scan is still running, quietly refresh once it progresses
  if (scanPollTimer) {
    window.clearTimeout(scanPollTimer);
    scanPollTimer = null;
  }
  if (connected && payload.scanStatus?.scanning) {
    scanPollTimer = window.setTimeout(() => {
      if (!state.loading && !state.syncing) fetchDashboard();
    }, 2000);
  }
}

async function fetchDashboard(): Promise<void> {
  if (!connected) return;
  state.loading = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_get_dashboard',
      arguments: {
        range: state.range,
        metric: state.metric,
        deviceFilter: state.deviceFilter,
        sourceFilter: state.sourceFilter,
        heatmapYear: state.heatmapYear,
        timeZone: state.timeZone,
      },
    });
    const sc = res.structuredContent as unknown as DashboardPayload | undefined;
    if (sc && sc.kpis) {
      ingestPayload(sc);
    } else {
      state.loading = false;
      render();
    }
  } catch (err) {
    state.loading = false;
    showToast(`Refresh failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function triggerSync(): Promise<void> {
  if (!connected || state.syncing) return;
  const syncReady =
    state.data &&
    state.data.sync.repo &&
    (state.data.sync.authMode === 'gh-cli' || state.data.sync.hasToken);
  if (state.data && !syncReady) {
    state.settings.open = true;
    state.settings.testResult = null;
    state.settings.draft = createSettingsDraft(state.data);
    render();
    return;
  }

  state.syncing = true;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_sync_github',
      arguments: {
        range: state.range,
        metric: state.metric,
        deviceFilter: state.deviceFilter,
        sourceFilter: state.sourceFilter,
        heatmapYear: state.heatmapYear,
        timeZone: state.timeZone,
      },
    });
    const sc = res.structuredContent as
      | { syncResult?: SyncActionResult; dashboard?: DashboardPayload }
      | undefined;
    state.syncing = false;
    if (sc?.dashboard) {
      ingestPayload(sc.dashboard);
    }
    if (sc?.syncResult?.message) {
      showToast(sc.syncResult.message);
    }
  } catch (err) {
    state.syncing = false;
    showToast(`Sync error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function snapshotDraft(root: HTMLElement): void {
  if (!state.data) return;
  const form = readSettingsForm(root, state.settings.draft?.palette ?? state.data.preferences.palette);
  const rawToken = (root.querySelector('#f-token') as HTMLInputElement | null)?.value ?? '';
  const rawExtra = (root.querySelector('#f-extra-dirs') as HTMLTextAreaElement | null)?.value ?? '';
  state.settings.draft = {
    enabled: form.sync.enabled,
    repo: form.sync.repo,
    branch: form.sync.branch,
    authMode: form.sync.authMode,
    token: rawToken,
    deviceName: form.deviceName,
    autoSyncMinutes: form.sync.autoSyncMinutes,
    palette: form.preferences.palette,
    locale: form.preferences.locale,
    showCost: form.preferences.showCost,
    sourceAntigravity: form.preferences.sources.antigravity,
    sourceCodex: form.preferences.sources.codex,
    extraScanDirsText: rawExtra,
  };
}

async function handleTestGithub(root: HTMLElement): Promise<void> {
  if (!connected || !state.data) return;
  snapshotDraft(root);
  const form = readSettingsForm(root, state.settings.draft?.palette ?? state.data.preferences.palette);
  state.settings.testing = true;
  state.settings.testResult = null;
  render();

  try {
    const res = await app.callServerTool({
      name: 'app_test_github',
      arguments: {
        repo: form.sync.repo,
        branch: form.sync.branch,
        authMode: form.sync.authMode,
        ...(form.sync.token ? { token: form.sync.token } : {}),
      },
    });
    const result = res.structuredContent as unknown as TestGithubResult | undefined;
    state.settings.testing = false;
    state.settings.testResult = result ?? { ok: false, message: 'No response from server.' };
    render();
  } catch (err) {
    state.settings.testing = false;
    state.settings.testResult = {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
    render();
  }
}

async function handleSaveSettings(root: HTMLElement, syncAfter: boolean): Promise<void> {
  if (!connected || !state.data) return;
  snapshotDraft(root);
  const form = readSettingsForm(root, state.settings.draft?.palette ?? state.data.preferences.palette);
  if (!form.preferences.showCost && state.metric === 'cost') {
    state.metric = 'total';
  }
  state.settings.saving = true;
  render();

  try {
    const res = await app.callServerTool({
      name: 'app_save_settings',
      arguments: {
        deviceName: form.deviceName,
        extraScanDirs: form.extraScanDirs,
        sync: {
          ...form.sync,
          // Automatically enable sync when user clicks "Save & Sync Now" with a repo configured
          enabled: syncAfter && form.sync.repo ? true : form.sync.enabled,
        },
        preferences: form.preferences,
        viewRange: state.range,
        viewMetric: state.metric,
        viewDeviceFilter: state.deviceFilter,
        viewSourceFilter: state.sourceFilter,
        viewHeatmapYear: state.heatmapYear,
        timeZone: state.timeZone,
      },
    });
    const sc = res.structuredContent as { dashboard?: DashboardPayload } | undefined;
    state.settings.saving = false;
    state.settings.open = false;
    state.settings.testResult = null;
    state.settings.draft = null;
    if (sc?.dashboard) {
      ingestPayload(sc.dashboard);
    }
    if (syncAfter) {
      await triggerSync();
    } else {
      const loc = resolveLocale(form.preferences.locale, state.hostLocale);
      showToast(
        loc === 'zh'
          ? '设置已保存'
          : loc === 'zh-TW'
            ? '設定已儲存'
            : loc === 'ja'
              ? '設定を保存しました'
              : loc === 'ko'
                ? '설정이 저장되었습니다'
                : 'Settings saved',
      );
    }
  } catch (err) {
    state.settings.saving = false;
    showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function handleExportJson(): Promise<void> {
  if (!connected) return;
  try {
    const res = await app.callServerTool({
      name: 'app_export_data',
      arguments: {},
    });
    const blob = new Blob([JSON.stringify(res.structuredContent ?? {}, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `token-pulse-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup');
  } catch (err) {
    showToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function openShareModal(t: Translations): void {
  if (!state.data) return;
  const currentTheme =
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  state.share.open = true;
  state.share.theme = currentTheme;
  state.share.showCost = state.data.preferences.showCost;
  state.share.saving = false;
  state.share.previewDataUrl = generateShareCardDataUrl(
    state.data,
    state.share.theme,
    state.share.showCost,
    t,
  );
  render();
}

function regenerateSharePreview(t: Translations): void {
  if (!state.data) return;
  state.share.previewDataUrl = generateShareCardDataUrl(
    state.data,
    state.share.theme,
    state.share.showCost,
    t,
  );
  render();
}

async function handleSaveShareCardToDisk(t: Translations): Promise<void> {
  if (!connected || !state.share.previewDataUrl || state.share.saving) return;
  state.share.saving = true;
  render();
  try {
    const filename = `token-pulse-${state.range}-${new Date().toISOString().slice(0, 10)}.png`;
    const res = await app.callServerTool({
      name: 'app_save_share_card',
      arguments: {
        pngBase64: state.share.previewDataUrl,
        filename,
      },
    });
    const result = res.structuredContent as unknown as SaveShareCardResult | undefined;
    state.share.saving = false;
    render();
    if (result?.ok && result.filePath) {
      showToast(t.shareCardSavedToast(result.filePath));
    } else {
      showToast(result?.message || 'Save failed');
    }
  } catch (err) {
    state.share.saving = false;
    render();
    showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function handleDownloadShareCardBrowser(): void {
  if (!state.share.previewDataUrl) return;
  const a = document.createElement('a');
  a.href = state.share.previewDataUrl;
  a.download = `token-pulse-${state.range}-${new Date().toISOString().slice(0, 10)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function handleCopyShareCardImage(t: Translations): Promise<void> {
  if (!state.share.previewDataUrl) return;
  try {
    const res = await fetch(state.share.previewDataUrl);
    const blob = await res.blob();
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast(t.shareCardCopied);
      return;
    }
    showToast(t.shareCardCopyUnsupported);
  } catch {
    showToast(t.shareCardCopyUnsupported);
  }
}

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  hideTooltip();

  const prefLocale = state.data?.preferences.locale ?? 'auto';
  const locale = resolveLocale(prefLocale, state.hostLocale);
  const t = getTranslations(locale);

  if (!state.data) {
    root.innerHTML = `
      <main class="tp-shell">
        <div class="tp-header">
          <div class="tp-brand">
            <div class="tp-brand-mark">${ICONS.logo}</div>
            <div class="tp-brand-text">
              <h1 class="tp-title">${escapeHtml(t.appTitle)}</h1>
              <div class="tp-subtitle">${escapeHtml(t.subtitleAllAccounts)}</div>
            </div>
          </div>
        </div>
        <div class="tp-kpi-grid">
          <div class="tp-skeleton"></div>
          <div class="tp-skeleton"></div>
          <div class="tp-skeleton"></div>
          <div class="tp-skeleton"></div>
        </div>
        <div class="tp-skeleton" style="height:210px;"></div>
      </main>
    `;
    return;
  }

  const data = state.data;
  const syncDotClass =
    data.sync.enabled && data.sync.repo
      ? data.sync.lastSyncStatus
      : 'idle';
  const syncStatusLabel =
    data.sync.enabled && data.sync.lastSyncAt
      ? t.syncedAgo(formatRelativeTime(data.sync.lastSyncAt, t))
      : t.localOnly;

  const ranges: { id: TimeRange; label: string }[] = [
    { id: '7d', label: t.range7d },
    { id: '30d', label: t.range30d },
    { id: '90d', label: t.range90d },
    { id: '365d', label: t.range365d },
    { id: 'all', label: t.rangeAll },
  ];

  const metrics: { id: MetricMode; label: string }[] = [
    { id: 'total', label: t.metricTotal },
    { id: 'nonCache', label: t.metricNonCache },
    ...(data.preferences.showCost ? [{ id: 'cost' as MetricMode, label: t.metricCost }] : []),
  ];

  const hasAnyUsage = data.kpis.allTime.totalTokens > 0;

  root.innerHTML = `
    <main class="tp-shell">
      <header class="tp-header">
        <div class="tp-brand">
          <div class="tp-brand-mark">${ICONS.logo}</div>
          <div class="tp-brand-text">
            <div class="tp-title-row">
              <h1 class="tp-title">${escapeHtml(t.appTitle)}</h1>
            </div>
            <div class="tp-subtitle">
              <span>${escapeHtml(
                data.sources.length > 0
                  ? data.sources.map((s) => s.label).join(' + ')
                  : t.subtitleAllAccounts,
              )}</span>
              <span class="tp-dot-sep">·</span>
              <span class="tp-num">${escapeHtml(t.devicesCount(data.devices.length))}</span>
              <span class="tp-dot-sep">·</span>
              <span style="display:inline-flex;align-items:center;gap:5px;">
                <span class="tp-status-dot ${syncDotClass}"></span>
                ${escapeHtml(syncStatusLabel)}
              </span>
              ${
                data.scanStatus?.scanning
                  ? `<span class="tp-kpi-pill accent tp-num">${escapeHtml(
                      t.scanningCodex(data.scanStatus.scannedFiles, data.scanStatus.totalFiles),
                    )}</span>`
                  : ''
              }
            </div>
          </div>
        </div>

        <div class="tp-controls">
          <div class="tp-seg" role="group" aria-label="Time range">
            ${ranges
              .map(
                (r) =>
                  `<button class="tp-seg-btn${state.range === r.id ? ' active' : ''}" data-range="${r.id}">${escapeHtml(r.label)}</button>`,
              )
              .join('')}
          </div>

          <div class="tp-seg" role="group" aria-label="Metric mode">
            ${metrics
              .map(
                (m) =>
                  `<button class="tp-seg-btn${state.metric === m.id ? ' active' : ''}" data-metric="${m.id}">${escapeHtml(m.label)}</button>`,
              )
              .join('')}
          </div>

          <button class="tp-btn${state.syncing || state.loading ? ' tp-spin' : ''}" data-action="sync-or-refresh" ${state.syncing ? 'disabled' : ''}>
            ${ICONS.sync}
            <span>${
              state.syncing
                ? escapeHtml(t.syncing)
                : data.sync.enabled && data.sync.repo
                  ? escapeHtml(t.syncNow)
                  : escapeHtml(t.refresh)
            }</span>
          </button>

          <button class="tp-btn" data-action="open-share" title="${escapeHtml(t.shareCardTitle)}">
            ${ICONS.share}
            <span>${escapeHtml(t.shareCardBtn)}</span>
          </button>

          <button class="tp-btn tp-btn-icon" data-action="open-settings" title="${escapeHtml(t.settings)}" aria-label="${escapeHtml(t.settings)}">
            ${ICONS.settings}
          </button>
        </div>
      </header>

      ${renderKpiCards(data, t)}

      ${
        !hasAnyUsage
          ? `<section class="tp-card tp-empty">
              <div style="color:var(--tp-accent);display:inline-grid;place-items:center;">${ICONS.logo}</div>
              <h3>${escapeHtml(t.emptyStateTitle)}</h3>
              <p style="margin:0;font-size:12.5px;">${escapeHtml(t.emptyStateDesc)}</p>
            </section>`
          : ''
      }

      ${renderHeatmapCard(data, state.selectedDate, t)}

      <div class="tp-split-main">
        ${renderTrendCard(data, t)}
        ${renderModelPanel(data, t, {
          groupMode: state.modelGroupMode,
          expanded: state.modelsExpanded,
        })}
      </div>

      ${renderRhythmAndDevices(data, t)}

      ${renderSettingsDrawer(data, state.settings, t)}
      ${renderShareModal(state.share, t)}
      ${state.toast ? `<div class="tp-toast">${escapeHtml(state.toast)}</div>` : ''}
    </main>
  `;

  // Bind controls
  root.querySelectorAll<HTMLButtonElement>('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.range as TimeRange;
      if (next && next !== state.range) {
        state.range = next;
        fetchDashboard();
      }
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.metric as MetricMode;
      if (next && next !== state.metric) {
        state.metric = next;
        fetchDashboard();
      }
    });
  });

  root.querySelectorAll<HTMLElement>('[data-device-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      const next = el.dataset.deviceFilter || 'all';
      if (next !== state.deviceFilter) {
        state.deviceFilter = next;
        fetchDashboard();
      }
    });
  });

  root.querySelectorAll<HTMLElement>('[data-source-filter]').forEach((el) => {
    el.addEventListener('click', () => {
      const next = (el.dataset.sourceFilter as SourceFilter) || 'all';
      if (next !== state.sourceFilter) {
        state.sourceFilter = next;
        fetchDashboard();
      }
    });
  });

  const yearSel = root.querySelector<HTMLSelectElement>('[data-action="heatmap-year"]');
  yearSel?.addEventListener('change', () => {
    state.heatmapYear = yearSel.value;
    state.selectedDate = null;
    fetchDashboard();
  });

  root.querySelector('[data-action="sync-or-refresh"]')?.addEventListener('click', () => {
    if (data.sync.enabled && data.sync.repo && (data.sync.authMode === 'gh-cli' || data.sync.hasToken)) {
      triggerSync();
    } else {
      fetchDashboard();
    }
  });

  root.querySelectorAll('[data-action="open-settings"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.open = true;
      state.settings.testResult = null;
      state.settings.draft = createSettingsDraft(data);
      render();
    });
  });

  root.querySelector('[data-action="open-share"]')?.addEventListener('click', () => {
    openShareModal(t);
  });

  root.querySelectorAll<HTMLButtonElement>('[data-model-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.modelGroup as ModelGroupMode;
      if (mode && mode !== state.modelGroupMode) {
        state.modelGroupMode = mode;
        state.modelsExpanded = false;
        render();
      }
    });
  });

  root.querySelector('[data-action="toggle-models-expand"]')?.addEventListener('click', () => {
    state.modelsExpanded = !state.modelsExpanded;
    render();
  });

  // Heatmap, Trend, Rhythm, Devices events
  bindHeatmapEvents(root, data, t, (date) => {
    state.selectedDate = state.selectedDate === date ? null : date;
    render();
  });

  bindTrendEvents(root, data, t, (date) => {
    state.selectedDate = state.selectedDate === date ? null : date;
    render();
  });

  bindRhythmAndDeviceEvents(
    root,
    data,
    t,
    (deviceId) => {
      state.deviceFilter = state.deviceFilter === deviceId ? 'all' : deviceId;
      fetchDashboard();
    },
    (source) => {
      state.sourceFilter = state.sourceFilter === source ? 'all' : source;
      fetchDashboard();
    },
  );

  // Settings drawer events
  if (state.settings.open) {
    const closeDrawer = () => {
      state.settings.open = false;
      state.settings.draft = null;
      applyPalette(data.preferences.palette);
      render();
    };

    root.querySelectorAll('[data-action="close-settings"]').forEach((btn) => {
      btn.addEventListener('click', closeDrawer);
    });

    const backdrop = root.querySelector('#tp-settings-backdrop');
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) closeDrawer();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-palette-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.querySelectorAll('.tp-palette-opt').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const p = btn.dataset.palettePick as HeatmapPalette;
        if (p) applyPalette(p);
      });
    });

    root.querySelector('#f-auth-mode')?.addEventListener('change', () => {
      snapshotDraft(root);
      state.settings.testResult = null;
      render();
    });

    root.querySelector('#btn-test-gh')?.addEventListener('click', () => handleTestGithub(root));
    root.querySelector('#btn-save-only')?.addEventListener('click', () => handleSaveSettings(root, false));
    root.querySelector('#btn-save-sync')?.addEventListener('click', () => handleSaveSettings(root, true));
    root.querySelector('#btn-export-json')?.addEventListener('click', () => handleExportJson());
  }

  // Share Card Modal events
  if (state.share.open) {
    const closeShare = () => {
      state.share.open = false;
      render();
    };
    root.querySelectorAll('[data-action="close-share"]').forEach((btn) => {
      btn.addEventListener('click', closeShare);
    });
    const shareBackdrop = root.querySelector('#tp-share-backdrop');
    shareBackdrop?.addEventListener('click', (e) => {
      if (e.target === shareBackdrop) closeShare();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-share-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTheme = btn.dataset.shareTheme === 'dark' ? 'dark' : 'light';
        if (nextTheme !== state.share.theme) {
          state.share.theme = nextTheme;
          regenerateSharePreview(t);
        }
      });
    });
    const costCb = root.querySelector<HTMLInputElement>('#f-share-cost');
    costCb?.addEventListener('change', () => {
      state.share.showCost = Boolean(costCb.checked);
      regenerateSharePreview(t);
    });
    root.querySelector('#btn-share-save')?.addEventListener('click', () => handleSaveShareCardToDisk(t));
    root.querySelector('#btn-share-download')?.addEventListener('click', () => handleDownloadShareCardBrowser());
    root.querySelector('#btn-share-copy')?.addEventListener('click', () => handleCopyShareCardImage(t));
  }
}

// Register MCP App handlers BEFORE connect() so no initial notification is missed
app.ontoolinput = () => {
  if (!state.data) {
    state.loading = true;
    render();
  }
};

app.ontoolresult = (result) => {
  const sc = result.structuredContent as unknown as DashboardPayload | undefined;
  if (sc && sc.kpis) {
    const hostTz = state.timeZone;
    ingestPayload(sc);
    // If initial server call used a different timezone than the browser host, quietly re-align to exact user timezone
    if (connected && hostTz && sc.timeZone !== hostTz) {
      fetchDashboard();
    }
  }
};

app.onhostcontextchanged = (ctx) => {
  applyThemeFromHost(ctx);
  render();
};

// Close overlays on Escape key
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (state.share.open) {
    state.share.open = false;
    render();
    return;
  }
  if (state.settings.open && state.data) {
    state.settings.open = false;
    state.settings.draft = null;
    applyPalette(state.data.preferences.palette);
    render();
  }
});

// Detect OS dark mode fallback when opened standalone outside Antigravity
if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
  document.documentElement.setAttribute('data-theme', 'dark');
}

render();

app
  .connect()
  .then(() => {
    connected = true;
    const ctx = app.getHostContext();
    applyThemeFromHost(ctx);
    if (state.data && ctx?.timeZone && state.data.timeZone !== ctx.timeZone) {
      fetchDashboard();
    } else if (!state.data) {
      // Safety fallback if host doesn't auto-push initial tool result right away
      window.setTimeout(() => {
        if (!state.data) fetchDashboard();
      }, 450);
    }
  })
  .catch((err) => {
    console.error('[token-pulse] MCP App connect failed:', err);
  });
