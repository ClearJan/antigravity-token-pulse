import type { DashboardPayload } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import { escapeHtml, formatTokens, formatUsd } from '../utils/format.js';
import { buildDayTooltipHtml } from './heatmap.js';
import { hideTooltip, showTooltip } from './tooltip.js';

export function renderTrendCard(data: DashboardPayload, t: Translations): string {
  const days = data.trendDays;
  const { metric } = data;

  const subtitle =
    metric === 'cost'
      ? t.trendSubtitleCost
      : metric === 'nonCache'
        ? t.trendSubtitleNonCache
        : t.trendSubtitleTotal;

  const legendHtml =
    metric === 'cost'
      ? `<span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-accent)"></span>${escapeHtml(t.metricCost)}</span>`
      : metric === 'nonCache'
        ? `<span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-tok-output)"></span>${escapeHtml(t.outputGen)}</span>
           <span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-tok-input)"></span>${escapeHtml(t.freshInput)}</span>`
        : `<span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-tok-output)"></span>${escapeHtml(t.outputGen)}</span>
           <span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-tok-input)"></span>${escapeHtml(t.freshInput)}</span>
           <span class="tp-legend-item"><span class="tp-legend-dot" style="background:var(--tp-tok-cache)"></span>${escapeHtml(t.cacheRead)}</span>`;

  const W = 580;
  const H = 205;
  const PAD_L = 44;
  const PAD_R = 22;
  const PAD_T = 14;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const values = days.map((d) =>
    metric === 'cost'
      ? d.estimatedCostUsd
      : metric === 'nonCache'
        ? d.nonCacheTokens
        : d.totalTokens,
  );
  const rawMax = Math.max(...values, 0);
  const maxVal = rawMax > 0 ? rawMax * 1.12 : 1;

  // 4 horizontal gridlines
  const gridLines = [0, 0.33, 0.66, 1].map((frac) => {
    const y = PAD_T + plotH * (1 - frac);
    const val = maxVal * frac;
    const label = frac === 0 ? '0' : metric === 'cost' ? formatUsd(val) : formatTokens(val);
    return `
      <line x1="${PAD_L}" y1="${y.toFixed(1)}" x2="${W - PAD_R}" y2="${y.toFixed(1)}" class="tp-axis-line"/>
      <text x="${PAD_L - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="tp-axis-text">${escapeHtml(label)}</text>
    `;
  });

  const n = Math.max(days.length, 1);
  const slotW = plotW / n;
  const barW = Math.max(2, Math.min(22, slotW * 0.68));
  const rx = barW >= 6 ? 2.5 : 1;

  const bars: string[] = [];
  const xLabels: string[] = [];
  const labelEvery = n <= 8 ? 1 : n <= 31 ? 5 : n <= 95 ? 14 : Math.ceil(n / 6);

  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const xSlot = PAD_L + i * slotW;
    const xBar = xSlot + (slotW - barW) / 2;
    const baseY = PAD_T + plotH;

    if (metric === 'cost') {
      const h = (d.estimatedCostUsd / maxVal) * plotH;
      if (h > 0.5) {
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="var(--tp-accent)"/>`,
        );
      }
    } else if (metric === 'nonCache') {
      const hOut = (d.outputTokens / maxVal) * plotH;
      const hIn = ((d.inputTokens + d.cacheWriteTokens) / maxVal) * plotH;
      let curY = baseY;
      if (hOut > 0.3) {
        curY -= hOut;
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOut.toFixed(1)}" rx="${hIn <= 0.3 ? rx : 0}" fill="var(--tp-tok-output)"/>`,
        );
      }
      if (hIn > 0.3) {
        curY -= hIn;
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hIn.toFixed(1)}" rx="${rx}" fill="var(--tp-tok-input)"/>`,
        );
      }
    } else {
      const hOut = (d.outputTokens / maxVal) * plotH;
      const hIn = ((d.inputTokens + d.cacheWriteTokens) / maxVal) * plotH;
      const hCache = (d.cacheReadTokens / maxVal) * plotH;
      let curY = baseY;
      if (hOut > 0.3) {
        curY -= hOut;
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOut.toFixed(1)}" fill="var(--tp-tok-output)"/>`,
        );
      }
      if (hIn > 0.3) {
        curY -= hIn;
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hIn.toFixed(1)}" fill="var(--tp-tok-input)"/>`,
        );
      }
      if (hCache > 0.3) {
        curY -= hCache;
        bars.push(
          `<rect x="${xBar.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hCache.toFixed(1)}" rx="${rx}" fill="var(--tp-tok-cache)"/>`,
        );
      }
    }

    // Invisible hit column for smooth hover tooltip
    bars.push(
      `<rect class="tp-trend-hit" data-trend-idx="${i}" x="${xSlot.toFixed(1)}" y="${PAD_T}" width="${slotW.toFixed(1)}" height="${plotH}" rx="3"/>`,
    );

    if (i === 0 || i === days.length - 1 || i % labelEvery === 0) {
      // Prevent collision with final label
      if (i !== days.length - 1 && days.length - 1 - i < labelEvery * 0.6) continue;
      xLabels.push(
        `<text x="${(xSlot + slotW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="tp-axis-text">${escapeHtml(d.date.slice(5))}</text>`,
      );
    }
  }

  return `
    <section class="tp-card">
      <div class="tp-card-header">
        <div>
          <h2 class="tp-card-title">${escapeHtml(t.trendTitle)}</h2>
          <div class="tp-card-sub">${escapeHtml(subtitle)}</div>
        </div>
        <div class="tp-legend-row">${legendHtml}</div>
      </div>

      <div class="tp-trend-wrap">
        <svg class="tp-trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(t.trendTitle)}">
          ${gridLines.join('')}
          ${bars.join('')}
          ${xLabels.join('')}
        </svg>
      </div>
    </section>
  `;
}

export function bindTrendEvents(
  root: HTMLElement,
  data: DashboardPayload,
  t: Translations,
  onSelectDate: (date: string) => void,
): void {
  const hits = root.querySelectorAll<SVGRectElement>('.tp-trend-hit');
  hits.forEach((hit) => {
    hit.addEventListener('mouseenter', (e) => {
      const idx = Number(hit.dataset.trendIdx);
      const day = data.trendDays[idx];
      if (!day) return;
      showTooltip(e.clientX, e.clientY, buildDayTooltipHtml(day, data, t));
    });
    hit.addEventListener('mousemove', (e) => {
      const idx = Number(hit.dataset.trendIdx);
      const day = data.trendDays[idx];
      if (!day) return;
      showTooltip(e.clientX, e.clientY, buildDayTooltipHtml(day, data, t));
    });
    hit.addEventListener('mouseleave', () => hideTooltip());
    hit.addEventListener('click', () => {
      const idx = Number(hit.dataset.trendIdx);
      const day = data.trendDays[idx];
      if (day) onSelectDate(day.date);
    });
  });
}
