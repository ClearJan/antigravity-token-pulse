import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AppPreferences, GithubAuthMode, SyncSettingsView } from '../shared/types.js';

export interface StoredConfig {
  schemaVersion: 1;
  deviceId: string;
  deviceName: string;
  extraScanDirs: string[];
  sync: {
    enabled: boolean;
    repo: string;
    branch: string;
    authMode: GithubAuthMode;
    token: string;
    autoSyncMinutes: number;
    lastSyncAt: string | null;
    lastSyncStatus: 'idle' | 'ok' | 'error';
    lastSyncMessage: string;
  };
  preferences: AppPreferences;
}

export interface SaveSettingsInput {
  deviceName?: string;
  extraScanDirs?: string[];
  sync?: {
    enabled?: boolean;
    repo?: string;
    branch?: string;
    authMode?: GithubAuthMode;
    /** Omit or pass undefined to keep existing token; pass "" to clear */
    token?: string;
    autoSyncMinutes?: number;
  };
  preferences?: Partial<AppPreferences>;
}

const DEFAULT_PREFERENCES: AppPreferences = {
  palette: 'claude',
  locale: 'auto',
  showCost: true,
  defaultMetric: 'total',
  defaultRange: '30d',
  sources: {
    antigravity: true,
    codex: true,
  },
};

