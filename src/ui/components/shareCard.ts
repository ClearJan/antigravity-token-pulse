import type { DashboardPayload, HeatmapPalette } from '../../shared/types.js';
import type { Translations } from '../i18n.js';
import {
  escapeHtml,
  formatPercent,
  formatTokens,
  formatUsd,
  ICONS,
  platformDisplay,
} from '../utils/format.js';
import { groupModelsForDisplay } from './modelPanel.js';

export interface ShareCardState {
  open: boolean;
  theme: 'light' | 'dark';
  showCost: boolean;
  saving: boolean;
  previewDataUrl: string;
}

interface CardColors {
  bg: string;
  bgGradEnd: string;
  cardBg: string;
  surface: string;
  border: string;
  ink: string;
  ink2: string;
  ink3: string;
  accent: string;
  accentSoft: string;
  levels: [string, string, string, string, string];
}

function getCardColors(theme: 'light' | 'dark', palette: HeatmapPalette): CardColors {
  const isDark = theme === 'dark';

  const palettes: Record<
    HeatmapPalette,
    {
      light: { accent: string; soft: string; levels: [string, string, string, string, string] };
      dark: { accent: string; soft: string; levels: [string, string, string, string, string] };
    }
  > = {
    claude: {
      light: {
        accent: '#D97757',
        soft: 'rgba(217,119,87,0.12)',
        levels: ['#ECE9E0', '#F4D6C7', '#EBA88B', '#DC7E5B', '#B84A24'],
      },
      dark: {
        accent: '#E28464',
        soft: 'rgba(226,132,100,0.16)',
        levels: ['#2A2925', '#4F3023', '#82452F', '#BC5E3C', '#EE8964'],
      },
    },
    emerald: {
      light: {
        accent: '#2D8A59',
        soft: 'rgba(45,138,89,0.12)',
        levels: ['#ECE9E0', '#CAE7D4', '#82C89C', '#3D9C66', '#1D6C40'],
      },
      dark: {
        accent: '#52BE85',
        soft: 'rgba(82,190,133,0.16)',
        levels: ['#2A2925', '#1D3E2D', '#286444', '#3A9663', '#60D192'],
      },
    },
    indigo: {
      light: {
        accent: '#4C68CF',
        soft: 'rgba(76,104,207,0.12)',
        levels: ['#ECE9E0', '#D6DEF9', '#9DB2F0', '#607DDF', '#3854B6'],
      },
      dark: {
        accent: '#7A94EC',
        soft: 'rgba(122,148,236,0.16)',
        levels: ['#2A2925', '#252E4D', '#374980', '#556EC2', '#859EF2'],
      },
    },
  };

  const p = palettes[palette]?.[theme] ?? palettes.claude[theme];
  return isDark
    ? {
        bg: '#161513',
        bgGradEnd: '#1E1C19',
        cardBg: '#21201D',
        surface: '#2B2925',
        border: '#34312B',
        ink: '#F4F1EA',
        ink2: '#ACA79C',
        ink3: '#7B766C',
        accent: p.accent,
        accentSoft: p.soft,
        levels: p.levels,
      }
    : {
        bg: '#FAF8F3',
        bgGradEnd: '#F2EFE6',
        cardBg: '#FFFFFF',
        surface: '#F3F1E9',
        border: '#E5E0D5',
        ink: '#191918',
        ink2: '#636058',
        ink3: '#959187',
        accent: p.accent,
        accentSoft: p.soft,
        levels: p.levels,
      };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function generateShareCardDataUrl(
  data: DashboardPayload,
  theme: 'light' | 'dark',
  showCost: boolean,
  t: Translations,
): string {
  const W = 1200;
  const H = 680;
  const DPR = 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(DPR, DPR);

  const c = getCardColors(theme, data.preferences.palette);
  const sans =
    '-apple-system, BlinkMacSystemFont, "Inter", "SF Pro Display", "PingFang SC", "Microsoft YaHei", sans-serif';
  const mono = '"SF Mono", "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, c.bg);
  grad.addColorStop(1, c.bgGradEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative glow in top-right corner
  const glow = ctx.createRadialGradient(W - 140, 80, 10, W - 140, 80, 360);
  glow.addColorStop(0, c.accentSoft);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  const PAD = 34;
  drawRoundedRect(ctx, PAD, PAD, W - PAD * 2, H - PAD * 2, 22);
  ctx.fillStyle = c.cardBg;
  ctx.fill();
  ctx.strokeStyle = c.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerX = PAD + 38;
  const innerR = W - PAD - 38;
  const innerW = innerR - innerX;

  // Header: Brand mark (3x3 matrix) + Title + Range/Device pill
  const markX = innerX;
  const markY = PAD + 32;
  drawRoundedRect(ctx, markX, markY, 42, 42, 11);
  ctx.fillStyle = c.accentSoft;
  ctx.fill();
  const opacities = [0.28, 0.55, 0.85, 0.55, 1, 0.72, 0.28, 0.72, 1];
  for (let idx = 0; idx < 9; idx++) {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    ctx.save();
    ctx.globalAlpha = opacities[idx];
    ctx.fillStyle = c.accent;
    drawRoundedRect(ctx, markX + 8 + col * 9.5, markY + 8 + row * 9.5, 7.2, 7.2, 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = c.ink;
  ctx.font = `700 22px ${sans}`;
  ctx.fillText('Token Pulse', markX + 56, markY + 20);

  ctx.fillStyle = c.ink2;
  ctx.font = `500 13.5px ${sans}`;
  const rangeNameMap: Record<string, string> = {
    '7d': t.range7d,
    '30d': t.range30d,
    '90d': t.range90d,
    '365d': t.range365d,
    all: t.rangeAll,
  };
  const sourceLabel =
    data.sourceFilter === 'all'
      ? data.sources.map((s) => s.label).join(' + ') || 'Antigravity'
      : data.sourceFilter === 'codex'
        ? 'Codex'
        : 'Antigravity';
  const deviceLabel =
    data.devices.length > 0
      ? data.devices.map((d) => platformDisplay(d.platform)).filter((v, i, a) => a.indexOf(v) === i).join(' + ')
      : platformDisplay(data.diagnostics.platform);
  ctx.fillText(
    `${sourceLabel}  ·  ${deviceLabel} (${t.devicesCount(data.devices.length)})  ·  ${rangeNameMap[data.range] ?? data.range.toUpperCase()}`,
    markX + 56,
    markY + 40,
  );

  // Date stamp pill on top-right
  const stampText = `${data.generatedAt.slice(0, 10)} · ${data.timeZone}`;
  ctx.font = `500 12.5px ${mono}`;
  const stampW = ctx.measureText(stampText).width + 26;
  drawRoundedRect(ctx, innerR - stampW, markY + 6, stampW, 30, 15);
  ctx.fillStyle = c.surface;
  ctx.fill();
  ctx.fillStyle = c.ink2;
  ctx.fillText(stampText, innerR - stampW + 13, markY + 25.5);

  // KPI Strip (4 tiles)
  const kpiY = markY + 66;
  const kpiH = 104;
  const kpiGap = 14;
  const kpiW = (innerW - kpiGap * 3) / 4;

  const r = data.kpis.range;
  const tiles = [
    {
      label: t.kpiTotalTokens,
      value: formatTokens(r.totalTokens),
      sub: showCost
        ? `≈ ${formatUsd(r.estimatedCostUsd)}  ·  ${t.kpiCalls(r.calls)}`
        : `${t.kpiNonCacheTokens}: ${formatTokens(r.nonCacheTokens)}`,
      highlight: true,
    },
    {
      label: t.kpiNonCacheTokens,
      value: formatTokens(r.nonCacheTokens),
      sub: `${t.kpiInput} ${formatTokens(r.inputTokens)} · ${t.kpiOutput} ${formatTokens(r.outputTokens)}`,
      highlight: false,
    },
    {
      label: t.kpiCacheEfficiency,
      value: formatPercent(data.kpis.cacheHitRate),
      sub:
        showCost && data.kpis.estimatedCacheSavingsUsd > 0.01
          ? t.kpiCacheSaved(formatUsd(data.kpis.estimatedCacheSavingsUsd))
          : `${t.kpiCache} ${formatTokens(r.cacheReadTokens)}`,
      highlight: false,
    },
    {
      label: t.kpiStreak,
      value: `${data.kpis.currentStreakDays}${t.kpiDaysUnit}`,
      sub: `${t.kpiLongestStreak(data.kpis.longestStreakDays)} · ${t.kpiActiveDays(data.kpis.activeDays)}`,
      highlight: false,
    },
  ];

  tiles.forEach((tile, idx) => {
    const tx = innerX + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, tx, kpiY, kpiW, kpiH, 13);
    ctx.fillStyle = tile.highlight ? c.accentSoft : c.surface;
    ctx.fill();
    if (tile.highlight) {
      ctx.strokeStyle = c.accent;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = c.ink2;
    ctx.font = `500 12.5px ${sans}`;
    ctx.fillText(tile.label, tx + 16, kpiY + 26);

    ctx.fillStyle = tile.highlight ? c.accent : c.ink;
    ctx.font = `700 30px ${sans}`;
    ctx.fillText(tile.value, tx + 16, kpiY + 64);

    ctx.fillStyle = c.ink2;
    ctx.font = `500 11.5px ${sans}`;
    ctx.fillText(tile.sub.slice(0, 34), tx + 16, kpiY + 88);
  });

  // Heatmap Section (53 weeks neatly fit inside card width)
  const hmY = kpiY + kpiH + 22;
  const hmBoxH = 196;
  drawRoundedRect(ctx, innerX, hmY, innerW, hmBoxH, 14);
  ctx.fillStyle = c.surface;
  ctx.fill();

  ctx.fillStyle = c.ink;
  ctx.font = `600 14px ${sans}`;
  ctx.fillText(t.heatmapTitle, innerX + 18, hmY + 26);

  // Legend top-right of heatmap box
  const legendStartX = innerR - 142;
  ctx.fillStyle = c.ink3;
  ctx.font = `500 11px ${sans}`;
  ctx.fillText(t.less, legendStartX, hmY + 25);
  for (let lv = 0; lv <= 4; lv++) {
    drawRoundedRect(ctx, legendStartX + 28 + lv * 16, hmY + 15.5, 11.5, 11.5, 3);
    ctx.fillStyle = c.levels[lv];
    ctx.fill();
  }
  ctx.fillStyle = c.ink3;
  ctx.fillText(t.more, legendStartX + 112, hmY + 25);

  const days = data.heatmapDays;
  if (days.length > 0) {
    const [sy, sm, sd] = days[0].date.split('-').map(Number);
    const startOffset = new Date(Date.UTC(sy, sm - 1, sd)).getUTCDay();
    const totalWeeks = Math.max(1, Math.ceil((startOffset + days.length) / 7));

    const gridLeft = innerX + 22;
    const gridRight = innerR - 18;
    const availW = gridRight - gridLeft;
    const step = Math.min(18.6, availW / totalWeeks);
    const cell = Math.max(8, step - 3.6);
    const gridTop = hmY + 54;

    // Month labels
    let lastM = -1;
    let lastCol = -99;
    ctx.fillStyle = c.ink3;
    ctx.font = `500 11px ${sans}`;
    for (let i = 0; i < days.length; i++) {
      const slot = startOffset + i;
      const col = Math.floor(slot / 7);
      const monthIdx = Number(days[i].date.slice(5, 7)) - 1;
      const dom = Number(days[i].date.slice(8, 10));
      if (monthIdx !== lastM && (i === 0 || dom <= 7)) {
        if (col - lastCol >= 3) {
          ctx.fillText(t.monthsShort[monthIdx] ?? '', gridLeft + col * step, gridTop - 8);
          lastCol = col;
        }
        lastM = monthIdx;
      }
    }

    // Cells
    for (let i = 0; i < days.length; i++) {
      const slot = startOffset + i;
      const col = Math.floor(slot / 7);
      const row = slot % 7;
      const cx = gridLeft + col * step;
      const cy = gridTop + row * step;
      drawRoundedRect(ctx, cx, cy, cell, cell, 3);
      ctx.fillStyle = c.levels[days[i].level] ?? c.levels[0];
      ctx.fill();
    }
  }

  // Bottom Split: Top Model Series (left) + Devices & Footer (right)
  const botY = hmY + hmBoxH + 20;
  const botH = 148;
  const leftW = innerW * 0.56;
  const rightW = innerW - leftW - 16;

  // Left: Top Model Series
  drawRoundedRect(ctx, innerX, botY, leftW, botH, 14);
  ctx.fillStyle = c.surface;
  ctx.fill();

  ctx.fillStyle = c.ink;
  ctx.font = `600 13.5px ${sans}`;
  ctx.fillText(t.modelsTitle, innerX + 18, botY + 26);

  const topSeries = groupModelsForDisplay(data.models, 'total', 'series').slice(0, 3);
  topSeries.forEach((m, idx) => {
    const ry = botY + 46 + idx * 32;
    ctx.fillStyle = m.accentColor;
    ctx.beginPath();
    ctx.arc(innerX + 23, ry + 5, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.ink;
    ctx.font = `600 13px ${sans}`;
    ctx.fillText(m.displayName, innerX + 35, ry + 9);

    const rightVal = `${formatTokens(m.totalTokens)}  (${formatPercent(m.share)})`;
    ctx.font = `600 12.5px ${mono}`;
    ctx.fillStyle = c.ink2;
    const rw = ctx.measureText(rightVal).width;
    ctx.fillText(rightVal, innerX + leftW - 18 - rw, ry + 9);

    // Progress bar
    const barX = innerX + 35;
    const barW = leftW - 53;
    drawRoundedRect(ctx, barX, ry + 16, barW, 5.5, 3);
    ctx.fillStyle = c.cardBg;
    ctx.fill();

    const fillW = Math.max(6, barW * m.share);
    drawRoundedRect(ctx, barX, ry + 16, fillW, 5.5, 3);
    ctx.fillStyle = m.accentColor;
    ctx.fill();
  });

  // Right: Devices & Sources Split
  const rightX = innerX + leftW + 16;
  drawRoundedRect(ctx, rightX, botY, rightW, botH, 14);
  ctx.fillStyle = c.surface;
  ctx.fill();

  ctx.fillStyle = c.ink;
  ctx.font = `600 13.5px ${sans}`;
  ctx.fillText(t.devicesTitle, rightX + 18, botY + 26);

  if (data.sources.length > 1) {
    const srcSummary = data.sources
      .map((s) => `${s.label} ${formatPercent(s.share)}`)
      .join(' · ');
    ctx.font = `500 11.5px ${mono}`;
    ctx.fillStyle = c.ink2;
    const sw = ctx.measureText(srcSummary).width;
    ctx.fillText(srcSummary, rightX + rightW - 18 - sw, botY + 26);
  }

  data.devices.slice(0, 3).forEach((d, idx) => {
    const ry = botY + 46 + idx * 32;
    ctx.fillStyle = c.ink;
    ctx.font = `600 13px ${sans}`;
    const label = `${d.deviceName} (${platformDisplay(d.platform)})`;
    ctx.fillText(label.slice(0, 26), rightX + 18, ry + 9);

    const valStr = `${formatTokens(d.totalTokens)} · ${formatPercent(d.share)}`;
    ctx.font = `600 12px ${mono}`;
    ctx.fillStyle = c.ink2;
    const vw = ctx.measureText(valStr).width;
    ctx.fillText(valStr, rightX + rightW - 18 - vw, ry + 9);

    const barX = rightX + 18;
    const barW = rightW - 36;
    drawRoundedRect(ctx, barX, ry + 16, barW, 5.5, 3);
    ctx.fillStyle = c.cardBg;
    ctx.fill();
    drawRoundedRect(ctx, barX, ry + 16, Math.max(6, barW * d.share), 5.5, 3);
    ctx.fillStyle = c.accent;
    ctx.fill();
  });

  // Footer signature inside card bottom
  ctx.fillStyle = c.ink3;
  ctx.font = `500 11.5px ${mono}`;
  ctx.fillText(t.shareCardFooterBrand, innerX, H - PAD - 12);
  const footRight = `${t.kpiAllTime} ${formatTokens(data.kpis.allTime.totalTokens)} · ${t.kpiCalls(data.kpis.allTime.calls)}`;
  const frw = ctx.measureText(footRight).width;
  ctx.fillText(footRight, innerR - frw, H - PAD - 12);

  return canvas.toDataURL('image/png');
}

export function renderShareModal(state: ShareCardState, t: Translations): string {
  if (!state.open) return '';

  return `
    <div class="tp-backdrop tp-modal-backdrop" id="tp-share-backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.shareCardTitle)}">
      <div class="tp-modal">
        <div class="tp-drawer-header">
          <div>
            <h2 class="tp-card-title" style="font-size:15px;">${escapeHtml(t.shareCardTitle)}</h2>
            <div class="tp-card-sub">${escapeHtml(t.shareCardSubtitle)}</div>
          </div>
          <button class="tp-btn tp-btn-ghost tp-btn-icon" data-action="close-share" aria-label="${escapeHtml(t.close)}">
            ${ICONS.close}
          </button>
        </div>

        <div class="tp-modal-body">
          <div class="tp-share-toolbar">
            <div class="tp-seg" role="group">
              <button class="tp-seg-btn${state.theme === 'light' ? ' active' : ''}" data-share-theme="light">${escapeHtml(t.shareCardThemeLight)}</button>
              <button class="tp-seg-btn${state.theme === 'dark' ? ' active' : ''}" data-share-theme="dark">${escapeHtml(t.shareCardThemeDark)}</button>
            </div>
            <label class="tp-share-toggle">
              <input type="checkbox" id="f-share-cost"${state.showCost ? ' checked' : ''} />
              <span>${escapeHtml(t.shareCardShowCost)}</span>
            </label>
          </div>

          <div class="tp-share-preview-wrap">
            ${
              state.previewDataUrl
                ? `<img class="tp-share-preview" src="${state.previewDataUrl}" alt="${escapeHtml(t.shareCardTitle)}" />`
                : `<div class="tp-skeleton" style="height:280px;"></div>`
            }
          </div>
        </div>

        <div class="tp-drawer-footer">
          <button class="tp-btn" id="btn-share-copy">
            ${ICONS.copy} ${escapeHtml(t.shareCardCopyImg)}
          </button>
          <button class="tp-btn" id="btn-share-download">
            ${ICONS.download} ${escapeHtml(t.shareCardDownloadBrowser)}
          </button>
          <button class="tp-btn tp-btn-primary" id="btn-share-save" ${state.saving ? 'disabled' : ''}>
            ${ICONS.share} ${state.saving ? escapeHtml(t.shareCardSaving) : escapeHtml(t.shareCardSaveDesktop)}
          </button>
        </div>
      </div>
    </div>
  `;
}
