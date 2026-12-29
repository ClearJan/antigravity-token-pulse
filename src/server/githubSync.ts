import crypto from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import type {
  DeviceMeta,
  GithubAuthMode,
  MonthlyDeviceFile,
  SyncActionResult,
  TestGithubResult,
} from '../shared/types.js';
import type { ConfigManager } from './config.js';
import {
  hashBuckets,
  mergeMonthlyFilesMonotonic,
  type UsageLedger,
} from './ledger.js';

const GITHUB_API = 'https://api.github.com';
const USER_AGENT = 'antigravity-token-pulse/2.1.1';

function findGhExecutable(): string {
  const candidates =
    process.platform === 'win32'
      ? [
          'gh',
          'C:\\Program Files\\GitHub CLI\\gh.exe',
          'C:\\Program Files (x86)\\GitHub CLI\\gh.exe',
        ]
      : ['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh', '/usr/bin/gh'];

  for (const bin of candidates) {
    if (bin === 'gh') return bin;
    if (fs.existsSync(bin)) return bin;
  }
  return 'gh';
}

export function resolveGhCliToken(): { token: string | null; error?: string } {
  const bins =
    process.platform === 'win32'
      ? [
          'gh',
          'C:\\Program Files\\GitHub CLI\\gh.exe',
          'C:\\Program Files (x86)\\GitHub CLI\\gh.exe',
        ]
      : ['gh', '/opt/homebrew/bin/gh', '/usr/local/bin/gh', '/usr/bin/gh'];

  let lastErr = '';
  for (const bin of bins) {
    if (bin !== 'gh' && !fs.existsSync(bin)) continue;
    try {
      const out = execFileSync(bin, ['auth', 'token'], {
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      if (out) return { token: out };
    } catch (err) {
      const e = err as NodeJS.ErrnoException & { stderr?: string };
      if (e.code === 'ENOENT') {
        lastErr = 'GitHub CLI (gh) not found in PATH.';
        continue;
      }
      const stderr = typeof e.stderr === 'string' ? e.stderr.trim() : '';
      return {
        token: null,
        error:
          stderr ||
          'GitHub CLI (gh) is not logged in. Run "gh auth login" in terminal, or switch to PAT mode.',
      };
    }
  }
  return {
    token: null,
    error:
      lastErr ||
      `GitHub CLI (${findGhExecutable()}) not available. Install gh or switch to Fine-grained PAT mode.`,
  };
}

function parseRepo(repo: string): { owner: string; name: string } | null {
  const cleaned = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], name: parts[1] };
}

function buildHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': USER_AGENT,
  };
}

