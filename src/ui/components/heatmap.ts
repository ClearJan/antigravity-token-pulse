import type { DashboardPayload, DayDatum } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import {
  escapeHtml,
  formatExact,
  formatMetricValue,
  formatTokens,
  formatUsd,
  formatWeekdayLabel,
  ICONS,
  platformDisplay,
} from '../utils/format.js';
import { hideTooltip, showTooltip } from './tooltip.js';

const CELL = 12.5;
const GAP = 3.2;
const STEP = CELL + GAP;
const LEFT_PAD = 28;
const TOP_PAD = 20;

export function buildDayTooltipHtml(
  day: DayDatum,
  data: DashboardPayload,
  t: Translations,
): string {
  const wd = formatWeekdayLabel(day.date, t);
  if (day.totalTokens <= 0) {
    return `
      <div class="tp-tt-date tp-mono"><span>${escapeHtml(day.date)}</span><span>${escapeHtml(wd)}</span></div>
      <div style="color:var(--tp-tooltip-muted);font-size:11.5px;">${escapeHtml(t.noActivityDay)}</div>
    `;
  }

  const hero = formatMetricValue(day, data.metric);
  const rows: string[] = [
    `<span>${escapeHtml(t.kpiInput)}</span><strong class="tp-mono">${escapeHtml(formatTokens(day.inputTokens))}</strong>`,
    `<span>${escapeHtml(t.kpiCache)}</span><strong class="tp-mono">${escapeHtml(formatTokens(day.cacheReadTokens))}</strong>`,
    `<span>${escapeHtml(t.kpiOutput)}</span><strong class="tp-mono">${escapeHtml(formatTokens(day.outputTokens))}</strong>`,
    `<span>${escapeHtml(t.kpiCalls(day.calls))}</span><strong class="tp-mono">${
      data.preferences.showCost ? escapeHtml(formatUsd(day.estimatedCostUsd)) : escapeHtml(formatExact(day.totalTokens))
    }</strong>`,
  ];

  if (day.topModel) {
    rows.push(
      `<span>${escapeHtml(t.topModel)}</span><strong style="max-width:135px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(day.topModel)}</strong>`,
    );
  }

  return `
    <div class="tp-tt-date tp-mono"><span>${escapeHtml(day.date)}</span><span>${escapeHtml(wd)}</span></div>
    <div class="tp-tt-hero tp-num">${escapeHtml(hero)}</div>
    <div class="tp-tt-grid">${rows.join('')}</div>
  `;
}

