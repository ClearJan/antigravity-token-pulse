import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('End-to-end v2.0: Antigravity + Codex streaming, incremental byte-offset, archive dedup, multi-device merge, and PNG card', async () => {
  const rootTmp = makeTmpDir('token-pulse-v2-test-');
  const dataDir = path.join(rootTmp, 'plugin-data');
  const fakeBrain = path.join(rootTmp, 'fake-brain');
  const fakeCodex = path.join(rootTmp, 'fake-.codex');
  const fakeCodexSessions = path.join(fakeCodex, 'sessions', '2026', '12', '29');
  const fakeCodexArchived = path.join(fakeCodex, 'archived_sessions');

  const conv1Logs = path.join(fakeBrain, 'conv-aaa-111', '.system_generated', 'logs');
  const conv2Logs = path.join(fakeBrain, 'conv-bbb-222', '.system_generated', 'logs');
  fs.mkdirSync(conv1Logs, { recursive: true });
  fs.mkdirSync(conv2Logs, { recursive: true });
  fs.mkdirSync(fakeCodexSessions, { recursive: true });
  fs.mkdirSync(fakeCodexArchived, { recursive: true });

  // 1. Antigravity transcripts (DONE + CANCELED + duplicate step_index + partial trailing line)
  fs.writeFileSync(
    path.join(conv1Logs, 'transcript.jsonl'),
    [
      JSON.stringify({ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-28T16:30:00Z', content: 'hi' }),
      JSON.stringify({
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-12-28T16:30:05Z',
        model: 'gemini-4-neon-xhigh',
        input_tokens: 20000,
        cache_read_tokens: 80000,
        output_tokens: 2500,
      }),
      JSON.stringify({
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-12-28T16:30:04Z',
        model: 'gemini-4-neon-xhigh',
        input_tokens: 100,
        cache_read_tokens: 0,
        output_tokens: 50,
      }),
      JSON.stringify({
        step_index: 2,
        type: 'PLANNER_RESPONSE',
        status: 'CANCELED',
        created_at: '2026-12-29T06:15:00Z',
        model: 'gemini-4-carbon-high',
        input_tokens: 5000,
        cache_read_tokens: 40000,
        output_tokens: 1200,
      }),
      '{"partial_corrupted_line":',
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(conv2Logs, 'transcript.jsonl'),
    JSON.stringify({
      step_index: 1,
      type: 'PLANNER_RESPONSE',
      status: 'DONE',
      created_at: '2026-12-27T10:00:00Z',
      model: 'claude-sonnet-4-5',
      input_tokens: 10000,
      cache_read_tokens: 50000,
      output_tokens: 3000,
    }) + '\n',
    'utf8',
  );

  // 2. Codex rollout file: includes turn_context, giant >140KB base64 line, TUR with missing model (fallback to turn_context), and TUR with explicit model
  const codexUuid1 = '01a2c293-07b9-7c51-94ca-c54e1d1ce62e';
  const codexFile1 = path.join(fakeCodexSessions, `rollout-2026-12-29T10-00-00-${codexUuid1}.jsonl`);
  const giantLine = JSON.stringify({
    timestamp: '2026-12-29T02:00:01Z',
    type: 'response_item',
    payload: { type: 'message', blob: 'A'.repeat(150_000) },
  });
  fs.writeFileSync(
    codexFile1,
    [
      JSON.stringify({ timestamp: '2026-12-29T02:00:00Z', type: 'turn_context', payload: { model: 'gpt-6.2-astra' } }),
      giantLine,
      // TUR without payload.model -> should inherit 'gpt-6.2-astra' from turn_context!
      // input_tokens=100000 includes cached_input_tokens=80000 -> fresh_in=20000, cr=80000, out=5000 -> total=105000 (NOT 185000!)
      JSON.stringify({
        timestamp: '2026-12-29T02:00:05Z',
        type: 'token_usage_record',
        payload: {
          response_id: 'resp_001',
          usage: {
            input_tokens: 100000,
            cached_input_tokens: 80000,
            cache_write_input_tokens: 0,
            output_tokens: 5000,
            reasoning_output_tokens: 1200,
            total_tokens: 105000,
          },
        },
      }),
      // Matching token_count should be ignored because file uses token_usage_record
      JSON.stringify({
        timestamp: '2026-12-29T02:00:06Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            total_token_usage: {
              input_tokens: 100000,
              cached_input_tokens: 80000,
              cache_write_input_tokens: 0,
              output_tokens: 5000,
              total_tokens: 105000,
            },
          },
        },
      }),
    ].join('\n') + '\n',
    'utf8',
  );

  // Older Codex rollout with ONLY token_count (including duplicate consecutive total_token_usage AND non-monotonic compaction reset)
  const codexUuid2 = '01a2c293-07b9-7c51-94ca-c54e1d1ce62f';
  const codexFile2 = path.join(fakeCodexSessions, `rollout-2026-12-29T11-00-00-${codexUuid2}.jsonl`);
  fs.writeFileSync(
    codexFile2,
    [
      JSON.stringify({ timestamp: '2026-12-29T03:00:00Z', type: 'turn_context', payload: { model: 'gpt-6.3-astra' } }),
      JSON.stringify({
        timestamp: '2026-12-29T03:00:10Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: { total_token_usage: { input_tokens: 50000, cached_input_tokens: 40000, output_tokens: 1000 } },
        },
      }),
      // Duplicate broadcast -> must contribute 0!
      JSON.stringify({
        timestamp: '2026-12-29T03:00:11Z',
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: { total_token_usage: { input_tokens: 50000, cached_input_tokens: 40000, output_tokens: 1000 } },
        },
      }),
    ].join('\n') + '\n',
    'utf8',
  );

  // 2c. Compressed .jsonl.zst Codex archive from July 2026 (tests native Zstd streaming decompression & backfill!)
  const fakeCodexJuly = path.join(fakeCodex, 'sessions', '2026', '07', '15');
  fs.mkdirSync(fakeCodexJuly, { recursive: true });
  const codexUuid3 = '019f0001-07b9-7c51-94ca-c54e1d1ce777';
  const codexZstFile = path.join(fakeCodexJuly, `rollout-2026-07-15T12-00-00-${codexUuid3}.jsonl.zst`);
  const zstPayload = [
    JSON.stringify({ timestamp: '2026-07-15T04:00:00Z', type: 'turn_context', payload: { model: 'gpt-5.6-luna' } }),
    JSON.stringify({
      timestamp: '2026-07-15T04:00:10Z',
      type: 'token_usage_record',
      payload: {
        response_id: 'resp_july_01',
        usage: { input_tokens: 200000, cached_input_tokens: 180000, output_tokens: 10000, total_tokens: 210000 },
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(codexZstFile, zlib.zstdCompressSync(Buffer.from(zstPayload, 'utf8')));

  // 3. Seed legacy v1 remote Windows file (no 's' field -> must default to 'antigravity')
  const remoteWinDir = path.join(dataDir, 'remote-cache', 'win-desktop-999');
  fs.mkdirSync(remoteWinDir, { recursive: true });
  fs.writeFileSync(
    path.join(remoteWinDir, 'meta.json'),
    JSON.stringify({
      deviceId: 'win-desktop-999',
      deviceName: 'Win-Workstation',
      platform: 'win32',
      lastSyncAt: '2026-12-29T12:00:00Z',
      pluginVersion: '1.1.0',
    }),
  );
  fs.writeFileSync(
    path.join(remoteWinDir, '2026-12.json'),
    JSON.stringify({
      schemaVersion: 1,
      deviceId: 'win-desktop-999',
      deviceName: 'Win-Workstation',
      platform: 'win32',
      month: '2026-12',
      updatedAt: '2026-12-29T12:00:00Z',
      buckets: [
        { h: '2026-12-29T07', m: 'gemini-4-neon-xhigh', in: 30000, cr: 120000, cw: 0, out: 4500, n: 4, c: 2 },
      ],
    }),
  );

  const serverScript = path.resolve('dist/server.mjs');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverScript, `--data-dir=${dataDir}`],
    env: {
      ...process.env,
      HOME: path.join(rootTmp, 'isolated-home'),
      USERPROFILE: path.join(rootTmp, 'isolated-home'),
      ANTIGRAVITY_APP_DATA_DIR: path.join(rootTmp, 'isolated-app'),
      CODEX_HOME: fakeCodex,
    },
  });

  const client = new Client({ name: 'token-pulse-v2-client', version: '2.0.0' });

  try {
    await client.connect(transport);

    // Configure fakeBrain via app_save_settings (fakeCodex is auto-discovered via CODEX_HOME)
    await client.callTool({
      name: 'app_save_settings',
      arguments: {
        deviceName: 'Test-MacBook',
        extraScanDirs: [fakeBrain],
        sync: {
          enabled: true,
          repo: 'alice/token-sync-private',
          branch: 'main',
          authMode: 'pat',
          token: 'test_token_fixture_11ABCDEF1234567890SECRET9876',
        },
        preferences: { palette: 'claude', locale: 'zh', showCost: true, sources: { antigravity: true, codex: true } },
        timeZone: 'Asia/Shanghai',
      },
    });

    // Wait via get_usage_summary (awaits Codex scan completion cleanly)
    const sumRes = await client.callTool({
      name: 'get_usage_summary',
      arguments: { range: '30d', timeZone: 'Asia/Shanghai' },
    });
    assert.ok(sumRes.content[0].text.includes('Antigravity'), 'summary lists Antigravity source');
    assert.ok(sumRes.content[0].text.includes('Codex'), 'summary lists Codex source');

    // Fetch full dashboard payload
    const dashRes = await client.callTool({
      name: 'app_get_dashboard',
      arguments: { range: '30d', timeZone: 'Asia/Shanghai' },
    });
    const payload = dashRes.structuredContent;

    // Antigravity: local (211700) + remote Win (154500) = 366200
    // Codex: file1 (105000) + file2 (51000) + July .jsonl.zst (210000) = 366000
    // Combined all-time total = 732,200!
    assert.equal(payload.kpis.allTime.totalTokens, 732200, 'Combined Antigravity + Codex (.jsonl + .jsonl.zst) + Mac + Win total must be exact');
    assert.equal(
      payload.kpis.allTime.nonCacheTokens,
      20000 + 2500 + 5000 + 1200 + 10000 + 3000 + 30000 + 4500 + 20000 + 5000 + 10000 + 1000 + 20000 + 10000,
    );
    assert.equal(payload.sources.length, 2, 'must expose both Antigravity and Codex sources');

    // Verify July .jsonl.zst landed on 2026-07-15 in heatmapDays!
    const july15 = payload.heatmapDays.find((d) => d.date === '2026-07-15');
    assert.ok(july15 && july15.totalTokens === 210000, 'July .jsonl.zst must populate 2026-07-15 accurately');

    // Verify turn_context model fallback worked for Codex file1
    const astra62 = payload.models.find((m) => m.modelId === 'gpt-6.2-astra');
    assert.ok(astra62, 'Codex turn_context model fallback (gpt-6.2-astra) must work');
    assert.equal(astra62.totalTokens, 105000);

    // 4. Test incremental byte-offset append on Codex file1 (adds 1 new TUR of 22,000 tokens)
    fs.appendFileSync(
      codexFile1,
      JSON.stringify({
        timestamp: '2026-12-29T02:10:00Z',
        type: 'token_usage_record',
        payload: {
          model: 'gpt-6.3-astra',
          response_id: 'resp_002',
          usage: { input_tokens: 20000, cached_input_tokens: 15000, output_tokens: 2000, total_tokens: 22000 },
        },
      }) + '\n',
      'utf8',
    );
    await client.callTool({ name: 'get_usage_summary', arguments: { range: '30d' } });
    const afterAppend = (await client.callTool({ name: 'app_get_dashboard', arguments: { range: '30d', timeZone: 'Asia/Shanghai' } })).structuredContent;
    assert.equal(afterAppend.kpis.allTime.totalTokens, 754200, 'Byte-offset incremental append must add exactly +22,000');

    // 5. Test compressing codexFile1 (.jsonl -> .jsonl.zst) AND moving to archived_sessions/ -> MUST produce 0 double-counting!
    const compressedArchivePath = path.join(fakeCodexArchived, path.basename(codexFile1) + '.zst');
    fs.writeFileSync(compressedArchivePath, zlib.zstdCompressSync(fs.readFileSync(codexFile1)));
    fs.rmSync(codexFile1);
    await client.callTool({ name: 'get_usage_summary', arguments: { range: '30d' } });
    const afterArchive = (await client.callTool({ name: 'app_get_dashboard', arguments: { range: '30d', timeZone: 'Asia/Shanghai' } })).structuredContent;
    assert.equal(afterArchive.kpis.allTime.totalTokens, 754200, 'Compressing & archiving a Codex rollout to .jsonl.zst must produce 0 double-counting');

    // 6. Test sourceFilter = 'codex' isolates Codex cleanly
    const codexOnly = (await client.callTool({
      name: 'app_get_dashboard',
      arguments: { range: 'all', sourceFilter: 'codex', timeZone: 'Asia/Shanghai' },
    })).structuredContent;
    assert.equal(codexOnly.kpis.allTime.totalTokens, 388000, 'Codex-only filter must equal 156k + 210k + 22k = 388k');

    // 7. Deletion survival: delete BOTH fakeBrain and fakeCodex -> ledger must preserve all 754,200 tokens!
    fs.rmSync(fakeBrain, { recursive: true, force: true });
    fs.rmSync(fakeCodex, { recursive: true, force: true });
    const afterDelete = (await client.callTool({ name: 'open_dashboard', arguments: {} })).structuredContent;
    assert.equal(afterDelete.kpis.allTime.totalTokens, 754200, 'Persistent v2 ledger must preserve both Antigravity & Codex history after deletion');
    assert.ok(!JSON.stringify(afterDelete).includes('11ABCDEF1234567890SECRET'), 'PAT never leaks');

    // 8. Share card PNG save validation
    const valid1x1PngB64 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const goodPngRes = await client.callTool({
      name: 'app_save_share_card',
      arguments: { pngBase64: valid1x1PngB64, filename: 'test-v2-card.png' },
    });
    assert.equal(goodPngRes.structuredContent.ok, true);
    assert.ok(fs.existsSync(goodPngRes.structuredContent.filePath));
    fs.rmSync(goodPngRes.structuredContent.filePath, { force: true });
  } finally {
    await client.close();
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});

