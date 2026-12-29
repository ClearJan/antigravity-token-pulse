import type { DashboardPayload } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import {
  escapeHtml,
  formatMetricValue,
  formatPercent,
  formatRelativeTime,
  formatTokens,
  formatUsd,
  ICONS,
  platformDisplay,
} from '../utils/format.js';
import { hideTooltip, showTooltip } from './tooltip.js';

export function renderRhythmAndDevices(data: DashboardPayload, t: Translations): string {
  const { hourlyRhythm, devices, metric, sync } = data;

  const hourValues = hourlyRhythm.map((h) =>
    metric === 'cost'
      ? h.estimatedCostUsd
      : metric === 'nonCache'
        ? h.nonCacheTokens
        : h.totalTokens,
  );
  const maxHourVal = Math.max(...hourValues, 0);
  let peakHour = -1;
  if (maxHourVal > 0) {
    peakHour = hourValues.indexOf(maxHourVal);
  }

  const rhythmBars = hourlyRhythm
    .map((h, i) => {
      const val = hourValues[i];
      const heightPct = maxHourVal > 0 && val > 0 ? Math.max(10, Math.round((val / maxHourVal) * 100)) : 5;
      const opacity = maxHourVal > 0 && val > 0 ? (0.32 + 0.68 * (val / maxHourVal)).toFixed(2) : '1';
      return `
        <div class="tp-rhythm-col" data-hour-idx="${i}">
          <div class="tp-rhythm-pill${val <= 0 ? ' zero' : ''}" style="height:${heightPct}%;opacity:${opacity}"></div>
        </div>
      `;
    })
    .join('');

  const peakLabel =
    peakHour >= 0
      ? t.rhythmPeak(`${String(peakHour).padStart(2, '0')}:00–${String((peakHour + 1) % 24).padStart(2, '0')}:00`)
      : '';

  const weekdayVals = data.weekdayRhythm.map((w) =>
    metric === 'cost'
      ? w.estimatedCostUsd
      : metric === 'nonCache'
        ? w.nonCacheTokens
        : w.totalTokens,
  );
  const maxWeekdayVal = Math.max(...weekdayVals, 0);
  const weekdayCells = data.weekdayRhythm
    .map((w, i) => {
      const v = weekdayVals[i];
      const isPeak = maxWeekdayVal > 0 && v === maxWeekdayVal;
      return `
        <div class="tp-weekday-cell${isPeak ? ' peak' : ''}">
          <span class="tp-weekday-name">${escapeHtml(t.weekdaysShort[i] ?? '')}</span>
          <span class="tp-weekday-val tp-num">${escapeHtml(formatMetricValue(w, metric))}</span>
        </div>
      `;
    })
    .join('');

  const deviceRows = devices
    .map((d) => {
      const icon = d.platform === 'win32' ? ICONS.win : ICONS.mac;
      const active = data.deviceFilter === d.deviceId;
      const pctW = Math.max(d.totalTokens > 0 ? 3 : 0, Math.round(d.share * 100));
      const rel = formatRelativeTime(d.lastSyncAt, t);
      return `
        <div class="tp-device-row${active ? ' active' : ''}" data-device-toggle="${escapeHtml(d.deviceId)}">
          <div class="tp-device-head">
            <div class="tp-device-id">
              <span style="color:var(--tp-ink-2);display:grid;place-items:center;">${icon}</span>
              <span class="tp-device-name">${escapeHtml(d.deviceName)}</span>
              <span class="tp-device-tag">${escapeHtml(platformDisplay(d.platform))}</span>
              ${d.isCurrent ? `<span class="tp-device-tag" style="color:var(--tp-accent);border-color:color-mix(in srgb,var(--tp-accent) 35%,transparent);">${escapeHtml(t.currentDevice)}</span>` : ''}
            </div>
            <div class="tp-num" style="display:flex;align-items:baseline;gap:7px;font-size:12.5px;">
              <strong>${escapeHtml(formatMetricValue(d, metric))}</strong>
              <span style="color:var(--tp-ink-3);font-size:11px;">${escapeHtml(formatPercent(d.share))}</span>
            </div>
          </div>
          <div class="tp-track" style="height:5px;background:var(--tp-card);">
            <div class="tp-track-fill" style="width:${pctW}%;background:var(--tp-accent)"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--tp-ink-3);" class="tp-num">
            <span>${escapeHtml(t.kpiCalls(d.calls))}</span>
            <span>${rel ? escapeHtml(t.syncedAgo(rel)) : escapeHtml(t.localOnly)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const isSyncReady =
    sync.enabled && sync.repo && (sync.authMode === 'gh-cli' || sync.hasToken);

  const syncCta = !isSyncReady
    ? `
        <div class="tp-sync-banner">
          <div>
            <div class="tp-sync-banner-title">${escapeHtml(t.connectGithubBannerTitle)}</div>
            <div class="tp-sync-banner-desc">${escapeHtml(t.connectGithubBannerDesc)}</div>
          </div>
          <button class="tp-btn tp-btn-primary" data-action="open-settings">
            ${ICONS.github} ${escapeHtml(t.configureSyncBtn)}
          </button>
        </div>
      `
      : '';

  const sourceRowsHtml =
    data.sources.length > 0
      ? `<div class="tp-source-strip">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
            <span style="font-size:11.5px;font-weight:600;color:var(--tp-ink-2);">${escapeHtml(t.sourcesTitle)}</span>
            ${
              data.sourceFilter !== 'all'
                ? `<button class="tp-btn tp-btn-ghost" style="padding:2px 7px;font-size:11px;" data-source-filter="all">${escapeHtml(t.allSources)}</button>`
                : ''
            }
          </div>
          <div class="tp-source-grid">
            ${data.sources
              .map((s) => {
                const active = data.sourceFilter === s.source;
                const pctW = Math.max(s.totalTokens > 0 ? 3 : 0, Math.round(s.share * 100));
                return `
                  <div class="tp-device-row${active ? ' active' : ''}" data-source-toggle="${escapeHtml(s.source)}">
                    <div class="tp-device-head">
                      <div class="tp-device-id">
                        <span class="tp-model-dot" style="background:${escapeHtml(s.accentColor)}"></span>
                        <span class="tp-device-name">${escapeHtml(s.label)}</span>
                      </div>
                      <div class="tp-num" style="display:flex;align-items:baseline;gap:6px;font-size:12px;">
                        <strong>${escapeHtml(formatMetricValue(s, metric))}</strong>
                        <span style="color:var(--tp-ink-3);font-size:11px;">${escapeHtml(formatPercent(s.share))}</span>
                      </div>
                    </div>
                    <div class="tp-track" style="height:4.5px;background:var(--tp-card);">
                      <div class="tp-track-fill" style="width:${pctW}%;background:${escapeHtml(s.accentColor)}"></div>
                    </div>
                    <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--tp-ink-3);" class="tp-num">
                      <span>${escapeHtml(t.kpiCalls(s.calls))}</span>
                      <span>${escapeHtml(t.cacheHitBadge(formatPercent(s.cacheHitRate)))}</span>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>`
      : '';

  return `
    <div class="tp-split-bottom">
      <section class="tp-card">
        <div class="tp-card-header" style="margin-bottom:8px;">
          <div>
            <h2 class="tp-card-title">${escapeHtml(t.rhythmTitle)}</h2>
            ${peakLabel ? `<div class="tp-card-sub tp-mono">${escapeHtml(peakLabel)}</div>` : ''}
          </div>
          <span class="tp-kpi-pill tp-mono">${escapeHtml(data.timeZone)}</span>
        </div>

        <div class="tp-rhythm-bars">${rhythmBars}</div>
        <div class="tp-rhythm-labels tp-mono">
          <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
        </div>
        <div class="tp-weekday-strip">${weekdayCells}</div>
      </section>

      <section class="tp-card">
        <div class="tp-card-header" style="margin-bottom:10px;">
          <div>
            <h2 class="tp-card-title">${escapeHtml(t.devicesTitle)}</h2>
            <div class="tp-card-sub">
              ${
                sync.enabled && sync.repo
                  ? `<span class="tp-mono">${escapeHtml(sync.repo)}</span>`
                  : escapeHtml(t.localOnly)
              }
            </div>
          </div>
          ${
            data.deviceFilter !== 'all'
              ? `<button class="tp-btn tp-btn-ghost" style="padding:3px 8px;font-size:11.5px;" data-device-filter="all">${escapeHtml(t.allDevices)}</button>`
              : ''
          }
        </div>
        ${sourceRowsHtml}
        <div class="tp-device-list">${deviceRows}</div>
        ${syncCta}
      </section>
    </div>
  `;
}

export function bindRhythmAndDeviceEvents(
  root: HTMLElement,
  data: DashboardPayload,
  t: Translations,
  onToggleDevice: (deviceId: string) => void,
  onToggleSource: (source: 'antigravity' | 'codex') => void,
): void {
  const cols = root.querySelectorAll<HTMLElement>('.tp-rhythm-col');
  cols.forEach((col) => {
    const idx = Number(col.dataset.hourIdx);
    const item = data.hourlyRhythm[idx];
    if (!item) return;

    const show = (e: MouseEvent) => {
      const hrStr = `${String(item.hour).padStart(2, '0')}:00 – ${String((item.hour + 1) % 24).padStart(2, '0')}:00`;
      const html = `
        <div class="tp-tt-date tp-mono"><span>${hrStr}</span></div>
        <div class="tp-tt-hero tp-num">${escapeHtml(formatMetricValue(item, data.metric))}</div>
        <div class="tp-tt-grid">
          <span>${escapeHtml(t.metricTotal)}</span><strong class="tp-mono">${escapeHtml(formatTokens(item.totalTokens))}</strong>
          <span>${escapeHtml(t.metricNonCache)}</span><strong class="tp-mono">${escapeHtml(formatTokens(item.nonCacheTokens))}</strong>
          <span>${escapeHtml(t.kpiCalls(item.calls))}</span><strong class="tp-mono">${escapeHtml(formatUsd(item.estimatedCostUsd))}</strong>
        </div>
      `;
      showTooltip(e.clientX, e.clientY, html);
    };

    col.addEventListener('mouseenter', show);
    col.addEventListener('mousemove', show);
    col.addEventListener('mouseleave', () => hideTooltip());
  });

  const devRows = root.querySelectorAll<HTMLElement>('[data-device-toggle]');
  devRows.forEach((row) => {
    row.addEventListener('click', () => {
      const id = row.dataset.deviceToggle;
      if (id) onToggleDevice(id);
    });
  });

  const srcRows = root.querySelectorAll<HTMLElement>('[data-source-toggle]');
  srcRows.forEach((row) => {
    row.addEventListener('click', () => {
      const src = row.dataset.sourceToggle;
      if (src === 'antigravity' || src === 'codex') onToggleSource(src);
    });
  });
}
