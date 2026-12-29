import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { normalizeModelId } from '../shared/pricing.js';
import type { ScanDirDiagnostic } from '../shared/types.js';
import {
  expandUserPath,
  looksLikeCodexPath,
  safeNonNegInt,
  toUtcHour,
  type ConvBucket,
  type ParsedConvUpdate,
} from './scanner.js';

export interface CodexTotalsSnapshot {
  in: number;
  cr: number;
  cw: number;
  out: number;
}

export interface CodexConvState {
  mtimeMs: number;
  size: number;
  byteOffset: number;
  compressed?: boolean;
  parserVersion?: number;
  lastModel: string;
  hasTur: boolean;
  lastTcTotals?: CodexTotalsSnapshot;
}

export interface CodexScanCheckpoint {
  updates: ParsedConvUpdate[];
  updatedConvStates: Record<string, CodexConvState>;
  diagnostics: ScanDirDiagnostic[];
}

export interface CodexScanResult {
  updates: ParsedConvUpdate[];
  updatedConvStates: Record<string, CodexConvState>;
  diagnostics: ScanDirDiagnostic[];
  scannedFilesCount: number;
  durationMs: number;
}

const NEEDLE_TUR = Buffer.from('"token_usage_record"');
const NEEDLE_TC = Buffer.from('"token_count"');
const NEEDLE_CTX = Buffer.from('"turn_context"');
const NEEDLE_META = Buffer.from('"session_meta"');
const MODEL_NEEDLES = [
  Buffer.from('"model"'),
  Buffer.from('"model_slug"'),
  Buffer.from('"model_name"'),
];
const CHUNK_SIZE = 1024 * 1024; // 1 MiB reusable read buffer for plain .jsonl
const MAX_LINE_BYTES = 128 * 1024; // Skip giant base64/image lines before UTF-8 decode
const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl(?:\.zst)?$/i;
const MODEL_FAST_RE = /"(?:model|model_slug|model_name)"\s*:\s*"([^"]+)"/;
const ZSTD_CONCURRENCY = 4;
const CHECKPOINT_INTERVAL = 120;
const CURRENT_PARSER_VERSION = 2;

const hasNativeZstd = typeof zlib.createZstdDecompress === 'function';

export function discoverCodexDirs(extraScanDirs: string[] = []): string[] {
  const home = os.homedir();
  const candidates: string[] = [];

  const codexHome = process.env.CODEX_HOME?.trim();
  if (codexHome) {
    candidates.push(
      path.join(codexHome, 'sessions'),
      path.join(codexHome, 'archived_sessions'),
    );
  }

  candidates.push(
    path.join(home, '.codex', 'sessions'),
    path.join(home, '.codex', 'archived_sessions'),
  );

  for (const extra of extraScanDirs) {
    const resolved = path.resolve(expandUserPath(extra));
    if (!looksLikeCodexPath(resolved)) continue;
    if (path.basename(resolved).toLowerCase() === '.codex') {
      candidates.push(
        path.join(resolved, 'sessions'),
        path.join(resolved, 'archived_sessions'),
      );
    } else {
      candidates.push(resolved);
    }
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const dir of candidates) {
    const norm = path.normalize(dir);
    const key = process.platform === 'win32' ? norm.toLowerCase() : norm;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(norm);
    }
  }
  return unique;
}

function collectRolloutFilesRecursive(rootDir: string): { filePath: string; isZst: boolean }[] {
  const out: { filePath: string; isZst: boolean }[] = [];
  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        if (entry.name.endsWith('.jsonl')) {
          out.push({ filePath: full, isZst: false });
        } else if (hasNativeZstd && entry.name.endsWith('.jsonl.zst')) {
          out.push({ filePath: full, isZst: true });
        }
      }
    }
  }
  return out;
}

function extractCodexConvKey(filePath: string): string {
  const base = path.basename(filePath);
  const m = UUID_RE.exec(base);
  if (m) return `codex:${m[1].toLowerCase()}`;
  const stem = base.replace(/\.jsonl(?:\.zst)?$/i, '');
  const hash = crypto.createHash('sha256').update(stem).digest('hex').slice(0, 14);
  return `codex:${hash}`;
}

