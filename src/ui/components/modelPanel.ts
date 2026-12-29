import type { DashboardPayload, MetricMode, ModelSummary } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import {
  escapeHtml,
  formatMetricValue,
  formatPercent,
  formatTokens,
  formatUsd,
  ICONS,
} from '../utils/format.js';

export type ModelGroupMode = 'series' | 'variant';

export interface ModelPanelOptions {
  groupMode: ModelGroupMode;
  expanded: boolean;
}

interface DisplayModelRow {
  key: string;
  displayName: string;
  subtitleTitle: string;
  accentColor: string;
  variantCount: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  cacheHitRate: number;
  share: number;
  estimatedCostUsd: number;
}

function metricScore(
  item: { totalTokens: number; nonCacheTokens: number; estimatedCostUsd: number },
  metric: MetricMode,
): number {
  if (metric === 'cost') return item.estimatedCostUsd;
  if (metric === 'nonCache') return item.nonCacheTokens;
  return item.totalTokens;
}

export function groupModelsForDisplay(
  models: ModelSummary[],
  metric: MetricMode,
  groupMode: ModelGroupMode,
): DisplayModelRow[] {
  if (groupMode === 'variant') {
    return models.map((m) => ({
      key: m.modelId,
      displayName: m.displayName,
      subtitleTitle: m.modelId,
      accentColor: m.accentColor,
      variantCount: 1,
      inputTokens: m.inputTokens,
      cacheReadTokens: m.cacheReadTokens,
      cacheWriteTokens: m.cacheWriteTokens,
      outputTokens: m.outputTokens,
      totalTokens: m.totalTokens,
      nonCacheTokens: m.nonCacheTokens,
      calls: m.calls,
      cacheHitRate: m.cacheHitRate,
      share: m.share,
      estimatedCostUsd: m.estimatedCostUsd,
    }));
  }

  const bySeries = new Map<
    string,
    DisplayModelRow & { variants: string[]; totalMetricBase: number }
  >();

  let grandTotal = 0;
  for (const m of models) {
    grandTotal += metricScore(m, metric);
    const seriesKey = m.seriesName || m.displayName;
    let acc = bySeries.get(seriesKey);
    if (!acc) {
      acc = {
        key: seriesKey,
        displayName: seriesKey,
        subtitleTitle: '',
        accentColor: m.accentColor,
        variantCount: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        nonCacheTokens: 0,
        calls: 0,
        cacheHitRate: 0,
        share: 0,
        estimatedCostUsd: 0,
        variants: [],
        totalMetricBase: 0,
      };
      bySeries.set(seriesKey, acc);
    }
    acc.variantCount += 1;
    acc.variants.push(m.displayName);
    acc.inputTokens += m.inputTokens;
    acc.cacheReadTokens += m.cacheReadTokens;
    acc.cacheWriteTokens += m.cacheWriteTokens;
    acc.outputTokens += m.outputTokens;
    acc.totalTokens += m.totalTokens;
    acc.nonCacheTokens += m.nonCacheTokens;
    acc.calls += m.calls;
    acc.estimatedCostUsd += m.estimatedCostUsd;
  }

  const list: DisplayModelRow[] = [];
  for (const acc of bySeries.values()) {
    const promptTotal = acc.inputTokens + acc.cacheReadTokens + acc.cacheWriteTokens;
    acc.cacheHitRate = promptTotal > 0 ? acc.cacheReadTokens / promptTotal : 0;
    acc.share = grandTotal > 0 ? metricScore(acc, metric) / grandTotal : 0;
    acc.subtitleTitle = acc.variants.join(', ');
    list.push(acc);
  }

  list.sort((a, b) => metricScore(b, metric) - metricScore(a, metric));
  return list;
}

const DEFAULT_VISIBLE_LIMIT = 6;

