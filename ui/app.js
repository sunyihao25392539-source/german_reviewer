// Wires the pure quiz core to the page: local progress and GitHub sync.

import { createGitHubSync, prepareSubmission, submissionClipboard } from '../adapters/sync.js';
import {
  LAST_KEY,
  createLocalStorageAdapter,
  progressKey,
  readProgress,
  writeProgress,
} from '../adapters/storage.js';
import { builtinRound } from '../data/builtin-round.js';
import { localISODate } from '../core/result.js';
import { validateRound } from '../core/round.js';
import * as quiz from '../core/quiz.js';
import { render, renderLoading } from './render.js';

const REASON = {
  offline: '网络不可用，已改用本机缓存或上次进度。',
  'rate-limit': 'GitHub 接口速率受限，已改用本机缓存或上次进度。',
  invalid: '最新的 round 议题格式无法识别，已改用内置第一轮。',
  empty: '仓库里没有打开的 round 议题，这一轮用内置第一轮。',
  http: '暂时读不到在线轮次，已改用本机缓存或上次进度。',
};

const root = document.querySelector('#app');
const storage = createLocalStorageAdapter(globalThis.localStorage);
const sync = createGitHubSync({ storage });

let round = builtinRound;
let state = quiz.initialState(round);
let showFeedback = false;
let sourceLabel = '内置第一轮';
let sourceNote = '';
let resumed = false;
let toast = '';
let manualCopy = '';
let animateFlip = false;
let animating = false;
let drag = null;
let saveOk = true;

function persist() {
  saveOk = writeProgress(storage, round, state);
  if (!saveOk) toast = '这台浏览器没能写入进度。请尽快复制结果。';
}

function submission() {
  if (state.stage === 'intro') return null;
  return prepareSubmission(round, state, localISODate());
}

function feedbackEntries() {
  return Array.isArray(round.feedback) ? round.feedback : [];
}

function paint() {
  const flipAnim = animateFlip;
  animateFlip = false;
  const entries = feedbackEntries();
  render(root, {
    model: quiz.present(round, state),
    roundId: round.roundId,
    sourceLabel,
    sourceNote,
    resumed,
    toast,
    manualCopy,
    submission: submission(),
    animateFlip: flipAnim,
    canSpeak: typeof globalThis.speechSynthesis === 'function' || !!globalThis.speechSynthesis,
    hasFeedback: entries.length > 0,
    feedback: quiz.presentFeedback(round),
    showFeedback: showFeedback || (state.stage === 'intro' && entries.length > 0),
  });
}

function onStart() {
  showFeedback = false;
  state = quiz.start(state);
  resumed = false;
  persist();
  paint();
}

function onRestart() {
  if (!globalThis.confirm('确定清除本轮进度，从头开始？')) return;
  storage.removeItem(progressKey(round.roundId));
  state = quiz.restart(round);
  showFeedback = false;
  resumed = false;
  manualCopy = '';
  persist();
  paint();
}

function onFlip() {
  if (animating || state.stage !== 'flip') return;
  const opening = !state.flipped;
  state = quiz.toggleFlip(state);
  persist();
  animateFlip = opening;
  paint();
}

function onRate(mark) {
  if (animating || state.stage !== 'flip') return;
  animating = true;
  const card = root.querySelector('[data-testid="card"]');
  if (card) {
    const mover = card.querySelector('.mover');
    if (mover) mover.style.transform = '';
    card.classList.remove('dragging');
    card.classList.add(mark === 'know' ? 'fly-right' : mark === 'unknown' ? 'fly-left' : 'fly-down');
  }
  state = quiz.commitFlip(state, round, mark);
  persist();
  window.setTimeout(() => {
    animating = false;
    paint();
  }, 240);
}

function onPick(index) {
  state = quiz.answerMc(state, round, index);
  persist();
  paint();
}

function onNext() {
  if (state.stage === 'mc' && state.pick === null) return;
  if (state.stage === 'spell' && !state.verdict) return;
  if (state.stage === 'sentence') return;
  state = quiz.advance(state, round);
  persist();
  paint();
}

function onType(value) {
  state = quiz.setTyped(state, value);
  persist();
}

function activeField() {
  return root.querySelector('#spell-input') || root.querySelector('#sentence-input');
}

