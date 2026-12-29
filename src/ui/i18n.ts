import type { UiLocale } from '../shared/types.js';

export interface Translations {
  appTitle: string;
  subtitleAllAccounts: string;
  devicesCount: (n: number) => string;
  syncNow: string;
  syncing: string;
  settings: string;
  refresh: string;
  range7d: string;
  range30d: string;
  range90d: string;
  range365d: string;
  rangeAll: string;
  metricTotal: string;
  metricNonCache: string;
  metricCost: string;
  kpiTotalTokens: string;
  kpiNonCacheTokens: string;
  kpiEstValue: string;
  kpiToday: string;
  kpiCacheEfficiency: string;
  kpiStreak: string;
  kpiAllTime: string;
  kpiInput: string;
  kpiCache: string;
  kpiOutput: string;
  kpiCalls: (n: number) => string;
  kpiVs7dAvg: (pct: string) => string;
  kpiCacheSaved: (usd: string) => string;
  kpiCacheHint: string;
  kpiDaysUnit: string;
  kpiLongestStreak: (n: number) => string;
  kpiActiveDays: (n: number) => string;
  kpiPeakDay: string;
  heatmapTitle: string;
  heatmapSubtitle: (days: number, calls: number) => string;
  heatmapRolling: string;
  allDevices: string;
  allSources: string;
  sourcesTitle: string;
  scanningCodex: (done: number, total: number) => string;
  sourceTogglesLabel: string;
  less: string;
  more: string;
  clickDayHint: string;
  selectedDayTitle: string;
  close: string;
  noActivityDay: string;
  topModel: string;
  trendTitle: string;
  trendSubtitleTotal: string;
  trendSubtitleNonCache: string;
  trendSubtitleCost: string;
  modelsTitle: string;
  modelsEmpty: string;
  modelsBySeries: string;
  modelsByVariant: string;
  modelsShowAll: (remaining: number) => string;
  modelsCollapse: string;
  modelsVariantCount: (n: number) => string;
  tokenAnatomyTitle: string;
  freshInput: string;
  cacheRead: string;
  outputGen: string;
  cacheHitBadge: (pct: string) => string;
  rhythmTitle: string;
  rhythmPeak: (hour: string) => string;
  devicesTitle: string;
  currentDevice: string;
  syncedAgo: (rel: string) => string;
  localOnly: string;
  connectGithubBannerTitle: string;
  connectGithubBannerDesc: string;
  configureSyncBtn: string;
  settingsTitle: string;
  settingsSubtitle: string;
  sectionGithubSync: string;
  enableSync: string;
  githubRepoLabel: string;
  githubRepoPlaceholder: string;
  githubBranchLabel: string;
  githubAuthModeLabel: string;
  githubAuthPat: string;
  githubAuthGhCli: string;
  githubAuthGhHint: string;
  githubTokenLabel: string;
  githubTokenPlaceholder: string;
  githubTokenSavedPlaceholder: (hint: string) => string;
  patHelpSummary: string;
  patHelpSteps: string[];
  deviceNameLabel: string;
  autoSyncLabel: string;
  autoSyncOff: string;
  autoSyncEvery: (min: number) => string;
  testConnection: string;
  testing: string;
  saveAndSync: string;
  saveSettings: string;
  saving: string;
  sectionAppearance: string;
  paletteLabel: string;
  paletteClaude: string;
  paletteEmerald: string;
  paletteIndigo: string;
  languageLabel: string;
  langAuto: string;
  showCostLabel: string;
  sectionDataSources: string;
  detectedDirs: string;
  extraDirsLabel: string;
  extraDirsHint: string;
  scanStats: (convs: number, steps: number, ms: number) => string;
  exportJson: string;
  shareCardBtn: string;
  shareCardTitle: string;
  shareCardSubtitle: string;
  shareCardThemeLight: string;
  shareCardThemeDark: string;
  shareCardSaveDesktop: string;
  shareCardSaving: string;
  shareCardCopyImg: string;
  shareCardDownloadBrowser: string;
  shareCardCopied: string;
  shareCardCopyUnsupported: string;
  shareCardSavedToast: (path: string) => string;
  shareCardFooterBrand: string;
  shareCardHideCost: string;
  shareCardShowCost: string;
  emptyStateTitle: string;
  emptyStateDesc: string;
  weekdaysShort: string[];
  monthsShort: string[];
  weekdaysFull: string[];
  justNow: string;
  minutesAgo: (n: number) => string;
  hoursAgo: (n: number) => string;
  daysAgo: (n: number) => string;
  estApiNote: string;
}

