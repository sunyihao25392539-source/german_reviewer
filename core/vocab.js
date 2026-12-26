// Vocab snapshot schema, search/filter, pending edits, and lemma hints. Pure.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ART = new Set(['der', 'die', 'das']);
const NEW_KNOWN = new Set(['', '新', '新词', 'new']);
const WEAK_KNOWN = new Set(['模糊', '不认识', '生疏', 'fuzzy', 'unknown', '待加强']);
const MASTERED_KNOWN = new Set(['认识', '已掌握', '掌握', '较熟', '熟悉', 'know', 'known']);

function isStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function asText(v) {
  return typeof v === 'string' ? v : '';
}

export function parseArticle(text) {
  const match = String(text || '')
    .trim()
    .match(/^(der|die|das)\s+(.+)$/i);
  if (!match) return null;
  return { art: match[1].toLowerCase(), rest: match[2].trim() };
}

export function lemmaSlug(de) {
  const parsed = parseArticle(de);
  const raw = (parsed ? parsed.rest : String(de || '')).trim().toLowerCase();
  const folded = raw
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
  return folded.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'word';
}

export function makeEntryId(de, existingIds) {
  const taken = existingIds instanceof Set ? existingIds : new Set(existingIds || []);
  const base = lemmaSlug(de);
  let id = base;
  let n = 2;
  while (taken.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return id;
}

export function lemmaHint(entry) {
  const de = asText(entry && entry.de).trim();
  const pos = asText(entry && entry.pos);
  const plural = asText(entry && entry.plural).trim();
  const parsed = parseArticle(de);
  const art = (entry && ART.has(entry.art) ? entry.art : '') || (parsed && parsed.art) || '';
  const noun = /名词/.test(pos) || !!art;
  if (noun && art === 'die' && !plural) {
    const word = parsed ? parsed.rest : de;
    if (word.length > 3 && /(e|en|er|n|s)$/i.test(word)) {
      return '这可能是复数。词库应收录原型：名词填单数并带冠词，复数填到复数栏。例如 der Automat / die Automaten。';
    }
  }
  if (/动词/.test(pos) && de && !/(n|eln|ern)$/i.test(de.replace(/^(der|die|das)\s+/i, ''))) {
    return '动词请填不定式原形，例如 ablegen，不要填变位或过去分词。';
  }
  return '名词填单数+冠词，复数填复数栏；动词填不定式原形。';
}

export function normalizeEntry(raw, fallbackId) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const de = asText(raw.de).trim();
  if (!de) return null;
  const parsed = parseArticle(de);
  const art = ART.has(raw.art) ? raw.art : parsed ? parsed.art : '';
  const id = isStr(raw.id) ? raw.id.trim() : fallbackId || lemmaSlug(de);
  const entry = {
    id,
    de,
    zh: asText(raw.zh).trim(),
  };
  if (art) entry.art = art;
  if (isStr(raw.pos)) entry.pos = raw.pos.trim();
  if (isStr(raw.plural)) entry.plural = raw.plural.trim();
  if (isStr(raw.forms)) entry.forms = raw.forms.trim();
  if (isStr(raw.known)) entry.known = raw.known.trim();
  if (typeof raw.next_review === 'string' && DATE.test(raw.next_review)) entry.next_review = raw.next_review;
  if (isStr(raw.source)) entry.source = raw.source.trim();
  if (typeof raw.note === 'string' && raw.note.trim()) entry.note = raw.note.trim();
  return entry;
}

export function validateVocab(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, errors: ['root'] };
  if (data.v !== 1) errors.push('v');
  if (typeof data.updated !== 'string' || !DATE.test(data.updated)) errors.push('updated');
  if (!Array.isArray(data.entries)) errors.push('entries');
  const ids = new Set();
  const entries = [];
  if (Array.isArray(data.entries)) {
    data.entries.forEach((raw, index) => {
      const entry = normalizeEntry(raw);
      if (!entry || !isStr(raw && raw.id) || !isStr(raw && raw.de)) {
        errors.push(`entries[${index}]`);
        return;
      }
      if (ids.has(entry.id)) errors.push(`entries[${index}].id.dup`);
      else ids.add(entry.id);
      entries.push(entry);
    });
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    snapshot: {
      v: 1,
      updated: data.updated,
      total: Number.isInteger(data.total) ? data.total : entries.length,
      entries,
    },
    errors: [],
  };
}

