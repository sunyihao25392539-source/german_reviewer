// Compact result JSON (schema v1). Pure: no browser APIs.
// The prefilled GitHub issue URL lives in adapters/sync.js.

export function localISODate(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function itemHasAnswer(result) {
  if (!result) return false;
  return (
    result.flip != null ||
    typeof result.mc === 'boolean' ||
    typeof result.sp === 'boolean' ||
    (typeof result.senTyped === 'string' && result.senTyped.length > 0)
  );
}

function clip(text, limit) {
  if (limit === Infinity) return text;
  if (limit <= 0) return '';
  if (text.length <= limit) return text;
  return text.slice(0, limit) + '…';
}

function takeField(value, limit, mark) {
  if (typeof value !== 'string' || !value) return undefined;
  if (limit === Infinity) return value;
  const next = clip(value, limit);
  if (next !== value) mark.cut = true;
  if (!next) {
    mark.cut = true;
    return undefined;
  }
  return next;
}

/**
 * Build the result payload.
 * Unanswered keys are omitted. A finished round lists every item; a mid-round
 * submit lists only items that already have an answer.
 * `sen` is never written: sentence grading happens on the next round.
 * spellLimit / sentenceLimit shorten spTyped / senTyped. 0 drops the field.
 * Either limit sets cut:true when text was actually shortened or dropped.
 */
export function buildResultDocument(round, state, date, opts = {}) {
  const spellLimit = opts.spellLimit ?? Infinity;
  const sentenceLimit = opts.sentenceLimit ?? Infinity;
  const includeAll = state.stage === 'done';
  const items = [];
  const mark = { cut: false };
  for (const item of round.items) {
    const r = (state.results && state.results[item.id]) || {};
    const answered = itemHasAnswer(r);
    if (!includeAll && !answered) continue;
    const out = { id: item.id };
    if (r.flip) out.flip = r.flip;
    if (typeof r.mc === 'boolean') out.mc = r.mc;
    if (typeof r.sp === 'boolean') out.sp = r.sp;
    const spTyped = takeField(r.spTyped, spellLimit, mark);
    if (spTyped) out.spTyped = spTyped;
    const senTyped = takeField(r.senTyped, sentenceLimit, mark);
    if (senTyped) out.senTyped = senTyped;
    items.push(out);
  }
  const doc = { v: 1, roundId: round.roundId, date, items };
  if (mark.cut) doc.cut = true;
  return doc;
}

export function fenceJson(doc) {
  return '```json\n' + JSON.stringify(doc) + '\n```';
}