const ZH: Translations = {
  appTitle: 'Token Pulse',
  subtitleAllAccounts: '个人总账',
  devicesCount: (n) => `${n} 台设备`,
  syncNow: '同步',
  syncing: '同步中…',
  settings: '设置',
  refresh: '刷新',
  range7d: '7天',
  range30d: '30天',
  range90d: '90天',
  range365d: '1年',
  rangeAll: '全部',
  metricTotal: '总 Token',
  metricNonCache: '不含缓存',
  metricCost: '等效费用',
  kpiTotalTokens: '累计 Token 消耗',
  kpiNonCacheTokens: '有效非缓存 Token',
  kpiEstValue: '等效 API 价值',
  kpiToday: '今日消耗',
  kpiCacheEfficiency: '缓存命中率',
  kpiStreak: '连续活跃',
  kpiAllTime: '历史总计',
  kpiInput: '输入',
  kpiCache: '缓存读取',
  kpiOutput: '输出',
  kpiCalls: (n) => `${n.toLocaleString()} 次调用`,
  kpiVs7dAvg: (pct) => `较7日均值 ${pct}`,
  kpiCacheSaved: (usd) => `缓存节省约 ${usd}`,
  kpiCacheHint: '提示词前缀缓存复用占比',
  kpiDaysUnit: '天',
  kpiLongestStreak: (n) => `最长连续 ${n} 天`,
  kpiActiveDays: (n) => `活跃 ${n} 天`,
  kpiPeakDay: '单日峰值',
  heatmapTitle: 'Token 使用热力图',
  heatmapSubtitle: (days, calls) => `活跃 ${days} 天 · 共 ${calls.toLocaleString()} 次模型调用`,
  heatmapRolling: '近 12 个月',
  allDevices: '全部设备',
  allSources: '全部工具',
  sourcesTitle: '工具来源占比',
  scanningCodex: (done, total) => (total > 0 ? `正在扫描 Codex (${done}/${total})…` : '正在扫描 Codex…'),
  sourceTogglesLabel: '启用的统计数据源',
  less: '少',
  more: '多',
  clickDayHint: '悬停查看详情 · 点击固定某天拆解',
  selectedDayTitle: '单日明细',
  close: '关闭',
  noActivityDay: '当日无 Token 消耗记录',
  topModel: '主力模型',
  trendTitle: '每日消耗趋势',
  trendSubtitleTotal: '堆叠构成：输出 · 新鲜输入 · 缓存读取',
  trendSubtitleNonCache: '堆叠构成：输出 · 新鲜输入（排除缓存读取）',
  trendSubtitleCost: '按各模型公开 API 单价估算的等效价值',
  modelsTitle: '模型消耗分布',
  modelsEmpty: '当前时间范围内暂无模型记录',
  modelsBySeries: '按系列合并',
  modelsByVariant: '细分档位',
  modelsShowAll: (remaining) => `展开其余 ${remaining} 个模型`,
  modelsCollapse: '收起',
  modelsVariantCount: (n) => `${n} 档位`,
  tokenAnatomyTitle: 'Token 构成剖析',
  freshInput: '新鲜输入',
  cacheRead: '缓存读取',
  outputGen: '模型输出',
  cacheHitBadge: (pct) => `${pct} 缓存`,
  rhythmTitle: '24 小时使用节律',
  rhythmPeak: (hour) => `高峰时段 ${hour}`,
  devicesTitle: '跨设备汇总 (Mac + Win)',
  currentDevice: '本机',
  syncedAgo: (rel) => `同步于 ${rel}`,
  localOnly: '仅本地统计',
  connectGithubBannerTitle: '接入 GitHub 私有仓库，自动合并 Mac + Windows 用量',
  connectGithubBannerDesc:
    '仅同步脱敏后的按小时 Token 聚合数字，不上传聊天正文，按设备分片 0 冲突。',
  configureSyncBtn: '配置同步',
  settingsTitle: '设置与同步',
  settingsSubtitle: '所有设置保存在本机插件私有目录，不会暴露给模型对话。',
  sectionGithubSync: 'GitHub 私有仓库同步',
  enableSync: '启用跨设备同步',
  githubRepoLabel: '私有仓库 (owner/repo)',
  githubRepoPlaceholder: '例如：yourname/token-pulse-sync',
  githubBranchLabel: '分支',
  githubAuthModeLabel: '认证方式',
  githubAuthPat: 'Personal Access Token (PAT)',
  githubAuthGhCli: 'GitHub CLI (gh 免填 Token)',
  githubAuthGhHint: '复用本机已登录的 gh CLI 凭据（系统钥匙串/凭据管理器），无需把 Token 写入磁盘。',
  githubTokenLabel: 'Fine-grained Personal Access Token',
  githubTokenPlaceholder: '粘贴 github_pat_... 或 ghp_...',
  githubTokenSavedPlaceholder: (hint) => `已保存 (${hint})，留空则保持不变`,
  patHelpSummary: '如何创建最小权限 Token？',
  patHelpSteps: [
    '1. 在 GitHub 新建一个 Private（私有）仓库，例如 token-pulse-sync（勾选 Add a README）。',
    '2. 打开 GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token。',
    '3. Repository access 选择「Only select repositories」并仅勾选该私有仓库；Contents 设为 Read and write。',
    '4. 生成后粘贴到 Mac 和 Windows 两台电脑的此处，即刻自动合并所有设备用量。',
  ],
  deviceNameLabel: '本机显示名称',
  autoSyncLabel: '后台自动同步间隔',
  autoSyncOff: '仅手动同步',
  autoSyncEvery: (min) => `每 ${min} 分钟`,
  testConnection: '测试连接',
  testing: '测试中…',
  saveAndSync: '保存并立即同步',
  saveSettings: '保存设置',
  saving: '保存中…',
  sectionAppearance: '外观与偏好',
  paletteLabel: '热力图配色主题',
  paletteClaude: '陶土暖橙 (Claude)',
  paletteEmerald: '森系翡翠',
  paletteIndigo: '深空靛蓝',
  languageLabel: '界面语言',
  langAuto: '跟随系统',
  showCostLabel: '显示等效 API 价值估算 (USD)',
  sectionDataSources: '本地扫描源与诊断',
  detectedDirs: '自动探测的日志目录',
  extraDirsLabel: '附加扫描目录（每行一个，可选）',
  extraDirsHint: '可选：追加自定义 Antigravity brain 或 Codex sessions（如 WSL2）目录。',
  scanStats: (convs, steps, ms) => `已收录 ${convs} 个会话 · ${steps.toLocaleString()} 条模型步数 · 扫描耗时 ${ms}ms`,
  exportJson: '导出 JSON 备份',
  shareCardBtn: '战绩卡',
  shareCardTitle: '生成 Token 战绩分享卡',
  shareCardSubtitle: '2× Retina 高清 PNG · 仅展示汇总指标，不含任何聊天隐私',
  shareCardThemeLight: '暖纸浅色',
  shareCardThemeDark: '暖炭深色',
  shareCardSaveDesktop: '保存到桌面',
  shareCardSaving: '保存中…',
  shareCardCopyImg: '复制图片',
  shareCardDownloadBrowser: '下载 PNG',
  shareCardCopied: '图片已复制到剪贴板',
  shareCardCopyUnsupported: '当前沙箱环境不支持直接复制图片，请点击「保存到桌面」',
  shareCardSavedToast: (p) => `已保存图片：${p}`,
  shareCardFooterBrand: 'Antigravity · Token Pulse',
  shareCardHideCost: '隐藏费用',
  shareCardShowCost: '显示等效费用',
  emptyStateTitle: '尚未扫描到 Token 记录',
  emptyStateDesc: '在 Antigravity 或 Codex 完成任意对话后，系统会自动汇总本地消耗并生成热力图。',
  weekdaysShort: ['一', '二', '三', '四', '五', '六', '日'],
  monthsShort: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  weekdaysFull: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  justNow: '刚刚',
  minutesAgo: (n) => `${n} 分钟前`,
  hoursAgo: (n) => `${n} 小时前`,
  daysAgo: (n) => `${n} 天前`,
  estApiNote: '参考公开 API 单价折算',
};