function addBucket(
  map: Map<string, ConvBucket>,
  h: string,
  m: string,
  freshIn: number,
  cr: number,
  cw: number,
  out: number,
): void {
  if (freshIn + cr + cw + out <= 0) return;
  const k = `${h}|${m}`;
  let b = map.get(k);
  if (!b) {
    b = { h, m, in: 0, cr: 0, cw: 0, out: 0, n: 0 };
    map.set(k, b);
  }
  b.in += freshIn;
  b.cr += cr;
  b.cw += cw;
  b.out += out;
  b.n += 1;
}

function backfillUnknownModel(map: Map<string, ConvBucket>, resolvedModel: string): ConvBucket[] {
  if (!resolvedModel || resolvedModel === 'unknown') {
    return Array.from(map.values());
  }
  const merged = new Map<string, ConvBucket>();
  for (const b of map.values()) {
    const m = b.m === 'unknown' ? resolvedModel : b.m;
    const k = `${b.h}|${m}`;
    const prev = merged.get(k);
    if (!prev) {
      merged.set(k, { ...b, m });
    } else {
      prev.in += b.in;
      prev.cr += b.cr;
      prev.cw += b.cw;
      prev.out += b.out;
      prev.n += b.n;
    }
  }
  return Array.from(merged.values());
}

interface StreamParseOutcome {
  buckets: ConvBucket[];
  nextOffset: number;
  lastModel: string;
  hasTur: boolean;
  lastTcTotals?: CodexTotalsSnapshot;
}

/**
 * Shared low-memory Buffer line parser used by BOTH plain `.jsonl` and Zstd `.jsonl.zst` streams.
 * Operates on raw UTF-8 bytes to skip >128KB payload lines without allocating JS strings.
 */
class CodexLineAccumulator {
  private readonly turBuckets = new Map<string, ConvBucket>();
  private readonly tcBuckets = new Map<string, ConvBucket>();

  private lastModel: string;
  private hasTur: boolean;
  private lastTcTotals?: CodexTotalsSnapshot;

  private carry: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  private skippingGiantLine = false;
  private skippingIsContext = false;
  private skippingTail: Buffer<ArrayBufferLike> = Buffer.alloc(0);
  private processedBytes: number;

  constructor(
    private readonly fallbackMtimeMs: number,
    initialOffset: number,
    initialModel: string,
    initialHasTur: boolean,
    initialTcTotals?: CodexTotalsSnapshot,
  ) {
    this.processedBytes = initialOffset;
    this.lastModel = initialModel;
    this.hasTur = initialHasTur;
    this.lastTcTotals = initialTcTotals ? { ...initialTcTotals } : undefined;
  }

  private extractModelFromObject(obj: Record<string, unknown>): string {
    const payload = obj.payload as Record<string, unknown> | undefined;
    const collab = payload?.collaboration_mode as Record<string, unknown> | undefined;
    const collabSettings = collab?.settings as Record<string, unknown> | undefined;
    const candidates = [
      payload?.model,
      payload?.model_slug,
      payload?.model_name,
      collabSettings?.model,
      obj.model,
    ];
    for (const c of candidates) {
      if (typeof c === 'string') {
        const trimmed = c.trim();
        if (trimmed && trimmed.length <= 80 && !trimmed.includes(' ')) {
          return normalizeModelId(trimmed);
        }
      }
    }
    return '';
  }

  private extractModelFromBuffer(buf: Buffer): void {
    for (const needle of MODEL_NEEDLES) {
      let searchFrom = 0;
      while (searchFrom < buf.length) {
        const idx = buf.indexOf(needle, searchFrom);
        if (idx === -1) break;
        // Skip escaped \"model\" occurring inside JSON string literals (like prompt text)
        if (idx > 0 && buf[idx - 1] === 0x5c) {
          searchFrom = idx + needle.length;
          continue;
        }
        const snippet = buf.subarray(idx, Math.min(buf.length, idx + 128)).toString('utf8');
        const m = MODEL_FAST_RE.exec(snippet);
        if (m && m[1]) {
          const candidate = m[1].trim();
          if (candidate && candidate.length <= 80 && !candidate.includes(' ')) {
            this.lastModel = normalizeModelId(candidate);
            return;
          }
        }
        searchFrom = idx + needle.length;
      }
    }
  }

  private scanContextSegment(seg: Buffer): void {
    if (this.skippingTail.length > 0) {
      const bridge = Buffer.concat([this.skippingTail, seg.subarray(0, Math.min(128, seg.length))]);
      this.extractModelFromBuffer(bridge);
    }
    this.extractModelFromBuffer(seg);
    this.skippingTail =
      seg.length > 128 ? Buffer.from(seg.subarray(seg.length - 128)) : Buffer.from(seg);
  }

