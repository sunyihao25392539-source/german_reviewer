// Review order and next-review suggestion. Pure: no DOM or browser APIs.
// Day 2 / 4 / 7 pacing follows the user's review rules; a miss comes back tomorrow.

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function interleaveTags(items) {
  const buckets = { error: [], new: [], old: [], other: [] };
  for (const item of items) {
    if (item.tag === 'error' || item.tag === 'new' || item.tag === 'old') buckets[item.tag].push(item);
    else buckets.other.push(item);
  }
  const groups = [buckets.error, buckets.new, buckets.old, buckets.other].filter((g) => g.length);
  const out = [];
  let i = 0;
  while (out.length < items.length) {
    let moved = false;
    for (const group of groups) {
      if (i < group.length) {
        out.push(group[i]);
        moved = true;
      }
    }
    if (!moved) break;
    i += 1;
  }
  return out;
}

/**
 * Reorder items for a stage. Coprime steps match the prototype shuffle
 * (step 1 identity, 5 and 7 for a 19-word round). If the step would drop
 * or repeat words, fall back to mixing error / new / old.
 */
export function mixOrder(items, step) {
  const n = items.length;
  if (n === 0) return [];
  const k = ((step % n) + n) % n;
  if (k !== 0 && gcd(k, n) === 1) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(items[(i * k) % n]);
    return out;
  }
  return interleaveTags(items);
}

export function stageOrder(items, stage) {
  if (stage === 'flip') return mixOrder(items, 1);
  if (stage === 'mc') return mixOrder(items, 5);
  if (stage === 'spell') return mixOrder(items, 7);
  return items.slice();
}

export function sentenceScore(item, result) {
  const r = result || {};
  let score = 0;
  if (item.tag === 'error') score += 10;
  if (r.mc === false) score += 3;
  if (r.sp === false) score += 3;
  if (r.flip === 'unknown') score += 2;
  if (r.flip === 'fuzzy') score += 1;
  return score;
}

/** Up to 8 sentence prompts, errors and misses first, then restored to tie-order. */
export function buildSentenceQueue(items, results, tieOrder) {
  const order = tieOrder && tieOrder.length ? tieOrder : items;
  const indexOf = new Map(order.map((item, i) => [item.id, i]));
  const candidates = items.filter((item) => item.sen && item.sen.zh && item.sen.ref);
  const ranked = candidates.slice().sort((a, b) => {
    const diff = sentenceScore(b, results[b.id]) - sentenceScore(a, results[a.id]);
    if (diff) return diff;
    return (indexOf.get(a.id) ?? 9999) - (indexOf.get(b.id) ?? 9999);
  });
  const chosen = ranked.slice(0, 8);
  chosen.sort((a, b) => (indexOf.get(a.id) ?? 9999) - (indexOf.get(b.id) ?? 9999));
  return chosen;
}

export function suggestNext(item, result) {
  const r = result || {};
  const miss = r.mc === false || r.sp === false || r.sen === 'wrong';
  if (miss) return { days: 1, level: '需重练' };
  if (r.flip !== 'know' || r.sen === 'partial') return { days: 2, level: '再巩固' };
  if (item.tag === 'error') return { days: 2, level: '错题线索，需再确认' };
  if (item.tag === 'new') return { days: 4, level: '顺利' };
  return { days: 7, level: '顺利' };
}

export function reviewDateLabel(days, now = new Date()) {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() + days);
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`;
}
