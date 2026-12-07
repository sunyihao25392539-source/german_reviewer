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