  private processLine(lineBuf: Buffer): void {
    if (lineBuf.length < 20 || lineBuf[0] !== 0x7b) return;

    const head = lineBuf.length > 512 ? lineBuf.subarray(0, 512) : lineBuf;
    const isTur = head.includes(NEEDLE_TUR);
    const isTc = !isTur && !this.hasTur && head.includes(NEEDLE_TC);
    const isCtx = !isTur && !isTc && head.includes(NEEDLE_CTX);
    const isMeta = !isTur && !isTc && !isCtx && !this.lastModel && head.includes(NEEDLE_META);

    if (!isTur && !isTc && !isCtx && !isMeta) return;

    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(lineBuf.toString('utf8')) as Record<string, unknown>;
    } catch {
      if (isCtx || isMeta) {
        this.extractModelFromBuffer(lineBuf);
      }
      return;
    }

    if (isCtx || isMeta) {
      const parsedModel = this.extractModelFromObject(obj);
      if (parsedModel) {
        this.lastModel = parsedModel;
      } else {
        this.extractModelFromBuffer(lineBuf);
      }
      return;
    }

    if (isTur && obj.type === 'token_usage_record') {
      const payload = obj.payload as Record<string, unknown> | undefined;
      const usage = payload?.usage as Record<string, unknown> | undefined;
      if (!usage) return;

      this.hasTur = true;
      const rawIn = safeNonNegInt(usage.input_tokens);
      const cached = safeNonNegInt(usage.cached_input_tokens);
      const cacheWrite = safeNonNegInt(usage.cache_write_input_tokens);
      const out = safeNonNegInt(usage.output_tokens);
      const freshIn = Math.max(0, rawIn - cached);

      const explicitModel = this.extractModelFromObject(obj);
      const rawModel = explicitModel || this.lastModel || 'unknown';
      if (rawModel !== 'unknown') this.lastModel = rawModel;
      const utcHour = toUtcHour(obj.timestamp, this.fallbackMtimeMs);
      addBucket(this.turBuckets, utcHour, rawModel, freshIn, cached, cacheWrite, out);
      return;
    }