async function ghFetch(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        ...buildHeaders(token),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

interface GitTreeItem {
  path: string;
  type: 'blob' | 'tree';
  sha: string;
}

interface GitHubContentResponse {
  sha: string;
  content?: string;
  encoding?: string;
}

function encodePath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function fetchRepoFileJson<T>(
  owner: string,
  name: string,
  branch: string,
  repoPath: string,
  token: string,
): Promise<{ data: T; sha: string } | null> {
  const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encodePath(repoPath)}?ref=${encodeURIComponent(branch)}`;
  const res = await ghFetch(url, token);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`GitHub GET ${repoPath} failed (${res.status})`);
  }
  const payload = (await res.json()) as GitHubContentResponse;
  if (!payload.content) return null;
  const decoded = Buffer.from(payload.content.replace(/\n/g, ''), 'base64').toString('utf8');
  return {
    data: JSON.parse(decoded) as T,
    sha: payload.sha,
  };
}

async function putRepoFileJson(
  owner: string,
  name: string,
  branch: string,
  repoPath: string,
  data: unknown,
  message: string,
  token: string,
  existingSha?: string,
): Promise<{ sha: string }> {
  const url = `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contents/${encodePath(repoPath)}`;
  const contentB64 = Buffer.from(JSON.stringify(data, null, 2) + '\n', 'utf8').toString('base64');

  const body: Record<string, unknown> = {
    message,
    content: contentB64,
    branch,
  };
  if (existingSha) {
    body.sha = existingSha;
  }

  const res = await ghFetch(url, token, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`GitHub PUT ${repoPath} failed (${res.status}): ${errText.slice(0, 200)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const json = (await res.json()) as { content?: { sha?: string } };
  return { sha: json.content?.sha ?? '' };
}

export async function testGithubConnection(
  repo: string,
  branch: string,
  token: string,
  authMode: GithubAuthMode = 'pat',
): Promise<TestGithubResult> {
  const parsed = parseRepo(repo);
  if (!parsed) {
    return {
      ok: false,
      message: 'Invalid repository format. Expected "owner/repo".',
    };
  }

  let effectiveToken = token.trim();
  if (authMode === 'gh-cli') {
    const resolved = resolveGhCliToken();
    if (!resolved.token) {
      return { ok: false, message: resolved.error || 'GitHub CLI authentication unavailable.' };
    }
    effectiveToken = resolved.token;
  }

  if (!effectiveToken) {
    return {
      ok: false,
      message: 'Missing GitHub Personal Access Token.',
    };
  }

  try {
    const repoUrl = `${GITHUB_API}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.name)}`;
    const res = await ghFetch(repoUrl, effectiveToken);

    if (res.status === 401) {
      return { ok: false, message: 'Authentication failed (401). Check your GitHub PAT.' };
    }
    if (res.status === 403) {
      return {
        ok: false,
        message: 'Access forbidden (403). Ensure your Fine-grained PAT grants Contents: Read & write to this repository.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        message: 'Repository not found (404). Verify "owner/repo" exists and your PAT has access to it.',
      };
    }
    if (!res.ok) {
      return { ok: false, message: `GitHub API returned HTTP ${res.status}.` };
    }

    const repoData = (await res.json()) as {
      full_name: string;
      private: boolean;
      default_branch: string;
      permissions?: { push?: boolean };
    };

    if (repoData.permissions && repoData.permissions.push === false) {
      return {
        ok: false,
        message: 'Token only has read access. Please enable Contents: Read and write permission.',
        repoFullName: repoData.full_name,
        isPrivate: repoData.private,
        defaultBranch: repoData.default_branch,
      };
    }

    const targetBranch = branch.trim() || repoData.default_branch || 'main';
    const treeUrl = `${GITHUB_API}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.name)}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`;
    const treeRes = await ghFetch(treeUrl, effectiveToken);

    const remoteDevices = new Set<string>();
    if (treeRes.ok) {
      const treeData = (await treeRes.json()) as { tree?: GitTreeItem[] };
      for (const item of treeData.tree ?? []) {
        const m = /^data\/([^/]+)\//.exec(item.path);
        if (m) remoteDevices.add(m[1]);
      }
    }

    return {
      ok: true,
      message: repoData.private
        ? `Connected to private repo ${repoData.full_name} (${remoteDevices.size} synced device${remoteDevices.size === 1 ? '' : 's'}).`
        : `Connected to ${repoData.full_name} (warning: repo is public; a private repo is recommended).`,
      repoFullName: repoData.full_name,
      isPrivate: repoData.private,
      defaultBranch: repoData.default_branch,
      remoteDeviceCount: remoteDevices.size,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Network error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function syncWithGithub(
  configManager: ConfigManager,
  ledger: UsageLedger,
): Promise<SyncActionResult> {
  const cfg = configManager.get();
  const syncedAt = new Date().toISOString();

  if (!cfg.sync.repo) {
    const msg = 'GitHub sync is not configured. Open Settings to set your private repository.';
    return { ok: false, message: msg, pulledFiles: 0, pushedFiles: 0, remoteDevices: 0, syncedAt };
  }

  let token = cfg.sync.token;
  if (cfg.sync.authMode === 'gh-cli') {
    const resolved = resolveGhCliToken();
    if (!resolved.token) {
      const msg = resolved.error || 'GitHub CLI (gh) authentication failed.';
      configManager.recordSyncStatus('error', msg);
      return { ok: false, message: msg, pulledFiles: 0, pushedFiles: 0, remoteDevices: 0, syncedAt };
    }
    token = resolved.token;
  } else if (!token) {
    const msg = 'Missing GitHub Personal Access Token. Open Settings to add a token or use gh CLI mode.';
    return { ok: false, message: msg, pulledFiles: 0, pushedFiles: 0, remoteDevices: 0, syncedAt };
  }

  const parsed = parseRepo(cfg.sync.repo);
  if (!parsed) {
    const msg = 'Invalid GitHub repository format (expected owner/repo).';
    configManager.recordSyncStatus('error', msg);
    return { ok: false, message: msg, pulledFiles: 0, pushedFiles: 0, remoteDevices: 0, syncedAt };
  }

  const branch = cfg.sync.branch || 'main';

  try {
    // 1. Complete local scan (Antigravity + Codex) before pushing
    await ledger.refreshLocalSmart(cfg.extraScanDirs, cfg.preferences.sources, true);

    // 2. Pull remote tree listing (1 API call)
    const treeUrl = `${GITHUB_API}/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.name)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
    const treeRes = await ghFetch(treeUrl, token);

    const remoteTreeMap = new Map<string, string>(); // repoPath -> blob sha
    const remoteDeviceIds = new Set<string>();

    if (treeRes.ok) {
      const treeJson = (await treeRes.json()) as { tree?: GitTreeItem[] };
      for (const item of treeJson.tree ?? []) {
        if (item.type !== 'blob') continue;
        if (!item.path.startsWith('data/')) continue;
        remoteTreeMap.set(item.path, item.sha);
        const match = /^data\/([^/]+)\//.exec(item.path);
        if (match) remoteDeviceIds.add(match[1]);
      }
    } else if (treeRes.status !== 404 && treeRes.status !== 409) {
      // 404/409 occur when the private repo is brand new and empty — safe to proceed and push!
      const msg =
        treeRes.status === 401
          ? 'GitHub token rejected (401).'
          : treeRes.status === 403
            ? 'GitHub permission denied (403). Check Contents read/write scope.'
            : `GitHub tree fetch failed (${treeRes.status}).`;
      configManager.recordSyncStatus('error', msg);
      return { ok: false, message: msg, pulledFiles: 0, pushedFiles: 0, remoteDevices: 0, syncedAt };
    }

    // 3. Download ONLY files whose SHA changed since last pull
    const cachedShas = ledger.getRemoteShas();
    let pulledFiles = 0;

    for (const [repoPath, sha] of remoteTreeMap.entries()) {
      if (cachedShas[repoPath] === sha) continue;

      const monthMatch = /^data\/([^/]+)\/(\d{4}-\d{2})\.json$/.exec(repoPath);
      const metaMatch = /^data\/([^/]+)\/meta\.json$/.exec(repoPath);
      if (!monthMatch && !metaMatch) continue;

      if (monthMatch) {
        const [, devId, month] = monthMatch;
        const fetched = await fetchRepoFileJson<MonthlyDeviceFile>(
          parsed.owner,
          parsed.name,
          branch,
          repoPath,
          token,
        );
        if (fetched && fetched.data && Array.isArray(fetched.data.buckets)) {
          ledger.saveRemoteMonthlyFile(devId, month, fetched.data);
          ledger.setRemoteSha(repoPath, fetched.sha || sha);
          pulledFiles++;
        }
      } else if (metaMatch) {
        const [, devId] = metaMatch;
        const fetched = await fetchRepoFileJson<DeviceMeta>(
          parsed.owner,
          parsed.name,
          branch,
          repoPath,
          token,
        );
        if (fetched && fetched.data && fetched.data.deviceId) {
          ledger.saveRemoteDeviceMeta(devId, fetched.data);
          ledger.setRemoteSha(repoPath, fetched.sha || sha);
          pulledFiles++;
        }
      }
    }

    // 4. Build current device's monotonic monthly files & push ONLY changed months
    const localMonths = ledger.buildLocalMonthlyFiles(cfg);
    const pushState = ledger.getPushState();
    let pushedFiles = 0;

    for (const [month, monthlyFile] of localMonths.entries()) {
      const contentHash = hashBuckets(monthlyFile.buckets);
      const repoPath = `data/${cfg.deviceId}/${month}.json`;
      const remoteExists = remoteTreeMap.has(repoPath);

      if (remoteExists && pushState.monthHashes[month] === contentHash) {
        continue;
      }

      let shaToUse = remoteTreeMap.get(repoPath);
      let fileToPush = monthlyFile;

      try {
        const putRes = await putRepoFileJson(
          parsed.owner,
          parsed.name,
          branch,
          repoPath,
          fileToPush,
          `sync(${cfg.deviceId}): update ${month} token metrics`,
          token,
          shaToUse,
        );
        ledger.saveRemoteMonthlyFile(cfg.deviceId, month, fileToPush);
        ledger.recordPushedMonth(month, contentHash);
        if (putRes.sha) ledger.setRemoteSha(repoPath, putRes.sha);
        pushedFiles++;
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 409 || status === 422) {
          // Conflict: fetch latest remote file, merge monotonically, retry once
          const latest = await fetchRepoFileJson<MonthlyDeviceFile>(
            parsed.owner,
            parsed.name,
            branch,
            repoPath,
            token,
          );
          fileToPush = mergeMonthlyFilesMonotonic(monthlyFile, latest?.data ?? null);
          const putRes = await putRepoFileJson(
            parsed.owner,
            parsed.name,
            branch,
            repoPath,
            fileToPush,
            `sync(${cfg.deviceId}): merge ${month} token metrics`,
            token,
            latest?.sha,
          );
          ledger.saveRemoteMonthlyFile(cfg.deviceId, month, fileToPush);
          ledger.recordPushedMonth(month, hashBuckets(fileToPush.buckets));
          if (putRes.sha) ledger.setRemoteSha(repoPath, putRes.sha);
          pushedFiles++;
        } else {
          throw err;
        }
      }
    }

    // 5. Push device meta.json if new, name changed, or data pushed
    const metaPayload: DeviceMeta = {
      deviceId: cfg.deviceId,
      deviceName: cfg.deviceName,
      platform: process.platform,
      lastSyncAt: syncedAt,
      pluginVersion: '2.1.1',
    };
    const metaRepoPath = `data/${cfg.deviceId}/meta.json`;
    const metaFingerprint = crypto
      .createHash('sha256')
      .update(`${metaPayload.deviceName}|${metaPayload.platform}|${metaPayload.pluginVersion}`)
      .digest('hex')
      .slice(0, 12);

    if (pushedFiles > 0 || !remoteTreeMap.has(metaRepoPath) || pushState.metaHash !== metaFingerprint) {
      const existingMetaSha = remoteTreeMap.get(metaRepoPath);
      try {
        const putRes = await putRepoFileJson(
          parsed.owner,
          parsed.name,
          branch,
          metaRepoPath,
          metaPayload,
          `sync(${cfg.deviceId}): update device metadata`,
          token,
          existingMetaSha,
        );
        ledger.recordPushedMeta(metaFingerprint);
        if (putRes.sha) ledger.setRemoteSha(metaRepoPath, putRes.sha);
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 409 || status === 422) {
          const latestMeta = await fetchRepoFileJson<DeviceMeta>(
            parsed.owner,
            parsed.name,
            branch,
            metaRepoPath,
            token,
          );
          const putRes = await putRepoFileJson(
            parsed.owner,
            parsed.name,
            branch,
            metaRepoPath,
            metaPayload,
            `sync(${cfg.deviceId}): update device metadata`,
            token,
            latestMeta?.sha,
          );
          ledger.recordPushedMeta(metaFingerprint);
          if (putRes.sha) ledger.setRemoteSha(metaRepoPath, putRes.sha);
        }
      }
    }

    remoteDeviceIds.add(cfg.deviceId);
    const summaryMsg = `Synced · ${pulledFiles} pulled, ${pushedFiles} pushed · ${remoteDeviceIds.size} device${remoteDeviceIds.size === 1 ? '' : 's'}`;
    configManager.recordSyncStatus('ok', summaryMsg, syncedAt);

    return {
      ok: true,
      message: summaryMsg,
      pulledFiles,
      pushedFiles,
      remoteDevices: remoteDeviceIds.size,
      syncedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    configManager.recordSyncStatus('error', msg);
    return {
      ok: false,
      message: msg,
      pulledFiles: 0,
      pushedFiles: 0,
      remoteDevices: 0,
      syncedAt,
    };
  }
}
