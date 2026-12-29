export type TimeRange = '7d' | '30d' | '90d' | '365d' | 'all';
export type MetricMode = 'total' | 'nonCache' | 'cost';
export type HeatmapPalette = 'claude' | 'emerald' | 'indigo';
export type UiLocale = 'zh' | 'zh-TW' | 'en' | 'ja' | 'ko';
export type GithubAuthMode = 'pat' | 'gh-cli';
export type UsageSource = 'antigravity' | 'codex';
export type SourceFilter = 'all' | UsageSource;

export interface TokenMetrics {
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface HourlyBucket {
  /** UTC hour key: YYYY-MM-DDTHH */
  h: string;
  /** Source provider (omitted in v1 files -> defaults to 'antigravity') */
  s?: UsageSource;
  /** Normalized model identifier */
  m: string;
  /** Fresh (non-cached) input tokens */
  in: number;
  /** Cache read tokens */
  cr: number;
  /** Cache creation/write tokens */
  cw: number;
  /** Output tokens (includes reasoning/thinking tokens) */
  out: number;
  /** Model invocation step count */
  n: number;
  /** Distinct conversations active in this hour & model */
  c: number;
}

export interface MonthlyDeviceFile {
  schemaVersion: 1 | 2;
  deviceId: string;
  deviceName: string;
  platform: string;
  month: string; // YYYY-MM
  updatedAt: string;
  buckets: HourlyBucket[];
}

export interface DeviceMeta {
  deviceId: string;
  deviceName: string;
  platform: string;
  lastSyncAt: string;
  pluginVersion: string;
}

export interface SyncSettingsView {
  enabled: boolean;
  repo: string;
  branch: string;
  authMode: GithubAuthMode;
  hasToken: boolean;
  tokenHint: string;
  autoSyncMinutes: number;
  lastSyncAt: string | null;
  lastSyncStatus: 'idle' | 'ok' | 'error';
  lastSyncMessage: string;
}

export interface SourceToggles {
  antigravity: boolean;
  codex: boolean;
}

export interface AppPreferences {
  palette: HeatmapPalette;
  locale: UiLocale | 'auto';
  showCost: boolean;
  defaultMetric: MetricMode;
  defaultRange: TimeRange;
  sources: SourceToggles;
}

export interface DayModelBreakdown {
  modelId: string;
  displayName: string;
  source: UsageSource;
  totalTokens: number;
  nonCacheTokens: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface DayDeviceBreakdown {
  deviceId: string;
  deviceName: string;
  platform: string;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface DaySourceBreakdown {
  source: UsageSource;
  label: string;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface DayDatum {
  date: string; // YYYY-MM-DD in target timezone
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
  topModel: string;
  level: 0 | 1 | 2 | 3 | 4;
  byModel: DayModelBreakdown[];
  byDevice: DayDeviceBreakdown[];
  bySource: DaySourceBreakdown[];
  hourlyTotal: number[];
  hourlyNonCache: number[];
  hourlyCost: number[];
}

export interface ModelSummary {
  modelId: string;
  displayName: string;
  seriesName: string;
  family: 'Gemini' | 'Claude' | 'OpenAI' | 'Other';
  accentColor: string;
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

export interface DeviceSummary {
  deviceId: string;
  deviceName: string;
  platform: string;
  isCurrent: boolean;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
  share: number;
  lastSyncAt: string | null;
}

export interface SourceSummary {
  source: UsageSource;
  label: string;
  accentColor: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  cacheHitRate: number;
  estimatedCostUsd: number;
  share: number;
}

export interface HourlyRhythmDatum {
  hour: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface WeekdayRhythmDatum {
  /** 0 = Mon ... 6 = Sun */
  weekday: number;
  totalTokens: number;
  nonCacheTokens: number;
  calls: number;
  estimatedCostUsd: number;
}

export interface ScanDirDiagnostic {
  source: UsageSource;
  path: string;
  exists: boolean;
  conversationCount: number;
}

export interface ScanStatus {
  scanning: boolean;
  scannedFiles: number;
  totalFiles: number;
}

export interface DashboardDiagnostics {
  deviceId: string;
  deviceName: string;
  platform: string;
  dataDir: string;
  scanDirs: ScanDirDiagnostic[];
  extraScanDirs: string[];
  totalLocalConversations: number;
  totalLocalSteps: number;
  lastScanDurationMs: number;
}

export interface DashboardKpis {
  range: TokenMetrics;
  allTime: TokenMetrics;
  today: TokenMetrics;
  yesterday: TokenMetrics;
  dailyAvg7dTotal: number;
  dailyAvg7dNonCache: number;
  dailyAvg7dCost: number;
  cacheHitRate: number;
  estimatedCacheSavingsUsd: number;
  currentStreakDays: number;
  longestStreakDays: number;
  activeDays: number;
  peakDay: {
    date: string;
    totalTokens: number;
    nonCacheTokens: number;
    estimatedCostUsd: number;
    calls: number;
  } | null;
}

export interface DashboardPayload {
  generatedAt: string;
  timeZone: string;
  range: TimeRange;
  metric: MetricMode;
  deviceFilter: string;
  sourceFilter: SourceFilter;
  heatmapYear: string; // 'rolling' | '2026' | ...
  availableYears: string[];
  kpis: DashboardKpis;
  heatmapDays: DayDatum[];
  trendDays: DayDatum[];
  models: ModelSummary[];
  devices: DeviceSummary[];
  sources: SourceSummary[];
  hourlyRhythm: HourlyRhythmDatum[];
  weekdayRhythm: WeekdayRhythmDatum[];
  sync: SyncSettingsView;
  preferences: AppPreferences;
  diagnostics: DashboardDiagnostics;
  scanStatus: ScanStatus;
}

export interface SyncActionResult {
  ok: boolean;
  message: string;
  pulledFiles: number;
  pushedFiles: number;
  remoteDevices: number;
  syncedAt: string;
}

export interface SaveShareCardResult {
  ok: boolean;
  filePath?: string;
  message: string;
}

export interface TestGithubResult {
  ok: boolean;
  message: string;
  repoFullName?: string;
  isPrivate?: boolean;
  defaultBranch?: string;
  remoteDeviceCount?: number;
}
