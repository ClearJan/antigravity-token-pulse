import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  DeviceMeta,
  HourlyBucket,
  MonthlyDeviceFile,
  ScanDirDiagnostic,
  ScanStatus,
  SourceToggles,
  UsageSource,
} from '../shared/types.js';
import { atomicWriteJson, type StoredConfig } from './config.js';
import {
  scanAntigravityTranscripts,
  type AntigravityFileStat,
  type ConvBucket,
  type ParsedConvUpdate,
} from './scanner.js';
import {
  scanCodexTranscriptsAsync,
  type CodexConvState,
} from './codexScanner.js';

interface StoredConversation {
  s: UsageSource;
  b: ConvBucket[];
}

interface LocalLedgerV2 {
  schemaVersion: 2;
  conversations: Record<string, StoredConversation>;
}

interface LegacyLedgerV1 {
  schemaVersion: 1;
  conversations: Record<
    string,
    Record<
      string,
      { utcHour: string; model: string; in: number; cr: number; cw: number; out: number }
    >
  >;
}

interface ScanCacheV2 {
  schemaVersion: 2;
  antigravityFiles: Record<string, AntigravityFileStat>;
  codexConvs: Record<string, CodexConvState>;
}

interface RemoteShasStore {
  schemaVersion: 1;
  shas: Record<string, string>;
}

interface PushStateStore {
  schemaVersion: 1;
  monthHashes: Record<string, string>;
  metaHash?: string;
}

export function bucketSource(b: HourlyBucket): UsageSource {
  return b.s === 'codex' ? 'codex' : 'antigravity';
}