const ZH_TW: Translations = {
  ...ZH,
  subtitleAllAccounts: '個人總帳',
  devicesCount: (n) => `${n} 台裝置`,
  syncNow: '同步',
  syncing: '同步中…',
  settings: '設定',
  refresh: '重新整理',
  range7d: '7天',
  range30d: '30天',
  range90d: '90天',
  range365d: '1年',
  rangeAll: '全部',
  metricTotal: '總 Token',
  metricNonCache: '不含快取',
  metricCost: '等效費用',
  kpiTotalTokens: '累計 Token 消耗',
  kpiNonCacheTokens: '有效非快取 Token',
  kpiEstValue: '等效 API 價值',
  kpiToday: '今日消耗',
  kpiCacheEfficiency: '快取命中率',
  kpiStreak: '連續活躍',
  kpiAllTime: '歷史總計',
  kpiInput: '輸入',
  kpiCache: '快取讀取',
  kpiOutput: '輸出',
  kpiCalls: (n) => `${n.toLocaleString()} 次呼叫`,
  kpiVs7dAvg: (pct) => `較7日均值 ${pct}`,
  kpiCacheSaved: (usd) => `快取節省約 ${usd}`,
  kpiCacheHint: '提示詞前綴快取複用佔比',
  kpiLongestStreak: (n) => `最長連續 ${n} 天`,
  kpiActiveDays: (n) => `活躍 ${n} 天`,
  kpiPeakDay: '單日峰值',
  heatmapTitle: 'Token 使用熱力圖',
  heatmapSubtitle: (days, calls) => `活躍 ${days} 天 · 共 ${calls.toLocaleString()} 次模型呼叫`,
  heatmapRolling: '近 12 個月',
  allDevices: '全部裝置',
  allSources: '全部工具',
  sourcesTitle: '工具來源佔比',
  scanningCodex: (done, total) => (total > 0 ? `正在掃描 Codex (${done}/${total})…` : '正在掃描 Codex…'),
  sourceTogglesLabel: '啟用的統計資料來源',
  clickDayHint: '懸停檢視詳情 · 點擊固定單日拆解',
  selectedDayTitle: '單日明細',
  close: '關閉',
  noActivityDay: '當日無 Token 消耗紀錄',
  trendTitle: '每日消耗趨勢',
  trendSubtitleTotal: '堆疊構成：輸出 · 新鮮輸入 · 快取讀取',
  trendSubtitleNonCache: '堆疊構成：輸出 · 新鮮輸入（排除快取讀取）',
  trendSubtitleCost: '依各模型公開 API 單價估算的等效價值',
  modelsTitle: '模型消耗分佈',
  modelsEmpty: '目前時間範圍內尚無模型紀錄',
  modelsBySeries: '依系列合併',
  modelsByVariant: '細分檔位',
  modelsShowAll: (remaining) => `展開其餘 ${remaining} 個模型`,
  modelsCollapse: '收起',
  tokenAnatomyTitle: 'Token 構成剖析',
  freshInput: '新鮮輸入',
  cacheRead: '快取讀取',
  outputGen: '模型輸出',
  cacheHitBadge: (pct) => `${pct} 快取`,
  rhythmTitle: '24 小時使用節律',
  rhythmPeak: (hour) => `高峰時段 ${hour}`,
  devicesTitle: '跨裝置彙總 (Mac + Win)',
  currentDevice: '本機',
  syncedAgo: (rel) => `同步於 ${rel}`,
  localOnly: '僅本機統計',
  connectGithubBannerTitle: '連結 GitHub 私有儲存庫，自動合併 Mac + Windows 用量',
  connectGithubBannerDesc: '僅同步去識別化的小時 Token 彙總數字，不上傳對話內容，依裝置分片零衝突。',
  configureSyncBtn: '設定同步',
  settingsTitle: '設定與同步',
  settingsSubtitle: '所有設定保存在本機外掛私有目錄，不會暴露給模型對話。',
  sectionGithubSync: 'GitHub 私有儲存庫同步',
  enableSync: '啟用跨裝置同步',
  githubRepoLabel: '私有儲存庫 (owner/repo)',
  githubRepoPlaceholder: '例如：yourname/token-pulse-sync',
  githubAuthModeLabel: '認證方式',
  githubAuthGhCli: 'GitHub CLI (gh 免填 Token)',
  githubAuthGhHint: '直接複用本機已登入的 gh CLI 憑證（系統鑰匙圈/認證管理員），無須將 Token 寫入磁碟。',
  githubTokenPlaceholder: '貼上 github_pat_... 或 ghp_...',
  githubTokenSavedPlaceholder: (hint) => `已儲存 (${hint})，留空則保持不變`,
  patHelpSummary: '如何建立最小權限 Token？',
  patHelpSteps: [
    '1. 在 GitHub 建立一個 Private（私有）儲存庫，例如 token-pulse-sync（勾選 Add a README）。',
    '2. 開啟 GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token。',
    '3. Repository access 選擇「Only select repositories」並僅勾選該私有儲存庫；Contents 設為 Read and write。',
    '4. 產生後貼到 Mac 與 Windows 兩台電腦，即可自動合併所有裝置用量。',
  ],
  deviceNameLabel: '本機顯示名稱',
  autoSyncLabel: '背景自動同步間隔',
  autoSyncOff: '僅手動同步',
  autoSyncEvery: (min) => `每 ${min} 分鐘`,
  testConnection: '測試連線',
  testing: '測試中…',
  saveAndSync: '儲存並立即同步',
  saveSettings: '儲存設定',
  saving: '儲存中…',
  sectionAppearance: '外觀與偏好',
  paletteLabel: '熱力圖配色主題',
  paletteClaude: '陶土暖橘 (Claude)',
  paletteEmerald: '森系翡翠',
  paletteIndigo: '深空靛藍',
  languageLabel: '介面語言',
  langAuto: '跟隨系統',
  showCostLabel: '顯示等效 API 價值估算 (USD)',
  sectionDataSources: '本機掃描來源與診斷',
  detectedDirs: '自動偵測的紀錄目錄',
  extraDirsLabel: '附加掃描目錄（每行一個，選填）',
  extraDirsHint: '選填：追加自訂 Antigravity brain 或 Codex sessions（如 WSL2）目錄。',
  scanStats: (convs, steps, ms) => `已收錄 ${convs} 個工作階段 · ${steps.toLocaleString()} 筆模型步數 · 掃描耗時 ${ms}ms`,
  exportJson: '匯出 JSON 備份',
  shareCardBtn: '戰績卡',
  shareCardTitle: '產生 Token 戰績分享卡',
  shareCardSubtitle: '2× Retina 高清 PNG · 僅顯示彙總指標，不含任何對話隱私',
  shareCardThemeLight: '暖紙淺色',
  shareCardThemeDark: '暖炭深色',
  shareCardSaveDesktop: '儲存至桌面',
  shareCardSaving: '儲存中…',
  shareCardCopyImg: '複製圖片',
  shareCardDownloadBrowser: '下載 PNG',
  shareCardCopied: '圖片已複製到剪貼簿',
  shareCardCopyUnsupported: '目前沙盒環境不支援直接複製圖片，請點擊「儲存至桌面」',
  shareCardSavedToast: (p) => `已儲存圖片：${p}`,
  shareCardHideCost: '隱藏費用',
  shareCardShowCost: '顯示等效費用',
  emptyStateTitle: '尚未掃描到 Token 紀錄',
  emptyStateDesc: '在 Antigravity 或 Codex 完成任意對話後，系統會自動彙總本機消耗並產生熱力圖。',
  weekdaysFull: ['週日', '週一', '週二', '週三', '週四', '週五', '週六'],
  justNow: '剛剛',
  minutesAgo: (n) => `${n} 分鐘前`,
  hoursAgo: (n) => `${n} 小時前`,
  daysAgo: (n) => `${n} 天前`,
  estApiNote: '參考公開 API 單價折算',
};

