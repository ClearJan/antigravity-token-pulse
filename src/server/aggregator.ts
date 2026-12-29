import {
  estimateCacheSavingsUsd,
  estimateCostUsd,
  getModelPricing,
} from '../shared/pricing.js';
import type {
  DashboardPayload,
  DayDatum,
  DayDeviceBreakdown,
  DayModelBreakdown,
  DaySourceBreakdown,
  DeviceMeta,
  DeviceSummary,
  HourlyRhythmDatum,
  MetricMode,
  ModelSummary,
  SourceFilter,
  SourceSummary,
  TimeRange,
  TokenMetrics,
  UsageSource,
  WeekdayRhythmDatum,
} from '../shared/types.js';
import type { ConfigManager } from './config.js';
import { bucketSource, type UsageLedger } from './ledger.js';

export interface AggregateOptions {
  range?: TimeRange;
  metric?: MetricMode;
  deviceFilter?: string;
  sourceFilter?: SourceFilter;
  heatmapYear?: string;
  timeZone?: string;
  now?: Date;
}

const SOURCE_META: Record<UsageSource, { label: string; accentColor: string }> = {
  antigravity: { label: 'Antigravity', accentColor: '#D97757' },
  codex: { label: 'Codex', accentColor: '#4A7BD0' },
};

interface LocalDateTimeParts {
  date: string;
  hour: number;
  weekday: number;
}

function resolveTimeZone(requested?: string): string {
  const candidate =
    (requested && requested.trim()) ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

class TimeZoneConverter {
  private readonly formatter: Intl.DateTimeFormat;
  private readonly cache = new Map<string, LocalDateTimeParts>();

  constructor(public readonly timeZone: string) {
    this.formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
  }

  fromDate(d: Date): LocalDateTimeParts {
    const parts = this.formatter.formatToParts(d);
    let year = '1970';
    let month = '01';
    let day = '01';
    let hour = 0;
    let weekdayStr = 'Mon';

    for (const p of parts) {
      if (p.type === 'year') year = p.value;
      else if (p.type === 'month') month = p.value;
      else if (p.type === 'day') day = p.value;
      else if (p.type === 'hour') hour = Number(p.value) % 24;
      else if (p.type === 'weekday') weekdayStr = p.value;
    }

    const weekdayMap: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };

    return {
      date: `${year}-${month}-${day}`,
      hour,
      weekday: weekdayMap[weekdayStr] ?? 0,
    };
  }

  fromUtcHourKey(utcHourKey: string): LocalDateTimeParts {
    const cached = this.cache.get(utcHourKey);
    if (cached) return cached;
    const d = new Date(`${utcHourKey}:00:00Z`);
    const result = Number.isNaN(d.getTime())
      ? { date: utcHourKey.slice(0, 10), hour: 0, weekday: 0 }
      : this.fromDate(d);
    this.cache.set(utcHourKey, result);
    return result;
  }
}

function emptyMetrics(): TokenMetrics {
  return {
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    nonCacheTokens: 0,
    calls: 0,
    estimatedCostUsd: 0,
  };
}

function addMetrics(
  target: TokenMetrics,
  inTok: number,
  crTok: number,
  cwTok: number,
  outTok: number,
  calls: number,
  cost: number,
): void {
  target.inputTokens += inTok;
  target.cacheReadTokens += crTok;
  target.cacheWriteTokens += cwTok;
  target.outputTokens += outTok;
  target.totalTokens += inTok + crTok + cwTok + outTok;
  target.nonCacheTokens += inTok + cwTok + outTok;
  target.calls += calls;
  target.estimatedCostUsd += cost;
}

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatYmdUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const d = parseYmdUtc(ymd);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatYmdUtc(d);
}

function metricValue(
  item: { totalTokens: number; nonCacheTokens: number; estimatedCostUsd: number },
  metric: MetricMode,
): number {
  if (metric === 'nonCache') return item.nonCacheTokens;
  if (metric === 'cost') return item.estimatedCostUsd;
  return item.totalTokens;
}

