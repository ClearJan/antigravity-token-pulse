import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { normalizeModelId } from '../shared/pricing.js';
import type { ScanDirDiagnostic, UsageSource } from '../shared/types.js';

export interface ConvBucket {
  /** UTC hour key YYYY-MM-DDTHH */
  h: string;
  /** Normalized model identifier */
  m: string;
  /** Fresh (non-cached) input tokens */
  in: number;
  /** Cache read tokens */
  cr: number;
  /** Cache write tokens */
  cw: number;
  /** Output tokens */
  out: number;
  /** Model call count */
  n: number;
}

export interface ParsedConvUpdate {
  convKey: string;
  source: UsageSource;
  /** When true, replaces stored buckets for convKey; when false, adds deltas */
  replace: boolean;
  buckets: ConvBucket[];
}

export interface AntigravityFileStat {
  mtimeMs: number;
  size: number;
}

export interface AntigravityScanResult {
  updates: ParsedConvUpdate[];
  updatedFileStats: Record<string, AntigravityFileStat>;
  diagnostics: ScanDirDiagnostic[];
  scannedFilesCount: number;
  durationMs: number;
}

export function expandUserPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return trimmed;
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  if (trimmed.toUpperCase().includes('%USERPROFILE%')) {
    return trimmed.replace(/%USERPROFILE%/gi, os.homedir());
  }
  return trimmed;
}

