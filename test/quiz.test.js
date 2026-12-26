import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { createMemoryStorage, progressKey, readProgress, writeProgress } from '../adapters/storage.js';
import {
  advance,
  answerMc,
  answerSpell,
  commitFlip,
  currentItem,
  giveUpSpell,
  hydrate,
  initialState,
  continueSentence,
  markSubmitted,
  present,
  restart,
  revealSentence,
  setTyped,
  start,
  toggleFlip,
} from '../core/quiz.js';

const round = builtinRound;

test('answers stay hidden until the learner answers', () => {
  let state = start(initialState(round));
  const front = present(round, state);
  assert.equal(front.card.back, null);
  assert.equal(front.card.de, 'ebenfalls');
  state = toggleFlip(state);
  const back = present(round, state);
  assert.equal(back.card.back.zh, '也；同样');

  while (state.stage === 'flip') state = commitFlip(state, round, 'fuzzy');
  const mc = present(round, state);
  const mcItem = currentItem(round, state);
  assert.equal(mc.mc.correct, null);
  assert.equal(mc.mc.why, null);
  assert.equal(JSON.stringify(mc).includes(mcItem.mc.why), false);
  state = answerMc(state, round, mcItem.mc.ans);
  const revealed = present(round, state);
  assert.equal(revealed.mc.correct, mcItem.mc.ans);
  assert.equal(revealed.mc.why, mcItem.mc.why);

  state = advance(state, round);
  while (state.stage === 'mc') {
    state = answerMc(state, round, 0);
    state = advance(state, round);
  }
  const spell = present(round, state);
  const spellItem = currentItem(round, state);
  assert.equal(spell.spell.verdict, null);
  assert.equal(spell.spell.note, null);
  assert.equal(JSON.stringify(spell).includes(spellItem.sp.note), false);
  assert.equal(JSON.stringify(spell).includes(spellItem.sp.answers[0]), spellItem.id === spellItem.sp.answers[0]);
  state = answerSpell(state, round, 'definitely-wrong');
  assert.equal(present(round, state).spell.verdict.ok, false);
  assert.ok(present(round, state).spell.note);

  while (state.stage === 'spell') {
    if (!state.verdict) state = giveUpSpell(state, round);
    state = advance(state, round);
  }
  const sentence = present(round, state);
  assert.equal(sentence.sentence.ref, null);
  assert.equal(JSON.stringify(sentence).includes(currentItem(round, state).sen.ref), false);
  state = setTyped(state, 'Versuch.');
  const before = present(round, state);
  assert.equal(before.sentence.fb, null);
  state = revealSentence(state, round);
  const shown = present(round, state);
  assert.equal(shown.sentence.ref, currentItem(round, state).sen.ref);
  assert.equal(shown.sentence.typed, 'Versuch.');
  const saved = shown;
  const kept = continueSentence(state, round);
  const id = currentItem(round, state).id;
  assert.equal(kept.results[id].sen, undefined);
  assert.equal(kept.results[id].senTyped, 'Versuch');
  assert.equal(saved.sentence.typed, 'Versuch.');
});

test('spelling choices that would leak the headword hide it', () => {
  let state = start(initialState(round));
  while (state.stage === 'flip') state = commitFlip(state, round, 'know');
  let guard = 0;
  while (state.stage === 'mc' && guard < 30) {
    const item = currentItem(round, state);
    const view = present(round, state);
    if (item.id === 'paket') {
      assert.equal(view.mc.de, null);
      assert.match(view.mc.q, /写法/);
      break;
    }
    state = answerMc(state, round, 0);
    state = advance(state, round);
    guard += 1;
  }
  assert.ok(guard < 30);
});

test('progress snapshot resumes the same card after a reload', () => {
  let state = start(initialState(round));
  state = commitFlip(state, round, 'unknown');
  assert.equal(state.stage, 'flip');
  assert.equal(state.pos, 1);
  assert.equal(state.results.ebenfalls.flip, 'unknown');
  assert.equal(currentItem(round, state).id, 'ablegen');

  const storage = createMemoryStorage();
  assert.equal(writeProgress(storage, round, state), true);
  const saved = readProgress(storage, round.roundId);
  assert.equal(saved.state.pos, 1);
  const again = hydrate(saved.round, saved.state);
  assert.equal(again.stage, 'flip');
  assert.equal(again.pos, 1);
  assert.equal(again.results.ebenfalls.flip, 'unknown');
  assert.equal(currentItem(saved.round, again).id, 'ablegen');
  assert.equal(storage.getItem(progressKey(round.roundId)) != null, true);

  const fresh = hydrate(round, restart(round));
  assert.equal(fresh.stage, 'intro');
  assert.deepEqual(fresh.results, {});
});

