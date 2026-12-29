import type {
  DashboardPayload,
  GithubAuthMode,
  HeatmapPalette,
  TestGithubResult,
  UiLocale,
} from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import { escapeHtml, ICONS } from '../utils/format.js';

export interface SettingsDraft {
  enabled: boolean;
  repo: string;
  branch: string;
  authMode: GithubAuthMode;
  token: string;
  deviceName: string;
  autoSyncMinutes: number;
  palette: HeatmapPalette;
  locale: UiLocale | 'auto';
  showCost: boolean;
  sourceAntigravity: boolean;
  sourceCodex: boolean;
  extraScanDirsText: string;
}

export interface SettingsDrawerState {
  open: boolean;
  testing: boolean;
  saving: boolean;
  testResult: TestGithubResult | null;
  draft: SettingsDraft | null;
}

export function createSettingsDraft(data: DashboardPayload): SettingsDraft {
  return {
    enabled: data.sync.enabled,
    repo: data.sync.repo,
    branch: data.sync.branch || 'main',
    authMode: data.sync.authMode || 'pat',
    token: '',
    deviceName: data.diagnostics.deviceName,
    autoSyncMinutes: data.sync.autoSyncMinutes,
    palette: data.preferences.palette,
    locale: data.preferences.locale,
    showCost: data.preferences.showCost,
    sourceAntigravity: data.preferences.sources.antigravity,
    sourceCodex: data.preferences.sources.codex,
    extraScanDirsText: data.diagnostics.extraScanDirs.join('\n'),
  };
}

export interface SettingsFormPayload {
  deviceName: string;
  extraScanDirs: string[];
  sync: {
    enabled: boolean;
    repo: string;
    branch: string;
    authMode: GithubAuthMode;
    token?: string;
    autoSyncMinutes: number;
  };
  preferences: {
    palette: HeatmapPalette;
    locale: UiLocale | 'auto';
    showCost: boolean;
    sources: {
      antigravity: boolean;
      codex: boolean;
    };
  };
}