function sanitizeDeviceId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function generateDefaultDeviceId(): string {
  const plat =
    process.platform === 'darwin'
      ? 'mac'
      : process.platform === 'win32'
        ? 'win'
        : process.platform;
  const hostSlug = sanitizeDeviceId(os.hostname().replace(/\.local$/i, '')).slice(0, 16) || 'host';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${plat}-${hostSlug}-${suffix}`;
}

function generateDefaultDeviceName(): string {
  const host = os.hostname().replace(/\.local$/i, '').trim();
  if (host) return host;
  if (process.platform === 'darwin') return 'Mac';
  if (process.platform === 'win32') return 'Windows PC';
  return 'Linux Machine';
}

export function maskToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.startsWith('github_pat_')
    ? 'github_pat_'
    : trimmed.startsWith('ghp_')
      ? 'ghp_'
      : trimmed.slice(0, 4);
  const tail = trimmed.slice(-4);
  return `${prefix}••••${tail}`;
}

export function atomicWriteJson(filePath: string, data: unknown, secure = false): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmpPath, payload, {
    encoding: 'utf8',
    mode: secure ? 0o600 : 0o644,
  });
  fs.renameSync(tmpPath, filePath);
  if (secure && process.platform !== 'win32') {
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {
      // Ignore chmod failures on exotic filesystems
    }
  }
}

export class ConfigManager {
  private readonly configPath: string;
  private config: StoredConfig;

  constructor(private readonly dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.configPath = path.join(dataDir, 'config.json');
    this.config = this.loadOrInit();
  }

  private loadOrInit(): StoredConfig {
    let parsed: Partial<StoredConfig> | null = null;
    if (fs.existsSync(this.configPath)) {
      try {
        const raw = fs.readFileSync(this.configPath, 'utf8');
        parsed = JSON.parse(raw) as Partial<StoredConfig>;
      } catch {
        parsed = null;
      }
    }

    const merged: StoredConfig = {
      schemaVersion: 1,
      deviceId:
        typeof parsed?.deviceId === 'string' && parsed.deviceId.trim()
          ? sanitizeDeviceId(parsed.deviceId)
          : generateDefaultDeviceId(),
      deviceName:
        typeof parsed?.deviceName === 'string' && parsed.deviceName.trim()
          ? parsed.deviceName.trim()
          : generateDefaultDeviceName(),
      extraScanDirs: Array.isArray(parsed?.extraScanDirs)
        ? parsed.extraScanDirs.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        : [],
      sync: {
        enabled: Boolean(parsed?.sync?.enabled),
        repo: typeof parsed?.sync?.repo === 'string' ? parsed.sync.repo.trim() : '',
        branch:
          typeof parsed?.sync?.branch === 'string' && parsed.sync.branch.trim()
            ? parsed.sync.branch.trim()
            : 'main',
        authMode: parsed?.sync?.authMode === 'gh-cli' ? 'gh-cli' : 'pat',
        token: typeof parsed?.sync?.token === 'string' ? parsed.sync.token.trim() : '',
        autoSyncMinutes:
          typeof parsed?.sync?.autoSyncMinutes === 'number' &&
          [0, 5, 10, 15, 30, 60].includes(parsed.sync.autoSyncMinutes)
            ? parsed.sync.autoSyncMinutes
            : 10,
        lastSyncAt: typeof parsed?.sync?.lastSyncAt === 'string' ? parsed.sync.lastSyncAt : null,
        lastSyncStatus:
          parsed?.sync?.lastSyncStatus === 'ok' || parsed?.sync?.lastSyncStatus === 'error'
            ? parsed.sync.lastSyncStatus
            : 'idle',
        lastSyncMessage:
          typeof parsed?.sync?.lastSyncMessage === 'string' ? parsed.sync.lastSyncMessage : '',
      },
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...(parsed?.preferences ?? {}),
        sources: {
          ...DEFAULT_PREFERENCES.sources,
          ...(parsed?.preferences?.sources ?? {}),
        },
      },
    };

    if (!parsed) {
      atomicWriteJson(this.configPath, merged, true);
    }
    return merged;
  }

  get(): StoredConfig {
    return this.config;
  }

  getDataDir(): string {
    return this.dataDir;
  }

  toSyncSettingsView(): SyncSettingsView {
    const s = this.config.sync;
    return {
      enabled: s.enabled,
      repo: s.repo,
      branch: s.branch,
      authMode: s.authMode,
      hasToken: s.token.length > 0,
      tokenHint: maskToken(s.token),
      autoSyncMinutes: s.autoSyncMinutes,
      lastSyncAt: s.lastSyncAt,
      lastSyncStatus: s.lastSyncStatus,
      lastSyncMessage: s.lastSyncMessage,
    };
  }

  update(input: SaveSettingsInput): StoredConfig {
    const next: StoredConfig = {
      ...this.config,
      deviceName:
        typeof input.deviceName === 'string' && input.deviceName.trim()
          ? input.deviceName.trim().slice(0, 60)
          : this.config.deviceName,
      extraScanDirs: Array.isArray(input.extraScanDirs)
        ? Array.from(
            new Set(
              input.extraScanDirs
                .map((d) => d.trim())
                .filter((d) => d.length > 0),
            ),
          )
        : this.config.extraScanDirs,
      sync: {
        ...this.config.sync,
        ...(input.sync?.enabled !== undefined ? { enabled: Boolean(input.sync.enabled) } : {}),
        ...(input.sync?.repo !== undefined
          ? { repo: input.sync.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '') }
          : {}),
        ...(input.sync?.branch !== undefined
          ? { branch: input.sync.branch.trim() || 'main' }
          : {}),
        ...(input.sync?.authMode === 'pat' || input.sync?.authMode === 'gh-cli'
          ? { authMode: input.sync.authMode }
          : {}),
        ...(input.sync?.token !== undefined ? { token: input.sync.token.trim() } : {}),
        ...(input.sync?.autoSyncMinutes !== undefined
          ? { autoSyncMinutes: Math.max(0, Math.min(60, Math.round(input.sync.autoSyncMinutes))) }
          : {}),
      },
      preferences: {
        ...this.config.preferences,
        ...(input.preferences ?? {}),
        sources: {
          ...this.config.preferences.sources,
          ...(input.preferences?.sources ?? {}),
        },
      },
    };

    this.config = next;
    atomicWriteJson(this.configPath, next, true);
    return next;
  }

  recordSyncStatus(status: 'ok' | 'error', message: string, syncedAt?: string): void {
    this.config = {
      ...this.config,
      sync: {
        ...this.config.sync,
        lastSyncStatus: status,
        lastSyncMessage: message,
        lastSyncAt: status === 'ok' ? (syncedAt ?? new Date().toISOString()) : this.config.sync.lastSyncAt,
      },
    };
    atomicWriteJson(this.configPath, this.config, true);
  }
}
