import assert from 'node:assert/strict';
import test from 'node:test';
import { foldUmlaut, gradeSpelling, levenshtein, lcsMask } from '../core/grade.js';

function noun(art, de, answers, extra = {}) {
  return {
    id: de.toLowerCase(),
    de,
    art,
    sp: { prompt: de, answers, note: '', ...extra },
  };
}

test('umlaut folding accepts ae oe ue ss', () => {
  assert.equal(foldUmlaut('Äpfel'), 'aepfel');
  assert.equal(foldUmlaut('Straße'), 'strasse');
  const item = noun(null, 'üben', ['üben']);
  delete item.art;
  const v = gradeSpelling({ sp: { answers: ['üben'], note: '' } }, 'ueben');
  assert.equal(v.ok, true);
  assert.match(v.msg, /ae\/oe\/ue\/ss/);
  assert.match(v.msg, /üben/);
  const ss = gradeSpelling({ sp: { answers: ['Straße'], note: '' } }, 'Strasse');
  assert.equal(ss.ok, true);
});

test('exact, case, and empty spelling', () => {
  const exact = gradeSpelling({ art: undefined, sp: { answers: ['ebenfalls'], note: '' } }, '  ebenfalls. ');
  assert.equal(exact.ok, true);
  assert.equal(exact.msg, '拼写完全正确。');
  assert.equal(exact.typed, 'ebenfalls');

  const caps = gradeSpelling({ sp: { answers: ['ebenfalls'], note: '' } }, 'Ebenfalls');
  assert.equal(caps.ok, true);
  assert.equal(caps.msg, '拼写对了。');

  const empty = gradeSpelling({ sp: { answers: ['nicht'], note: '' } }, '   ');
  assert.equal(empty.ok, false);
  assert.equal(empty.showDiff, true);
  assert.equal(empty.msg, '没有作答。');
});

test('noun article missing or wrong, capitalization still counts', () => {
  const item = noun('das', 'Paket', ['das Paket']);
  const missing = gradeSpelling(item, 'Paket');
  assert.equal(missing.ok, false);
  assert.equal(missing.article, 'missing');
  assert.match(missing.msg, /漏了冠词 das/);

  const wrong = gradeSpelling(item, 'der Paket');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.article, 'wrong');
  assert.match(wrong.msg, /应该是 das/);

  const foldedMissing = gradeSpelling(noun('das', 'Mädchen', ['das Mädchen']), 'Maedchen');
  assert.equal(foldedMissing.article, 'missing');

  const lower = gradeSpelling(item, 'das paket');
  assert.equal(lower.ok, true);
  assert.match(lower.msg, /首字母要大写/);

  const exact = gradeSpelling(item, 'das  Paket.');
  assert.equal(exact.ok, true);
  assert.equal(exact.msg, '拼写完全正确。');
});

test('near miss shows a letter diff, alt spellings pass', () => {
  const close = gradeSpelling(
    { sp: { answers: ['verschickt'], note: '' } },
    'verschicht',
  );
  assert.equal(close.ok, false);
  assert.equal(close.showDiff, true);
  assert.match(close.msg, /很接近/);
  assert.equal(levenshtein('verschicht', 'verschickt'), 1);

  const far = gradeSpelling({ sp: { answers: ['zustimmmen'], note: '' } }, 'haus');
  assert.equal(far.ok, false);
  assert.equal(far.showDiff, true);
  assert.match(far.msg, /不对/);

  const alt = gradeSpelling(
    {
      sp: {
        answers: ['verschickt'],
        alts: ['geschickt'],
        altMsg: 'geschickt（schicken 的分词）语法上也对，但这题练的是 verschickt。',
        note: '',
      },
    },
    'geschickt',
  );
  assert.equal(alt.ok, true);
  assert.match(alt.msg, /verschickt/);
});

test('lcs mask marks an inserted letter on the target', () => {
  const { ma, mb } = lcsMask('paket', 'packet');
  assert.deepEqual(ma, [true, true, true, true, true]);
  assert.deepEqual(mb, [true, true, false, true, true, true]);
});
