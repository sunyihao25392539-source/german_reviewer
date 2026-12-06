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
    result.sen != null
  );
}

function clip(text, limit) {
  if (limit === Infinity) return text;
  if (limit <= 0) return '';
  if (text.length <= limit) return text;
  return text.slice(0, limit) + '…';
}

/**
 * Build the result payload.
 * Unanswered keys are omitted. A finished round lists every item; a mid-round
 * submit lists only items that already have an answer.
 * typedLimit shortens spTyped / senTyped (0 drops them) and sets cut:true
 * when anything was actually shortened or dropped.
 */
export function buildResultDocument(round, state, date, opts = {}) {
  const limit = opts.typedLimit ?? Infinity;
  const includeAll = state.stage === 'done';
  const items = [];
  let cut = false;
  for (const item of round.items) {
    const r = (state.results && state.results[item.id]) || {};
    const answered = itemHasAnswer(r);
    if (!includeAll && !answered) continue;
    const out = { id: item.id };
    if (r.flip) out.flip = r.flip;
    if (typeof r.mc === 'boolean') out.mc = r.mc;
    if (typeof r.sp === 'boolean') out.sp = r.sp;
    if (typeof r.spTyped === 'string' && r.spTyped) {
      const next = clip(r.spTyped, limit);
      if (next && next !== r.spTyped) cut = true;
      if (!next && limit !== Infinity) cut = true;
      if (next) out.spTyped = next;
    }
    if (r.sen) out.sen = r.sen;
    if (typeof r.senTyped === 'string' && r.senTyped) {
      const next = clip(r.senTyped, limit);
      if (next && next !== r.senTyped) cut = true;
      if (!next && limit !== Infinity) cut = true;
      if (next) out.senTyped = next;
    }
    items.push(out);
  }
  const doc = { v: 1, roundId: round.roundId, date, items };
  if (cut) doc.cut = true;
  return doc;
}

export function fenceJson(doc) {
  return '```json\n' + JSON.stringify(doc) + '\n```';
}