    if (isTc && !this.hasTur && obj.type === 'event_msg') {
      const payload = obj.payload as Record<string, unknown> | undefined;
      if (payload?.type !== 'token_count') return;
      const info = payload.info as Record<string, unknown> | null | undefined;
      if (!info) return;

      const infoModel =
        this.extractModelFromObject(obj) ||
        (typeof info.model === 'string' && info.model.trim() ? normalizeModelId(info.model) : '');
      if (infoModel) this.lastModel = infoModel;

      const totalUsage = info.total_token_usage as Record<string, unknown> | undefined;
      const lastUsage = info.last_token_usage as Record<string, unknown> | undefined;

      if (totalUsage) {
        const curIn = safeNonNegInt(totalUsage.input_tokens);
        const curCr = safeNonNegInt(totalUsage.cached_input_tokens);
        const curCw = safeNonNegInt(totalUsage.cache_write_input_tokens);
        const curOut = safeNonNegInt(totalUsage.output_tokens);
        const curSum = curIn + curCw + curOut;

        const prev = this.lastTcTotals ?? { in: 0, cr: 0, cw: 0, out: 0 };
        const prevSum = prev.in + prev.cw + prev.out;

        if (curSum > prevSum) {
          const dIn = Math.max(0, curIn - prev.in);
          const dCr = Math.max(0, curCr - prev.cr);
          const dCw = Math.max(0, curCw - prev.cw);
          const dOut = Math.max(0, curOut - prev.out);
          const freshIn = Math.max(0, dIn - dCr);
          const utcHour = toUtcHour(obj.timestamp, this.fallbackMtimeMs);
          addBucket(this.tcBuckets, utcHour, this.lastModel || 'unknown', freshIn, dCr, dCw, dOut);
          this.lastTcTotals = {
            in: Math.max(prev.in, curIn),
            cr: Math.max(prev.cr, curCr),
            cw: Math.max(prev.cw, curCw),
            out: Math.max(prev.out, curOut),
          };
        } else if (curSum < prevSum && lastUsage) {
          // Non-monotonic total reset (e.g., compaction or retry in older Codex builds)
          const lIn = safeNonNegInt(lastUsage.input_tokens);
          const lCr = safeNonNegInt(lastUsage.cached_input_tokens);
          const lCw = safeNonNegInt(lastUsage.cache_write_input_tokens);
          const lOut = safeNonNegInt(lastUsage.output_tokens);
          const freshIn = Math.max(0, lIn - lCr);
          const utcHour = toUtcHour(obj.timestamp, this.fallbackMtimeMs);
          addBucket(this.tcBuckets, utcHour, this.lastModel || 'unknown', freshIn, lCr, lCw, lOut);
          this.lastTcTotals = { in: curIn, cr: curCr, cw: curCw, out: curOut };
        }
        return;
      }

      if (lastUsage) {
        const lIn = safeNonNegInt(lastUsage.input_tokens);
        const lCr = safeNonNegInt(lastUsage.cached_input_tokens);
        const lCw = safeNonNegInt(lastUsage.cache_write_input_tokens);
        const lOut = safeNonNegInt(lastUsage.output_tokens);
        const freshIn = Math.max(0, lIn - lCr);
        const utcHour = toUtcHour(obj.timestamp, this.fallbackMtimeMs);
        addBucket(this.tcBuckets, utcHour, this.lastModel || 'unknown', freshIn, lCr, lCw, lOut);
      }
    }
  }

  feed(chunk: Buffer, chunkBaseOffset: number): void {
    const len = chunk.length;
    let cursor = 0;

    while (cursor < len) {
      const nlIdx = chunk.indexOf(0x0a, cursor);

      if (this.skippingGiantLine) {
        if (nlIdx === -1) {
          if (this.skippingIsContext) {
            this.scanContextSegment(chunk.subarray(cursor));
          }
          return;
        }
        if (this.skippingIsContext) {
          this.scanContextSegment(chunk.subarray(cursor, nlIdx));
        }
        this.skippingGiantLine = false;
        this.skippingIsContext = false;
        this.skippingTail = Buffer.alloc(0);
        this.processedBytes = chunkBaseOffset + nlIdx + 1;
        cursor = nlIdx + 1;
        continue;
      }

      if (nlIdx === -1) {
        const tail = chunk.subarray(cursor);
        if (this.carry.length + tail.length > MAX_LINE_BYTES) {
          const head =
            this.carry.length > 0
              ? Buffer.concat([
                  this.carry.subarray(0, Math.min(512, this.carry.length)),
                  tail.subarray(0, Math.max(0, 512 - this.carry.length)),
                ])
              : tail.subarray(0, 512);
          const isCtxOrMeta =
            head.includes(NEEDLE_CTX) || (!this.lastModel && head.includes(NEEDLE_META));
          this.skippingTail = Buffer.alloc(0);
          if (isCtxOrMeta) {
            if (this.carry.length > 0) this.scanContextSegment(this.carry);
            this.scanContextSegment(tail);
          }
          this.carry = Buffer.alloc(0);
          this.skippingGiantLine = true;
          this.skippingIsContext = isCtxOrMeta;
        } else {
          this.carry = this.carry.length > 0 ? Buffer.concat([this.carry, tail]) : Buffer.from(tail);
        }
        return;
      }

      const seg = chunk.subarray(cursor, nlIdx);
      const fullLine = this.carry.length > 0 ? Buffer.concat([this.carry, seg]) : seg;
      this.carry = Buffer.alloc(0);

      if (fullLine.length <= MAX_LINE_BYTES) {
        this.processLine(fullLine);
      } else {
        const head = fullLine.subarray(0, 512);
        if (head.includes(NEEDLE_CTX) || (!this.lastModel && head.includes(NEEDLE_META))) {
          this.extractModelFromBuffer(fullLine);
        }
      }

      this.processedBytes = chunkBaseOffset + nlIdx + 1;
      cursor = nlIdx + 1;
    }
  }

  finish(finalPos: number): StreamParseOutcome {
    if (!this.skippingGiantLine && this.carry.length > 0 && this.carry[this.carry.length - 1] === 0x7d) {
      this.processLine(this.carry);
      this.processedBytes = finalPos;
    }
    const rawMap = this.hasTur ? this.turBuckets : this.tcBuckets;
    return {
      buckets: backfillUnknownModel(rawMap, this.lastModel),
      nextOffset: this.processedBytes,
      lastModel: this.lastModel,
      hasTur: this.hasTur,
      lastTcTotals: this.lastTcTotals,
    };
  }
}