function onInsert(ch) {
  const input = activeField();
  const cur = state.typed || '';
  const start = input && input.selectionStart != null ? input.selectionStart : cur.length;
  const end = input && input.selectionEnd != null ? input.selectionEnd : cur.length;
  const next = cur.slice(0, start) + ch + cur.slice(end);
  state = quiz.setTyped(state, next);
  persist();
  if (input) {
    input.value = state.typed;
    const pos = start + ch.length;
    input.focus();
    input.setSelectionRange(pos, pos);
  }
}

function onSubmitSpell() {
  state = quiz.answerSpell(state, round, state.typed);
  persist();
  paint();
}

function onGiveUp() {
  state = quiz.giveUpSpell(state, round);
  persist();
  paint();
}

function onReveal() {
  state = quiz.revealSentence(state, round);
  persist();
  paint();
}

function onContinueSentence() {
  state = quiz.continueSentence(state, round);
  persist();
  paint();
}

function onOpenFeedback() {
  if (!feedbackEntries().length) return;
  showFeedback = true;
  paint();
}

function onCloseFeedback() {
  showFeedback = false;
  paint();
}

function onSubmitClick() {
  state = quiz.markSubmitted(state);
  persist();
  const line = root.querySelector('.saved-line');
  if (line) line.textContent = '已在本机标记为已提交。需要的话可以再交一次。';
}

async function onCopy() {
  const sub = prepareSubmission(round, state, localISODate());
  const text = submissionClipboard(sub);
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
  }
  if (ok) {
    manualCopy = '';
    toast = '已复制结果';
  } else {
    manualCopy = text;
    toast = '没能自动复制，下面的文本可以手动复制';
  }
  paint();
}

function onSpeak() {
  const item = quiz.currentItem(round, state);
  if (!item || !globalThis.speechSynthesis) return;
  const utter = new SpeechSynthesisUtterance(item.de);
  utter.lang = 'de-DE';
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

function clearDragVisual() {
  const card = root.querySelector('[data-testid="card"]');
  if (!card) return;
  card.classList.remove('dragging');
  const mover = card.querySelector('.mover');
  if (mover) mover.style.transform = '';
  const hint = root.querySelector('[data-testid="swipe-hint"]');
  if (hint) {
    hint.textContent = '';
    hint.dataset.tone = '';
  }
}

root.addEventListener('pointerdown', (e) => {
  const umlaut = e.target.closest('[data-action="umlaut"]');
  if (umlaut) {
    e.preventDefault();
    return;
  }
  if (animating || state.stage !== 'flip' || state.flipped) return;
  const card = e.target.closest('[data-testid="card"]');
  if (!card || !e.target.closest('.face-front')) return;
  if (e.button > 0) return;
  drag = { sx: e.clientX, sy: e.clientY, x: 0, y: 0, moved: false, pid: e.pointerId, card };
});

root.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  const dx = e.clientX - drag.sx;
  const dyRaw = e.clientY - drag.sy;
  if (Math.abs(dx) + Math.abs(dyRaw) > 8) drag.moved = true;
  if (!drag.moved) return;
  try {
    drag.card.setPointerCapture(e.pointerId);
  } catch {
    /* pointer already released */
  }
  drag.x = dx;
  drag.y = dyRaw > 0 ? dyRaw : dyRaw / 5;
  drag.card.classList.add('dragging');
  const mover = drag.card.querySelector('.mover');
  if (mover) mover.style.transform = `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 18}deg)`;
  const hint = root.querySelector('[data-testid="swipe-hint"]');
  if (!hint) return;
  if (Math.abs(drag.x) > 40 && Math.abs(drag.x) >= drag.y) {
    hint.textContent = drag.x > 0 ? '认识' : '不认识';
    hint.dataset.tone = drag.x > 0 ? 'ok' : 'bad';
  } else if (drag.y > 40) {
    hint.textContent = '模糊';
    hint.dataset.tone = 'warn';
  } else {
    hint.textContent = '';
    hint.dataset.tone = '';
  }
});

