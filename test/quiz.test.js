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
  markSubmitted,
  present,
  rateSentence,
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
  state = revealSentence(state);
  assert.equal(present(round, state).sentence.ref, currentItem(round, state).sen.ref);
  const rated = rateSentence(state, round, 'partial');
  assert.equal(rated.results[currentItem(round, state).id].sen, 'partial');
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
      state = revealSentence(state);
      state = rateSentence(state, round, 'ok');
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

test('core modules do not touch the DOM or network', () => {
  for (const file of ['grade.js', 'scheduler.js', 'quiz.js', 'result.js', 'round.js']) {
    const src = fs.readFileSync(new URL('../core/' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\b(window|document|localStorage|sessionStorage|fetch|navigator|XMLHttpRequest)\b/);
    assert.doesNotMatch(src, /from ['"]\.\.\/(adapters|ui)\//);
  }
});
