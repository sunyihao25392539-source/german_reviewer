import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { extractJsonBlocks, validateRound } from '../core/round.js';
import { createGitHubSync } from '../adapters/sync.js';

test('builtin round validates and has the prototype mix', () => {
  const checked = validateRound(builtinRound);
  assert.equal(checked.ok, true, checked.errors && checked.errors.join(','));
  assert.equal(checked.round.items.length, 19);
  const tags = { error: 0, new: 0, old: 0 };
  for (const item of checked.round.items) tags[item.tag] += 1;
  assert.deepEqual(tags, { error: 5, new: 11, old: 3 });
  assert.equal(checked.round.items.find((item) => item.id === 'paket').sen, undefined);
});

test('json fence parse skips broken fences and reads the first good block', () => {
  const body = '说明\n```json\n{not json\n```\n```json\n{"v":1,"ok":true}\n```';
  const blocks = extractJsonBlocks(body);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].ok, true);
  assert.deepEqual(extractJsonBlocks('no fence'), []);
});

test('round validation rejects a bad article and a duplicate id', () => {
  const bad = structuredClone(builtinRound);
  bad.items[2].art = 'den';
  bad.items[3].id = bad.items[0].id;
  const checked = validateRound(bad);
  assert.equal(checked.ok, false);
  assert.ok(checked.errors.some((e) => e.endsWith('.art')));
  assert.ok(checked.errors.some((e) => e.endsWith('.dup')));
});

function jsonResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    async json() {
      return body;
    },
  };
}

test('sync reads the newest open round issue and ignores pull requests', async () => {
  const older = { ...builtinRound, roundId: 'r-20261101-1' };
  const newer = { ...builtinRound, roundId: 'r-20261206-2' };
  const fetchImpl = async (url) => {
    assert.match(url, /labels=round/);
    assert.match(url, /state=open/);
    return jsonResponse(200, [
      {
        number: 8,
        created_at: '2026-12-01T00:00:00Z',
        body: '```json\n' + JSON.stringify(older) + '\n```',
      },
      {
        number: 9,
        pull_request: { url: 'https://example.test' },
        created_at: '2026-12-06T00:00:00Z',
        body: '```json\n' + JSON.stringify(newer) + '\n```',
      },
      {
        number: 12,
        created_at: '2026-12-05T00:00:00Z',
        body: '```json\n' + JSON.stringify(newer) + '\n```',
      },
    ]);
  };
  const sync = createGitHubSync({ fetchImpl });
  const loaded = await sync.loadLatestRound();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.round.roundId, 'r-20261206-2');
  assert.equal(loaded.number, 12);
  assert.equal(loaded.label, 'GitHub #12');
});

test('invalid newest round falls back as invalid, not an older issue', async () => {
  const fetchImpl = async () =>
    jsonResponse(200, [
      { number: 3, created_at: '2026-12-06T00:00:00Z', body: '```json\n{"v":1}\n```' },
      {
        number: 2,
        created_at: '2026-12-01T00:00:00Z',
        body: '```json\n' + JSON.stringify(builtinRound) + '\n```',
      },
    ]);
  const loaded = await createGitHubSync({ fetchImpl }).loadLatestRound();
  assert.deepEqual(loaded, { ok: false, reason: 'invalid' });
});

test('rate limit, offline, and empty are distinct', async () => {
  const limited = await createGitHubSync({
    fetchImpl: async () => jsonResponse(403, { message: 'rate limit' }, { 'x-ratelimit-remaining': '0' }),
  }).loadLatestRound();
  assert.equal(limited.reason, 'rate-limit');

  const offline = await createGitHubSync({
    fetchImpl: async () => {
      throw new Error('network');
    },
  }).loadLatestRound();
  assert.equal(offline.reason, 'offline');

  const empty = await createGitHubSync({
    fetchImpl: async () => jsonResponse(200, []),
  }).loadLatestRound();
  assert.equal(empty.reason, 'empty');
});
