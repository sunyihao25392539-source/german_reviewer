// Quiz flow. Reveals explanations only after the learner answers.
// Pure: callers pass the round and a state object; nothing touches the DOM.

import { diffParts, gradeSpelling, normalize } from './grade.js';
import { stageOrder, buildSentenceQueue, suggestNext, reviewDateLabel } from './scheduler.js';

const STAGES = new Set(['intro', 'flip', 'mc', 'spell', 'sentence', 'done']);
const MARKS = new Set(['know', 'fuzzy', 'unknown']);
const RATINGS = new Set(['ok', 'partial', 'wrong']);

export function initialState(round) {
  return {
    v: 1,
    roundId: round.roundId,
    stage: 'intro',
    pos: 0,
    results: {},
    sentenceQueueIds: [],
    flipped: false,
    pick: null,
    typed: '',
    verdict: null,
    revealed: false,
    submitted: false,
  };
}

export function restart(round) {
  return initialState(round);
}

function sanitizeResults(round, raw) {
  const ids = new Set(round.items.map((item) => item.id));
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(raw)) {
    if (!ids.has(id)) continue;
    const r = raw[id];
    if (!r || typeof r !== 'object') continue;
    const clean = {};
    if (MARKS.has(r.flip)) clean.flip = r.flip;
    if (typeof r.mc === 'boolean') clean.mc = r.mc;
    if (typeof r.sp === 'boolean') clean.sp = r.sp;
    if (typeof r.spTyped === 'string') clean.spTyped = r.spTyped.slice(0, 2000);
    if (RATINGS.has(r.sen)) clean.sen = r.sen;
    if (typeof r.senTyped === 'string') clean.senTyped = r.senTyped.slice(0, 2000);
    out[id] = clean;
  }
  return out;
}

export function queueFor(round, state) {
  if (state.stage === 'flip' || state.stage === 'mc' || state.stage === 'spell') {
    return stageOrder(round.items, state.stage);
  }
  if (state.stage === 'sentence') {
    const byId = new Map(round.items.map((item) => [item.id, item]));
    return state.sentenceQueueIds.map((id) => byId.get(id)).filter((item) => item && item.sen);
  }
  return [];
}

export function currentItem(round, state) {
  return queueFor(round, state)[state.pos] || null;
}

function clearedQuestion() {
  return { flipped: false, pick: null, typed: '', verdict: null, revealed: false };
}

export function hydrate(round, saved) {
  const fresh = initialState(round);
  if (!saved || saved.v !== 1 || saved.roundId !== round.roundId) return fresh;
  if (!STAGES.has(saved.stage)) return fresh;
  if (typeof saved.pos !== 'number' || saved.pos < 0 || !Number.isFinite(saved.pos)) return fresh;
  const state = {
    ...fresh,
    stage: saved.stage,
    pos: Math.floor(saved.pos),
    results: sanitizeResults(round, saved.results),
    sentenceQueueIds: Array.isArray(saved.sentenceQueueIds)
      ? saved.sentenceQueueIds.filter((id) => round.items.some((item) => item.id === id))
      : [],
    flipped: !!saved.flipped,
    pick: typeof saved.pick === 'number' && saved.pick >= 0 ? saved.pick : null,
    typed: typeof saved.typed === 'string' ? saved.typed.slice(0, 2000) : '',
    verdict: saved.verdict && typeof saved.verdict === 'object' ? saved.verdict : null,
    revealed: !!saved.revealed,
    submitted: !!saved.submitted,
  };
  if (state.stage !== 'flip') state.flipped = false;
  if (state.stage !== 'mc') state.pick = null;
  if (state.stage !== 'spell') state.verdict = null;
  if (state.stage !== 'sentence') state.revealed = false;
  if (state.stage !== 'spell' && state.stage !== 'sentence') state.typed = '';
  if (state.stage === 'sentence' && state.sentenceQueueIds.length === 0) {
    state.sentenceQueueIds = buildSentenceQueue(
      round.items,
      state.results,
      stageOrder(round.items, 'spell'),
    ).map((item) => item.id);
  }
  if (state.stage === 'sentence' && state.sentenceQueueIds.length === 0) {
    return { ...state, stage: 'done', pos: 0, ...clearedQuestion() };
  }
  const queue = queueFor(round, state);
  if (queue.length && state.pos >= queue.length && state.stage !== 'intro' && state.stage !== 'done') {
    state.pos = queue.length - 1;
  }
  return state;
}