const EN: Translations = {
  appTitle: 'Token Pulse',
  subtitleAllAccounts: 'Personal Total',
  devicesCount: (n) => `${n} device${n === 1 ? '' : 's'}`,
  syncNow: 'Sync',
  syncing: 'Syncing…',
  settings: 'Settings',
  refresh: 'Refresh',
  range7d: '7D',
  range30d: '30D',
  range90d: '90D',
  range365d: '1Y',
  rangeAll: 'All',
  metricTotal: 'Total',
  metricNonCache: 'Non-Cache',
  metricCost: 'Est. Value',
  kpiTotalTokens: 'Total Tokens',
  kpiNonCacheTokens: 'Non-Cache Tokens',
  kpiEstValue: 'Est. API Value',
  kpiToday: 'Today',
  kpiCacheEfficiency: 'Cache Hit Rate',
  kpiStreak: 'Active Streak',
  kpiAllTime: 'All-time',
  kpiInput: 'Input',
  kpiCache: 'Cache',
  kpiOutput: 'Output',
  kpiCalls: (n) => `${n.toLocaleString()} calls`,
  kpiVs7dAvg: (pct) => `${pct} vs 7d avg`,
  kpiCacheSaved: (usd) => `~${usd} cache savings`,
  kpiCacheHint: 'Prompt prefix cache reuse',
  kpiDaysUnit: 'd',
  kpiLongestStreak: (n) => `Best ${n}d`,
  kpiActiveDays: (n) => `${n} active days`,
  kpiPeakDay: 'Peak day',
  heatmapTitle: 'Token Activity Heatmap',
  heatmapSubtitle: (days, calls) => `${days} active days · ${calls.toLocaleString()} model calls`,
  heatmapRolling: 'Last 12 Months',
  allDevices: 'All Devices',
  allSources: 'All Tools',
  sourcesTitle: 'Tool Sources',
  scanningCodex: (done, total) => (total > 0 ? `Scanning Codex (${done}/${total})…` : 'Scanning Codex…'),
  sourceTogglesLabel: 'Enabled Data Sources',
  less: 'Less',
  more: 'More',
  clickDayHint: 'Hover to inspect · Click a day to drill down',
  selectedDayTitle: 'Daily Breakdown',
  close: 'Close',
  noActivityDay: 'No token activity recorded on this day',
  topModel: 'Top model',
  trendTitle: 'Daily Usage Trend',
  trendSubtitleTotal: 'Stacked: Output · Fresh Input · Cache Read',
  trendSubtitleNonCache: 'Stacked: Output · Fresh Input (excludes cache reads)',
  trendSubtitleCost: 'Estimated API-equivalent value by model pricing',
  modelsTitle: 'Model Distribution',
  modelsEmpty: 'No model activity in selected range',
  modelsBySeries: 'By Series',
  modelsByVariant: 'All Variants',
  modelsShowAll: (remaining) => `Show ${remaining} more`,
  modelsCollapse: 'Show less',
  modelsVariantCount: (n) => `${n} tiers`,
  tokenAnatomyTitle: 'Token Composition',
  freshInput: 'Fresh Input',
  cacheRead: 'Cache Read',
  outputGen: 'Output',
  cacheHitBadge: (pct) => `${pct} cache`,
  rhythmTitle: '24-Hour Rhythm',
  rhythmPeak: (hour) => `Peak ${hour}`,
  devicesTitle: 'Devices (Mac + Win)',
  currentDevice: 'This device',
  syncedAgo: (rel) => `Synced ${rel}`,
  localOnly: 'Local only',
  connectGithubBannerTitle: 'Connect a Private GitHub Repo to Unify Mac + Windows',
  connectGithubBannerDesc:
    'Syncs only anonymized hourly token counts per device. Zero chat text, zero merge conflicts.',
  configureSyncBtn: 'Set Up Sync',
  settingsTitle: 'Settings & Sync',
  settingsSubtitle: 'Stored privately in local plugin data — never exposed to chat models.',
  sectionGithubSync: 'GitHub Private Repo Sync',
  enableSync: 'Enable cross-device sync',
  githubRepoLabel: 'Private Repository (owner/repo)',
  githubRepoPlaceholder: 'e.g. yourname/token-pulse-sync',
  githubBranchLabel: 'Branch',
  githubAuthModeLabel: 'Authentication',
  githubAuthPat: 'Personal Access Token (PAT)',
  githubAuthGhCli: 'GitHub CLI (gh · zero-token)',
  githubAuthGhHint: 'Uses your local "gh auth login" session from the OS keychain — no token written to disk.',
  githubTokenLabel: 'Fine-grained Personal Access Token',
  githubTokenPlaceholder: 'Paste github_pat_... or ghp_...',
  githubTokenSavedPlaceholder: (hint) => `Saved securely (${hint}) — leave blank to keep`,
  patHelpSummary: 'How to create a minimal-scope PAT',
  patHelpSteps: [
    '1. Create a new Private repository on GitHub (e.g. token-pulse-sync) initialized with a README.',
    '2. Open GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.',
    '3. Under Repository access choose "Only select repositories" and pick that repo; under Contents select Read and write.',
    '4. Paste the repo and token on both your Mac and Windows machines to merge usage automatically.',
  ],
  deviceNameLabel: 'Device Display Name',
  autoSyncLabel: 'Background Auto-Sync',
  autoSyncOff: 'Manual only',
  autoSyncEvery: (min) => `Every ${min} min`,
  testConnection: 'Test Connection',
  testing: 'Testing…',
  saveAndSync: 'Save & Sync Now',
  saveSettings: 'Save Settings',
  saving: 'Saving…',
  sectionAppearance: 'Appearance',
  paletteLabel: 'Heatmap Palette',
  paletteClaude: 'Claude Clay',
  paletteEmerald: 'Forest Emerald',
  paletteIndigo: 'Slate Indigo',
  languageLabel: 'Language',
  langAuto: 'Auto',
  showCostLabel: 'Show estimated API-equivalent value (USD)',
  sectionDataSources: 'Local Sources & Diagnostics',
  detectedDirs: 'Detected Transcript Paths',
  extraDirsLabel: 'Extra Scan Directories (one per line, optional)',
  extraDirsHint: 'Optional: add extra Antigravity brain or Codex sessions (e.g. WSL2) paths.',
  scanStats: (convs, steps, ms) => `${convs} sessions · ${steps.toLocaleString()} steps · ${ms}ms scan`,
  exportJson: 'Export JSON Backup',
  shareCardBtn: 'Share Card',
  shareCardTitle: 'Share Usage Card',
  shareCardSubtitle: '2× Retina PNG · Aggregated stats only, zero chat text or account info',
  shareCardThemeLight: 'Warm Light',
  shareCardThemeDark: 'Warm Dark',
  shareCardSaveDesktop: 'Save to Desktop',
  shareCardSaving: 'Saving…',
  shareCardCopyImg: 'Copy Image',
  shareCardDownloadBrowser: 'Download PNG',
  shareCardCopied: 'Share card copied to clipboard',
  shareCardCopyUnsupported: 'Clipboard image copy is sandboxed here — use "Save to Desktop"',
  shareCardSavedToast: (p) => `Saved share card to ${p}`,
  shareCardFooterBrand: 'Antigravity · Token Pulse',
  shareCardHideCost: 'Hide Cost',
  shareCardShowCost: 'Show Est. Value',
  emptyStateTitle: 'No token usage recorded yet',
  emptyStateDesc: 'Start any session in Antigravity or Codex and Token Pulse will automatically chart your unified usage.',
  weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  weekdaysFull: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  justNow: 'just now',
  minutesAgo: (n) => `${n}m ago`,
  hoursAgo: (n) => `${n}h ago`,
  daysAgo: (n) => `${n}d ago`,
  estApiNote: 'Est. public API rates',
};

