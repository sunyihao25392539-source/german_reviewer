import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { createMemoryStorage } from '../adapters/storage.js';
import {
  createGitHubSync,
  createResultIssues,
  prepareSubmission,
  testGitHubConnection,
} from '../adapters/sync.js';
import { initialState, start } from '../core/quiz.js';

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

test('missing repo stays distinct from a generic http failure', async () => {
  const loaded = await createGitHubSync({
    owner: 'alice',
    repo: 'missing',
    fetchImpl: async () => jsonResponse(404, { message: 'Not Found' }),
  }).loadLatestRound();
  assert.equal(loaded.ok, false);
  assert.equal(loaded.reason, 'missing');
});

test('sync requests the configured owner/repo and sends the token', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return jsonResponse(200, [
      {
        number: 4,
        created_at: '2026-12-08T00:00:00Z',
        body: '```json\n' + JSON.stringify(builtinRound) + '\n```',
      },
    ]);
  };
  const loaded = await createGitHubSync({
    owner: 'alice',
    repo: 'notes',
    token: 'ghp_test',
    fetchImpl,
    storage: createMemoryStorage(),
  }).loadLatestRound();
  assert.equal(loaded.ok, true);
  assert.match(calls[0].url, /\/repos\/alice\/notes\/issues/);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ghp_test');
});

test('submission URLs follow the configured repo and owner assignee', () => {
  const state = start(initialState(builtinRound));
  const sub = prepareSubmission(builtinRound, state, '2026-12-06', { owner: 'alice', repo: 'notes' });
  assert.match(sub.url, /^https:\/\/github.com\/alice\/notes\/issues\/new\?/);
  const url = new URL(sub.url);
  assert.equal(url.searchParams.get('assignees'), 'alice');
  assert.equal(url.searchParams.get('labels'), 'result');
});

test('connection test reports missing repos and disabled issues', async () => {
  const missing = await testGitHubConnection({
    owner: 'alice',
    repo: 'missing',
    fetchImpl: async () => jsonResponse(404, { message: 'Not Found' }),
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, 'missing');

  const disabled = await testGitHubConnection({
    owner: 'alice',
    repo: 'notes',
    token: 'ghp_test',
    fetchImpl: async (url) => {
      if (url.endsWith('/repos/alice/notes')) {
        return jsonResponse(200, { has_issues: false, private: true, permissions: { push: true } });
      }
      return jsonResponse(200, []);
    },
  });
  assert.equal(disabled.reason, 'issues-disabled');
});

test('connection test succeeds when issues can be listed', async () => {
  const result = await testGitHubConnection({
    owner: 'alice',
    repo: 'notes',
    token: 'ghp_test',
    fetchImpl: async (url, init) => {
      assert.equal(init.headers.Authorization, 'Bearer ghp_test');
      if (url.includes('/issues')) return jsonResponse(200, []);
      return jsonResponse(200, { has_issues: true, private: false, permissions: { pull: true, push: true } });
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.canPush, true);
});

test('token submit posts result issues to the configured repo', async () => {
  const calls = [];
  const state = start(initialState(builtinRound));
  const sub = prepareSubmission(builtinRound, state, '2026-12-06', { owner: 'alice', repo: 'notes' });
  const posted = await createResultIssues(sub, {
    owner: 'alice',
    repo: 'notes',
    token: 'ghp_test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(201, { number: 9, html_url: 'https://github.com/alice/notes/issues/9' });
    },
  });
  assert.equal(posted.ok, true);
  assert.equal(posted.issues[0].number, 9);
  assert.match(calls[0].url, /\/repos\/alice\/notes\/issues$/);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.labels, ['result']);
  assert.deepEqual(body.assignees, ['alice']);
});
