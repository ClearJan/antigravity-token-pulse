import type { DashboardPayload } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import {
  escapeHtml,
  formatMetricValue,
  formatPercent,
  formatTokens,
  formatUsd,
  ICONS,
} from '../utils/format.js';

export function renderKpiCards(data: DashboardPayload, t: Translations): string {
  const { kpis, metric, preferences } = data;
  const r = kpis.range;

  // Card 1: Primary Volume in Range
  const primaryLabel =
    metric === 'cost'
      ? t.kpiEstValue
      : metric === 'nonCache'
        ? t.kpiNonCacheTokens
        : t.kpiTotalTokens;
  const primaryVal = formatMetricValue(r, metric);
  const allTimeVal = formatMetricValue(kpis.allTime, metric);
  const showCostSecondary = preferences.showCost && metric !== 'cost' && r.estimatedCostUsd > 0;
  const avgActive =
    kpis.activeDays > 0
      ? metric === 'cost'
        ? formatUsd(r.estimatedCostUsd / kpis.activeDays)
        : metric === 'nonCache'
          ? formatTokens(r.nonCacheTokens / kpis.activeDays)
          : formatTokens(r.totalTokens / kpis.activeDays)
      : '0';
  const card1Pill =
    data.range === 'all'
      ? `${avgActive} / ${t.kpiDaysUnit}`
      : `${t.kpiAllTime} ${allTimeVal}`;

  // Card 2: Today vs 7d Avg
  const todayVal = formatMetricValue(kpis.today, metric);
  const avg7d =
    metric === 'cost'
      ? kpis.dailyAvg7dCost
      : metric === 'nonCache'
        ? kpis.dailyAvg7dNonCache
        : kpis.dailyAvg7dTotal;
  const todayNum =
    metric === 'cost'
      ? kpis.today.estimatedCostUsd
      : metric === 'nonCache'
        ? kpis.today.nonCacheTokens
        : kpis.today.totalTokens;

  let deltaHtml = `<span class="tp-kpi-pill">${escapeHtml(t.kpiCalls(kpis.today.calls))}</span>`;
  if (avg7d > 0) {
    const pct = Math.round(((todayNum - avg7d) / avg7d) * 100);
    const sign = pct >= 0 ? `+${pct}%` : `${pct}%`;
    const cls = pct >= 0 ? 'accent' : '';
    deltaHtml = `<span class="tp-kpi-pill ${cls} tp-num">${escapeHtml(t.kpiVs7dAvg(sign))}</span>`;
  }

  // Card 3: Cache Hit Efficiency
  const cachePctNum = Math.round(kpis.cacheHitRate * 1000) / 10;
  const cacheBadge =
    preferences.showCost && kpis.estimatedCacheSavingsUsd > 0.01
      ? `<span class="tp-kpi-pill success tp-num">${escapeHtml(t.kpiCacheSaved(formatUsd(kpis.estimatedCacheSavingsUsd)))}</span>`
      : `<span class="tp-kpi-pill">${ICONS.bolt}</span>`;

  // Card 4: Active Streak & Peak Day
  const peakText = kpis.peakDay
    ? `${t.kpiPeakDay} ${kpis.peakDay.date.slice(5)} (${formatMetricValue(kpis.peakDay, metric)})`
    : t.kpiActiveDays(kpis.activeDays);

  return `
    <section class="tp-kpi-grid" aria-label="Key metrics">
      <article class="tp-kpi">
        <div class="tp-kpi-top">
          <span class="tp-kpi-label">${escapeHtml(primaryLabel)}</span>
          <span class="tp-kpi-pill tp-num">${escapeHtml(card1Pill)}</span>
        </div>
        <div class="tp-kpi-value-row">
          <span class="tp-kpi-value tp-num">${escapeHtml(primaryVal)}</span>
          ${
            showCostSecondary
              ? `<span class="tp-kpi-secondary tp-num">≈ ${escapeHtml(formatUsd(r.estimatedCostUsd))}</span>`
              : ''
          }
        </div>
        <div class="tp-kpi-foot tp-num">
          <span>${escapeHtml(t.kpiInput)} ${escapeHtml(formatTokens(r.inputTokens))}</span>
          <span class="tp-dot-sep">·</span>
          <span>${escapeHtml(t.kpiCache)} ${escapeHtml(formatTokens(r.cacheReadTokens))}</span>
          <span class="tp-dot-sep">·</span>
          <span>${escapeHtml(t.kpiOutput)} ${escapeHtml(formatTokens(r.outputTokens))}</span>
        </div>
      </article>

      <article class="tp-kpi">
        <div class="tp-kpi-top">
          <span class="tp-kpi-label">${escapeHtml(t.kpiToday)}</span>
          ${deltaHtml}
        </div>
        <div class="tp-kpi-value-row">
          <span class="tp-kpi-value tp-num">${escapeHtml(todayVal)}</span>
          ${
            preferences.showCost && metric !== 'cost' && kpis.today.estimatedCostUsd > 0
              ? `<span class="tp-kpi-secondary tp-num">≈ ${escapeHtml(formatUsd(kpis.today.estimatedCostUsd))}</span>`
              : ''
          }
        </div>
        <div class="tp-kpi-foot tp-num">
          <span>${escapeHtml(t.kpiCalls(kpis.today.calls))}</span>
          <span class="tp-dot-sep">·</span>
          <span>${escapeHtml(t.kpiOutput)} ${escapeHtml(formatTokens(kpis.today.outputTokens))}</span>
        </div>
      </article>

      <article class="tp-kpi">
        <div class="tp-kpi-top">
          <span class="tp-kpi-label">${escapeHtml(t.kpiCacheEfficiency)}</span>
          ${cacheBadge}
        </div>
        <div class="tp-kpi-value-row">
          <span class="tp-kpi-value tp-num">${escapeHtml(formatPercent(kpis.cacheHitRate))}</span>
        </div>
        <div class="tp-mini-bar" aria-hidden="true">
          <div class="tp-mini-bar-fill" style="width:${Math.min(100, cachePctNum)}%;background:var(--tp-accent)"></div>
        </div>
        <div class="tp-kpi-foot">
          <span>${escapeHtml(t.kpiCacheHint)}</span>
        </div>
      </article>

      <article class="tp-kpi">
        <div class="tp-kpi-top">
          <span class="tp-kpi-label">${escapeHtml(t.kpiStreak)}</span>
          <span class="tp-kpi-pill accent tp-num">${ICONS.flame} ${escapeHtml(t.kpiLongestStreak(kpis.longestStreakDays))}</span>
        </div>
        <div class="tp-kpi-value-row">
          <span class="tp-kpi-value tp-num">${kpis.currentStreakDays}<span style="font-size:15px;font-weight:550;margin-left:3px;color:var(--tp-ink-2)">${escapeHtml(t.kpiDaysUnit)}</span></span>
          <span class="tp-kpi-secondary tp-num">${escapeHtml(t.kpiActiveDays(kpis.activeDays))}</span>
        </div>
        <div class="tp-kpi-foot tp-num">
          <span>${escapeHtml(peakText)}</span>
        </div>
      </article>
    </section>
  `;
}
