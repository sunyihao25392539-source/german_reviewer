import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyQueryOverrides,
  defaultSettings,
  parseRepoSlug,
  readQueryOverrides,
  shareUrl,
} from '../adapters/config.js';
import { gradeRequestMessage, parseIssueRef, setupPrompt } from '../adapters/setup.js';
import {
  createMemoryStorage,
  createScopedStorage,
  LAST_KEY,
  progressKey,
  readProgress,
  scopedStorageKey,
  writeProgress,
} from '../adapters/storage.js';
import { builtinRound } from '../data/builtin-round.js';
import { initialState } from '../core/quiz.js';

test('repo slug parser accepts owner/repo and GitHub URLs', () => {
  assert.equal(parseRepoSlug('sunyihao25392539-source/german_reviewer').ok, true);
  const fromUrl = parseRepoSlug('https://github.com/alice/german-notes.git');
  assert.equal(fromUrl.ok, true);
  assert.equal(fromUrl.slug, 'alice/german-notes');
  assert.equal(parseRepoSlug('not-a-repo').ok, false);
  assert.equal(parseRepoSlug('owner/').ok, false);
  assert.equal(parseRepoSlug('-bad/repo').ok, false);
});

test('query params select repo and agent, and ignore token', () => {
  const query = readQueryOverrides('?repo=alice/notes&agent=chatgpt-dot&token=secret');
  assert.equal(query.repoOk, true);
  assert.equal(query.owner, 'alice');
  assert.equal(query.agent, 'chatgpt-dot');
  const applied = applyQueryOverrides({ ...defaultSettings(), token: 'keep-me' }, '?repo=alice/notes&agent=grok-bot');
  assert.equal(applied.settings.repo, 'notes');
  assert.equal(applied.settings.agent, 'grok-bot');
  assert.equal(applied.settings.token, 'keep-me');
});

test('share URL includes repo and agent but never the token', () => {
  const url = shareUrl(
    { agent: 'chatgpt-dot', owner: 'alice', repo: 'notes', token: 'ghp_secret' },
    { origin: 'https://example.test', pathname: '/german_reviewer/' },
  );
  assert.match(url, /repo=alice%2Fnotes/);
  assert.match(url, /agent=chatgpt-dot/);
  assert.equal(url.includes('ghp_secret'), false);
  assert.equal(url.includes('token='), false);
});

test('default repo keeps original progress keys; other repos stay isolated', () => {
  const raw = createMemoryStorage();
  const def = createScopedStorage(raw, 'sunyihao25392539-source/german_reviewer');
  const other = createScopedStorage(raw, 'alice/notes');
  writeProgress(def, builtinRound, initialState(builtinRound));
  writeProgress(other, { ...builtinRound, roundId: 'r-alice-1' }, initialState({ ...builtinRound, roundId: 'r-alice-1' }));
  assert.equal(raw.getItem(LAST_KEY), builtinRound.roundId);
  assert.ok(raw.getItem(progressKey(builtinRound.roundId)));
  assert.equal(raw.getItem(progressKey('r-alice-1')), null);
  assert.equal(readProgress(other, 'r-alice-1').round.roundId, 'r-alice-1');
  assert.equal(readProgress(def, 'r-alice-1'), null);
  assert.equal(
    scopedStorageKey(LAST_KEY, 'alice/notes'),
    'german-review:repo:alice/notes:last',
  );
});

test('setup prompt interpolates the configured repo and matches issue rules', () => {
  const prompt = setupPrompt({ agent: 'chatgpt-dot', owner: 'alice', repo: 'notes' });
  assert.match(prompt, /alice\/notes/);
  assert.match(prompt, /vocab\.json/);
  assert.match(prompt, /die Automaten/);
  assert.match(prompt, /60000/);
  assert.match(prompt, /复习轮次/);
  assert.match(prompt, /标签 `round`/);
  assert.match(prompt, /senTyped/);
  assert.match(prompt, /1 天/);
  assert.match(prompt, /写法/);
  assert.equal(prompt.includes('sunyihao25392539-source/german_reviewer'), false);
  const grok = setupPrompt({ agent: 'grok-bot', owner: 'bob', repo: 'deutsch' });
  assert.match(grok, /Grok Bot/);
  assert.match(grok, /bob\/deutsch/);
});

test('grade request includes issue number and link', () => {
  const text = gradeRequestMessage(
    { agent: 'chatgpt-dot', owner: 'alice', repo: 'notes' },
    [{ number: 12, url: 'https://github.com/alice/notes/issues/12' }],
  );
  assert.match(text, /#12/);
  assert.match(text, /https:\/\/github.com\/alice\/notes\/issues\/12/);
  assert.deepEqual(parseIssueRef('12', 'alice/notes'), {
    number: 12,
    url: 'https://github.com/alice/notes/issues/12',
  });
});