test('v2.1.1: long & >128KB turn_context model extraction + zero-double-count unknown backfill across local and self-remote cache', async () => {
  const rootTmp = makeTmpDir('token-pulse-v211-test-');
  const dataDir = path.join(rootTmp, 'plugin-data');
  const fakeCodex = path.join(rootTmp, 'fake-.codex');
  const octDir = path.join(fakeCodex, 'sessions', '2026', '10', '15');
  fs.mkdirSync(octDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  // File A: long turn_context (>8KB before "model", includes escaped \"model\":\"fake\" inside instructions)
  const uuidA = '019a0001-07b9-7c51-94ca-c54e1d1ce801';
  const fileA = path.join(octDir, `rollout-2026-10-15T08-00-00-${uuidA}.jsonl.zst`);
  const payloadA = [
    JSON.stringify({
      timestamp: '2026-10-15T08:00:00Z',
      type: 'turn_context',
      payload: {
        base_instructions: 'Example JSON: {"model":"fake-inside-prompt"} ' + 'X'.repeat(9000),
        model: 'gpt-6-astra',
      },
    }),
    JSON.stringify({
      timestamp: '2026-10-15T08:05:00Z',
      type: 'token_usage_record',
      payload: {
        response_id: 'resp_oct_a',
        usage: { input_tokens: 500000, cached_input_tokens: 450000, output_tokens: 10000, total_tokens: 510000 },
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(fileA, zlib.zstdCompressSync(Buffer.from(payloadA, 'utf8')));

  // File B: giant >145KB turn_context line where "model" sits past 140KB!
  const uuidB = '019a0002-07b9-7c51-94ca-c54e1d1ce802';
  const fileB = path.join(octDir, `rollout-2026-10-15T08-30-00-${uuidB}.jsonl.zst`);
  const payloadB = [
    JSON.stringify({
      timestamp: '2026-10-15T08:30:00Z',
      type: 'turn_context',
      payload: {
        developer_instructions: 'Notice escaped {"model":"ignored-prompt"} ' + 'Y'.repeat(142_000),
        model: 'gpt-6.1-sol',
      },
    }),
    JSON.stringify({
      timestamp: '2026-10-15T08:35:00Z',
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: { total_token_usage: { input_tokens: 300000, cached_input_tokens: 260000, output_tokens: 5000 } },
      },
    }),
  ].join('\n') + '\n';
  fs.writeFileSync(fileB, zlib.zstdCompressSync(Buffer.from(payloadB, 'utf8')));

  // File C: genuinely has NO model line at all in the SAME UTC hour (tests partial backfill without double-counting!)
  const uuidC = '019a0003-07b9-7c51-94ca-c54e1d1ce803';
  const fileC = path.join(octDir, `rollout-2026-10-15T08-45-00-${uuidC}.jsonl.zst`);
  const payloadC = JSON.stringify({
    timestamp: '2026-10-15T08:45:00Z',
    type: 'token_usage_record',
    payload: {
      response_id: 'resp_oct_c',
      usage: { input_tokens: 20000, cached_input_tokens: 10000, output_tokens: 1000, total_tokens: 21000 },
    },
  }) + '\n';
  fs.writeFileSync(fileC, zlib.zstdCompressSync(Buffer.from(payloadC, 'utf8')));

  const statA = fs.statSync(fileA);
  const statB = fs.statSync(fileB);
  const statC = fs.statSync(fileC);

  // Seed pre-v2.1.1 state: all 3 files previously cached at parserVersion 1 with 'unknown' model
  // AND self-device remote-cache also has the stale v2.1.0 'unknown' monthly file!
  const selfDeviceId = 'win-test-backfill';
  fs.writeFileSync(
    path.join(dataDir, 'config.json'),
    JSON.stringify({
      schemaVersion: 1,
      deviceId: selfDeviceId,
      deviceName: 'Test-Win',
      extraScanDirs: [],
      sync: { enabled: false, repo: '', branch: 'main', authMode: 'pat', token: '', autoSyncMinutes: 10 },
      preferences: { palette: 'claude', locale: 'en', showCost: true, defaultMetric: 'total', defaultRange: 'all', sources: { antigravity: true, codex: true } },
    }),
  );
  fs.writeFileSync(
    path.join(dataDir, 'local-ledger.json'),
    JSON.stringify({
      schemaVersion: 2,
      conversations: {
        [`codex:${uuidA}`]: { s: 'codex', b: [{ h: '2026-10-15T08', m: 'unknown', in: 50000, cr: 450000, cw: 0, out: 10000, n: 1 }] },
        [`codex:${uuidB}`]: { s: 'codex', b: [{ h: '2026-10-15T08', m: 'unknown', in: 40000, cr: 260000, cw: 0, out: 5000, n: 1 }] },
        [`codex:${uuidC}`]: { s: 'codex', b: [{ h: '2026-10-15T08', m: 'unknown', in: 10000, cr: 10000, cw: 0, out: 1000, n: 1 }] },
      },
    }),
  );
  fs.writeFileSync(
    path.join(dataDir, 'scan-cache.json'),
    JSON.stringify({
      schemaVersion: 2,
      antigravityFiles: {},
      codexConvs: {
        [`codex:${uuidA}`]: { mtimeMs: statA.mtimeMs, size: statA.size, byteOffset: 100, compressed: true, lastModel: '', hasTur: true },
        [`codex:${uuidB}`]: { mtimeMs: statB.mtimeMs, size: statB.size, byteOffset: 100, compressed: true, lastModel: '', hasTur: false },
        [`codex:${uuidC}`]: { mtimeMs: statC.mtimeMs, size: statC.size, byteOffset: 100, compressed: true, lastModel: '', hasTur: true },
      },
    }),
  );
  const selfRemoteDir = path.join(dataDir, 'remote-cache', selfDeviceId);
  fs.mkdirSync(selfRemoteDir, { recursive: true });
  fs.writeFileSync(
    path.join(selfRemoteDir, '2026-10.json'),
    JSON.stringify({
      schemaVersion: 2,
      deviceId: selfDeviceId,
      deviceName: 'Test-Win',
      platform: 'win32',
      month: '2026-10',
      updatedAt: '2026-12-29T16:00:00Z',
      buckets: [
        { h: '2026-10-15T08', s: 'codex', m: 'unknown', in: 100000, cr: 720000, cw: 0, out: 16000, n: 3, c: 3 },
      ],
    }),
  );

  const serverScript = path.resolve('dist/server.mjs');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverScript, `--data-dir=${dataDir}`],
    env: {
      ...process.env,
      HOME: path.join(rootTmp, 'isolated-home'),
      USERPROFILE: path.join(rootTmp, 'isolated-home'),
      ANTIGRAVITY_APP_DATA_DIR: path.join(rootTmp, 'isolated-app'),
      CODEX_HOME: fakeCodex,
    },
  });

  const client = new Client({ name: 'token-pulse-v211-client', version: '2.1.1' });

  try {
    await client.connect(transport);

    // Wait for Codex parserVersion 1->2 backfill scan to finish
    await client.callTool({ name: 'get_usage_summary', arguments: { range: 'all', timeZone: 'UTC' } });
    const dash = (await client.callTool({
      name: 'app_get_dashboard',
      arguments: { range: 'all', timeZone: 'UTC' },
    })).structuredContent;

    // Exact total MUST be 510,000 + 305,000 + 21,000 = 836,000 (ZERO double-counting!)
    assert.equal(dash.kpis.allTime.totalTokens, 836000, 'Reclassifying unknown must produce zero double-counting even with stale self remote-cache');

    const mA = dash.models.find((m) => m.modelId === 'gpt-6-astra');
    const mB = dash.models.find((m) => m.modelId === 'gpt-6.1-sol');
    const mUnk = dash.models.find((m) => m.modelId === 'unknown');
    assert.ok(mA && mA.totalTokens === 510000, 'Long >8KB turn_context with escaped prompt quote must resolve to gpt-6-astra');
    assert.ok(mB && mB.totalTokens === 305000, 'Giant >140KB turn_context must resolve to gpt-6.1-sol');
    assert.ok(mUnk && mUnk.totalTokens === 21000, 'Only genuinely model-less file C (21,000) may remain unknown');
  } finally {
    await client.close();
    fs.rmSync(rootTmp, { recursive: true, force: true });
  }
});