export function toUtcHour(createdAt: unknown, fallbackMs: number): string {
  let ms = NaN;
  if (typeof createdAt === 'string' && createdAt.trim()) {
    ms = Date.parse(createdAt);
  } else if (typeof createdAt === 'number' && Number.isFinite(createdAt)) {
    ms = createdAt > 1e12 ? createdAt : createdAt * 1000;
  }
  if (!Number.isFinite(ms) || ms <= 0) {
    ms = fallbackMs;
  }
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}`;
}

export function safeNonNegInt(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export function looksLikeCodexPath(dirPath: string): boolean {
  const lower = dirPath.toLowerCase();
  return (
    lower.includes('.codex') ||
    lower.endsWith('archived_sessions') ||
    lower.endsWith('/sessions') ||
    lower.endsWith('\\sessions')
  );
}

export function discoverAntigravityBrainDirs(extraScanDirs: string[] = []): string[] {
  const home = os.homedir();
  const candidates: string[] = [];

  const envAppData = process.env.ANTIGRAVITY_APP_DATA_DIR;
  if (envAppData && envAppData.trim()) {
    candidates.push(path.join(envAppData.trim(), 'brain'));
  }

  candidates.push(
    path.join(home, '.gemini', 'antigravity', 'brain'),
    path.join(home, '.gemini', 'antigravity-ide', 'brain'),
    path.join(home, '.gemini', 'antigravity-cli', 'brain'),
  );

  for (const extra of extraScanDirs) {
    const resolved = path.resolve(expandUserPath(extra));
    if (looksLikeCodexPath(resolved)) continue;
    candidates.push(resolved);
    const brainSub = path.join(resolved, 'brain');
    if (path.basename(resolved) !== 'brain' && fs.existsSync(brainSub)) {
      candidates.push(brainSub);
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

function hashConvId(name: string): string {
  return crypto.createHash('sha256').update(name).digest('hex').slice(0, 14);
}

function parseAntigravityTranscript(filePath: string, fallbackMtimeMs: number): ConvBucket[] {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return [];
  }

  const stepMap = new Map<
    string,
    { h: string; m: string; in: number; cr: number; cw: number; out: number }
  >();

  let lineNo = 0;
  let start = 0;
  const len = raw.length;

  while (start < len) {
    let end = raw.indexOf('\n', start);
    if (end === -1) end = len;
    const line = raw.slice(start, end).trim();
    start = end + 1;
    lineNo++;

    if (!line || line[0] !== '{') continue;
    if (!line.includes('tokens') && !line.includes('PLANNER_RESPONSE')) continue;

    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const inputTokens = safeNonNegInt(obj.input_tokens ?? obj.prompt_tokens);
    const cacheReadTokens = safeNonNegInt(
      obj.cache_read_tokens ?? obj.cached_tokens ?? obj.cached_content_token_count,
    );
    const cacheWriteTokens = safeNonNegInt(
      obj.cache_creation_tokens ?? obj.cache_write_tokens,
    );
    const outputTokens = safeNonNegInt(obj.output_tokens ?? obj.completion_tokens);

    const total = inputTokens + cacheReadTokens + cacheWriteTokens + outputTokens;
    if (total <= 0) continue;

    const rawStep = obj.step_index;
    const stepKey =
      typeof rawStep === 'number' && Number.isInteger(rawStep) && rawStep >= 0
        ? String(rawStep)
        : String(lineNo);

    const prev = stepMap.get(stepKey);
    const prevTotal = prev ? prev.in + prev.cr + prev.cw + prev.out : -1;
    if (total >= prevTotal) {
      stepMap.set(stepKey, {
        h: toUtcHour(obj.created_at ?? obj.timestamp, fallbackMtimeMs),
        m: normalizeModelId(typeof obj.model === 'string' ? obj.model : undefined),
        in: inputTokens,
        cr: cacheReadTokens,
        cw: cacheWriteTokens,
        out: outputTokens,
      });
    }
  }

  const bucketMap = new Map<string, ConvBucket>();
  for (const s of stepMap.values()) {
    const k = `${s.h}|${s.m}`;
    let b = bucketMap.get(k);
    if (!b) {
      b = { h: s.h, m: s.m, in: 0, cr: 0, cw: 0, out: 0, n: 0 };
      bucketMap.set(k, b);
    }
    b.in += s.in;
    b.cr += s.cr;
    b.cw += s.cw;
    b.out += s.out;
    b.n += 1;
  }

  return Array.from(bucketMap.values());
}

function findTranscriptInConvDir(convDirPath: string): string | null {
  const candidates = [
    path.join(convDirPath, '.system_generated', 'logs', 'transcript.jsonl'),
    path.join(convDirPath, 'logs', 'transcript.jsonl'),
    path.join(convDirPath, '.system_generated', 'logs', 'transcript_full.jsonl'),
    path.join(convDirPath, 'logs', 'transcript_full.jsonl'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const IGNORED_BRAIN_SUBDIRS = new Set(['tempmediaStorage', '.DS_Store', 'tmp', 'cache']);

export function scanAntigravityTranscripts(
  extraScanDirs: string[],
  previousStats: Record<string, AntigravityFileStat>,
): AntigravityScanResult {
  const t0 = Date.now();
  const brainDirs = discoverAntigravityBrainDirs(extraScanDirs);
  const diagnostics: ScanDirDiagnostic[] = [];
  const updates: ParsedConvUpdate[] = [];
  const updatedFileStats: Record<string, AntigravityFileStat> = { ...previousStats };
  let scannedFilesCount = 0;

  for (const brainDir of brainDirs) {
    let exists = false;
    let convCount = 0;

    try {
      if (fs.existsSync(brainDir) && fs.statSync(brainDir).isDirectory()) {
        exists = true;
        const entries = fs.readdirSync(brainDir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isDirectory() || IGNORED_BRAIN_SUBDIRS.has(entry.name)) continue;

          const transcriptPath = findTranscriptInConvDir(path.join(brainDir, entry.name));
          if (!transcriptPath) continue;

          convCount++;
          let stat: fs.Stats;
          try {
            stat = fs.statSync(transcriptPath);
          } catch {
            continue;
          }

          const prev = previousStats[transcriptPath];
          if (prev && prev.size === stat.size && Math.abs(prev.mtimeMs - stat.mtimeMs) < 1) {
            continue;
          }

          scannedFilesCount++;
          const buckets = parseAntigravityTranscript(transcriptPath, stat.mtimeMs);
          updatedFileStats[transcriptPath] = { mtimeMs: stat.mtimeMs, size: stat.size };

          if (buckets.length > 0) {
            updates.push({
              convKey: `ag:${hashConvId(entry.name)}`,
              source: 'antigravity',
              replace: true,
              buckets,
            });
          }
        }
      }
    } catch {
      // Directory unreadable
    }

    diagnostics.push({
      source: 'antigravity',
      path: brainDir,
      exists,
      conversationCount: convCount,
    });
  }

  return {
    updates,
    updatedFileStats,
    diagnostics,
    scannedFilesCount,
    durationMs: Date.now() - t0,
  };
}
