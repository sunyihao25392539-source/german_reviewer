// Parse and validate a round payload (schema v1). Pure.

const ART = new Set(['der', 'die', 'das']);
const TAG = new Set(['error', 'new', 'old']);
const VERDICT = new Set(['ok', 'alt', 'partial', 'wrong']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

export function extractJsonBlocks(text) {
  if (typeof text !== 'string' || !text) return [];
  const re = /```json\s*([\s\S]*?)```/gi;
  const out = [];
  let match;
  while ((match = re.exec(text))) {
    try {
      out.push(JSON.parse(match[1]));
    } catch {
      // skip a fence that is not JSON
    }
  }
  return out;
}

function validateItem(item, index, ids) {
  const p = `items[${index}]`;
  const errors = [];
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    errors.push(p);
    return errors;
  }
  if (!isStr(item.id)) errors.push(`${p}.id`);
  else if (ids.has(item.id)) errors.push(`${p}.id.dup`);
  else ids.add(item.id);
  if (!isStr(item.de)) errors.push(`${p}.de`);
  if (!isStr(item.pos)) errors.push(`${p}.pos`);
  if (!isStr(item.zh)) errors.push(`${p}.zh`);
  if (!isStr(item.why)) errors.push(`${p}.why`);
  if (item.art != null && !ART.has(item.art)) errors.push(`${p}.art`);
  if (!TAG.has(item.tag)) errors.push(`${p}.tag`);
  if (!Array.isArray(item.info) || item.info.some((x) => typeof x !== 'string')) errors.push(`${p}.info`);
  if (!Array.isArray(item.ex) || item.ex.length !== 2 || item.ex.some((x) => typeof x !== 'string')) {
    errors.push(`${p}.ex`);
  }
  const mc = item.mc;
  if (!mc || typeof mc !== 'object') errors.push(`${p}.mc`);
  else {
    if (!isStr(mc.q)) errors.push(`${p}.mc.q`);
    if (!Array.isArray(mc.options) || mc.options.length < 2 || mc.options.some((x) => typeof x !== 'string')) {
      errors.push(`${p}.mc.options`);
    }
    const n = Array.isArray(mc.options) ? mc.options.length : 0;
    if (!Number.isInteger(mc.ans) || mc.ans < 0 || mc.ans >= n) errors.push(`${p}.mc.ans`);
    if (typeof mc.why !== 'string' || !mc.why.trim()) errors.push(`${p}.mc.why`);
  }
  const sp = item.sp;
  if (!sp || typeof sp !== 'object') errors.push(`${p}.sp`);
  else {
    if (!isStr(sp.prompt)) errors.push(`${p}.sp.prompt`);
    if (!Array.isArray(sp.answers) || sp.answers.length < 1 || sp.answers.some((x) => !isStr(x))) {
      errors.push(`${p}.sp.answers`);
    }
    if (typeof sp.note !== 'string') errors.push(`${p}.sp.note`);
    if (sp.alts != null && (!Array.isArray(sp.alts) || sp.alts.some((x) => typeof x !== 'string'))) {
      errors.push(`${p}.sp.alts`);
    }
    if (sp.altMsg != null && typeof sp.altMsg !== 'string') errors.push(`${p}.sp.altMsg`);
  }
  if (item.sen != null) {
    const sen = item.sen;
    if (!sen || typeof sen !== 'object') errors.push(`${p}.sen`);
    else {
      if (!isStr(sen.zh)) errors.push(`${p}.sen.zh`);
      if (!isStr(sen.ref)) errors.push(`${p}.sen.ref`);
      if (!Array.isArray(sen.points) || sen.points.length < 1 || sen.points.some((x) => typeof x !== 'string')) {
        errors.push(`${p}.sen.points`);
      }
    }
  }
  if (item.fb != null) errors.push(...validateFeedbackEntry(item.fb, `${p}.fb`));
  return errors;
}

function validateFeedbackEntry(entry, path) {
  const errors = [];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [path];
  if (!isStr(entry.id)) errors.push(`${path}.id`);
  if (!isStr(entry.de)) errors.push(`${path}.de`);
  if (entry.zh != null && typeof entry.zh !== 'string') errors.push(`${path}.zh`);
  if (typeof entry.typed !== 'string') errors.push(`${path}.typed`);
  if (!VERDICT.has(entry.verdict)) errors.push(`${path}.verdict`);
  if (typeof entry.fix !== 'string' || !entry.fix.trim()) errors.push(`${path}.fix`);
  if (typeof entry.why !== 'string' || !entry.why.trim()) errors.push(`${path}.why`);
  return errors;
}

export const MAX_PART_CHARS = 60000;