export function renderModelPanel(
  data: DashboardPayload,
  t: Translations,
  options: ModelPanelOptions = { groupMode: 'series', expanded: false },
): string {
  const { models, kpis, metric, preferences } = data;
  const r = kpis.range;

  const grouped = groupModelsForDisplay(models, metric, options.groupMode);
  const canGroup = models.length > 0 && grouped.length !== models.length;
  const effectiveList = options.expanded ? grouped : grouped.slice(0, DEFAULT_VISIBLE_LIMIT);
  const remaining = Math.max(0, grouped.length - DEFAULT_VISIBLE_LIMIT);

  const modelRows =
    effectiveList.length > 0
      ? effectiveList
          .map((m) => {
            const pctWidth = Math.max(2, Math.round(m.share * 100));
            const valText = formatMetricValue(m, metric);
            const costTag =
              preferences.showCost && metric !== 'cost' && m.estimatedCostUsd > 0
                ? `<span style="color:var(--tp-ink-3);font-size:11px;">${escapeHtml(formatUsd(m.estimatedCostUsd))}</span>`
                : '';

            return `
              <div class="tp-model-row" title="${escapeHtml(m.subtitleTitle)} · ${escapeHtml(t.kpiInput)} ${formatTokens(m.inputTokens)} · ${escapeHtml(t.kpiCache)} ${formatTokens(m.cacheReadTokens)} · ${escapeHtml(t.kpiOutput)} ${formatTokens(m.outputTokens)}">
                <div class="tp-model-top">
                  <div class="tp-model-name-wrap">
                    <span class="tp-model-dot" style="background:${escapeHtml(m.accentColor)}"></span>
                    <span class="tp-model-name">${escapeHtml(m.displayName)}</span>
                    ${
                      options.groupMode === 'series' && m.variantCount > 1
                        ? `<span class="tp-model-badge tp-num">${escapeHtml(t.modelsVariantCount(m.variantCount))}</span>`
                        : ''
                    }
                    ${
                      m.cacheHitRate > 0.05
                        ? `<span class="tp-model-badge tp-num">${escapeHtml(t.cacheHitBadge(formatPercent(m.cacheHitRate)))}</span>`
                        : ''
                    }
                  </div>
                  <div class="tp-model-nums tp-num">
                    ${costTag}
                    <strong>${escapeHtml(valText)}</strong>
                    <span class="tp-model-share">${escapeHtml(formatPercent(m.share))}</span>
                  </div>
                </div>
                <div class="tp-track">
                  <div class="tp-track-fill" style="width:${pctWidth}%;background:${escapeHtml(m.accentColor)}"></div>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div style="font-size:12.5px;color:var(--tp-ink-3);padding:16px 0;">${escapeHtml(t.modelsEmpty)}</div>`;

  const expandBtnHtml =
    remaining > 0
      ? `<button class="tp-expand-btn" data-action="toggle-models-expand">
          ${options.expanded ? `${ICONS.chevronUp} ${escapeHtml(t.modelsCollapse)}` : `${ICONS.chevronDown} ${escapeHtml(t.modelsShowAll(remaining))}`}
        </button>`
      : '';

  const groupSwitchHtml =
    canGroup || options.groupMode === 'variant'
      ? `<div class="tp-seg" role="group" aria-label="Model grouping">
          <button class="tp-seg-btn${options.groupMode === 'series' ? ' active' : ''}" data-model-group="series">${escapeHtml(t.modelsBySeries)}</button>
          <button class="tp-seg-btn${options.groupMode === 'variant' ? ' active' : ''}" data-model-group="variant">${escapeHtml(t.modelsByVariant)}</button>
        </div>`
      : '';

  // Token Anatomy composition bar
  const denom = Math.max(r.totalTokens, 1);
  const outPct = (r.outputTokens / denom) * 100;
  const inPct = ((r.inputTokens + r.cacheWriteTokens) / denom) * 100;
  const cachePct = (r.cacheReadTokens / denom) * 100;

  return `
    <section class="tp-card">
      <div class="tp-card-header" style="margin-bottom:12px;">
        <div>
          <h2 class="tp-card-title">${escapeHtml(t.modelsTitle)}</h2>
          <div class="tp-card-sub tp-num">${escapeHtml(t.kpiCalls(r.calls))}${
            preferences.showCost ? ` · ${escapeHtml(t.estApiNote)}` : ''
          }</div>
        </div>
        ${groupSwitchHtml}
      </div>

      <div class="tp-model-list">${modelRows}</div>
      ${expandBtnHtml}

      <div class="tp-anatomy">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:600;color:var(--tp-ink);">${escapeHtml(t.tokenAnatomyTitle)}</span>
          <span class="tp-mono" style="font-size:11.5px;color:var(--tp-ink-2);">${escapeHtml(formatTokens(r.totalTokens))}</span>
        </div>
        <div class="tp-anatomy-bar" role="img" aria-label="${escapeHtml(t.tokenAnatomyTitle)}">
          ${outPct > 0 ? `<div class="tp-anatomy-seg" style="width:${outPct.toFixed(2)}%;background:var(--tp-tok-output)"></div>` : ''}
          ${inPct > 0 ? `<div class="tp-anatomy-seg" style="width:${inPct.toFixed(2)}%;background:var(--tp-tok-input)"></div>` : ''}
          ${cachePct > 0 ? `<div class="tp-anatomy-seg" style="width:${cachePct.toFixed(2)}%;background:var(--tp-tok-cache)"></div>` : ''}
        </div>
        <div class="tp-anatomy-legend">
          <div class="tp-anatomy-cell">
            <span class="tp-anatomy-label"><span class="tp-legend-dot" style="background:var(--tp-tok-output)"></span>${escapeHtml(t.outputGen)}</span>
            <span class="tp-anatomy-val tp-num">${escapeHtml(formatTokens(r.outputTokens))}</span>
          </div>
          <div class="tp-anatomy-cell">
            <span class="tp-anatomy-label"><span class="tp-legend-dot" style="background:var(--tp-tok-input)"></span>${escapeHtml(t.freshInput)}</span>
            <span class="tp-anatomy-val tp-num">${escapeHtml(formatTokens(r.inputTokens + r.cacheWriteTokens))}</span>
          </div>
          <div class="tp-anatomy-cell">
            <span class="tp-anatomy-label"><span class="tp-legend-dot" style="background:var(--tp-tok-cache)"></span>${escapeHtml(t.cacheRead)}</span>
            <span class="tp-anatomy-val tp-num">${escapeHtml(formatTokens(r.cacheReadTokens))}</span>
          </div>
        </div>
      </div>
    </section>
  `;
}