const JA: Translations = {
  appTitle: 'Token Pulse',
  subtitleAllAccounts: '個人合計',
  devicesCount: (n) => `${n} 台のデバイス`,
  syncNow: '同期',
  syncing: '同期中…',
  settings: '設定',
  refresh: '更新',
  range7d: '7日',
  range30d: '30日',
  range90d: '90日',
  range365d: '1年',
  rangeAll: '全期間',
  metricTotal: '総トークン',
  metricNonCache: 'キャッシュ除外',
  metricCost: '換算コスト',
  kpiTotalTokens: '累計トークン消費',
  kpiNonCacheTokens: '非キャッシュトークン',
  kpiEstValue: 'API 換算コスト',
  kpiToday: '本日の消費',
  kpiCacheEfficiency: 'キャッシュヒット率',
  kpiStreak: '連続アクティブ',
  kpiAllTime: '累計',
  kpiInput: '入力',
  kpiCache: 'キャッシュ',
  kpiOutput: '出力',
  kpiCalls: (n) => `${n.toLocaleString()} 回`,
  kpiVs7dAvg: (pct) => `7日平均比 ${pct}`,
  kpiCacheSaved: (usd) => `約 ${usd} 節約`,
  kpiCacheHint: 'プロンプトキャッシュの再利用割合',
  kpiDaysUnit: '日',
  kpiLongestStreak: (n) => `最長 ${n} 日`,
  kpiActiveDays: (n) => `稼働 ${n} 日`,
  kpiPeakDay: '最高日',
  heatmapTitle: 'トークン消費ヒートマップ',
  heatmapSubtitle: (days, calls) => `稼働 ${days} 日 · 計 ${calls.toLocaleString()} 回のモデル呼び出し`,
  heatmapRolling: '直近 12 ヶ月',
  allDevices: '全デバイス',
  allSources: '全ツール',
  sourcesTitle: 'ツール別内訳',
  scanningCodex: (done, total) => (total > 0 ? `Codex スキャン中 (${done}/${total})…` : 'Codex スキャン中…'),
  sourceTogglesLabel: '有効なデータソース',
  less: '少',
  more: '多',
  clickDayHint: 'ホバーで詳細 · クリックで日別内訳を固定',
  selectedDayTitle: '日別内訳',
  close: '閉じる',
  noActivityDay: 'この日のトークン消費記録はありません',
  topModel: '主要モデル',
  trendTitle: '日別推移',
  trendSubtitleTotal: '内訳：出力 · 新規入力 · キャッシュ読込',
  trendSubtitleNonCache: '内訳：出力 · 新規入力（キャッシュ読込を除外）',
  trendSubtitleCost: '公開 API 単価に基づく参考換算額',
  modelsTitle: 'モデル別分布',
  modelsEmpty: '選択期間にモデル利用記録がありません',
  modelsBySeries: 'シリーズ合算',
  modelsByVariant: '詳細ティア',
  modelsShowAll: (remaining) => `他 ${remaining} モデルを表示`,
  modelsCollapse: '折りたたむ',
  modelsVariantCount: (n) => `${n} 種`,
  tokenAnatomyTitle: 'トークン構成比',
  freshInput: '新規入力',
  cacheRead: 'キャッシュ読込',
  outputGen: 'モデル出力',
  cacheHitBadge: (pct) => `${pct} キャッシュ`,
  rhythmTitle: '24時間アクティビティ',
  rhythmPeak: (hour) => `ピーク時間帯 ${hour}`,
  devicesTitle: 'デバイス別集計 (Mac + Win)',
  currentDevice: 'この端末',
  syncedAgo: (rel) => `${rel}に同期`,
  localOnly: 'ローカルのみ',
  connectGithubBannerTitle: 'GitHub プライベートリポジトリで Mac + Windows を自動統合',
  connectGithubBannerDesc:
    'デバイス別の時間集計値のみを同期。会話本文や認証情報は一切送信しません。',
  configureSyncBtn: '同期を設定',
  settingsTitle: '設定と同期',
  settingsSubtitle: '設定はローカルのプラグイン専用領域に保存され、モデルには公開されません。',
  sectionGithubSync: 'GitHub プライベートリポジトリ同期',
  enableSync: 'クロスデバイス同期を有効化',
  githubRepoLabel: 'リポジトリ (owner/repo)',
  githubRepoPlaceholder: '例: yourname/token-pulse-sync',
  githubBranchLabel: 'ブランチ',
  githubAuthModeLabel: '認証方式',
  githubAuthPat: 'Personal Access Token (PAT)',
  githubAuthGhCli: 'GitHub CLI (gh · トークン不要)',
  githubAuthGhHint: 'ローカルの gh auth login 認証情報を OS キーチェーンから直接利用します。',
  githubTokenLabel: 'Fine-grained Personal Access Token',
  githubTokenPlaceholder: 'github_pat_... または ghp_... を貼り付け',
  githubTokenSavedPlaceholder: (hint) => `保存済み (${hint}) — 変更しない場合は空欄`,
  patHelpSummary: '最小権限トークンの作成手順',
  patHelpSteps: [
    '1. GitHub で Private リポジトリ（例: token-pulse-sync、README 付き）を作成します。',
    '2. Settings → Developer settings → Personal access tokens → Fine-grained tokens を開きます。',
    '3. Only select repositories で作成したリポジトリのみ選択し、Contents を Read and write に設定します。',
    '4. Mac と Windows の両方に設定すると自動で統合されます。',
  ],
  deviceNameLabel: 'デバイス表示名',
  autoSyncLabel: 'バックグラウンド同期間隔',
  autoSyncOff: '手動のみ',
  autoSyncEvery: (min) => `${min} 分ごと`,
  testConnection: '接続テスト',
  testing: 'テスト中…',
  saveAndSync: '保存して今すぐ同期',
  saveSettings: '保存',
  saving: '保存中…',
  sectionAppearance: '外観と表示',
  paletteLabel: 'ヒートマップ配色',
  paletteClaude: 'クレイオレンジ (Claude)',
  paletteEmerald: 'フォレストエメラルド',
  paletteIndigo: 'スレートインディゴ',
  languageLabel: '言語',
  langAuto: 'システムに合わせる',
  showCostLabel: 'API 換算コストを表示 (USD)',
  sectionDataSources: 'スキャン対象と診断',
  detectedDirs: '検出されたログディレクトリ',
  extraDirsLabel: '追加スキャンディレクトリ（1行1パス・任意）',
  extraDirsHint: '任意の Antigravity brain や Codex sessions（WSL2 など）のパスを追加できます。',
  scanStats: (convs, steps, ms) => `${convs} セッション · ${steps.toLocaleString()} ステップ · ${ms}ms`,
  exportJson: 'JSON バックアップ出力',
  shareCardBtn: 'シェアカード',
  shareCardTitle: 'トークン実績カードを生成',
  shareCardSubtitle: '2× Retina PNG · 集計値のみ記載、会話内容は含まれません',
  shareCardThemeLight: 'ライト',
  shareCardThemeDark: 'ダーク',
  shareCardSaveDesktop: 'デスクトップに保存',
  shareCardSaving: '保存中…',
  shareCardCopyImg: '画像をコピー',
  shareCardDownloadBrowser: 'PNG ダウンロード',
  shareCardCopied: '画像をクリップボードにコピーしました',
  shareCardCopyUnsupported: 'この環境では直接コピー不可のため「デスクトップに保存」をご利用ください',
  shareCardSavedToast: (p) => `保存しました: ${p}`,
  shareCardFooterBrand: 'Antigravity · Token Pulse',
  shareCardHideCost: '金額を隠す',
  shareCardShowCost: '換算額を表示',
  emptyStateTitle: 'トークン記録がまだありません',
  emptyStateDesc: 'Antigravity または Codex でセッションを実行すると自動的に集計されます。',
  weekdaysShort: ['月', '火', '水', '木', '金', '土', '日'],
  monthsShort: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  weekdaysFull: ['日', '月', '火', '水', '木', '金', '土'],
  justNow: 'たった今',
  minutesAgo: (n) => `${n}分前`,
  hoursAgo: (n) => `${n}時間前`,
  daysAgo: (n) => `${n}日前`,
  estApiNote: '公開 API 単価による参考値',
};