function renderSelectedDayPanel(
  day: DayDatum,
  data: DashboardPayload,
  t: Translations,
): string {
  const wd = formatWeekdayLabel(day.date, t);
  const hourly =
    data.metric === 'cost'
      ? day.hourlyCost
      : data.metric === 'nonCache'
        ? day.hourlyNonCache
        : day.hourlyTotal;
  const maxH = Math.max(...hourly, 1);

  const sparkBars = hourly
    .map((v, hr) => {
      const pct = v > 0 ? Math.max(8, Math.round((v / maxH) * 100)) : 5;
      return `<div class="tp-day-spark-bar ${v <= 0 ? 'zero' : ''}" style="height:${pct}%" title="${String(hr).padStart(2, '0')}:00 — ${
        data.metric === 'cost' ? formatUsd(v) : formatTokens(v)
      }"></div>`;
    })
    .join('');

  const modelsHtml =
    day.byModel.length > 0
      ? day.byModel
          .slice(0, 5)
          .map(
            (m) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--tp-ink)">${escapeHtml(m.displayName)}</span>
          <span class="tp-mono" style="color:var(--tp-ink-2);flex-shrink:0;">
            ${escapeHtml(formatMetricValue(m, data.metric))} · ${escapeHtml(t.kpiCalls(m.calls))}
          </span>
        </div>`,
          )
          .join('')
      : `<div style="font-size:12px;color:var(--tp-ink-3);">${escapeHtml(t.noActivityDay)}</div>`;

  const sourceTags =
    day.bySource.length > 1
      ? day.bySource
          .map(
            (s) =>
              `<span class="tp-device-tag tp-num" style="border-color:color-mix(in srgb,${
                s.source === 'codex' ? '#4A7BD0' : '#D97757'
              } 40%,transparent);">${escapeHtml(s.label)}: ${escapeHtml(formatMetricValue(s, data.metric))}</span>`,
          )
          .join('')
      : '';

  const devTags =
    day.byDevice.length > 0 || sourceTags
      ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          ${sourceTags}
          ${day.byDevice
            .map(
              (d) => `<span class="tp-device-tag tp-num">${escapeHtml(d.deviceName)} (${escapeHtml(
                platformDisplay(d.platform),
              )}): ${escapeHtml(formatMetricValue(d, data.metric))}</span>`,
            )
            .join('')}
        </div>`
      : '';

  return `
    <div class="tp-day-drawer">
      <div class="tp-day-head">
        <div>
          <span style="font-weight:650;font-size:13px;" class="tp-mono">${escapeHtml(day.date)} · ${escapeHtml(wd)}</span>
          <span style="margin-left:10px;font-size:12.5px;color:var(--tp-accent);font-weight:600;" class="tp-num">
            ${escapeHtml(formatMetricValue(day, data.metric))}
          </span>
          ${
            data.preferences.showCost && day.estimatedCostUsd > 0 && data.metric !== 'cost'
              ? `<span style="margin-left:6px;font-size:12px;color:var(--tp-ink-2);" class="tp-num">≈ ${escapeHtml(formatUsd(day.estimatedCostUsd))}</span>`
              : ''
          }
        </div>
        <button class="tp-btn tp-btn-ghost tp-btn-icon" data-action="close-day" aria-label="${escapeHtml(t.close)}">
          ${ICONS.close}
        </button>
      </div>
      <div class="tp-day-grid">
        <div>
          <div style="font-size:11px;color:var(--tp-ink-2);margin-bottom:4px;">
            ${escapeHtml(t.kpiInput)} <strong class="tp-num">${escapeHtml(formatTokens(day.inputTokens))}</strong>
            · ${escapeHtml(t.kpiCache)} <strong class="tp-num">${escapeHtml(formatTokens(day.cacheReadTokens))}</strong>
            · ${escapeHtml(t.kpiOutput)} <strong class="tp-num">${escapeHtml(formatTokens(day.outputTokens))}</strong>
          </div>
          <div class="tp-day-spark">${sparkBars}</div>
          <div class="tp-rhythm-labels tp-mono">
            <span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;">
          <div style="font-size:11px;font-weight:600;color:var(--tp-ink-2);text-transform:uppercase;letter-spacing:0.03em;">
            ${escapeHtml(t.modelsTitle)}
          </div>
          ${modelsHtml}
          ${devTags}
        </div>
      </div>
    </div>
  `;
}

export function renderHeatmapCard(
  data: DashboardPayload,
  selectedDate: string | null,
  t: Translations,
): string {
  const days = data.heatmapDays;
  const activeCount = days.filter((d) => d.totalTokens > 0).length;
  const totalCalls = days.reduce((s, d) => s + d.calls, 0);

  // Align grid into Sunday..Saturday columns
  let startOffset = 0;
  if (days.length > 0) {
    const [y, m, d] = days[0].date.split('-').map(Number);
    startOffset = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  }

  const totalSlots = startOffset + days.length;
  const totalWeeks = Math.ceil(totalSlots / 7);
  const svgWidth = Math.ceil(LEFT_PAD + totalWeeks * STEP + 6);
  const svgHeight = Math.ceil(TOP_PAD + 7 * STEP + 4);

  // Month header labels (avoid colliding labels closer than 3 columns)
  const monthLabels: string[] = [];
  let lastMonth = -1;
  let lastMonthCol = -99;
  for (let i = 0; i < days.length; i++) {
    const slot = startOffset + i;
    const col = Math.floor(slot / 7);
    const monthIdx = Number(days[i].date.slice(5, 7)) - 1;
    const dayOfMonth = Number(days[i].date.slice(8, 10));
    if (monthIdx !== lastMonth && (i === 0 || dayOfMonth <= 7)) {
      if (col - lastMonthCol >= 3) {
        const x = LEFT_PAD + col * STEP;
        monthLabels.push(
          `<text x="${x.toFixed(1)}" y="12" class="tp-hm-month">${escapeHtml(t.monthsShort[monthIdx] ?? '')}</text>`,
        );
        lastMonthCol = col;
      }
      lastMonth = monthIdx;
    }
  }

  // Row labels (Mon=1, Wed=3, Fri=5)
  const rowLabels = [
    { row: 1, label: t.weekdaysShort[0] },
    { row: 3, label: t.weekdaysShort[2] },
    { row: 5, label: t.weekdaysShort[4] },
  ]
    .map(
      (r) =>
        `<text x="0" y="${(TOP_PAD + r.row * STEP + CELL * 0.78).toFixed(1)}" class="tp-hm-weekday">${escapeHtml(r.label)}</text>`,
    )
    .join('');

  // Determine today's date string from trendDays last element for subtle ring highlight
  const todayDate =
    data.trendDays.length > 0 ? data.trendDays[data.trendDays.length - 1].date : '';

  // Cells
  const rects = days
    .map((day, idx) => {
      const slot = startOffset + idx;
      const col = Math.floor(slot / 7);
      const row = slot % 7;
      const x = LEFT_PAD + col * STEP;
      const y = TOP_PAD + row * STEP;
      const isSelected = selectedDate === day.date;
      const isToday = day.date === todayDate;
      return `<rect
        class="tp-hm-cell${isSelected ? ' selected' : ''}${isToday ? ' today' : ''}"
        x="${x.toFixed(1)}"
        y="${y.toFixed(1)}"
        width="${CELL}"
        height="${CELL}"
        rx="2.8"
        ry="2.8"
        data-level="${day.level}"
        data-day-idx="${idx}"
        data-date="${day.date}"
      />`;
    })
    .join('');

  // Year options
  const yearOptions = [
    `<option value="rolling"${data.heatmapYear === 'rolling' ? ' selected' : ''}>${escapeHtml(t.heatmapRolling)}</option>`,
    ...data.availableYears.map(
      (y) =>
        `<option value="${escapeHtml(y)}"${data.heatmapYear === y ? ' selected' : ''}>${escapeHtml(y)}</option>`,
    ),
  ].join('');

  // Source filter pills (show when both Antigravity & Codex have data or filter is active)
  const sourceFilterHtml =
    data.sources.length > 1 || data.sourceFilter !== 'all'
      ? `<div class="tp-seg" role="group" aria-label="Source filter">
          <button class="tp-seg-btn${data.sourceFilter === 'all' ? ' active' : ''}" data-source-filter="all">${escapeHtml(t.allSources)}</button>
          <button class="tp-seg-btn${data.sourceFilter === 'antigravity' ? ' active' : ''}" data-source-filter="antigravity">Antigravity</button>
          <button class="tp-seg-btn${data.sourceFilter === 'codex' ? ' active' : ''}" data-source-filter="codex">Codex</button>
        </div>`
      : '';

  // Device filter pills (show cleanly when >1 device is synced)
  const deviceFilterHtml =
    data.devices.length > 1
      ? `<div class="tp-seg" role="group" aria-label="Device filter">
          <button class="tp-seg-btn${data.deviceFilter === 'all' ? ' active' : ''}" data-device-filter="all">${escapeHtml(t.allDevices)}</button>
          ${data.devices
            .map(
              (d) =>
                `<button class="tp-seg-btn${data.deviceFilter === d.deviceId ? ' active' : ''}" data-device-filter="${escapeHtml(d.deviceId)}">${escapeHtml(d.deviceName)}</button>`,
            )
            .join('')}
        </div>`
      : '';

  const selectedDayObj = selectedDate ? days.find((d) => d.date === selectedDate) ?? null : null;

  return `
    <section class="tp-card">
      <div class="tp-card-header">
        <div>
          <h2 class="tp-card-title">${escapeHtml(t.heatmapTitle)}</h2>
          <div class="tp-card-sub tp-num">${escapeHtml(t.heatmapSubtitle(activeCount, totalCalls))}</div>
        </div>
        <div class="tp-hm-toolbar">
          ${sourceFilterHtml}
          ${deviceFilterHtml}
          <select class="tp-select" data-action="heatmap-year" aria-label="Heatmap period">
            ${yearOptions}
          </select>
        </div>
      </div>

      <div class="tp-hm-scroll" id="tp-hm-scroll">
        <svg class="tp-hm-svg" viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="${escapeHtml(t.heatmapTitle)}">
          ${monthLabels.join('')}
          ${rowLabels}
          ${rects}
        </svg>
      </div>

      <div class="tp-hm-footer">
        <span>${escapeHtml(t.clickDayHint)}</span>
        <div class="tp-hm-legend">
          <span>${escapeHtml(t.less)}</span>
          <span class="tp-hm-swatch l0"></span>
          <span class="tp-hm-swatch l1"></span>
          <span class="tp-hm-swatch l2"></span>
          <span class="tp-hm-swatch l3"></span>
          <span class="tp-hm-swatch l4"></span>
          <span>${escapeHtml(t.more)}</span>
        </div>
      </div>

      ${selectedDayObj ? renderSelectedDayPanel(selectedDayObj, data, t) : ''}
    </section>
  `;
}

export function bindHeatmapEvents(
  root: HTMLElement,
  data: DashboardPayload,
  t: Translations,
  onSelectDate: (date: string | null) => void,
): void {
  const scrollWrap = root.querySelector('#tp-hm-scroll') as HTMLElement | null;
  if (scrollWrap && scrollWrap.scrollWidth > scrollWrap.clientWidth) {
    // Auto-scroll to most recent weeks on narrow aux_pane
    scrollWrap.scrollLeft = scrollWrap.scrollWidth;
  }

  const cells = root.querySelectorAll<SVGRectElement>('.tp-hm-cell');
  cells.forEach((cell) => {
    cell.addEventListener('mouseenter', (e) => {
      const idx = Number(cell.dataset.dayIdx);
      const day = data.heatmapDays[idx];
      if (!day) return;
      showTooltip(e.clientX, e.clientY, buildDayTooltipHtml(day, data, t));
    });
    cell.addEventListener('mousemove', (e) => {
      const idx = Number(cell.dataset.dayIdx);
      const day = data.heatmapDays[idx];
      if (!day) return;
      showTooltip(e.clientX, e.clientY, buildDayTooltipHtml(day, data, t));
    });
    cell.addEventListener('mouseleave', () => hideTooltip());
    cell.addEventListener('click', () => {
      const date = cell.dataset.date ?? null;
      onSelectDate(date);
    });
  });

  const closeBtn = root.querySelector('[data-action="close-day"]');
  closeBtn?.addEventListener('click', () => onSelectDate(null));
}
