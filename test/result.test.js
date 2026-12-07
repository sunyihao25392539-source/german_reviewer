import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { MAX_ISSUE_URL, prepareSubmission } from '../adapters/sync.js';
import { buildResultDocument, localISODate } from '../core/result.js';
import {
  advance,
  answerMc,
  answerSpell,
  commitFlip,
  currentItem,
  giveUpSpell,
  initialState,
  continueSentence,
  revealSentence,
  setTyped,
  start,
} from '../core/quiz.js';

function driveAll(round) {
  let state = start(initialState(round));
  while (state.stage !== 'done') {
    const current = currentItem(round, state);
    if (state.stage === 'flip') state = commitFlip(state, round, 'know');
    else if (state.stage === 'mc') {
      state = answerMc(state, round, current.mc.ans);
      state = advance(state, round);
    } else if (state.stage === 'spell') {
      state = answerSpell(state, round, current.sp.answers[0]);
      state = advance(state, round);
    } else if (state.stage === 'sentence') {
      state = setTyped(state, 'Ich wohne ebenfalls in Aachen.');
      state = revealSentence(state, round);
      state = continueSentence(state, round);
    }
  }
  return state;
}

test('finished result document uses schema v1 and compact keys', () => {
  const round = builtinRound;
  const state = driveAll(round);
  const date = '2026-12-06';
  const doc = buildResultDocument(round, state, date);
  assert.equal(doc.v, 1);
  assert.equal(doc.roundId, 'r-20261201-1');
  assert.equal(doc.date, date);
  assert.equal(doc.cut, undefined);
  assert.equal(doc.items.length, 19);
  const first = doc.items.find((item) => item.id === 'ebenfalls');
  assert.equal(first.flip, 'know');
  assert.equal(first.mc, true);
  assert.equal(first.sp, true);
  assert.equal(first.spTyped, 'ebenfalls');
  assert.equal(first.sen, undefined);
  assert.equal(first.senTyped, 'Ich wohne ebenfalls in Aachen');
  const paket = doc.items.find((item) => item.id === 'paket');
  assert.equal(paket.sen, undefined);
  assert.equal(JSON.stringify(doc).includes('null'), false);
});

test('mid-round submission only includes answered items', () => {
  const round = builtinRound;
  let state = start(initialState(round));
  state = commitFlip(state, round, 'unknown');
  const doc = buildResultDocument(round, state, '2026-12-06');
  assert.equal(doc.items.length, 1);
  assert.deepEqual(doc.items[0], { id: 'ebenfalls', flip: 'unknown' });
});

test('spelling is truncated before any sentence text', () => {
  const round = builtinRound;
  const state = driveAll(round);
  for (const item of round.items) {
    const row = state.results[item.id];
    if (!row) continue;
    row.spTyped = '错'.repeat(400);
    if (row.senTyped) row.senTyped = 'Ich wohne ebenfalls in Aachen';
  }
  const sub = prepareSubmission(round, state, '2026-12-06');
  assert.ok(sub.url.length <= MAX_ISSUE_URL, `url length ${sub.url.length}`);
  assert.equal(sub.doc.cut, true);
  const kept = sub.doc.items.find((item) => item.senTyped);
  assert.equal(kept.senTyped, 'Ich wohne ebenfalls in Aachen');
  assert.equal(sub.doc.items.some((item) => item.sen), false);
});

test('prefilled issue URL stays under 7000 chars and round-trips the json', () => {
  const round = builtinRound;
  const state = driveAll(round);
  for (const item of round.items) {
    const row = state.results[item.id];
    if (row) {
      row.spTyped = '错'.repeat(400);
      row.senTyped = '我写了一句很长的中文句子'.repeat(80);
    }
  }
  const sub = prepareSubmission(round, state, '2026-12-06');
  assert.ok(sub.url.length <= MAX_ISSUE_URL, `url length ${sub.url.length}`);
  assert.equal(sub.doc.cut, true);
  const url = new URL(sub.url);
  assert.equal(url.origin + url.pathname, 'https://github.com/sunyihao25392539-source/german_reviewer/issues/new');
  assert.equal(url.searchParams.get('labels'), 'result');
  assert.equal(url.searchParams.get('assignees'), 'sunyihao25392539-source');
  assert.equal(url.searchParams.get('title'), '复习结果 r-20261201-1 2026-12-06');
  const body = url.searchParams.get('body');
  const fenced = body.match(/```json\n([\s\S]*?)\n```/);
  assert.ok(fenced);
  const parsed = JSON.parse(fenced[1]);
  assert.equal(parsed.v, 1);
  assert.equal(parsed.cut, true);
  assert.ok(parsed.items.some((item) => item.senTyped == null || item.senTyped.endsWith('…')));
});

test('a normal submission does not set cut', () => {
  const sub = prepareSubmission(builtinRound, driveAll(builtinRound), localISODate(new Date(2026, 11, 6)));
  assert.equal(sub.doc.cut, undefined);
  assert.equal(sub.doc.date, '2026-12-06');
  assert.ok(sub.url.length < 7000);
});

test('give-up sentinel is preserved when it fits', () => {
  const round = builtinRound;
  let state = start(initialState(round));
  while (state.stage === 'flip') state = commitFlip(state, round, 'know');
  while (state.stage === 'mc') {
    state = answerMc(state, round, currentItem(round, state).mc.ans);
    state = advance(state, round);
  }
  state = giveUpSpell(state, round);
  const id = Object.keys(state.results).find((key) => state.results[key].spTyped === '（不会）');
  assert.ok(id);
  const doc = buildResultDocument(round, { ...state, stage: 'done' }, '2026-12-06');
  assert.equal(doc.items.find((item) => item.id === id).spTyped, '（不会）');
});