function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.pid)) return;
  const info = drag;
  drag = null;
  if (!info.moved) {
    clearDragVisual();
    onFlip();
    return;
  }
  if (Math.abs(info.x) >= 90 && Math.abs(info.x) >= info.y) {
    onRate(info.x > 0 ? 'know' : 'unknown');
    return;
  }
  if (info.y >= 90) {
    onRate('fuzzy');
    return;
  }
  clearDragVisual();
}

root.addEventListener('pointerup', endDrag);
root.addEventListener('pointercancel', () => {
  drag = null;
  clearDragVisual();
});

root.addEventListener('click', (e) => {
  const node = e.target.closest('[data-action]');
  if (!node || !root.contains(node)) return;
  const action = node.dataset.action;
  if (action === 'start') onStart();
  else if (action === 'restart') onRestart();
  else if (action === 'flip') onFlip();
  else if (action === 'rate') onRate(node.dataset.mark);
  else if (action === 'pick') onPick(Number(node.dataset.index));
  else if (action === 'next') onNext();
  else if (action === 'submit-spell') onSubmitSpell();
  else if (action === 'give-up') onGiveUp();
  else if (action === 'reveal') onReveal();
  else if (action === 'continue-sentence') onContinueSentence();
  else if (action === 'feedback') onOpenFeedback();
  else if (action === 'close-feedback') onCloseFeedback();
  else if (action === 'copy') onCopy();
  else if (action === 'speak') onSpeak();
  else if (action === 'umlaut') onInsert(node.dataset.char || '');
  else if (action === 'submit') onSubmitClick();
});

root.addEventListener('input', (e) => {
  if (e.target.id === 'spell-input' || e.target.id === 'sentence-input') onType(e.target.value);
});

root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'spell-input') {
    e.preventDefault();
    if (state.verdict) onNext();
    else onSubmitSpell();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && e.target.id === 'sentence-input') {
    e.preventDefault();
    onReveal();
    return;
  }
  if (e.target.matches('input, textarea')) return;
  if (state.stage !== 'flip' || animating) return;
  if (e.key === 'ArrowRight') onRate('know');
  else if (e.key === 'ArrowLeft') onRate('unknown');
  else if (e.key === 'ArrowDown') {
    e.preventDefault();
    onRate('fuzzy');
  } else if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    onFlip();
  }
});

function adopt(nextRound, nextState, label, note, didResume) {
  round = nextRound;
  state = nextState;
  sourceLabel = label;
  sourceNote = note ? REASON[note] || note : '';
  resumed = didResume;
}

function savedRound(wrap) {
  if (!wrap) return null;
  const checked = validateRound(wrap.round);
  if (!checked.ok) return null;
  return checked.round;
}

async function boot() {
  renderLoading(root);
  const lastId = storage.getItem(LAST_KEY);
  const saved = lastId ? readProgress(storage, lastId) : null;
  const savedValid = savedRound(saved);
  let remote;
  try {
    remote = await sync.loadLatestRound();
  } catch {
    remote = { ok: false, reason: 'offline' };
  }

  if (remote.ok) {
    const wrap = readProgress(storage, remote.round.roundId);
    const snap = savedRound(wrap);
    const mid = !!(wrap && wrap.state && wrap.state.stage && wrap.state.stage !== 'intro');
    const note = remote.via === 'cache' ? remote.reason : '';
    if (mid && snap) {
      const next = quiz.hydrate(snap, wrap.state);
      adopt(snap, next, remote.label, note, next.stage !== 'intro');
    } else {
      const next = wrap ? quiz.hydrate(remote.round, wrap.state) : quiz.initialState(remote.round);
      adopt(remote.round, next, remote.label, note, next.stage !== 'intro');
    }
  } else if (savedValid) {
    const next = quiz.hydrate(savedValid, saved.state);
    const builtinLabel = savedValid.roundId === builtinRound.roundId && remote.reason === 'empty';
    adopt(savedValid, next, builtinLabel ? '内置第一轮' : '本机保存的轮次', remote.reason, next.stage !== 'intro');
  } else {
    const wrap = readProgress(storage, builtinRound.roundId);
    const next = wrap ? quiz.hydrate(builtinRound, wrap.state) : quiz.initialState(builtinRound);
    adopt(builtinRound, next, '内置第一轮', remote.reason, next.stage !== 'intro');
  }
  paint();
}

boot();