function fenced(obj) {
  return '```json\n' + JSON.stringify(obj) + '\n```';
}

/**
 * Split a round into an issue body plus comment bodies.
 * One part when the fenced JSON fits. Otherwise part 1 is the body
 * (meta, feedback, first items, parts count) and each later comment is
 * {"part":n,"items":[...]}.
 */
export function splitRound(round, opts = {}) {
  const maxChars = opts.maxChars ?? MAX_PART_CHARS;
  const head = { v: 1, roundId: round.roundId, created: round.created };
  if (Array.isArray(round.feedback) && round.feedback.length) head.feedback = round.feedback;
  const items = Array.isArray(round.items) ? round.items : [];
  if (fenced({ ...head, items }).length <= maxChars) {
    return { parts: 1, body: fenced({ ...head, items }), comments: [] };
  }
  const trial = (batch, partIndex, partCount) => {
    if (partIndex === 1) return fenced({ ...head, parts: partCount, items: batch });
    return fenced({ part: partIndex, items: batch });
  };
  const chunks = [];
  let batch = [];
  for (const item of items) {
    const partIndex = chunks.length + 1;
    const next = trial([...batch, item], partIndex, 99);
    if (next.length <= maxChars) {
      batch = [...batch, item];
      continue;
    }
    if (!batch.length) return { parts: 0, body: '', comments: [], error: 'item-too-big' };
    chunks.push(batch);
    const alone = trial([item], chunks.length + 1, 99);
    if (alone.length > maxChars) return { parts: 0, body: '', comments: [], error: 'item-too-big' };
    batch = [item];
  }
  if (batch.length) chunks.push(batch);
  const partCount = chunks.length;
  const body = trial(chunks[0], 1, partCount);
  const comments = chunks.slice(1).map((chunk, index) => trial(chunk, index + 2, partCount));
  if (body.length > maxChars || comments.some((comment) => comment.length > maxChars)) {
    return { parts: 0, body: '', comments: [], error: 'part-too-big' };
  }
  return { parts: partCount, body, comments };
}

/**
 * Join a round issue body and its comments. A body with no `parts`, or
 * `parts: 1`, is the whole round and comments are ignored.
 */
export function assembleRound(bodyText, comments) {
  const blocks = extractJsonBlocks(bodyText || '');
  const header = blocks.find((block) => block && block.v === 1 && typeof block.roundId === 'string' && block.roundId.trim());
  if (!header) return { ok: false, errors: ['body'] };
  const partCount = header.parts == null ? 1 : header.parts;
  if (partCount === 1) {
    const copy = { ...header };
    delete copy.parts;
    return validateRound(copy);
  }
  if (!Number.isInteger(partCount) || partCount < 2 || partCount > 100) {
    return { ok: false, errors: ['parts'] };
  }
  const errors = [];
  const chunks = new Map();
  if (!Array.isArray(header.items)) errors.push('part:1');
  else chunks.set(1, header.items);
  const list = Array.isArray(comments) ? comments : [];
  for (const comment of list) {
    const text = typeof comment === 'string' ? comment : comment && comment.body ? comment.body : '';
    for (const block of extractJsonBlocks(text)) {
      if (!block || !Number.isInteger(block.part)) continue;
      if (block.part < 2 || block.part > partCount) continue;
      if (!Array.isArray(block.items)) {
        errors.push(`part:${block.part}`);
        continue;
      }
      if (chunks.has(block.part)) errors.push(`part:${block.part}.dup`);
      else chunks.set(block.part, block.items);
    }
  }
  const items = [];
  for (let n = 1; n <= partCount; n += 1) {
    if (!chunks.has(n)) errors.push(`part:${n}`);
    else items.push(...chunks.get(n));
  }
  if (errors.length) return { ok: false, errors };
  const round = { ...header, items };
  delete round.parts;
  return validateRound(round);
}

/** @returns {{ok:true, round:object, errors:string[]}|{ok:false, errors:string[]}} */
export function validateRound(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['root'] };
  }
  if (data.v !== 1) errors.push('v');
  if (!isStr(data.roundId)) errors.push('roundId');
  if (typeof data.created !== 'string' || !DATE.test(data.created)) errors.push('created');
  if (!Array.isArray(data.items) || data.items.length === 0) errors.push('items');
  const ids = new Set();
  if (Array.isArray(data.items)) {
    data.items.forEach((item, i) => errors.push(...validateItem(item, i, ids)));
  }
  if (data.feedback != null) {
    if (!Array.isArray(data.feedback)) errors.push('feedback');
    else data.feedback.forEach((entry, i) => errors.push(...validateFeedbackEntry(entry, `feedback[${i}]`)));
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, round: data, errors: [] };
}