const KO: Translations = {
  appTitle: 'Token Pulse',
  subtitleAllAccounts: '개인 합산',
  devicesCount: (n) => `기기 ${n}대`,
  syncNow: '동기화',
  syncing: '동기화 중…',
  settings: '설정',
  refresh: '새로고침',
  range7d: '7일',
  range30d: '30일',
  range90d: '90일',
  range365d: '1년',
  rangeAll: '전체',
  metricTotal: '총 토큰',
  metricNonCache: '캐시 제외',
  metricCost: '환산 비용',
  kpiTotalTokens: '누적 토큰 사용량',
  kpiNonCacheTokens: '비캐시 토큰',
  kpiEstValue: 'API 환산 가치',
  kpiToday: '오늘 사용량',
  kpiCacheEfficiency: '캐시 적중률',
  kpiStreak: '연속 활동',
  kpiAllTime: '누적',
  kpiInput: '입력',
  kpiCache: '캐시 읽기',
  kpiOutput: '출력',
  kpiCalls: (n) => `${n.toLocaleString()}회 호출`,
  kpiVs7dAvg: (pct) => `7일 평균 대비 ${pct}`,
  kpiCacheSaved: (usd) => `약 ${usd} 절감`,
  kpiCacheHint: '프롬프트 프리픽스 캐시 재사용 비율',
  kpiDaysUnit: '일',
  kpiLongestStreak: (n) => `최장 ${n}일`,
  kpiActiveDays: (n) => `활동 ${n}일`,
  kpiPeakDay: '최고 기록일',
  heatmapTitle: '토큰 사용 히트맵',
  heatmapSubtitle: (days, calls) => `활동 ${days}일 · 총 ${calls.toLocaleString()}회 모델 호출`,
  heatmapRolling: '최근 12개월',
  allDevices: '전체 기기',
  allSources: '전체 도구',
  sourcesTitle: '도구별 비중',
  scanningCodex: (done, total) => (total > 0 ? `Codex 스캔 중 (${done}/${total})…` : 'Codex 스캔 중…'),
  sourceTogglesLabel: '활성 데이터 소스',
  less: '적음',
  more: '많음',
  clickDayHint: '마우스 오버로 요약 확인 · 클릭하여 일별 상세 고정',
  selectedDayTitle: '일별 상세',
  close: '닫기',
  noActivityDay: '해당 날짜에 기록된 토큰 사용량이 없습니다',
  topModel: '주력 모델',
  trendTitle: '일별 사용 추이',
  trendSubtitleTotal: '구성: 출력 · 신규 입력 · 캐시 읽기',
  trendSubtitleNonCache: '구성: 출력 · 신규 입력 (캐시 읽기 제외)',
  trendSubtitleCost: '공개 API 단가 기준 추정 가치',
  modelsTitle: '모델별 분포',
  modelsEmpty: '선택한 기간에 모델 사용 기록이 없습니다',
  modelsBySeries: '시리즈 합산',
  modelsByVariant: '세부 티어',
  modelsShowAll: (remaining) => `나머지 ${remaining}개 모델 보기`,
  modelsCollapse: '접기',
  modelsVariantCount: (n) => `${n}개 티어`,
  tokenAnatomyTitle: '토큰 구성 분석',
  freshInput: '신규 입력',
  cacheRead: '캐시 읽기',
  outputGen: '모델 출력',
  cacheHitBadge: (pct) => `${pct} 캐시`,
  rhythmTitle: '24시간 사용 리듬',
  rhythmPeak: (hour) => `피크 시간대 ${hour}`,
  devicesTitle: '기기별 합산 (Mac + Win)',
  currentDevice: '현재 기기',
  syncedAgo: (rel) => `${rel} 동기화됨`,
  localOnly: '로컬 전용',
  connectGithubBannerTitle: 'GitHub 비공개 저장소로 Mac + Windows 자동 합산',
  connectGithubBannerDesc:
    '기기별 시간당 집계 수치만 동기화합니다. 대화 본문이나 계정 정보는 절대 업로드되지 않습니다.',
  configureSyncBtn: '동기화 설정',
  settingsTitle: '설정 및 동기화',
  settingsSubtitle: '모든 설정은 로컬 플러그인 전용 폴더에 저장되며 채팅 모델에 노출되지 않습니다.',
  sectionGithubSync: 'GitHub 비공개 저장소 동기화',
  enableSync: '크로스 디바이스 동기화 활성화',
  githubRepoLabel: '비공개 저장소 (owner/repo)',
  githubRepoPlaceholder: '예: yourname/token-pulse-sync',
  githubBranchLabel: '브랜치',
  githubAuthModeLabel: '인증 방식',
  githubAuthPat: 'Personal Access Token (PAT)',
  githubAuthGhCli: 'GitHub CLI (gh · 토큰 미저장)',
  githubAuthGhHint: '로컬 gh auth login 세션을 OS 키체인에서 직접 사용하므로 디스크에 토큰을 저장하지 않습니다.',
  githubTokenLabel: 'Fine-grained Personal Access Token',
  githubTokenPlaceholder: 'github_pat_... 또는 ghp_... 붙여넣기',
  githubTokenSavedPlaceholder: (hint) => `저장됨 (${hint}) — 유지하려면 비워두세요`,
  patHelpSummary: '최소 권한 토큰 생성 방법',
  patHelpSteps: [
    '1. GitHub에서 Private 저장소(예: token-pulse-sync, README 포함)를 생성합니다.',
    '2. Settings → Developer settings → Personal access tokens → Fine-grained tokens로 이동합니다.',
    '3. Only select repositories에서 해당 저장소만 선택하고 Contents를 Read and write로 설정합니다.',
    '4. Mac과 Windows에 동일하게 입력하면 자동으로 합산됩니다.',
  ],
  deviceNameLabel: '기기 표시 이름',
  autoSyncLabel: '백그라운드 자동 동기화 간격',
  autoSyncOff: '수동 전용',
  autoSyncEvery: (min) => `${min}분마다`,
  testConnection: '연결 테스트',
  testing: '테스트 중…',
  saveAndSync: '저장 후 지금 동기화',
  saveSettings: '설정 저장',
  saving: '저장 중…',
  sectionAppearance: '외관 및 표시',
  paletteLabel: '히트맵 색상 테마',
  paletteClaude: '클레이 오렌지 (Claude)',
  paletteEmerald: '포레스트 에메랄드',
  paletteIndigo: '슬레이트 인디고',
  languageLabel: '언어',
  langAuto: '시스템 자동',
  showCostLabel: 'API 환산 비용 표시 (USD)',
  sectionDataSources: '로컬 스캔 소스 및 진단',
  detectedDirs: '자동 감지된 로그 경로',
  extraDirsLabel: '추가 스캔 경로 (한 줄에 하나, 선택)',
  extraDirsHint: '선택: 사용자 지정 Antigravity brain 또는 Codex sessions(WSL2 등) 경로를 추가할 수 있습니다.',
  scanStats: (convs, steps, ms) => `세션 ${convs}개 · 스텝 ${steps.toLocaleString()}건 · ${ms}ms`,
  exportJson: 'JSON 백업 내보내기',
  shareCardBtn: '공유 카드',
  shareCardTitle: '토큰 사용 요약 카드 생성',
  shareCardSubtitle: '2× Retina PNG · 집계 수치만 포함되며 대화 내용은 제외됩니다',
  shareCardThemeLight: '라이트',
  shareCardThemeDark: '다크',
  shareCardSaveDesktop: '바탕화면에 저장',
  shareCardSaving: '저장 중…',
  shareCardCopyImg: '이미지 복사',
  shareCardDownloadBrowser: 'PNG 다운로드',
  shareCardCopied: '이미지가 클립보드에 복사되었습니다',
  shareCardCopyUnsupported: '샌드박스 환경에서는 클립보드 복사가 제한됩니다. "바탕화면에 저장"을 사용해 주세요.',
  shareCardSavedToast: (p) => `저장 완료: ${p}`,
  shareCardFooterBrand: 'Antigravity · Token Pulse',
  shareCardHideCost: '비용 숨기기',
  shareCardShowCost: '환산 비용 표시',
  emptyStateTitle: '기록된 토큰 사용량이 없습니다',
  emptyStateDesc: 'Antigravity 또는 Codex에서 대화를 실행하면 자동으로 집계됩니다.',
  weekdaysShort: ['월', '화', '수', '목', '금', '토', '일'],
  monthsShort: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
  weekdaysFull: ['일', '월', '화', '수', '목', '금', '토'],
  justNow: '방금',
  minutesAgo: (n) => `${n}분 전`,
  hoursAgo: (n) => `${n}시간 전`,
  daysAgo: (n) => `${n}일 전`,
  estApiNote: '공개 API 단가 기준 추정치',
};

const DICT: Record<UiLocale, Translations> = {
  zh: ZH,
  'zh-TW': ZH_TW,
  en: EN,
  ja: JA,
  ko: KO,
};

export function resolveLocale(pref: UiLocale | 'auto', hostLocale?: string): UiLocale {
  if (pref !== 'auto' && pref in DICT) return pref;
  const candidate = (hostLocale || navigator.language || 'en').toLowerCase();
  if (candidate.startsWith('zh-tw') || candidate.startsWith('zh-hk') || candidate.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (candidate.startsWith('zh')) return 'zh';
  if (candidate.startsWith('ja')) return 'ja';
  if (candidate.startsWith('ko')) return 'ko';
  return 'en';
}

export function getTranslations(locale: UiLocale): Translations {
  return DICT[locale] ?? EN;
}
