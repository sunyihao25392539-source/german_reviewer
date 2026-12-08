import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { createMemoryStorage } from '../adapters/storage.js';
import { createGitHubSync, MAX_ISSUE_URL, prepareSubmission } from '../adapters/sync.js';
import { assembleRound, splitRound } from '../core/round.js';
import { commitFlip, hydrate, initialState, queueFor, start } from '../core/quiz.js';
import { readProgress, writeProgress } from '../adapters/storage.js';

function bigRound(count) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const src = builtinRound.items[i % builtinRound.items.length];
    const copy = structuredClone(src);
    copy.id = `${src.id}-${i}`;
    items.push(copy);
  }
  return { v: 1, roundId: 'r-large-1', created: '2026-12-08', feedback: [], items };
}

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

test('a 90-word round splits under the issue cap and reassembles in order', () => {
  const round = bigRound(90);
  const published = splitRound(round, { maxChars: 60000 });
  assert.ok(published.parts > 1, `parts ${published.parts}`);
  assert.ok(published.body.length <= 60000);
  assert.ok(published.comments.every((comment) => comment.length <= 60000));
  const header = JSON.parse(published.body.replace(/^```json\n/, '').replace(/\n```$/, ''));
  assert.equal(header.parts, published.parts);
  assert.equal(header.feedback == null || Array.isArray(header.feedback), true);
  const assembled = assembleRound(published.body, published.comments);
  assert.equal(assembled.ok, true, (assembled.errors || []).join(','));
  assert.deepEqual(
    assembled.round.items.map((item) => item.id),
    round.items.map((item) => item.id),
  );
  assert.equal(assembled.round.parts, undefined);
});

test('a multi-part round fetches comments once, then reuses the cache', async () => {
  const round = bigRound(90);
  const published = splitRound(round);
  const issue = {
    number: 40,
    created_at: '2026-12-08T00:00:00Z',
    updated_at: '2026-12-08T01:00:00Z',
    body: published.body,
  };
  const comments = published.comments.map((body) => ({ body }));
  const calls = [];
  const storage = createMemoryStorage();
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('/comments')) return jsonResponse(200, comments);
    return jsonResponse(200, [issue]);
  };
  const sync = createGitHubSync({ fetchImpl, storage });
  const first = await sync.loadLatestRound();
  assert.equal(first.ok, true);
  assert.equal(first.round.items.length, 90);
  assert.equal(calls.length, 2);
  calls.length = 0;
  const second = await sync.loadLatestRound();
  assert.equal(second.ok, true);
  assert.equal(second.round.items.length, 90);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].includes('/comments'), false);
});

test('a single-body round stays one request and ignores comments', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return jsonResponse(200, [
      {
        number: 3,
        created_at: '2026-12-08T00:00:00Z',
        updated_at: '2026-12-08T00:00:00Z',
        body: '```json\n' + JSON.stringify(builtinRound) + '\n```',
      },
    ]);
  };
  const loaded = await createGitHubSync({ fetchImpl }).loadLatestRound();
  assert.equal(loaded.ok, true);
  assert.equal(loaded.round.items.length, 19);
  assert.equal(calls.length, 1);
});

test('rate limit uses the cached round instead of another request', async () => {
  const storage = createMemoryStorage();
  const issue = {
    number: 7,
    created_at: '2026-12-08T00:00:00Z',
    updated_at: '2026-12-08T00:00:00Z',
    body: '```json\n' + JSON.stringify({ ...builtinRound, roundId: 'r-cached' }) + '\n```',
  };
  let mode = 'ok';
  const fetchImpl = async () => {
    if (mode === 'ok') return jsonResponse(200, [issue]);
    return jsonResponse(403, { message: 'rate limit exceeded' }, { 'x-ratelimit-remaining': '0' });
  };
  const sync = createGitHubSync({ fetchImpl, storage });
  const first = await sync.loadLatestRound();
  assert.equal(first.ok, true);
  mode = 'limited';
  const second = await sync.loadLatestRound();
  assert.equal(second.ok, true);
  assert.equal(second.via, 'cache');
  assert.equal(second.round.roundId, 'r-cached');
  assert.equal(second.reason, 'rate-limit');
});

test('missing comment part is invalid and does not pretend the body is complete', () => {
  const round = bigRound(40);
  const published = splitRound(round, { maxChars: 8000 });
  assert.ok(published.parts > 1);
  const assembled = assembleRound(published.body, published.comments.slice(0, -1));
  assert.equal(assembled.ok, false);
  assert.ok(assembled.errors.some((error) => error.startsWith('part:')));
});

test('progress for an 80-word round resumes the same card', () => {
  const round = bigRound(80);
  let state = start(initialState(round));
  for (let i = 0; i < 5; i += 1) state = commitFlip(state, round, i % 2 ? 'fuzzy' : 'unknown');
  const storage = createMemoryStorage();
  assert.equal(writeProgress(storage, round, state), true);
  const saved = readProgress(storage, round.roundId);
  const again = hydrate(saved.round, saved.state);
  assert.equal(again.stage, 'flip');
  assert.equal(again.pos, 5);
  assert.equal(queueFor(saved.round, again).length, 80);
  assert.equal(again.results[round.items[0].id].flip, 'unknown');
});

test('a large result splits into URL-sized parts without dropping ids', () => {
  const round = bigRound(80);
  const state = start(initialState(round));
  state.stage = 'done';
  for (const item of round.items) {
    state.results[item.id] = {
      flip: 'know',
      mc: true,
      sp: true,
      spTyped: item.sp.answers[0],
      senTyped: '我写了一句用来占位置的德语句子，里面有不少汉字。'.repeat(6),
    };
  }
  const sub = prepareSubmission(round, state, '2026-12-08');
  assert.ok(sub.parts.length > 1, `parts ${sub.parts.length}`);
  const ids = [];
  for (const part of sub.parts) {
    assert.ok(part.url.length <= MAX_ISSUE_URL);
    const parsed = JSON.parse(part.body.match(/```json\n([\s\S]*?)\n```/)[1]);
    assert.equal(parsed.part, ids.length === 0 ? 1 : parsed.part);
    assert.equal(parsed.parts, sub.parts.length);
    ids.push(...parsed.items.map((item) => item.id));
  }
  assert.deepEqual(ids, round.items.map((item) => item.id));
  assert.match(sub.blankUrl, /assignees=sunyihao25392539-source/);
});
