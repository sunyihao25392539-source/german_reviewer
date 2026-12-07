import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { presentFeedback } from '../core/quiz.js';
import { validateRound } from '../core/round.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/sentence-feedback.json', import.meta.url), 'utf8'),
);

test('feedback fixture has one entry of each verdict and still validates', () => {
  const checked = validateRound(fixture);
  assert.equal(checked.ok, true, (checked.errors || []).join(','));
  const verdicts = fixture.feedback.map((entry) => entry.verdict).sort();
  assert.deepEqual(verdicts, ['alt', 'ok', 'partial', 'wrong']);
  assert.equal(fixture.items[0].fb.verdict, 'ok');
  assert.match(fixture.feedback.find((entry) => entry.verdict === 'partial').why, /。/);
});

test('a round without feedback stays valid', () => {
  const bare = { ...fixture, feedback: undefined, items: fixture.items.map(({ fb, ...item }) => item) };
  delete bare.feedback;
  const checked = validateRound(bare);
  assert.equal(checked.ok, true, (checked.errors || []).join(','));
});

test('presentFeedback exposes the corrected sentence and a diff', () => {
  const cards = presentFeedback(fixture);
  assert.equal(cards.length, 4);
  const wrong = cards.find((card) => card.verdict === 'wrong');
  assert.equal(wrong.typed, 'Ich gehe nicht heute zur Uni.');
  assert.equal(wrong.fix, 'Ich gehe heute nicht zur Uni.');
  assert.equal(wrong.diff.typed.some((part) => !part.hit), true);
  assert.equal(presentFeedback({}).length, 0);
});

test('a bad verdict or a missing fix rejects the round', () => {
  const badVerdict = structuredClone(fixture);
  badVerdict.feedback[0].verdict = 'pending';
  assert.equal(validateRound(badVerdict).ok, false);

  const noFix = structuredClone(fixture);
  noFix.items[0].fb.fix = '   ';
  const checked = validateRound(noFix);
  assert.equal(checked.ok, false);
  assert.ok(checked.errors.some((error) => error.endsWith('.fix')));
});