export function mergeMonthlyFilesMonotonic(
  primary: MonthlyDeviceFile,
  secondary: MonthlyDeviceFile | null,
): MonthlyDeviceFile {
  if (!secondary) return primary;

  // Track primary & secondary totals per (utcHour, source) so reclassified models
  // never resurrect stale 'unknown' buckets or double-count backfilled hours.
  const primaryHourInfo = new Map<string, { total: number; knownTotal: number; hasUnknown: boolean }>();
  for (const b of primary.buckets) {
    const s = bucketSource(b);
    const hk = `${b.h}|${s}`;
    const tot = b.in + b.cr + b.cw + b.out;
    const prev = primaryHourInfo.get(hk) ?? { total: 0, knownTotal: 0, hasUnknown: false };
    prev.total += tot;
    if (b.m === 'unknown') prev.hasUnknown = true;
    else prev.knownTotal += tot;
    primaryHourInfo.set(hk, prev);
  }

  const secondaryHourInfo = new Map<string, { total: number; knownTotal: number }>();
  for (const b of secondary.buckets) {
    const s = bucketSource(b);
    const hk = `${b.h}|${s}`;
    const tot = b.in + b.cr + b.cw + b.out;
    const prev = secondaryHourInfo.get(hk) ?? { total: 0, knownTotal: 0 };
    prev.total += tot;
    if (b.m !== 'unknown') prev.knownTotal += tot;
    secondaryHourInfo.set(hk, prev);
  }

  const map = new Map<string, HourlyBucket>();

  for (const b of secondary.buckets) {
    const s = bucketSource(b);
    const hk = `${b.h}|${s}`;
    const pInfo = primaryHourInfo.get(hk);
    const sInfo = secondaryHourInfo.get(hk);
    // Skip stale 'unknown' from secondary when primary covers >= total tokens for this hour
    // and either resolved all unknowns or reclassified more tokens into known models.
    if (
      b.m === 'unknown' &&
      pInfo &&
      sInfo &&
      pInfo.total >= sInfo.total &&
      (!pInfo.hasUnknown || pInfo.knownTotal > sInfo.knownTotal)
    ) {
      continue;
    }
    map.set(`${b.h}|${s}|${b.m}`, { ...b, s });
  }

  for (const b of primary.buckets) {
    const s = bucketSource(b);
    const key = `${b.h}|${s}|${b.m}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...b, s });
    } else {
      map.set(key, {
        h: b.h,
        s,
        m: b.m,
        in: Math.max(prev.in, b.in),
        cr: Math.max(prev.cr, b.cr),
        cw: Math.max(prev.cw, b.cw),
        out: Math.max(prev.out, b.out),
        n: Math.max(prev.n, b.n),
        c: Math.max(prev.c, b.c),
      });
    }
  }

  const buckets = Array.from(map.values()).sort((a, b) => {
    if (a.h !== b.h) return a.h.localeCompare(b.h);
    const sa = bucketSource(a);
    const sb = bucketSource(b);
    if (sa !== sb) return sa.localeCompare(sb);
    return a.m.localeCompare(b.m);
  });

  return {
    ...primary,
    schemaVersion: 2,
    buckets,
  };
}

export function hashBuckets(buckets: HourlyBucket[]): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(buckets))
    .digest('hex')
    .slice(0, 16);
}

function mergeDeltaConvBuckets(existing: ConvBucket[], deltas: ConvBucket[]): ConvBucket[] {
  const map = new Map<string, ConvBucket>();
  for (const b of existing) {
    map.set(`${b.h}|${b.m}`, { ...b });
  }
  for (const d of deltas) {
    const k = `${d.h}|${d.m}`;
    const prev = map.get(k);
    if (!prev) {
      map.set(k, { ...d });
    } else {
      prev.in += d.in;
      prev.cr += d.cr;
      prev.cw += d.cw;
      prev.out += d.out;
      prev.n += d.n;
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.h === b.h ? a.m.localeCompare(b.m) : a.h.localeCompare(b.h),
  );
}

function replaceConvBucketsMonotonic(existing: ConvBucket[], fresh: ConvBucket[]): ConvBucket[] {
  const freshHourInfo = new Map<string, { total: number; knownTotal: number; hasUnknown: boolean }>();
  for (const f of fresh) {
    const info = freshHourInfo.get(f.h) ?? { total: 0, knownTotal: 0, hasUnknown: false };
    const tot = f.in + f.cr + f.cw + f.out;
    info.total += tot;
    if (f.m === 'unknown') info.hasUnknown = true;
    else info.knownTotal += tot;
    freshHourInfo.set(f.h, info);
  }
  const existingHourInfo = new Map<string, { total: number; knownTotal: number }>();
  for (const e of existing) {
    const info = existingHourInfo.get(e.h) ?? { total: 0, knownTotal: 0 };
    const tot = e.in + e.cr + e.cw + e.out;
    info.total += tot;
    if (e.m !== 'unknown') info.knownTotal += tot;
    existingHourInfo.set(e.h, info);
  }

  const map = new Map<string, ConvBucket>();
  for (const b of existing) {
    const fInfo = freshHourInfo.get(b.h);
    const eInfo = existingHourInfo.get(b.h);
    // Drop stale 'unknown' bucket when fresh full re-parse resolved the real model cleanly
    if (
      b.m === 'unknown' &&
      fInfo &&
      eInfo &&
      fInfo.total >= eInfo.total &&
      (!fInfo.hasUnknown || fInfo.knownTotal > eInfo.knownTotal)
    ) {
      continue;
    }
    map.set(`${b.h}|${b.m}`, { ...b });
  }
  for (const f of fresh) {
    const k = `${f.h}|${f.m}`;
    const prev = map.get(k);
    if (!prev) {
      map.set(k, { ...f });
    } else {
      map.set(k, {
        h: f.h,
        m: f.m,
        in: Math.max(prev.in, f.in),
        cr: Math.max(prev.cr, f.cr),
        cw: Math.max(prev.cw, f.cw),
        out: Math.max(prev.out, f.out),
        n: Math.max(prev.n, f.n),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.h === b.h ? a.m.localeCompare(b.m) : a.h.localeCompare(b.h),
  );
}

export class UsageLedger {
  private readonly ledgerPath: string;
  private readonly scanCachePath: string;
  private readonly remoteDir: string;
  private readonly remoteShasPath: string;
  private readonly pushStatePath: string;

  private store: LocalLedgerV2;
  private scanCache: ScanCacheV2;
  private remoteShas: RemoteShasStore;
  private pushState: PushStateStore;

  private antigravityDiagnostics: ScanDirDiagnostic[] = [];
  private codexDiagnostics: ScanDirDiagnostic[] = [];
  private lastScanDurationMs = 0;

  private codexScanPromise: Promise<void> | null = null;
  private scanStatus: ScanStatus = { scanning: false, scannedFiles: 0, totalFiles: 0 };

  constructor(private readonly dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.ledgerPath = path.join(dataDir, 'local-ledger.json');
    this.scanCachePath = path.join(dataDir, 'scan-cache.json');
    this.remoteDir = path.join(dataDir, 'remote-cache');
    this.remoteShasPath = path.join(dataDir, 'remote-shas.json');
    this.pushStatePath = path.join(dataDir, 'push-state.json');

    fs.mkdirSync(this.remoteDir, { recursive: true });

    this.store = this.loadOrMigrateLedger();
    this.scanCache = this.loadOrMigrateScanCache();
    this.remoteShas = this.readJson<RemoteShasStore>(this.remoteShasPath, {
      schemaVersion: 1,
      shas: {},
    });
    this.pushState = this.readJson<PushStateStore>(this.pushStatePath, {
      schemaVersion: 1,
      monthHashes: {},
    });
  }

  private readJson<T>(filePath: string, fallback: T): T {
    if (!fs.existsSync(filePath)) return fallback;
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
    } catch {
      return fallback;
    }
  }

  private loadOrMigrateLedger(): LocalLedgerV2 {
    const raw = this.readJson<LocalLedgerV2 | LegacyLedgerV1 | null>(this.ledgerPath, null);
    if (!raw) return { schemaVersion: 2, conversations: {} };
    if (raw.schemaVersion === 2 && raw.conversations) return raw;

    // Seamless one-time compaction from v1 step-level ledger to v2 hourly-bucket ledger
    const migrated: LocalLedgerV2 = { schemaVersion: 2, conversations: {} };
    const oldConvs = (raw as LegacyLedgerV1).conversations ?? {};
    for (const [convHash, steps] of Object.entries(oldConvs)) {
      const bucketMap = new Map<string, ConvBucket>();
      for (const step of Object.values(steps)) {
        const k = `${step.utcHour}|${step.model}`;
        let b = bucketMap.get(k);
        if (!b) {
          b = { h: step.utcHour, m: step.model, in: 0, cr: 0, cw: 0, out: 0, n: 0 };
          bucketMap.set(k, b);
        }
        b.in += step.in;
        b.cr += step.cr;
        b.cw += step.cw;
        b.out += step.out;
        b.n += 1;
      }
      if (bucketMap.size > 0) {
        migrated.conversations[`ag:${convHash}`] = {
          s: 'antigravity',
          b: Array.from(bucketMap.values()),
        };
      }
    }
    atomicWriteJson(this.ledgerPath, migrated, false);
    return migrated;
  }

  private loadOrMigrateScanCache(): ScanCacheV2 {
    const raw = this.readJson<
      ScanCacheV2 | { schemaVersion: 1; files?: Record<string, AntigravityFileStat> } | null
    >(this.scanCachePath, null);
    if (!raw) return { schemaVersion: 2, antigravityFiles: {}, codexConvs: {} };
    if (raw.schemaVersion === 2) {
      return {
        schemaVersion: 2,
        antigravityFiles: raw.antigravityFiles ?? {},
        codexConvs: raw.codexConvs ?? {},
      };
    }
    return {
      schemaVersion: 2,
      antigravityFiles: raw.files ?? {},
      codexConvs: {},
    };
  }

  private applyUpdates(updates: ParsedConvUpdate[]): boolean {
    if (updates.length === 0) return false;
    for (const u of updates) {
      const prev = this.store.conversations[u.convKey];
      const nextBuckets = !prev
        ? u.buckets
        : u.replace
          ? replaceConvBucketsMonotonic(prev.b, u.buckets)
          : mergeDeltaConvBuckets(prev.b, u.buckets);
      this.store.conversations[u.convKey] = {
        s: u.source,
        b: nextBuckets,
      };
    }
    return true;
  }

  /** Fast synchronous scan of Antigravity transcripts (typically < 30ms) */
  refreshAntigravity(extraScanDirs: string[], enabled = true): number {
    if (!enabled) {
      this.antigravityDiagnostics = [];
      return 0;
    }
    const res = scanAntigravityTranscripts(extraScanDirs, this.scanCache.antigravityFiles);
    this.antigravityDiagnostics = res.diagnostics;
    this.lastScanDurationMs = res.durationMs;

    const dirty = this.applyUpdates(res.updates);
    if (dirty) {
      atomicWriteJson(this.ledgerPath, this.store, false);
    }
    if (res.scannedFilesCount > 0 || !fs.existsSync(this.scanCachePath)) {
      this.scanCache.antigravityFiles = res.updatedFileStats;
      atomicWriteJson(this.scanCachePath, this.scanCache, false);
    }
    return res.updates.length;
  }

  private getCodexConvKeysWithUnknown(): Set<string> {
    const set = new Set<string>();
    for (const [convKey, conv] of Object.entries(this.store.conversations)) {
      if (conv.s !== 'codex') continue;
      if (conv.b.some((b) => b.m === 'unknown')) {
        set.add(convKey);
      }
    }
    return set;
  }

  /** Non-blocking streaming incremental Codex scan (coalesced if already running) */
  triggerCodexScan(extraScanDirs: string[], enabled = true): Promise<void> {
    if (!enabled) {
      this.codexDiagnostics = [];
      return Promise.resolve();
    }
    if (this.codexScanPromise) return this.codexScanPromise;

    const unknownKeys = this.getCodexConvKeysWithUnknown();
    this.scanStatus = { scanning: true, scannedFiles: 0, totalFiles: 0 };
    this.codexScanPromise = scanCodexTranscriptsAsync(
      extraScanDirs,
      this.scanCache.codexConvs,
      (scanned, total) => {
        this.scanStatus = { scanning: true, scannedFiles: scanned, totalFiles: total };
      },
      (cp) => {
        this.codexDiagnostics = cp.diagnostics;
        const dirty = this.applyUpdates(cp.updates);
        if (dirty) {
          atomicWriteJson(this.ledgerPath, this.store, false);
        }
        this.scanCache.codexConvs = cp.updatedConvStates;
        atomicWriteJson(this.scanCachePath, this.scanCache, false);
      },
      unknownKeys,
    )
      .then((res) => {
        this.codexDiagnostics = res.diagnostics;
        this.lastScanDurationMs = Math.max(this.lastScanDurationMs, res.durationMs);

        const dirty = this.applyUpdates(res.updates);
        if (dirty) {
          atomicWriteJson(this.ledgerPath, this.store, false);
        }
        if (res.scannedFilesCount > 0 || !fs.existsSync(this.scanCachePath)) {
          this.scanCache.codexConvs = res.updatedConvStates;
          atomicWriteJson(this.scanCachePath, this.scanCache, false);
        }
      })
      .finally(() => {
        this.scanStatus = { scanning: false, scannedFiles: 0, totalFiles: 0 };
        this.codexScanPromise = null;
      });

    return this.codexScanPromise;
  }

  /**
   * Smart refresh: Antigravity runs synchronously (< 30ms); Codex runs in background if cold-scanning,
   * or awaits cleanly if fast incremental (< 150ms) / explicitly requested.
   */
  async refreshLocalSmart(
    extraScanDirs: string[],
    sources: SourceToggles,
    waitForCodex: boolean,
  ): Promise<void> {
    this.refreshAntigravity(extraScanDirs, sources.antigravity);
    if (!sources.codex) {
      this.codexDiagnostics = [];
      return;
    }

    const codexPromise = this.triggerCodexScan(extraScanDirs, true);
    if (waitForCodex) {
      await codexPromise;
    } else {
      // Wait up to 150ms so normal incremental scans finish before returning,
      // while multi-GB cold scans never block opening the UI!
      await Promise.race([
        codexPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 150)),
      ]);
    }
  }

  getScanStatus(): ScanStatus {
    return this.scanStatus;
  }

  getLocalDiagnostics(): {
    scanDirs: ScanDirDiagnostic[];
    totalLocalConversations: number;
    totalLocalSteps: number;
    lastScanDurationMs: number;
  } {
    const convs = Object.values(this.store.conversations);
    let totalSteps = 0;
    for (const c of convs) {
      for (const b of c.b) totalSteps += b.n;
    }
    return {
      scanDirs: [...this.antigravityDiagnostics, ...this.codexDiagnostics],
      totalLocalConversations: convs.length,
      totalLocalSteps: totalSteps,
      lastScanDurationMs: this.lastScanDurationMs,
    };
  }

  buildLocalMonthlyFiles(config: StoredConfig): Map<string, MonthlyDeviceFile> {
    const monthBuckets = new Map<
      string,
      Map<string, { bucket: HourlyBucket; convs: Set<string> }>
    >();

    for (const [convKey, conv] of Object.entries(this.store.conversations)) {
      const source = conv.s;
      for (const b of conv.b) {
        const month = b.h.slice(0, 7);
        let bucketMap = monthBuckets.get(month);
        if (!bucketMap) {
          bucketMap = new Map();
          monthBuckets.set(month, bucketMap);
        }
        const key = `${b.h}|${source}|${b.m}`;
        let entry = bucketMap.get(key);
        if (!entry) {
          entry = {
            bucket: {
              h: b.h,
              s: source,
              m: b.m,
              in: 0,
              cr: 0,
              cw: 0,
              out: 0,
              n: 0,
              c: 0,
            },
            convs: new Set<string>(),
          };
          bucketMap.set(key, entry);
        }
        entry.bucket.in += b.in;
        entry.bucket.cr += b.cr;
        entry.bucket.cw += b.cw;
        entry.bucket.out += b.out;
        entry.bucket.n += b.n;
        entry.convs.add(convKey);
      }
    }

    const nowIso = new Date().toISOString();
    const out = new Map<string, MonthlyDeviceFile>();

    for (const [month, bucketMap] of monthBuckets.entries()) {
      const buckets: HourlyBucket[] = [];
      for (const { bucket, convs } of bucketMap.values()) {
        bucket.c = convs.size;
        buckets.push(bucket);
      }
      buckets.sort((a, b) => {
        if (a.h !== b.h) return a.h.localeCompare(b.h);
        const sa = bucketSource(a);
        const sb = bucketSource(b);
        if (sa !== sb) return sa.localeCompare(sb);
        return a.m.localeCompare(b.m);
      });

      out.set(month, {
        schemaVersion: 2,
        deviceId: config.deviceId,
        deviceName: config.deviceName,
        platform: process.platform,
        month,
        updatedAt: nowIso,
        buckets,
      });
    }

    // Monotonic merge with cached remote files of THIS same deviceId so wiped local history survives
    const selfRemoteDir = path.join(this.remoteDir, config.deviceId);
    if (fs.existsSync(selfRemoteDir)) {
      for (const file of fs.readdirSync(selfRemoteDir)) {
        if (!/^\d{4}-\d{2}\.json$/.test(file)) continue;
        const month = file.slice(0, 7);
        const remoteFile = this.readJson<MonthlyDeviceFile | null>(
          path.join(selfRemoteDir, file),
          null,
        );
        if (!remoteFile || !Array.isArray(remoteFile.buckets)) continue;

        const existing = out.get(month);
        if (existing) {
          out.set(month, mergeMonthlyFilesMonotonic(existing, remoteFile));
        } else {
          out.set(month, {
            ...remoteFile,
            schemaVersion: 2,
            deviceName: config.deviceName,
            platform: process.platform,
          });
        }
      }
    }

    return out;
  }

  getRemoteShas(): Record<string, string> {
    return this.remoteShas.shas;
  }

  setRemoteSha(repoPath: string, sha: string): void {
    this.remoteShas.shas[repoPath] = sha;
    atomicWriteJson(this.remoteShasPath, this.remoteShas, false);
  }

  saveRemoteMonthlyFile(deviceId: string, month: string, data: MonthlyDeviceFile): void {
    const safeDev = deviceId.replace(/[^a-zA-Z0-9._-]/g, '_');
    const dir = path.join(this.remoteDir, safeDev);
    fs.mkdirSync(dir, { recursive: true });
    atomicWriteJson(path.join(dir, `${month}.json`), data, false);
  }

  saveRemoteDeviceMeta(deviceId: string, meta: DeviceMeta): void {
    const safeDev = deviceId.replace(/[^a-zA-Z0-9._-]/g, '_');
    const dir = path.join(this.remoteDir, safeDev);
    fs.mkdirSync(dir, { recursive: true });
    atomicWriteJson(path.join(dir, 'meta.json'), meta, false);
  }

  getPushState(): PushStateStore {
    return this.pushState;
  }

  recordPushedMonth(month: string, contentHash: string): void {
    this.pushState.monthHashes[month] = contentHash;
    atomicWriteJson(this.pushStatePath, this.pushState, false);
  }

  recordPushedMeta(metaHash: string): void {
    this.pushState.metaHash = metaHash;
    atomicWriteJson(this.pushStatePath, this.pushState, false);
  }

  getAllDevicesData(config: StoredConfig): {
    monthlyFiles: MonthlyDeviceFile[];
    deviceMetas: Map<string, DeviceMeta>;
  } {
    const monthlyFiles: MonthlyDeviceFile[] = [];
    const deviceMetas = new Map<string, DeviceMeta>();

    const localMonths = this.buildLocalMonthlyFiles(config);
    for (const file of localMonths.values()) {
      monthlyFiles.push(file);
    }
    deviceMetas.set(config.deviceId, {
      deviceId: config.deviceId,
      deviceName: config.deviceName,
      platform: process.platform,
      lastSyncAt: config.sync.lastSyncAt ?? new Date().toISOString(),
      pluginVersion: '2.1.1',
    });

    if (fs.existsSync(this.remoteDir)) {
      for (const entry of fs.readdirSync(this.remoteDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const devId = entry.name;
        if (devId === config.deviceId) continue;

        const devDir = path.join(this.remoteDir, devId);
        const meta = this.readJson<DeviceMeta | null>(path.join(devDir, 'meta.json'), null);
        if (meta && meta.deviceId) {
          deviceMetas.set(meta.deviceId, meta);
        }

        for (const f of fs.readdirSync(devDir)) {
          if (!/^\d{4}-\d{2}\.json$/.test(f)) continue;
          const mFile = this.readJson<MonthlyDeviceFile | null>(path.join(devDir, f), null);
          if (!mFile || !Array.isArray(mFile.buckets)) continue;
          monthlyFiles.push(mFile);

          if (!deviceMetas.has(mFile.deviceId)) {
            deviceMetas.set(mFile.deviceId, {
              deviceId: mFile.deviceId,
              deviceName: mFile.deviceName || mFile.deviceId,
              platform: mFile.platform || 'unknown',
              lastSyncAt: mFile.updatedAt || '',
              pluginVersion: '2.1.1',
            });
          }
        }
      }
    }

    return { monthlyFiles, deviceMetas };
  }
}