export function renderSettingsDrawer(
  data: DashboardPayload,
  state: SettingsDrawerState,
  t: Translations,
): string {
  if (!state.open) return '';

  const { sync, diagnostics } = data;
  const draft = state.draft ?? createSettingsDraft(data);
  const tokenPlaceholder = sync.hasToken
    ? t.githubTokenSavedPlaceholder(sync.tokenHint)
    : t.githubTokenPlaceholder;

  const autoSyncOptions = [0, 5, 10, 15, 30]
    .map(
      (min) =>
        `<option value="${min}"${draft.autoSyncMinutes === min ? ' selected' : ''}>${escapeHtml(
          min === 0 ? t.autoSyncOff : t.autoSyncEvery(min),
        )}</option>`,
    )
    .join('');

  const diagItems = diagnostics.scanDirs
    .map(
      (d) => `
      <div class="tp-diag-item">
        <span class="tp-diag-path tp-mono" title="${escapeHtml(d.path)}">
          <strong style="color:${d.source === 'codex' ? '#4A7BD0' : '#D97757'};margin-right:6px;">${d.source === 'codex' ? 'Codex' : 'AG'}</strong>${escapeHtml(d.path)}
        </span>
        <span class="tp-kpi-pill ${d.exists ? 'success' : ''} tp-num">
          ${d.exists ? `${d.conversationCount}` : '—'}
        </span>
      </div>`,
    )
    .join('');

  const testAlertHtml = state.testResult
    ? `<div class="tp-alert ${state.testResult.ok ? 'ok' : 'error'}">${escapeHtml(state.testResult.message)}</div>`
    : '';

  const lastSyncAlert =
    sync.lastSyncStatus === 'error' && sync.lastSyncMessage && !state.testResult
      ? `<div class="tp-alert error">${escapeHtml(sync.lastSyncMessage)}</div>`
      : '';

  return `
    <div class="tp-backdrop" id="tp-settings-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.settingsTitle)}">
      <div class="tp-drawer" id="tp-settings-drawer">
        <div class="tp-drawer-header">
          <div>
            <h2 class="tp-card-title" style="font-size:15px;">${escapeHtml(t.settingsTitle)}</h2>
            <div class="tp-card-sub">${escapeHtml(t.settingsSubtitle)}</div>
          </div>
          <button class="tp-btn tp-btn-ghost tp-btn-icon" data-action="close-settings" aria-label="${escapeHtml(t.close)}">
            ${ICONS.close}
          </button>
        </div>

        <div class="tp-drawer-body">
          <!-- Section 1: GitHub Sync -->
          <div>
            <h3 class="tp-section-title">${ICONS.github} ${escapeHtml(t.sectionGithubSync)}</h3>

            <label class="tp-switch-row">
              <span class="tp-label">${escapeHtml(t.enableSync)}</span>
              <input type="checkbox" id="f-sync-enabled"${draft.enabled ? ' checked' : ''} />
            </label>

            <div class="tp-field-row">
              <div class="tp-field">
                <label class="tp-label" for="f-repo">${escapeHtml(t.githubRepoLabel)}</label>
                <input class="tp-input tp-mono" id="f-repo" type="text" value="${escapeHtml(draft.repo)}" placeholder="${escapeHtml(t.githubRepoPlaceholder)}" />
              </div>
              <div class="tp-field">
                <label class="tp-label" for="f-branch">${escapeHtml(t.githubBranchLabel)}</label>
                <input class="tp-input tp-mono" id="f-branch" type="text" value="${escapeHtml(draft.branch || 'main')}" placeholder="main" />
              </div>
            </div>

            <div class="tp-field">
              <label class="tp-label" for="f-auth-mode">${escapeHtml(t.githubAuthModeLabel)}</label>
              <select class="tp-select" style="width:100%;padding:7.5px 26px 7.5px 10px;" id="f-auth-mode">
                <option value="gh-cli"${draft.authMode === 'gh-cli' ? ' selected' : ''}>${escapeHtml(t.githubAuthGhCli)}</option>
                <option value="pat"${draft.authMode === 'pat' ? ' selected' : ''}>${escapeHtml(t.githubAuthPat)}</option>
              </select>
            </div>

            ${
              draft.authMode === 'gh-cli'
                ? `<div class="tp-help-box" style="margin-bottom:12px;">${escapeHtml(t.githubAuthGhHint)}</div>`
                : `<div class="tp-field">
                    <label class="tp-label" for="f-token">${escapeHtml(t.githubTokenLabel)}</label>
                    <input class="tp-input tp-mono" id="f-token" type="password" autocomplete="off" value="${escapeHtml(draft.token)}" placeholder="${escapeHtml(tokenPlaceholder)}" />
                  </div>

                  <details class="tp-help-box">
                    <summary>${escapeHtml(t.patHelpSummary)}</summary>
                    <ul>
                      ${t.patHelpSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                    </ul>
                  </details>`
            }

            <div class="tp-field-row">
              <div class="tp-field">
                <label class="tp-label" for="f-device-name">${escapeHtml(t.deviceNameLabel)}</label>
                <input class="tp-input" id="f-device-name" type="text" value="${escapeHtml(draft.deviceName)}" />
              </div>
              <div class="tp-field">
                <label class="tp-label" for="f-autosync">${escapeHtml(t.autoSyncLabel)}</label>
                <select class="tp-select" style="width:100%;padding:7.5px 26px 7.5px 10px;" id="f-autosync">
                  ${autoSyncOptions}
                </select>
              </div>
            </div>

            <div style="display:flex;gap:8px;align-items:center;">
              <button class="tp-btn" id="btn-test-gh" ${state.testing ? 'disabled' : ''}>
                ${state.testing ? escapeHtml(t.testing) : escapeHtml(t.testConnection)}
              </button>
            </div>
            ${testAlertHtml}
            ${lastSyncAlert}
          </div>

          <!-- Section 2: Appearance -->
          <div>
            <h3 class="tp-section-title">${escapeHtml(t.sectionAppearance)}</h3>

            <div class="tp-field">
              <span class="tp-label">${escapeHtml(t.paletteLabel)}</span>
              <div class="tp-palette-grid" id="f-palette-group">
                <button type="button" class="tp-palette-opt${draft.palette === 'claude' ? ' active' : ''}" data-palette-pick="claude">
                  <div class="tp-palette-dots">
                    <span style="background:#f4d6c7"></span>
                    <span style="background:#eba88b"></span>
                    <span style="background:#dc7e5b"></span>
                    <span style="background:#b84a24"></span>
                  </div>
                  <span>${escapeHtml(t.paletteClaude)}</span>
                </button>
                <button type="button" class="tp-palette-opt${draft.palette === 'emerald' ? ' active' : ''}" data-palette-pick="emerald">
                  <div class="tp-palette-dots">
                    <span style="background:#cae7d4"></span>
                    <span style="background:#82c89c"></span>
                    <span style="background:#3d9c66"></span>
                    <span style="background:#1d6c40"></span>
                  </div>
                  <span>${escapeHtml(t.paletteEmerald)}</span>
                </button>
                <button type="button" class="tp-palette-opt${draft.palette === 'indigo' ? ' active' : ''}" data-palette-pick="indigo">
                  <div class="tp-palette-dots">
                    <span style="background:#d6def9"></span>
                    <span style="background:#9db2f0"></span>
                    <span style="background:#607ddf"></span>
                    <span style="background:#3854b6"></span>
                  </div>
                  <span>${escapeHtml(t.paletteIndigo)}</span>
                </button>
              </div>
            </div>

            <div class="tp-field-row">
              <div class="tp-field">
                <label class="tp-label" for="f-locale">${escapeHtml(t.languageLabel)}</label>
                <select class="tp-select" style="width:100%;padding:7.5px 26px 7.5px 10px;" id="f-locale">
                  <option value="auto"${draft.locale === 'auto' ? ' selected' : ''}>${escapeHtml(t.langAuto)}</option>
                  <option value="zh"${draft.locale === 'zh' ? ' selected' : ''}>简体中文</option>
                  <option value="zh-TW"${draft.locale === 'zh-TW' ? ' selected' : ''}>繁體中文</option>
                  <option value="en"${draft.locale === 'en' ? ' selected' : ''}>English</option>
                  <option value="ja"${draft.locale === 'ja' ? ' selected' : ''}>日本語</option>
                  <option value="ko"${draft.locale === 'ko' ? ' selected' : ''}>한국어</option>
                </select>
              </div>
              <div class="tp-field" style="justify-content:flex-end;">
                <label class="tp-switch-row" style="margin-bottom:0;">
                  <span class="tp-label" style="font-size:11.5px;">${escapeHtml(t.showCostLabel)}</span>
                  <input type="checkbox" id="f-show-cost"${draft.showCost ? ' checked' : ''} />
                </label>
              </div>
            </div>
          </div>

          <!-- Section 3: Local Data Sources & Diagnostics -->
          <div>
            <h3 class="tp-section-title">${escapeHtml(t.sectionDataSources)}</h3>

            <div class="tp-field-row" style="margin-bottom:10px;">
              <label class="tp-switch-row" style="margin-bottom:0;">
                <span class="tp-label" style="font-size:12px;">Antigravity</span>
                <input type="checkbox" id="f-src-ag"${draft.sourceAntigravity ? ' checked' : ''} />
              </label>
              <label class="tp-switch-row" style="margin-bottom:0;">
                <span class="tp-label" style="font-size:12px;">Codex</span>
                <input type="checkbox" id="f-src-codex"${draft.sourceCodex ? ' checked' : ''} />
              </label>
            </div>

            <div style="font-size:11.5px;color:var(--tp-ink-2);margin-bottom:8px;" class="tp-num">
              ${escapeHtml(t.scanStats(diagnostics.totalLocalConversations, diagnostics.totalLocalSteps, diagnostics.lastScanDurationMs))}
            </div>
            <div class="tp-diag-list">${diagItems}</div>

            <div class="tp-field">
              <label class="tp-label" for="f-extra-dirs">${escapeHtml(t.extraDirsLabel)}</label>
              <textarea class="tp-textarea" id="f-extra-dirs" placeholder="~/.codex/sessions or custom brain path">${escapeHtml(draft.extraScanDirsText)}</textarea>
              <div style="font-size:11px;color:var(--tp-ink-3);">${escapeHtml(t.extraDirsHint)}</div>
            </div>

            <button class="tp-btn" id="btn-export-json">
              ${ICONS.download} ${escapeHtml(t.exportJson)}
            </button>
          </div>
        </div>

        <div class="tp-drawer-footer">
          <button class="tp-btn" data-action="close-settings">${escapeHtml(t.close)}</button>
          <button class="tp-btn" id="btn-save-only" ${state.saving ? 'disabled' : ''}>
            ${state.saving ? escapeHtml(t.saving) : escapeHtml(t.saveSettings)}
          </button>
          <button class="tp-btn tp-btn-primary" id="btn-save-sync" ${state.saving ? 'disabled' : ''}>
            ${ICONS.sync} ${escapeHtml(t.saveAndSync)}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function readSettingsForm(
  root: HTMLElement,
  fallbackPalette: HeatmapPalette,
): SettingsFormPayload {
  const getInput = (id: string) => root.querySelector(`#${id}`) as HTMLInputElement | null;
  const getSelect = (id: string) => root.querySelector(`#${id}`) as HTMLSelectElement | null;
  const getText = (id: string) => root.querySelector(`#${id}`) as HTMLTextAreaElement | null;

  const activePaletteBtn = root.querySelector('.tp-palette-opt.active') as HTMLElement | null;
  const palette = (activePaletteBtn?.dataset.palettePick as HeatmapPalette) || fallbackPalette;

  const tokenRaw = getInput('f-token')?.value.trim() ?? '';
  const extraRaw = getText('f-extra-dirs')?.value ?? '';
  const extraScanDirs = extraRaw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const authMode = (getSelect('f-auth-mode')?.value as GithubAuthMode) || 'pat';

  return {
    deviceName: getInput('f-device-name')?.value.trim() || '',
    extraScanDirs,
    sync: {
      enabled: Boolean(getInput('f-sync-enabled')?.checked),
      repo: getInput('f-repo')?.value.trim() || '',
      branch: getInput('f-branch')?.value.trim() || 'main',
      authMode,
      ...(tokenRaw ? { token: tokenRaw } : {}),
      autoSyncMinutes: Number(getSelect('f-autosync')?.value ?? 10),
    },
    preferences: {
      palette,
      locale: (getSelect('f-locale')?.value as UiLocale | 'auto') || 'auto',
      showCost: Boolean(getInput('f-show-cost')?.checked),
      sources: {
        antigravity: Boolean(getInput('f-src-ag')?.checked ?? true),
        codex: Boolean(getInput('f-src-codex')?.checked ?? true),
      },
    },
  };
}