function assignIntensityLevels(days: DayDatum[], metric: MetricMode): void {
  const nonZero = days
    .map((d) => metricValue(d, metric))
    .filter((v) => v > 0)
    .sort((a, b) => a - b);

  if (nonZero.length === 0) {
    for (const d of days) d.level = 0;
    return;
  }

  const max = nonZero[nonZero.length - 1];
  if (nonZero.length < 8) {
    for (const d of days) {
      const v = metricValue(d, metric);
      if (v <= 0) d.level = 0;
      else {
        const r = v / max;
        if (r <= 0.25) d.level = 1;
        else if (r <= 0.55) d.level = 2;
        else if (r <= 0.82) d.level = 3;
        else d.level = 4;
      }
    }
    return;
  }

  const quantile = (q: number) =>
    nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * q))];
  const q1 = quantile(0.25);
  const q2 = quantile(0.55);
  const q3 = quantile(0.82);

  for (const d of days) {
    const v = metricValue(d, metric);
    if (v <= 0) d.level = 0;
    else if (v <= q1) d.level = 1;
    else if (v <= q2) d.level = 2;
    else if (v <= q3) d.level = 3;
    else d.level = 4;
  }
}

interface DayAccumulator {
  date: string;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
  byModel: Map<string, DayModelBreakdown>;
  byDevice: Map<string, DayDeviceBreakdown>;
  bySource: Map<UsageSource, DaySourceBreakdown>;
  hourlyTotal: number[];
  hourlyNonCache: number[];
  hourlyCost: number[];
}

function getOrCreateDayAcc(map: Map<string, DayAccumulator>, date: string): DayAccumulator {
  let acc = map.get(date);
  if (!acc) {
    acc = {
      date,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      nonCacheTokens: 0,
      calls: 0,
      estimatedCostUsd: 0,
      byModel: new Map(),
      byDevice: new Map(),
      bySource: new Map(),
      hourlyTotal: new Array<number>(24).fill(0),
      hourlyNonCache: new Array<number>(24).fill(0),
      hourlyCost: new Array<number>(24).fill(0),
    };
    map.set(date, acc);
  }
  return acc;
}

function materializeDay(date: string, acc: DayAccumulator | undefined, metric: MetricMode): DayDatum {
  if (!acc) {
    return {
      date,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      nonCacheTokens: 0,
      calls: 0,
      estimatedCostUsd: 0,
      topModel: '',
      level: 0,
      byModel: [],
      byDevice: [],
      bySource: [],
      hourlyTotal: new Array<number>(24).fill(0),
      hourlyNonCache: new Array<number>(24).fill(0),
      hourlyCost: new Array<number>(24).fill(0),
    };
  }

  const byModel = Array.from(acc.byModel.values()).sort(
    (a, b) => metricValue(b, metric) - metricValue(a, metric),
  );
  const byDevice = Array.from(acc.byDevice.values()).sort(
    (a, b) => metricValue(b, metric) - metricValue(a, metric),
  );
  const bySource = Array.from(acc.bySource.values()).sort(
    (a, b) => metricValue(b, metric) - metricValue(a, metric),
  );

  return {
    date: acc.date,
    inputTokens: acc.inputTokens,
    cacheReadTokens: acc.cacheReadTokens,
    cacheWriteTokens: acc.cacheWriteTokens,
    outputTokens: acc.outputTokens,
    totalTokens: acc.totalTokens,
    nonCacheTokens: acc.nonCacheTokens,
    calls: acc.calls,
    estimatedCostUsd: acc.estimatedCostUsd,
    topModel: byModel[0]?.displayName ?? '',
    level: 0,
    byModel,
    byDevice,
    bySource,
    hourlyTotal: acc.hourlyTotal,
    hourlyNonCache: acc.hourlyNonCache,
    hourlyCost: acc.hourlyCost,
  };
}

function computeStreaks(activeDatesSet: Set<string>, todayYmd: string): {
  currentStreak: number;
  longestStreak: number;
} {
  if (activeDatesSet.size === 0) return { currentStreak: 0, longestStreak: 0 };

  let currentStreak = 0;
  let cursor = activeDatesSet.has(todayYmd) ? todayYmd : addDaysYmd(todayYmd, -1);
  while (activeDatesSet.has(cursor)) {
    currentStreak++;
    cursor = addDaysYmd(cursor, -1);
  }

  const sorted = Array.from(activeDatesSet).sort();
  let longest = 0;
  let run = 0;
  let prev = '';
  for (const d of sorted) {
    if (prev && addDaysYmd(prev, 1) === d) run++;
    else run = 1;
    if (run > longest) longest = run;
    prev = d;
  }

  return { currentStreak, longestStreak: longest };
}

