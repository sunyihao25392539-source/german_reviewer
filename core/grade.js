// Spelling grade, umlaut folding, article check, letter-level diff.
// Pure: no DOM or browser APIs.

const ARTICLES = new Set(['der', 'die', 'das']);

export function codePoints(s) {
  return Array.from(String(s ?? ''));
}

export function normalize(s) {
  return String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?。！？]+$/u, '');
}

/** Fold ä ö ü ß so that ae/oe/ue/ss spellings compare equal. */
export function foldUmlaut(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

export function levenshtein(a, b) {
  const A = codePoints(a);
  const B = codePoints(b);
  const n = A.length;
  const m = B.length;
  const row = new Array(m + 1);
  for (let j = 0; j <= m; j++) row[j] = j;
  for (let i = 1; i <= n; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= m; j++) {
      const tmp = row[j];
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return row[m];
}

/** Longest common subsequence mask. ma[i]/mb[j] true when that code point is kept. */
export function lcsMask(a, b) {
  const A = codePoints(a);
  const B = codePoints(b);
  const n = A.length;
  const m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ma = A.map(() => false);
  const mb = B.map(() => false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      ma[i] = true;
      mb[j] = true;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  return { ma, mb };
}

export function diffParts(typed, target) {
  const A = codePoints(typed);
  const B = codePoints(target);
  const Al = codePoints(String(typed).toLowerCase());
  const Bl = codePoints(String(target).toLowerCase());
  const sameLen = A.length === Al.length && B.length === Bl.length;
  const mask = lcsMask(sameLen ? Al.join('') : typed, sameLen ? Bl.join('') : target);
  return {
    typed: A.map((ch, idx) => ({ ch, hit: !!mask.ma[idx] })),
    target: B.map((ch, idx) => ({ ch, hit: !!mask.mb[idx] })),
  };
}

function sameWord(a, b) {
  return foldUmlaut(a) === foldUmlaut(b);
}

function bareNoun(item) {
  const first = item.sp.answers[0];
  if (item.art && foldUmlaut(first).startsWith(item.art + ' ')) {
    const words = first.split(' ');
    return words.slice(1).join(' ');
  }
  return first;
}

function splitArticle(s) {
  const parts = s.split(' ');
  if (parts.length >= 2 && ARTICLES.has(parts[0].toLowerCase())) {
    return { art: parts[0].toLowerCase(), bare: parts.slice(1).join(' ') };
  }
  return null;
}

/**
 * Grade a dictation attempt.
 * ok true counts as a correct spelling for scheduling (including accepted
 * ae/oe/ue/ss and capitalization warnings). Article mistakes are not ok.
 * @returns {{ok:boolean, msg:string, typed:string, target:string, showDiff:boolean, article:null|'missing'|'wrong'}}
 */
export function gradeSpelling(item, raw) {
  const typed = normalize(raw);
  const target = item.sp.answers[0];
  const base = { typed, target, showDiff: false, article: null };
  if (!typed) {
    return { ...base, ok: false, msg: '没有作答。', showDiff: true };
  }
  const answers = item.sp.answers;
  const isNoun = !!item.art;

  for (const answer of answers) {
    if (typed === answer) return { ...base, ok: true, msg: '拼写完全正确。' };
  }
  for (const answer of answers) {
    if (typed.toLowerCase() === answer.toLowerCase()) {
      return {
        ...base,
        ok: true,
        msg: isNoun ? '拼写对了，但名词首字母要大写。' : '拼写对了。',
      };
    }
  }
  for (const answer of answers) {
    if (sameWord(typed, answer)) {
      return {
        ...base,
        ok: true,
        msg: '用 ae/oe/ue/ss 代替变音符也算对，不过标准写法是 ' + answer + '。',
      };
    }
  }
  if (Array.isArray(item.sp.alts)) {
    for (const alt of item.sp.alts) {
      if (typed.toLowerCase() === String(alt).toLowerCase() || sameWord(typed, alt)) {
        return {
          ...base,
          ok: true,
          msg: item.sp.altMsg || '这个写法也可以。',
        };
      }
    }
  }
  if (isNoun && item.art) {
    const bare = bareNoun(item);
    if (sameWord(typed, bare)) {
      return {
        ...base,
        ok: false,
        article: 'missing',
        msg: '拼写对了，但漏了冠词 ' + item.art + '。名词要连冠词一起记。',
      };
    }
    const parsed = splitArticle(typed);
    if (parsed && sameWord(parsed.bare, bare) && parsed.art !== item.art) {
      return {
        ...base,
        ok: false,
        article: 'wrong',
        msg: '词拼对了，但冠词错了，应该是 ' + item.art + '。',
      };
    }
  }
  const distance = levenshtein(typed.toLowerCase(), target.toLowerCase());
  if (distance <= 2) {
    return { ...base, ok: false, msg: '很接近了，但有拼写错误：', showDiff: true };
  }
  return { ...base, ok: false, msg: '不对，正确答案如下。', showDiff: true };
}
