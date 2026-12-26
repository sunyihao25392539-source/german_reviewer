import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryStorage } from '../adapters/storage.js';
import { createGitHubSync } from '../adapters/sync.js';
import { extractJsonBlocks } from '../core/round.js';
import {
  applyVocabOps,
  assembleVocab,
  entriesFromRound,
  filterVocab,
  findSimilarEntry,
  lemmaHint,
  makeEntryId,
  validateVocab,
} from '../core/vocab.js';
import { builtinRound } from '../data/builtin-round.js';

const snapshot = {
  v: 1,
  updated: '2026-12-26',
  total: 3,
  entries: [
    {
      id: 'automat',
      de: 'der Automat',
      art: 'der',
      pos: '名词',
      plural: 'die Automaten',
      forms: 'n-Deklination',
      zh: '自动售货机；机器',
      known: '模糊',
      next_review: '2026-12-26',
      source: 'grok-bot-chat',
      note: '',
    },
    {
      id: 'ebenfalls',
      de: 'ebenfalls',
      pos: '副词',
      zh: '也；同样',
      known: '认识',
      next_review: '2026-12-30',
    },
    {
      id: 'paket',
      de: 'das Paket',
      art: 'das',
      pos: '名词',
      plural: 'die Pakete',
      zh: '包裹',
      known: '新词',
      next_review: '2026-12-20',
    },
  ],
};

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

function fence(obj) {
  return '```json\n' + JSON.stringify(obj) + '\n```';
}

test('vocab snapshot validates and lemma hint catches plural nouns', () => {
  const checked = validateVocab(snapshot);
  assert.equal(checked.ok, true, (checked.errors || []).join(','));
  assert.equal(checked.snapshot.entries[0].plural, 'die Automaten');
  assert.match(lemmaHint({ de: 'die Automaten', art: 'die', pos: '名词' }), /原型/);
  assert.match(lemmaHint({ de: 'der Automat', art: 'der', pos: '名词', plural: 'die Automaten' }), /单数/);
  assert.equal(makeEntryId('der Automat', new Set(['automat'])), 'automat-2');
});

test('multi-part vocab comments assemble in part order', () => {
  const body = fence({
    v: 1,
    updated: '2026-12-26',
    total: 3,
    parts: 2,
    entries: snapshot.entries.slice(0, 2),
  });
  const comments = [{ body: fence({ part: 2, entries: snapshot.entries.slice(2) }) }];
  const assembled = assembleVocab(body, comments, extractJsonBlocks);
  assert.equal(assembled.ok, true, (assembled.errors || []).join(','));
  assert.deepEqual(
    assembled.snapshot.entries.map((entry) => entry.id),
    ['automat', 'ebenfalls', 'paket'],
  );
  const missing = assembleVocab(body, [], extractJsonBlocks);
  assert.equal(missing.ok, false);
});

test('search, filters, and pending ops reshape the visible list', () => {
  const found = filterVocab(snapshot.entries, { query: 'automaten' });
  assert.equal(found.length, 1);
  assert.equal(found[0].id, 'automat');
  assert.equal(filterVocab(snapshot.entries, { filter: 'weak' }).map((entry) => entry.id).join(','), 'automat');
  assert.equal(filterVocab(snapshot.entries, { filter: 'mastered' })[0].id, 'ebenfalls');
  assert.equal(filterVocab([{ id: 'x', de: 'x', known: '较熟' }], { filter: 'mastered' }).length, 1);
  assert.equal(findSimilarEntry(snapshot.entries, 'die Automaten').id, 'automat');
  assert.equal(filterVocab(snapshot.entries, { filter: 'new' })[0].id, 'paket');
  assert.deepEqual(
    filterVocab(snapshot.entries, { filter: 'due', today: '2026-12-26' }).map((entry) => entry.id),
    ['automat', 'paket'],
  );
  const next = applyVocabOps(snapshot.entries, [
    { op: 'add', entry: { id: 'ablegen', de: 'ablegen', pos: '动词', zh: '放下' } },
    { op: 'update', id: 'paket', entry: { de: 'das Paket', zh: '邮包' } },
    { op: 'delete', id: 'ebenfalls' },
  ]);
  assert.deepEqual(
    next.map((entry) => entry.id),
    ['automat', 'paket', 'ablegen'],
  );
  assert.equal(next.find((entry) => entry.id === 'paket').zh, '邮包');
});

test('round items can stand in when no vocab snapshot exists', () => {
  const entries = entriesFromRound(builtinRound, { ebenfalls: { flip: 'fuzzy' } });
  assert.equal(entries.length, builtinRound.items.length);
  const paket = entries.find((entry) => entry.id === 'paket');
  assert.equal(paket.art, 'das');
  assert.match(paket.de, /Paket/);
  assert.equal(entries.find((entry) => entry.id === 'ebenfalls').known, '模糊');
});

test('loadLatestVocab reads a single snapshot and reuses updated_at cache', async () => {
  const issue = {
    number: 21,
    created_at: '2026-12-26T00:00:00Z',
    updated_at: '2026-12-26T01:00:00Z',
    body: fence(snapshot),
  };
  const calls = [];
  const storage = createMemoryStorage();
  const fetchImpl = async (url) => {
    calls.push(url);
    return jsonResponse(200, [issue]);
  };
  const sync = createGitHubSync({ fetchImpl, storage, owner: 'alice', repo: 'notes' });
  const first = await sync.loadLatestVocab();
  assert.equal(first.ok, true);
  assert.equal(first.snapshot.entries.length, 3);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /labels=vocab/);
  const second = await sync.loadLatestVocab();
  assert.equal(second.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].includes('/comments'), false);
});

test('multi-part vocab fetches comments once, then reuses cache', async () => {
  const issue = {
    number: 22,
    created_at: '2026-12-26T00:00:00Z',
    updated_at: '2026-12-26T02:00:00Z',
    body: fence({
      v: 1,
      updated: '2026-12-26',
      total: 3,
      parts: 2,
      entries: snapshot.entries.slice(0, 1),
    }),
  };
  const comments = [{ body: fence({ part: 2, entries: snapshot.entries.slice(1) }) }];
  const calls = [];
  const storage = createMemoryStorage();
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes('/comments')) return jsonResponse(200, comments);
    return jsonResponse(200, [issue]);
  };
  const sync = createGitHubSync({ fetchImpl, storage });
  const first = await sync.loadLatestVocab();
  assert.equal(first.ok, true);
  assert.equal(first.snapshot.entries.length, 3);
  assert.equal(calls.length, 2);
  calls.length = 0;
  const second = await sync.loadLatestVocab();
  assert.equal(second.ok, true);
  assert.equal(second.snapshot.entries.length, 3);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].includes('/comments'), false);
});

test('missing vocab issue stays empty so the page can fall back', async () => {
  const loaded = await createGitHubSync({
    fetchImpl: async () => jsonResponse(200, []),
  }).loadLatestVocab();
  assert.equal(loaded.ok, false);
  assert.equal(loaded.reason, 'empty');
});