test('in-progress dictation text is part of the saved state', () => {
  let state = start(initialState(round));
  while (state.stage !== 'spell') {
    if (state.stage === 'flip') state = commitFlip(state, round, 'know');
    else {
      state = answerMc(state, round, currentItem(round, state).mc.ans);
      state = advance(state, round);
    }
  }
  state = setTyped(state, 'eben');
  const back = hydrate(round, JSON.parse(JSON.stringify(state)));
  assert.equal(back.stage, 'spell');
  assert.equal(back.pos, state.pos);
  assert.equal(back.typed, 'eben');
  assert.equal(back.verdict, null);
  const view = present(round, back);
  assert.equal(view.spell.typed, 'eben');
  assert.equal(view.spell.verdict, null);
});

test('submitted flag survives hydration and a full round reaches done', () => {
  let state = start(initialState(round));
  while (state.stage !== 'done') {
    if (state.stage === 'flip') state = commitFlip(state, round, 'know');
    else if (state.stage === 'mc') {
      state = answerMc(state, round, currentItem(round, state).mc.ans);
      state = advance(state, round);
    } else if (state.stage === 'spell') {
      state = answerSpell(state, round, currentItem(round, state).sp.answers[0]);
      assert.equal(state.verdict.ok, true);
      state = advance(state, round);
    } else {
      state = setTyped(state, 'Satz.');
      state = revealSentence(state, round);
      state = continueSentence(state, round);
    }
  }
  assert.equal(state.sentenceQueueIds.length, 8);
  state = markSubmitted(state);
  const back = hydrate(round, state);
  assert.equal(back.stage, 'done');
  assert.equal(back.submitted, true);
  const summary = present(round, back, new Date(2026, 11, 6));
  assert.equal(summary.rows.length, 19);
  assert.equal(summary.redo, 0);
  assert.ok(summary.smooth >= 1);
});

test('a revealed sentence stays on screen after reload, and old feedback waits until then', () => {
  const graded = structuredClone(builtinRound);
  const host = graded.items.find((item) => item.sen);
  host.fb = {
    id: host.id,
    de: host.de,
    typed: 'Versuch falsch.',
    verdict: 'partial',
    fix: 'Ein besserer Satz.',
    why: '动词位置不对。时间状语可以放句首。',
  };
  let state = start(initialState(graded));
  while (state.stage !== 'sentence') {
    if (state.stage === 'flip') state = commitFlip(state, graded, 'know');
    else if (state.stage === 'mc') {
      state = answerMc(state, graded, currentItem(graded, state).mc.ans);
      state = advance(state, graded);
    } else {
      state = answerSpell(state, graded, currentItem(graded, state).sp.answers[0]);
      state = advance(state, graded);
    }
  }
  let guard = 0;
  while (currentItem(graded, state) && currentItem(graded, state).id !== host.id && guard < 8) {
    state = setTyped(state, 'x');
    state = revealSentence(state, graded);
    state = continueSentence(state, graded);
    guard += 1;
  }
  assert.equal(currentItem(graded, state).id, host.id);
  const hidden = present(graded, state);
  assert.equal(hidden.sentence.fb, null);
  assert.equal(JSON.stringify(hidden).includes('Ein besserer Satz'), false);
  state = setTyped(state, 'Ich wohne ebenfalls in Aachen.');
  state = revealSentence(state, graded);
  const shown = present(graded, state);
  assert.equal(shown.sentence.typed, 'Ich wohne ebenfalls in Aachen.');
  assert.equal(shown.sentence.ref != null, true);
  assert.equal(shown.sentence.fb.verdict, 'partial');
  const again = present(graded, hydrate(graded, JSON.parse(JSON.stringify(state))));
  assert.equal(again.sentence.revealed, true);
  assert.equal(again.sentence.typed, 'Ich wohne ebenfalls in Aachen.');
  assert.equal(again.sentence.fb.why, host.fb.why);
});

test('core modules do not touch the DOM or network', () => {
  for (const file of ['grade.js', 'scheduler.js', 'quiz.js', 'result.js', 'round.js', 'vocab.js', 'report.js']) {
    const src = fs.readFileSync(new URL('../core/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\b(window|document|localStorage|sessionStorage|fetch|navigator|XMLHttpRequest)\b/);
    assert.doesNotMatch(src, /from ['"]\.\.\/(adapters|ui)\//);
  }
});