function streamParsePlainJsonl(
  filePath: string,
  startOffset: number,
  fileSize: number,
  fallbackMtimeMs: number,
  initialModel: string,
  initialHasTur: boolean,
  initialTcTotals: CodexTotalsSnapshot | undefined,
  readBuf: Buffer,
): StreamParseOutcome {
  const acc = new CodexLineAccumulator(
    fallbackMtimeMs,
    startOffset,
    initialModel,
    initialHasTur,
    initialTcTotals,
  );

  let fd: number;
  try {
    fd = fs.openSync(filePath, 'r');
  } catch {
    return acc.finish(startOffset);
  }

  let pos = startOffset;
  try {
    while (pos < fileSize) {
      const toRead = Math.min(CHUNK_SIZE, fileSize - pos);
      const bytesRead = fs.readSync(fd, readBuf, 0, toRead, pos);
      if (bytesRead <= 0) break;
      acc.feed(readBuf.subarray(0, bytesRead), pos);
      pos += bytesRead;
    }
  } finally {
    fs.closeSync(fd);
  }

  return acc.finish(pos);
}

function streamParseZstJsonl(
  filePath: string,
  fallbackMtimeMs: number,
): Promise<StreamParseOutcome> {
  return new Promise((resolve) => {
    const acc = new CodexLineAccumulator(fallbackMtimeMs, 0, '', false, undefined);
    let decompressedPos = 0;
    let settled = false;

    const done = () => {
      if (settled) return;
      settled = true;
      resolve(acc.finish(decompressedPos));
    };

    const src = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
    const zstd = zlib.createZstdDecompress();

    src.on('error', done);
    zstd.on('error', done);
    zstd.on('data', (chunk: Buffer) => {
      acc.feed(chunk, decompressedPos);
      decompressedPos += chunk.length;
    });
    zstd.on('end', done);

    src.pipe(zstd);
  });
}