function withResult(state, id, patch) {
  const prev = state.results[id] || {};
  return {
    ...state,
    results: { ...state.results, [id]: { ...prev, ...patch } },
  };
}

export function start(state) {
  if (state.stage !== 'intro') return state;
  return { ...state, stage: 'flip', pos: 0, ...clearedQuestion() };
}

export function toggleFlip(state) {
  if (state.stage !== 'flip') return state;
  return { ...state, flipped: !state.flipped };
}

export function advance(state, round) {
  const queue = queueFor(round, state);
  if (state.pos + 1 < queue.length) {
    return { ...state, ...clearedQuestion(), pos: state.pos + 1 };
  }
  if (state.stage === 'flip') return { ...state, ...clearedQuestion(), stage: 'mc', pos: 0 };
  if (state.stage === 'mc') return { ...state, ...clearedQuestion(), stage: 'spell', pos: 0 };
  if (state.stage === 'spell') {
    const ids = buildSentenceQueue(round.items, state.results, queue).map((item) => item.id);
    if (!ids.length) return { ...state, ...clearedQuestion(), stage: 'done', pos: 0, sentenceQueueIds: [] };
    return { ...state, ...clearedQuestion(), stage: 'sentence', pos: 0, sentenceQueueIds: ids };
  }
  if (state.stage === 'sentence') return { ...state, ...clearedQuestion(), stage: 'done', pos: 0 };
  return state;
}

export function commitFlip(state, round, mark) {
  if (state.stage !== 'flip' || !MARKS.has(mark)) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  return advance(withResult(state, item.id, { flip: mark }), round);
}

export function answerMc(state, round, optionIndex) {
  if (state.stage !== 'mc' || state.pick !== null) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= item.mc.options.length) return state;
  return withResult({ ...state, pick: optionIndex }, item.id, { mc: optionIndex === item.mc.ans });
}

export function setTyped(state, text) {
  if (typeof text !== 'string') return state;
  const clipped = text.slice(0, 2000);
  if (state.stage === 'spell' && !state.verdict) return { ...state, typed: clipped };
  if (state.stage === 'sentence' && !state.revealed) return { ...state, typed: clipped };
  return state;
}

export function answerSpell(state, round, raw) {
  if (state.stage !== 'spell' || state.verdict) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  const verdict = gradeSpelling(item, raw);
  return withResult(
    { ...state, typed: typeof raw === 'string' ? raw.slice(0, 2000) : '', verdict },
    item.id,
    { sp: verdict.ok, spTyped: verdict.typed },
  );
}

export function giveUpSpell(state, round) {
  if (state.stage !== 'spell' || state.verdict) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  const verdict = {
    ok: false,
    msg: '这个先记下来，下次重点练。',
    typed: '',
    target: item.sp.answers[0],
    showDiff: false,
    article: null,
  };
  return withResult({ ...state, typed: '', verdict }, item.id, { sp: false, spTyped: '（不会）' });
}

export function revealSentence(state, round) {
  if (state.stage !== 'sentence' || state.revealed) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  const typed = normalize(state.typed || '');
  return withResult({ ...state, revealed: true }, item.id, { senTyped: typed });
}

/** Leave this sentence. The text is kept; the verdict comes on the next round. */
export function continueSentence(state, round) {
  if (state.stage !== 'sentence' || !state.revealed) return state;
  const item = currentItem(round, state);
  if (!item) return state;
  const typed = normalize(state.typed || '');
  return advance(withResult(state, item.id, { senTyped: typed }), round);
}

export function markSubmitted(state) {
  return { ...state, submitted: true };
}

const STEP_INDEX = { intro: -1, flip: 0, mc: 1, spell: 2, sentence: 3, done: 4 };

function stepBase(round, state) {
  return {
    stage: state.stage,
    roundId: round.roundId,
    created: round.created,
    totalItems: round.items.length,
    pos: state.pos,
    submitted: !!state.submitted,
    stepIndex: STEP_INDEX[state.stage],
    steps: [
      { id: 'flip', name: '翻卡' },
      { id: 'mc', name: '选词义' },
      { id: 'spell', name: '中译德默写' },
      { id: 'sentence', name: '造句或翻译' },
    ],
  };
}

/**
 * View model for the UI. Correct answers, spelling targets, and sentence
 * references are null until the learner has answered or flipped.
 */