export function assembleVocab(bodyText, comments, extractJsonBlocks) {
  const blocks = extractJsonBlocks(bodyText || '');
  const header = blocks.find((block) => block && block.v === 1 && Array.isArray(block.entries));
  if (!header) return { ok: false, errors: ['body'] };
  const partCount = header.parts == null ? 1 : header.parts;
  if (partCount === 1) {
    const copy = { ...header };
    delete copy.parts;
    return validateVocab(copy);
  }
  if (!Number.isInteger(partCount) || partCount < 2 || partCount > 100) {
    return { ok: false, errors: ['parts'] };
  }
  const errors = [];
  const chunks = new Map();
  chunks.set(1, header.entries);
  const list = Array.isArray(comments) ? comments : [];
  for (const comment of list) {
    const text = typeof comment === 'string' ? comment : comment && comment.body ? comment.body : '';
    for (const block of extractJsonBlocks(text)) {
      if (!block || !Number.isInteger(block.part)) continue;
      if (block.part < 2 || block.part > partCount) continue;
      if (!Array.isArray(block.entries)) {
        errors.push(`part:${block.part}`);
        continue;
      }
      if (chunks.has(block.part)) errors.push(`part:${block.part}.dup`);
      else chunks.set(block.part, block.entries);
    }
  }
  const entries = [];
  for (let n = 1; n <= partCount; n += 1) {
    if (!chunks.has(n)) errors.push(`part:${n}`);
    else entries.push(...chunks.get(n));
  }
  if (errors.length) return { ok: false, errors };
  const snapshot = { ...header, entries };
  delete snapshot.parts;
  return validateVocab(snapshot);
}

export function entriesFromRound(round, results) {
  const items = round && Array.isArray(round.items) ? round.items : [];
  const marks = results && typeof results === 'object' ? results : {};
  return items.map((item) => {
    const result = marks[item.id] || {};
    const known =
      result.flip === 'know' ? '认识' : result.flip === 'fuzzy' ? '模糊' : result.flip === 'unknown' ? '不认识' : '';
    return normalizeEntry({
      id: item.id,
      de: item.art ? `${item.art} ${item.de}` : item.de,
      art: item.art,
      pos: item.pos,
      zh: item.zh,
      known,
      source: 'round',
    });
  }).filter(Boolean);
}

export function applyVocabOps(entries, ops) {
  const list = Array.isArray(entries) ? entries.map((entry) => ({ ...entry })) : [];
  const byId = new Map(list.map((entry, index) => [entry.id, index]));
  for (const op of Array.isArray(ops) ? ops : []) {
    if (!op || typeof op !== 'object') continue;
    if (op.op === 'add') {
      const entry = normalizeEntry(op.entry, op.entry && op.entry.id);
      if (!entry) continue;
      if (byId.has(entry.id)) {
        list[byId.get(entry.id)] = { ...list[byId.get(entry.id)], ...entry };
      } else {
        byId.set(entry.id, list.length);
        list.push(entry);
      }
    } else if (op.op === 'update' && isStr(op.id)) {
      const patch = normalizeEntry({ ...(op.entry || {}), id: op.id, de: (op.entry && op.entry.de) || (byId.has(op.id) ? list[byId.get(op.id)].de : '') });
      if (!patch || !byId.has(op.id)) continue;
      list[byId.get(op.id)] = { ...list[byId.get(op.id)], ...patch, id: op.id };
    } else if (op.op === 'delete' && isStr(op.id) && byId.has(op.id)) {
      const index = byId.get(op.id);
      list.splice(index, 1);
      byId.clear();
      list.forEach((entry, i) => byId.set(entry.id, i));
    }
  }
  return list;
}

function haystack(entry) {
  return [entry.de, entry.plural, entry.forms, entry.zh, entry.note, entry.id, entry.pos]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function findSimilarEntry(entries, de, plural) {
  const head = String(de || '')
    .trim()
    .toLowerCase();
  const extra = String(plural || '')
    .trim()
    .toLowerCase();
  if (!head) return null;
  return (
    (Array.isArray(entries) ? entries : []).find((entry) => {
      const lemma = String(entry.de || '')
        .trim()
        .toLowerCase();
      const entryPlural = String(entry.plural || '')
        .trim()
        .toLowerCase();
      return lemma === head || entryPlural === head || (extra && (lemma === extra || entryPlural === extra));
    }) || null
  );
}

export function knownBucket(known) {
  const value = asText(known).trim();
  if (MASTERED_KNOWN.has(value)) return 'mastered';
  if (WEAK_KNOWN.has(value)) return 'weak';
  if (NEW_KNOWN.has(value)) return 'new';
  return 'new';
}

export function filterVocab(entries, opts = {}) {
  const query = asText(opts.query).trim().toLowerCase();
  const filter = opts.filter || 'all';
  const today = opts.today || '';
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (query && !haystack(entry).includes(query)) return false;
    if (filter === 'new') return knownBucket(entry.known) === 'new';
    if (filter === 'weak') return knownBucket(entry.known) === 'weak';
    if (filter === 'mastered') return knownBucket(entry.known) === 'mastered';
    if (filter === 'due') return !!(entry.next_review && today && entry.next_review <= today);
    return true;
  });
}

export function vocabEditDocument(ops, date) {
  return {
    v: 1,
    type: 'vocab-edit',
    date,
    ops: Array.isArray(ops) ? ops : [],
  };
}
