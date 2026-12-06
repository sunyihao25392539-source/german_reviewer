import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import {
  buildSentenceQueue,
  mixOrder,
  reviewDateLabel,
  sentenceScore,
  suggestNext,
} from '../core/scheduler.js';

const items = builtinRound.items;

test('stage shuffles keep every word once', () => {
  for (const step of [1, 5, 7]) {
    const mixed = mixOrder(items, step);
    assert.equal(mixed.length, 19);
    assert.equal(new Set(mixed.map((item) => item.id)).size, 19);
  }
  assert.equal(mixOrder(items, 1)[0].id, 'ebenfalls');
  assert.notEqual(mixOrder(items, 5)[1].id, mixOrder(items, 7)[1].id);
});

test('non-coprime length still covers each word by mixing tags', () => {
  const sample = [
    { id: 'a', tag: 'error' },
    { id: 'b', tag: 'error' },
    { id: 'c', tag: 'new' },
    { id: 'd', tag: 'old' },
  ];
  const mixed = mixOrder(sample, 2);
  assert.deepEqual(mixed.map((item) => item.id).sort(), ['a', 'b', 'c', 'd']);
  assert.equal(mixed[0].tag, 'error');
  assert.ok(mixed.some((item, i) => i > 0 && item.tag !== mixed[i - 1].tag));
});

test('sentence queue prefers errors then restores tie order', () => {
  const queue = buildSentenceQueue(items, {}, mixOrder(items, 7));
  assert.equal(queue.length, 8);
  assert.ok(queue.every((item) => item.sen));
  assert.equal(queue.some((item) => item.id === 'paket'), false);
  assert.deepEqual(
    queue.map((item) => item.id),
    ['ebenfalls', 'vereinbaren', 'nebenkosten', 'aufmerksamkeit', 'absetzen', 'verschicken', 'nicht', 'trotzdem'],
  );
});

test('a miss outranks a comfortable old word', () => {
  const results = {
    praktikum: { mc: false, sp: false, flip: 'unknown' },
  };
  const queue = buildSentenceQueue(items, results, mixOrder(items, 7));
  assert.ok(queue.some((item) => item.id === 'praktikum'));
  assert.equal(sentenceScore(items.find((item) => item.id === 'praktikum'), results.praktikum), 8);
});

test('suggestion intervals: tomorrow, 2, 4, 7', () => {
  const neu = items.find((item) => item.id === 'ablegen');
  const alt = items.find((item) => item.id === 'praktikum');
  const err = items.find((item) => item.id === 'ebenfalls');
  const good = { flip: 'know', mc: true, sp: true, sen: 'ok' };
  assert.deepEqual(suggestNext(neu, { ...good, mc: false }), { days: 1, level: '需重练' });
  assert.deepEqual(suggestNext(neu, { ...good, sen: 'wrong' }), { days: 1, level: '需重练' });
  assert.deepEqual(suggestNext(neu, { ...good, flip: 'fuzzy' }), { days: 2, level: '再巩固' });
  assert.deepEqual(suggestNext(neu, { ...good, sen: 'partial' }), { days: 2, level: '再巩固' });
  assert.deepEqual(suggestNext(err, good), { days: 2, level: '错题线索，需再确认' });
  assert.deepEqual(suggestNext(neu, good), { days: 4, level: '顺利' });
  assert.deepEqual(suggestNext(alt, good), { days: 7, level: '顺利' });
});

test('review date label uses the local calendar', () => {
  const label = reviewDateLabel(1, new Date(2026, 11, 6, 12, 0, 0));
  assert.equal(label, '12月7日（周一）');
});