export function buildDashboardPayload(
  configManager: ConfigManager,
  ledger: UsageLedger,
  options: AggregateOptions = {},
): DashboardPayload {
  const cfg = configManager.get();
  const now = options.now ?? new Date();
  const timeZone = resolveTimeZone(options.timeZone);
  const tz = new TimeZoneConverter(timeZone);
  const todayLocal = tz.fromDate(now).date;
  const yesterdayLocal = addDaysYmd(todayLocal, -1);

  const range: TimeRange = options.range ?? cfg.preferences.defaultRange ?? '30d';
  const metric: MetricMode = options.metric ?? cfg.preferences.defaultMetric ?? 'total';
  const deviceFilter = options.deviceFilter || 'all';
  const sourceFilter: SourceFilter = options.sourceFilter || 'all';
  const heatmapYear = options.heatmapYear || 'rolling';
  const enabledSources = cfg.preferences.sources;

  const { monthlyFiles, deviceMetas } = ledger.getAllDevicesData(cfg);

  let rangeStartYmd: string | null = null;
  if (range === '7d') rangeStartYmd = addDaysYmd(todayLocal, -6);
  else if (range === '30d') rangeStartYmd = addDaysYmd(todayLocal, -29);
  else if (range === '90d') rangeStartYmd = addDaysYmd(todayLocal, -89);
  else if (range === '365d') rangeStartYmd = addDaysYmd(todayLocal, -364);

  const last7StartYmd = addDaysYmd(todayLocal, -6);

  const deviceRangeTotals = new Map<
    string,
    {
      deviceId: string;
      deviceName: string;
      platform: string;
      totalTokens: number;
      nonCacheTokens: number;
      calls: number;
      estimatedCostUsd: number;
    }
  >();

  for (const [devId, meta] of deviceMetas.entries()) {
    deviceRangeTotals.set(devId, {
      deviceId: devId,
      deviceName: meta.deviceName,
      platform: meta.platform,
      totalTokens: 0,
      nonCacheTokens: 0,
      calls: 0,
      estimatedCostUsd: 0,
    });
  }

  const sourceRangeTotals = new Map<
    UsageSource,
    {
      source: UsageSource;
      inputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      outputTokens: number;
      totalTokens: number;
      nonCacheTokens: number;
      calls: number;
      estimatedCostUsd: number;
    }
  >();
  for (const s of ['antigravity', 'codex'] as UsageSource[]) {
    sourceRangeTotals.set(s, {
      source: s,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      nonCacheTokens: 0,
      calls: 0,
      estimatedCostUsd: 0,
    });
  }

  const dayMap = new Map<string, DayAccumulator>();
  const allTimeMetrics = emptyMetrics();
  const rangeMetrics = emptyMetrics();
  const todayMetrics = emptyMetrics();
  const yesterdayMetrics = emptyMetrics();
  const last7Metrics = emptyMetrics();
  let rangeCacheSavingsUsd = 0;

  const modelRangeMap = new Map<
    string,
    {
      modelId: string;
      inputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      outputTokens: number;
      totalTokens: number;
      nonCacheTokens: number;
      calls: number;
      estimatedCostUsd: number;
    }
  >();

  const hourlyRhythm: HourlyRhythmDatum[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    totalTokens: 0,
    nonCacheTokens: 0,
    calls: 0,
    estimatedCostUsd: 0,
  }));

  const weekdayRhythm: WeekdayRhythmDatum[] = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    totalTokens: 0,
    nonCacheTokens: 0,
    calls: 0,
    estimatedCostUsd: 0,
  }));

  const yearsSet = new Set<string>([todayLocal.slice(0, 4)]);
  const activeDatesSet = new Set<string>();
  let earliestDate: string | null = null;

  for (const file of monthlyFiles) {
    const devMeta = deviceMetas.get(file.deviceId);
    const devName = devMeta?.deviceName || file.deviceName || file.deviceId;
    const devPlat = devMeta?.platform || file.platform || 'unknown';

    let devEntry = deviceRangeTotals.get(file.deviceId);
    if (!devEntry) {
      devEntry = {
        deviceId: file.deviceId,
        deviceName: devName,
        platform: devPlat,
        totalTokens: 0,
        nonCacheTokens: 0,
        calls: 0,
        estimatedCostUsd: 0,
      };
      deviceRangeTotals.set(file.deviceId, devEntry);
    }

    const matchesDeviceFilter = deviceFilter === 'all' || deviceFilter === file.deviceId;

    for (const b of file.buckets) {
      const source = bucketSource(b);
      if (!enabledSources[source]) continue;

      const total = b.in + b.cr + b.cw + b.out;
      const nonCache = b.in + b.cw + b.out;
      if (total <= 0) continue;

      const local = tz.fromUtcHourKey(b.h);
      const cost = estimateCostUsd(b.m, b.in, b.cr, b.cw, b.out);
      const inRange = !rangeStartYmd || local.date >= rangeStartYmd;
      const matchesSourceFilter = sourceFilter === 'all' || sourceFilter === source;

      // Devices panel tracks all devices under current sourceFilter & range
      if (inRange && matchesSourceFilter) {
        devEntry.totalTokens += total;
        devEntry.nonCacheTokens += nonCache;
        devEntry.calls += b.n;
        devEntry.estimatedCostUsd += cost;
      }

      // Sources panel tracks all enabled sources under current deviceFilter & range
      if (inRange && matchesDeviceFilter) {
        const sAcc = sourceRangeTotals.get(source)!;
        sAcc.inputTokens += b.in;
        sAcc.cacheReadTokens += b.cr;
        sAcc.cacheWriteTokens += b.cw;
        sAcc.outputTokens += b.out;
        sAcc.totalTokens += total;
        sAcc.nonCacheTokens += nonCache;
        sAcc.calls += b.n;
        sAcc.estimatedCostUsd += cost;
      }

      if (!matchesDeviceFilter || !matchesSourceFilter) continue;

      yearsSet.add(local.date.slice(0, 4));
      activeDatesSet.add(local.date);
      if (!earliestDate || local.date < earliestDate) earliestDate = local.date;

      addMetrics(allTimeMetrics, b.in, b.cr, b.cw, b.out, b.n, cost);
      if (local.date === todayLocal) {
        addMetrics(todayMetrics, b.in, b.cr, b.cw, b.out, b.n, cost);
      } else if (local.date === yesterdayLocal) {
        addMetrics(yesterdayMetrics, b.in, b.cr, b.cw, b.out, b.n, cost);
      }
      if (local.date >= last7StartYmd && local.date <= todayLocal) {
        addMetrics(last7Metrics, b.in, b.cr, b.cw, b.out, b.n, cost);
      }

      const dayAcc = getOrCreateDayAcc(dayMap, local.date);
      dayAcc.inputTokens += b.in;
      dayAcc.cacheReadTokens += b.cr;
      dayAcc.cacheWriteTokens += b.cw;
      dayAcc.outputTokens += b.out;
      dayAcc.totalTokens += total;
      dayAcc.nonCacheTokens += nonCache;
      dayAcc.calls += b.n;
      dayAcc.estimatedCostUsd += cost;
      dayAcc.hourlyTotal[local.hour] += total;
      dayAcc.hourlyNonCache[local.hour] += nonCache;
      dayAcc.hourlyCost[local.hour] += cost;

      const dmKey = `${source}|${b.m}`;
      let dm = dayAcc.byModel.get(dmKey);
      if (!dm) {
        dm = {
          modelId: b.m,
          displayName: getModelPricing(b.m).displayName,
          source,
          totalTokens: 0,
          nonCacheTokens: 0,
          inputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          outputTokens: 0,
          calls: 0,
          estimatedCostUsd: 0,
        };
        dayAcc.byModel.set(dmKey, dm);
      }
      dm.inputTokens += b.in;
      dm.cacheReadTokens += b.cr;
      dm.cacheWriteTokens += b.cw;
      dm.outputTokens += b.out;
      dm.totalTokens += total;
      dm.nonCacheTokens += nonCache;
      dm.calls += b.n;
      dm.estimatedCostUsd += cost;

      let dd = dayAcc.byDevice.get(file.deviceId);
      if (!dd) {
        dd = {
          deviceId: file.deviceId,
          deviceName: devName,
          platform: devPlat,
          totalTokens: 0,
          nonCacheTokens: 0,
          calls: 0,
          estimatedCostUsd: 0,
        };
        dayAcc.byDevice.set(file.deviceId, dd);
      }
      dd.totalTokens += total;
      dd.nonCacheTokens += nonCache;
      dd.calls += b.n;
      dd.estimatedCostUsd += cost;

      let ds = dayAcc.bySource.get(source);
      if (!ds) {
        ds = {
          source,
          label: SOURCE_META[source].label,
          totalTokens: 0,
          nonCacheTokens: 0,
          calls: 0,
          estimatedCostUsd: 0,
        };
        dayAcc.bySource.set(source, ds);
      }
      ds.totalTokens += total;
      ds.nonCacheTokens += nonCache;
      ds.calls += b.n;
      ds.estimatedCostUsd += cost;

      if (inRange) {
        addMetrics(rangeMetrics, b.in, b.cr, b.cw, b.out, b.n, cost);
        rangeCacheSavingsUsd += estimateCacheSavingsUsd(b.m, b.cr);

        let mod = modelRangeMap.get(b.m);
        if (!mod) {
          mod = {
            modelId: b.m,
            inputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            nonCacheTokens: 0,
            calls: 0,
            estimatedCostUsd: 0,
          };
          modelRangeMap.set(b.m, mod);
        }
        mod.inputTokens += b.in;
        mod.cacheReadTokens += b.cr;
        mod.cacheWriteTokens += b.cw;
        mod.outputTokens += b.out;
        mod.totalTokens += total;
        mod.nonCacheTokens += nonCache;
        mod.calls += b.n;
        mod.estimatedCostUsd += cost;

        hourlyRhythm[local.hour].totalTokens += total;
        hourlyRhythm[local.hour].nonCacheTokens += nonCache;
        hourlyRhythm[local.hour].calls += b.n;
        hourlyRhythm[local.hour].estimatedCostUsd += cost;

        weekdayRhythm[local.weekday].totalTokens += total;
        weekdayRhythm[local.weekday].nonCacheTokens += nonCache;
        weekdayRhythm[local.weekday].calls += b.n;
        weekdayRhythm[local.weekday].estimatedCostUsd += cost;
      }
    }
  }

  let hmStartYmd: string;
  let hmEndYmd: string;
  if (/^\d{4}$/.test(heatmapYear)) {
    hmStartYmd = `${heatmapYear}-01-01`;
    hmEndYmd = `${heatmapYear}-12-31`;
  } else {
    hmEndYmd = todayLocal;
    const rawStart = addDaysYmd(todayLocal, -364);
    const startDow = parseYmdUtc(rawStart).getUTCDay();
    hmStartYmd = addDaysYmd(rawStart, -startDow);
  }

  const heatmapDays: DayDatum[] = [];
  for (let cur = hmStartYmd; cur <= hmEndYmd; cur = addDaysYmd(cur, 1)) {
    heatmapDays.push(materializeDay(cur, dayMap.get(cur), metric));
  }
  assignIntensityLevels(heatmapDays, metric);

  const trendStartYmd =
    rangeStartYmd ??
    (earliestDate && earliestDate < addDaysYmd(todayLocal, -29)
      ? earliestDate
      : addDaysYmd(todayLocal, -29));
  const trendDays: DayDatum[] = [];
  for (let cur = trendStartYmd; cur <= todayLocal; cur = addDaysYmd(cur, 1)) {
    trendDays.push(materializeDay(cur, dayMap.get(cur), metric));
  }

  let peakDay: DashboardPayload['kpis']['peakDay'] = null;
  let activeDaysInRange = 0;
  for (const d of trendDays) {
    const val = metricValue(d, metric);
    if (d.totalTokens > 0) activeDaysInRange++;
    if (val > 0 && (!peakDay || val > metricValue(peakDay, metric))) {
      peakDay = {
        date: d.date,
        totalTokens: d.totalTokens,
        nonCacheTokens: d.nonCacheTokens,
        estimatedCostUsd: d.estimatedCostUsd,
        calls: d.calls,
      };
    }
  }

  const rangeMetricTotal = metricValue(rangeMetrics, metric);
  const models: ModelSummary[] = Array.from(modelRangeMap.values())
    .map((m) => {
      const info = getModelPricing(m.modelId);
      const promptTotal = m.inputTokens + m.cacheReadTokens + m.cacheWriteTokens;
      return {
        modelId: m.modelId,
        displayName: info.displayName,
        seriesName: info.seriesName,
        family: info.family,
        accentColor: info.accentColor,
        inputTokens: m.inputTokens,
        cacheReadTokens: m.cacheReadTokens,
        cacheWriteTokens: m.cacheWriteTokens,
        outputTokens: m.outputTokens,
        totalTokens: m.totalTokens,
        nonCacheTokens: m.nonCacheTokens,
        calls: m.calls,
        cacheHitRate: promptTotal > 0 ? m.cacheReadTokens / promptTotal : 0,
        share: rangeMetricTotal > 0 ? metricValue(m, metric) / rangeMetricTotal : 0,
        estimatedCostUsd: m.estimatedCostUsd,
      };
    })
    .sort((a, b) => metricValue(b, metric) - metricValue(a, metric));

  const allDevMetricTotal = Array.from(deviceRangeTotals.values()).reduce(
    (sum, d) => sum + metricValue(d, metric),
    0,
  );
  const devices: DeviceSummary[] = Array.from(deviceRangeTotals.values())
    .map((d) => {
      const meta: DeviceMeta | undefined = deviceMetas.get(d.deviceId);
      return {
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        platform: d.platform,
        isCurrent: d.deviceId === cfg.deviceId,
        totalTokens: d.totalTokens,
        nonCacheTokens: d.nonCacheTokens,
        calls: d.calls,
        estimatedCostUsd: d.estimatedCostUsd,
        share: allDevMetricTotal > 0 ? metricValue(d, metric) / allDevMetricTotal : 0,
        lastSyncAt: meta?.lastSyncAt || null,
      };
    })
    .sort((a, b) => {
      const diff = metricValue(b, metric) - metricValue(a, metric);
      if (diff !== 0) return diff;
      return a.isCurrent ? -1 : b.isCurrent ? 1 : a.deviceName.localeCompare(b.deviceName);
    });

  const allSourceMetricTotal = Array.from(sourceRangeTotals.values()).reduce(
    (sum, s) => sum + metricValue(s, metric),
    0,
  );
  const sources: SourceSummary[] = Array.from(sourceRangeTotals.values())
    .filter((s) => enabledSources[s.source] && (s.totalTokens > 0 || s.source === 'antigravity'))
    .map((s) => {
      const promptTotal = s.inputTokens + s.cacheReadTokens + s.cacheWriteTokens;
      return {
        source: s.source,
        label: SOURCE_META[s.source].label,
        accentColor: SOURCE_META[s.source].accentColor,
        inputTokens: s.inputTokens,
        cacheReadTokens: s.cacheReadTokens,
        outputTokens: s.outputTokens,
        totalTokens: s.totalTokens,
        nonCacheTokens: s.nonCacheTokens,
        calls: s.calls,
        cacheHitRate: promptTotal > 0 ? s.cacheReadTokens / promptTotal : 0,
        estimatedCostUsd: s.estimatedCostUsd,
        share: allSourceMetricTotal > 0 ? metricValue(s, metric) / allSourceMetricTotal : 0,
      };
    })
    .sort((a, b) => metricValue(b, metric) - metricValue(a, metric));

  const { currentStreak, longestStreak } = computeStreaks(activeDatesSet, todayLocal);
  const promptTokensInRange =
    rangeMetrics.inputTokens + rangeMetrics.cacheReadTokens + rangeMetrics.cacheWriteTokens;
  const localDiag = ledger.getLocalDiagnostics();

  return {
    generatedAt: now.toISOString(),
    timeZone,
    range,
    metric,
    deviceFilter,
    sourceFilter,
    heatmapYear,
    availableYears: Array.from(yearsSet).sort((a, b) => b.localeCompare(a)),
    kpis: {
      range: rangeMetrics,
      allTime: allTimeMetrics,
      today: todayMetrics,
      yesterday: yesterdayMetrics,
      dailyAvg7dTotal: last7Metrics.totalTokens / 7,
      dailyAvg7dNonCache: last7Metrics.nonCacheTokens / 7,
      dailyAvg7dCost: last7Metrics.estimatedCostUsd / 7,
      cacheHitRate: promptTokensInRange > 0 ? rangeMetrics.cacheReadTokens / promptTokensInRange : 0,
      estimatedCacheSavingsUsd: rangeCacheSavingsUsd,
      currentStreakDays: currentStreak,
      longestStreakDays: longestStreak,
      activeDays: activeDaysInRange,
      peakDay,
    },
    heatmapDays,
    trendDays,
    models,
    devices,
    sources,
    hourlyRhythm,
    weekdayRhythm,
    sync: configManager.toSyncSettingsView(),
    preferences: cfg.preferences,
    diagnostics: {
      deviceId: cfg.deviceId,
      deviceName: cfg.deviceName,
      platform: process.platform,
      dataDir: configManager.getDataDir(),
      scanDirs: localDiag.scanDirs,
      extraScanDirs: cfg.extraScanDirs,
      totalLocalConversations: localDiag.totalLocalConversations,
      totalLocalSteps: localDiag.totalLocalSteps,
      lastScanDurationMs: localDiag.lastScanDurationMs,
    },
    scanStatus: ledger.getScanStatus(),
  };
}