export function present(round, state, now = new Date()) {
  const base = stepBase(round, state);
  if (state.stage === 'intro') {
    return {
      ...base,
      catalog: round.items.map((item) => ({
        id: item.id,
        de: item.de,
        art: item.art || null,
        tag: item.tag,
        why: item.why,
      })),
    };
  }
  if (state.stage === 'done') {
    const rows = round.items.map((item) => {
      const result = state.results[item.id] || {};
      const suggestion = suggestNext(item, result);
      return {
        id: item.id,
        de: item.de,
        art: item.art || null,
        flip: result.flip || null,
        mc: typeof result.mc === 'boolean' ? result.mc : null,
        sp: typeof result.sp === 'boolean' ? result.sp : null,
        sen: result.sen || null,
        senTyped: result.senTyped || null,
        days: suggestion.days,
        level: suggestion.level,
        when: reviewDateLabel(suggestion.days, now),
      };
    });
    return {
      ...base,
      rows,
      smooth: rows.filter((row) => row.level === '顺利').length,
      redo: rows.filter((row) => row.days === 1).length,
      sentenced: rows.filter((row) => row.senTyped).length,
    };
  }

  const queue = queueFor(round, state);
  const item = queue[state.pos] || null;
  const frame = {
    ...base,
    queueLength: queue.length,
    empty: !item,
    indexLabel: item ? `第 ${state.pos + 1} / ${queue.length} 题` : '',
    tag: item ? item.tag : null,
    itemId: item ? item.id : null,
  };
  if (!item) return frame;

  if (state.stage === 'flip') {
    return {
      ...frame,
      card: {
        id: item.id,
        art: item.art || null,
        pos: item.pos,
        de: item.de,
        flipped: !!state.flipped,
        back: state.flipped
          ? { zh: item.zh, info: item.info.slice(), ex: item.ex.slice() }
          : null,
      },
    };
  }

  if (state.stage === 'mc') {
    const hideTerm = String(item.mc.q).includes('写法');
    const answered = state.pick !== null;
    return {
      ...frame,
      mc: {
        id: item.id,
        art: hideTerm ? null : item.art || null,
        de: hideTerm ? null : item.de,
        q: item.mc.q,
        options: item.mc.options.slice(),
        pick: state.pick,
        correct: answered ? item.mc.ans : null,
        why: answered ? item.mc.why : null,
        ex: answered ? item.ex.slice() : null,
      },
    };
  }

  if (state.stage === 'spell') {
    const blank = String(item.sp.prompt).includes('____');
    const shown = !!state.verdict;
    const verdict = shown
      ? {
          ok: !!state.verdict.ok,
          msg: state.verdict.msg,
          typed: state.verdict.typed,
          target: state.verdict.target,
          showDiff: !!state.verdict.showDiff,
          article: state.verdict.article || null,
          diff: state.verdict.showDiff ? diffParts(state.verdict.typed || '', state.verdict.target || '') : null,
        }
      : null;
    return {
      ...frame,
      spell: {
        id: item.id,
        headline: blank ? item.sp.prompt : item.zh,
        sub: blank ? '' : item.sp.prompt,
        typed: state.typed,
        verdict,
        note: shown ? item.sp.note : null,
        ex: shown ? item.ex.slice() : null,
      },
    };
  }

  if (state.stage === 'sentence') {
    const savedTyped = state.results[item.id] && state.results[item.id].senTyped;
    const typed = state.typed || (state.revealed && savedTyped) || '';
    return {
      ...frame,
      sentence: {
        id: item.id,
        art: item.art || null,
        de: item.de,
        zh: item.sen.zh,
        typed,
        revealed: !!state.revealed,
        ref: state.revealed ? item.sen.ref : null,
        points: state.revealed ? item.sen.points.slice() : null,
        fb: state.revealed && item.fb ? feedbackCard(item.fb) : null,
      },
    };
  }

  return frame;
}

function feedbackCard(entry) {
  return {
    id: entry.id,
    de: entry.de,
    zh: entry.zh || '',
    typed: entry.typed,
    fix: entry.fix,
    verdict: entry.verdict,
    why: entry.why,
    diff: diffParts(entry.typed || '', entry.fix || ''),
  };
}

/** Previous round's sentence grades. Empty when the round has no feedback. */
export function presentFeedback(round) {
  const list = round && Array.isArray(round.feedback) ? round.feedback : [];
  return list.map((entry) => feedbackCard(entry));
}