export async function scanCodexTranscriptsAsync(
  extraScanDirs: string[],
  previousStates: Record<string, CodexConvState>,
  onProgress?: (scanned: number, total: number) => void,
  onCheckpoint?: (cp: CodexScanCheckpoint) => void,
  unknownConvKeys?: Set<string>,
): Promise<CodexScanResult> {
  const t0 = Date.now();
  const codexDirs = discoverCodexDirs(extraScanDirs);
  const diagnostics: ScanDirDiagnostic[] = [];
  const candidates: { filePath: string; isZst: boolean; convKey: string; stat: fs.Stats }[] = [];

  for (const dir of codexDirs) {
    let exists = false;
    let count = 0;
    try {
      if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
        exists = true;
        const files = collectRolloutFilesRecursive(dir);
        count = files.length;
        for (const f of files) {
          let stat: fs.Stats;
          try {
            stat = fs.statSync(f.filePath);
          } catch {
            continue;
          }
          candidates.push({
            filePath: f.filePath,
            isZst: f.isZst,
            convKey: extractCodexConvKey(f.filePath),
            stat,
          });
        }
      }
    } catch {
      // Directory unreadable
    }

    diagnostics.push({
      source: 'codex',
      path: dir,
      exists,
      conversationCount: count,
    });
  }

  // Deduplicate same convKey across sessions/ and archived_sessions/ or simultaneous .jsonl + .jsonl.zst
  const dedupMap = new Map<
    string,
    { filePath: string; isZst: boolean; convKey: string; stat: fs.Stats }
  >();
  for (const item of candidates) {
    const existing = dedupMap.get(item.convKey);
    if (
      !existing ||
      (existing.isZst && !item.isZst) ||
      (existing.isZst === item.isZst && item.stat.size > existing.stat.size)
    ) {
      dedupMap.set(item.convKey, item);
    }
  }

  const plainQueue: { filePath: string; convKey: string; stat: fs.Stats; prev?: CodexConvState }[] = [];
  const zstQueue: { filePath: string; convKey: string; stat: fs.Stats; prev?: CodexConvState }[] = [];

  for (const item of dedupMap.values()) {
    const prev = previousStates[item.convKey];
    const prevCompressed = Boolean(prev?.compressed);
    const needsModelBackfill = Boolean(
      prev &&
        (prev.parserVersion ?? 1) < CURRENT_PARSER_VERSION &&
        (!prev.lastModel || unknownConvKeys?.has(item.convKey)),
    );
    if (
      prev &&
      !needsModelBackfill &&
      prevCompressed === item.isZst &&
      prev.size === item.stat.size &&
      Math.abs(prev.mtimeMs - item.stat.mtimeMs) < 1
    ) {
      continue;
    }
    if (item.isZst) zstQueue.push({ ...item, prev: needsModelBackfill ? undefined : prev });
    else plainQueue.push({ ...item, prev: needsModelBackfill ? undefined : prev });
  }

  const totalToScan = plainQueue.length + zstQueue.length;
  const updatedConvStates: Record<string, CodexConvState> = { ...previousStates };
  const allUpdates: ParsedConvUpdate[] = [];
  let pendingCheckpointUpdates: ParsedConvUpdate[] = [];

  if (totalToScan === 0) {
    return {
      updates: allUpdates,
      updatedConvStates,
      diagnostics,
      scannedFilesCount: 0,
      durationMs: Date.now() - t0,
    };
  }

  let scanned = 0;
  let lastCheckpointAt = 0;
  const maybeCheckpoint = () => {
    if (
      onCheckpoint &&
      scanned - lastCheckpointAt >= CHECKPOINT_INTERVAL &&
      pendingCheckpointUpdates.length > 0
    ) {
      lastCheckpointAt = scanned;
      onCheckpoint({
        updates: pendingCheckpointUpdates,
        updatedConvStates: { ...updatedConvStates },
        diagnostics,
      });
      pendingCheckpointUpdates = [];
    }
  };

  // 1. Scan plain .jsonl files first (typically active recent sessions; fast byte-offset incremental)
  if (plainQueue.length > 0) {
    const readBuf = Buffer.allocUnsafe(CHUNK_SIZE);
    for (const item of plainQueue) {
      const { filePath, convKey, stat, prev } = item;
      const canAppend = Boolean(
        prev && !prev.compressed && stat.size >= prev.byteOffset && prev.byteOffset > 0,
      );
      const startOffset = canAppend ? prev!.byteOffset : 0;

      const outcome = streamParsePlainJsonl(
        filePath,
        startOffset,
        stat.size,
        stat.mtimeMs,
        canAppend ? prev!.lastModel : '',
        canAppend ? prev!.hasTur : false,
        canAppend ? prev!.lastTcTotals : undefined,
        readBuf,
      );

      updatedConvStates[convKey] = {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        byteOffset: outcome.nextOffset,
        compressed: false,
        parserVersion: CURRENT_PARSER_VERSION,
        lastModel: outcome.lastModel,
        hasTur: outcome.hasTur,
        lastTcTotals: outcome.lastTcTotals,
      };

      if (outcome.buckets.length > 0) {
        const upd: ParsedConvUpdate = {
          convKey,
          source: 'codex',
          replace: !canAppend,
          buckets: outcome.buckets,
        };
        allUpdates.push(upd);
        pendingCheckpointUpdates.push(upd);
      }

      scanned++;
      if (scanned % 16 === 0) {
        onProgress?.(scanned, totalToScan);
        maybeCheckpoint();
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    }
  }

  // 2. Scan compressed .jsonl.zst archives in parallel (4 libuv C++ Zstd decompression workers)
  if (zstQueue.length > 0) {
    let cursor = 0;
    const workerCount = Math.min(ZSTD_CONCURRENCY, zstQueue.length);

    const runWorker = async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= zstQueue.length) break;
        const { filePath, convKey, stat } = zstQueue[idx];

        const outcome = await streamParseZstJsonl(filePath, stat.mtimeMs);
        updatedConvStates[convKey] = {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          byteOffset: outcome.nextOffset,
          compressed: true,
          parserVersion: CURRENT_PARSER_VERSION,
          lastModel: outcome.lastModel,
          hasTur: outcome.hasTur,
          lastTcTotals: outcome.lastTcTotals,
        };

        if (outcome.buckets.length > 0) {
          const upd: ParsedConvUpdate = {
            convKey,
            source: 'codex',
            replace: true, // Monotonic merge in ledger preserves any existing higher totals
            buckets: outcome.buckets,
          };
          allUpdates.push(upd);
          pendingCheckpointUpdates.push(upd);
        }

        scanned++;
        if (scanned % 12 === 0) {
          onProgress?.(scanned, totalToScan);
          maybeCheckpoint();
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }

  onProgress?.(scanned, totalToScan);

  // Return only the updates not yet flushed via checkpoints (or full list if no checkpoint handler)
  return {
    updates: onCheckpoint ? pendingCheckpointUpdates : allUpdates,
    updatedConvStates,
    diagnostics,
    scannedFilesCount: scanned,
    durationMs: Date.now() - t0,
  };
}
