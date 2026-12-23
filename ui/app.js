// Wires the pure quiz core to the page: local progress and GitHub sync.

import {
  applyQueryOverrides,
  isDefaultRepo,
  parseRepoSlug,
  readSettings,
  repoSlug,
  shareUrl,
  writeSettings,
} from '../adapters/config.js';
import { gradeRequestMessage, parseIssueRef, setupPrompt } from '../adapters/setup.js';
import {
  createGitHubSync,
  createResultIssues,
  prepareSubmission,
  submissionClipboard,
  testGitHubConnection,
} from '../adapters/sync.js';
import {
  LAST_KEY,
  createLocalStorageAdapter,
  createScopedStorage,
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
  missing: '找不到这个仓库。若是私有仓库，请在设置里填写有权限的 Token。',
  auth: 'Token 无效或已过期，暂时读不到在线轮次。',
  forbidden: '当前 Token 没有读取这个仓库 Issues 的权限。',
};

let toastTimer = 0;

function setToast(text) {
  toast = text || '';
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = 0;
  }
  if (!toast) return;
  toastTimer = setTimeout(() => {
    toast = '';
    toastTimer = 0;
    paint();
  }, 2800);
}

function syncAddressBar() {
  if (!globalThis.history || !globalThis.location) return;
  const url = new URL(globalThis.location.href);
  url.searchParams.set('repo', repoSlug(settings));
  url.searchParams.set('agent', settings.agent);
  url.searchParams.delete('token');
  globalThis.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

const CONNECT_REASON = {
  offline: '网络不可用，没能连上 GitHub。',
  'rate-limit': 'GitHub 接口速率受限，请稍后再试。',
  auth: 'Token 无效或已过期。',
  missing: '找不到这个仓库。若是私有仓库，请填写有权限的 Token。',
  forbidden: '当前 Token 没有读取这个仓库 Issues 的权限。',
  'issues-disabled': '这个仓库没有打开 Issues。',
  http: 'GitHub 返回了错误，请检查仓库名和 Token。',
  invalid: 'GitHub 返回的内容无法识别。',
};

const root = document.querySelector('#app');
const rawStorage = createLocalStorageAdapter(globalThis.localStorage);

let settings = readSettings(rawStorage);
let storage = createScopedStorage(rawStorage, repoSlug(settings));
let sync = createGitHubSync({ storage, owner: settings.owner, repo: settings.repo, token: settings.token });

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
let emptyRepo = false;
let emptyReason = '';
let settingsOpen = false;
let settingsDraft = draftFrom(settings);
let settingsRepoError = '';
let settingsStatus = null;
let settingsTesting = false;
let showToken = false;
let settingsFocus = false;
let submitting = false;
let submittedIssues = [];
let issueRef = '';
let queryNote = '';

function draftFrom(current) {
  return {
    agent: current.agent,
    repoText: repoSlug(current),
    owner: current.owner,
    repo: current.repo,
    token: current.token || '',
  };
}

function targetOpts() {
  return {
    owner: settings.owner,
    repo: settings.repo,
    assignee: settings.owner,
    token: settings.token,
  };
}

function bindSession() {
  storage = createScopedStorage(rawStorage, repoSlug(settings));
  sync = createGitHubSync({
    storage,
    owner: settings.owner,
    repo: settings.repo,
    token: settings.token,
  });
}

function sessionView() {
  const promptSettings = {
    ...settings,
    agent: settingsDraft.agent,
    owner: settingsDraft.owner || settings.owner,
    repo: settingsDraft.repo || settings.repo,
  };
  return {
    open: settingsOpen,
    settings,
    draft: settingsDraft,
    repoError: settingsRepoError,
    status: settingsStatus,
    testing: settingsTesting,
    showToken,
    focusField: settingsFocus,
    prompt: setupPrompt(promptSettings),
  };
}

function submitHelpView() {
  if (!state.submitted && !submittedIssues.length) return null;
  if (settings.agent !== 'chatgpt-dot' && !submittedIssues.length) return null;
  const slug = repoSlug(settings);
  return {
    title: settings.agent === 'chatgpt-dot' ? '发给 ChatGPT Dot' : '提交完成',
    text:
      settings.agent === 'chatgpt-dot'
        ? '如果 Dot 没有自动看到这张结果，把下面这段话发给它。'
        : '结果已经交到当前仓库。',
    issues: submittedIssues,
    issueRef,
    slug,
  };
}

function persist() {
  saveOk = writeProgress(storage, round, state);
  if (!saveOk) setToast('这台浏览器没能写入进度。请尽快复制结果。');
}

function submission() {
  if (state.stage === 'intro' || emptyRepo) return null;
  return prepareSubmission(round, state, localISODate(), targetOpts());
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
    roundId: emptyRepo ? '尚未发布' : round.roundId,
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
    session: sessionView(),
    emptyRepo,
    emptyReason,
    submitting,
    submitHelp: submitHelpView(),
  });
  settingsFocus = false;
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
  paint();
}

async function onSubmitApi() {
  if (submitting) return;
  const sub = prepareSubmission(round, state, localISODate(), targetOpts());
  submitting = true;
  paint();
  const posted = await createResultIssues(sub, { ...targetOpts() });
  submitting = false;
  if (!posted.ok) {
    setToast(CONNECT_REASON[posted.reason] || '没能直接提交，请改用「提交结果」打开 GitHub。');
    paint();
    return;
  }
  submittedIssues = posted.issues || [];
  state = quiz.markSubmitted(state);
  persist();
  setToast(submittedIssues.length > 1 ? `已提交 ${submittedIssues.length} 张结果议题` : '已提交结果议题');
  paint();
}

async function copyText(text, okToast) {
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
    setToast(okToast);
  } else {
    manualCopy = text;
    setToast('没能自动复制，下面的文本可以手动复制');
  }
  paint();
}

async function onCopy() {
  const sub = prepareSubmission(round, state, localISODate(), targetOpts());
  await copyText(submissionClipboard(sub, targetOpts()), '已复制结果');
}

function syncDraftFromDom() {
  const repoInput = root.querySelector('#settings-repo');
  const tokenInput = root.querySelector('#settings-token');
  const agentInput = root.querySelector('input[name="agent"]:checked');
  if (repoInput) settingsDraft.repoText = repoInput.value;
  if (tokenInput) settingsDraft.token = tokenInput.value;
  if (agentInput) settingsDraft.agent = agentInput.value;
  const parsed = parseRepoSlug(settingsDraft.repoText);
  if (parsed.ok) {
    settingsDraft.owner = parsed.owner;
    settingsDraft.repo = parsed.repo;
    settingsRepoError = '';
  }
}

function onOpenSettings() {
  settingsOpen = true;
  settingsDraft = draftFrom(settings);
  settingsRepoError = '';
  settingsStatus = null;
  settingsFocus = true;
  paint();
}

function onCloseSettings() {
  settingsOpen = false;
  settingsFocus = false;
  paint();
}

function readDraftSettings() {
  syncDraftFromDom();
  const parsed = parseRepoSlug(settingsDraft.repoText);
  if (!parsed.ok) {
    settingsRepoError = parsed.error;
    return null;
  }
  settingsRepoError = '';
  return {
    v: 1,
    agent: settingsDraft.agent === 'chatgpt-dot' ? 'chatgpt-dot' : 'grok-bot',
    owner: parsed.owner,
    repo: parsed.repo,
    token: String(settingsDraft.token || '').trim(),
  };
}

async function onSaveSettings() {
  const next = readDraftSettings();
  if (!next) {
    paint();
    return;
  }
  const saved = writeSettings(rawStorage, next);
  if (!saved) {
    settingsStatus = { ok: false, text: '这台浏览器没能保存设置。' };
    paint();
    return;
  }
  settings = saved;
  settingsDraft = draftFrom(settings);
  bindSession();
  settingsOpen = false;
  submittedIssues = [];
  issueRef = '';
  emptyRepo = false;
  syncAddressBar();
  setToast(`已切换到 ${repoSlug(settings)}`);
  await boot();
}

async function onTestConnection() {
  const next = readDraftSettings();
  if (!next) {
    settingsStatus = { ok: false, text: settingsRepoError };
    paint();
    return;
  }
  settingsTesting = true;
  settingsStatus = { ok: true, text: '正在测试连接…' };
  paint();
  const result = await testGitHubConnection({
    owner: next.owner,
    repo: next.repo,
    token: next.token,
  });
  settingsTesting = false;
  if (!result.ok) {
    settingsStatus = { ok: false, text: CONNECT_REASON[result.reason] || '连接失败。' };
    paint();
    return;
  }
  const bits = [`已连接到 ${result.owner}/${result.repo}，可以读取 Issues。`];
  if (result.private) bits.push('这是私有仓库。');
  if (result.authenticated && result.canPush) bits.push('当前 Token 可以写入。');
  else if (result.authenticated) bits.push('当前 Token 能读，但可能不能写 Issues。');
  else bits.push('未使用 Token，公开仓库可以读轮次。');
  settingsStatus = { ok: true, text: bits.join('') };
  paint();
}

async function onCopyShare() {
  const next = readDraftSettings() || settings;
  await copyText(shareUrl(next, globalThis.location), '已复制分享链接（不含 Token）');
}

async function onCopySetup() {
  const next = readDraftSettings() || {
    ...settings,
    agent: settingsDraft.agent,
  };
  await copyText(setupPrompt(next), '已复制初始化指令');
}

async function onCopyGrade() {
  const slug = repoSlug(settings);
  const parsed = parseIssueRef(issueRef, slug);
  const issues = submittedIssues.length ? submittedIssues : parsed ? [parsed] : [];
  await copyText(gradeRequestMessage(settings, issues), '已复制批改请求');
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
  if (settingsOpen) return;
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
  if (e.target.classList && e.target.classList.contains('settings-backdrop')) {
    onCloseSettings();
    return;
  }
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
  else if (action === 'submit-api') onSubmitApi();
  else if (action === 'open-settings') onOpenSettings();
  else if (action === 'close-settings') onCloseSettings();
  else if (action === 'save-settings') onSaveSettings();
  else if (action === 'test-connection') onTestConnection();
  else if (action === 'copy-share') onCopyShare();
  else if (action === 'copy-setup') onCopySetup();
  else if (action === 'copy-grade') onCopyGrade();
  else if (action === 'toggle-token') {
    syncDraftFromDom();
    showToken = !showToken;
    paint();
  } else if (action === 'clear-token') {
    syncDraftFromDom();
    settingsDraft.token = '';
    paint();
  }
});

root.addEventListener('input', (e) => {
  if (e.target.id === 'spell-input' || e.target.id === 'sentence-input') onType(e.target.value);
  else if (e.target.dataset && e.target.dataset.field === 'repo') {
    settingsDraft.repoText = e.target.value;
    settingsRepoError = '';
  } else if (e.target.dataset && e.target.dataset.field === 'token') {
    settingsDraft.token = e.target.value;
  } else if (e.target.dataset && e.target.dataset.field === 'issue-ref') {
    issueRef = e.target.value;
  }
});

root.addEventListener('change', (e) => {
  if (e.target && e.target.name === 'agent') {
    settingsDraft.agent = e.target.value;
    paint();
  }
});

root.addEventListener('keydown', (e) => {
  if (settingsOpen && e.key === 'Escape') {
    e.preventDefault();
    onCloseSettings();
    return;
  }
  if (settingsOpen) return;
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
  emptyRepo = false;
  emptyReason = '';
  renderLoading(root, { session: sessionView() });
  const lastId = storage.getItem(LAST_KEY);
  const saved = lastId ? readProgress(storage, lastId) : null;
  const savedValid = savedRound(saved);
  let remote;
  try {
    remote = await sync.loadLatestRound();
  } catch {
    remote = { ok: false, reason: 'offline' };
  }

  const custom = !isDefaultRepo(settings);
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
    const builtinLabel = !custom && savedValid.roundId === builtinRound.roundId && remote.reason === 'empty';
    adopt(savedValid, next, builtinLabel ? '内置第一轮' : '本机保存的轮次', remote.reason, next.stage !== 'intro');
  } else if (custom) {
    emptyRepo = true;
    emptyReason = remote.reason || 'empty';
    adopt(builtinRound, quiz.initialState(builtinRound), '等待第一轮', remote.reason === 'empty' ? '' : remote.reason, false);
    if (remote.reason && remote.reason !== 'empty') {
      sourceNote = REASON[remote.reason] || '暂时读不到这个仓库的轮次。';
    } else {
      sourceNote = '这个仓库还没有打开的 round 议题。';
    }
  } else {
    const wrap = readProgress(storage, builtinRound.roundId);
    const next = wrap ? quiz.hydrate(builtinRound, wrap.state) : quiz.initialState(builtinRound);
    adopt(builtinRound, next, '内置第一轮', remote.reason, next.stage !== 'intro');
  }
  if (queryNote) {
    sourceNote = sourceNote ? `${queryNote} ${sourceNote}` : queryNote;
    queryNote = '';
  }
  paint();
}

function startApp() {
  const previous = settings;
  const applied = applyQueryOverrides(settings, globalThis.location ? globalThis.location.search : '');
  settings = applied.settings;
  if (applied.query.repoOk && repoSlug(settings) !== repoSlug(previous) && settings.owner !== previous.owner) {
    settings.token = '';
  }
  if (applied.query.repoOk || applied.query.agentOk) {
    writeSettings(rawStorage, settings);
    syncAddressBar();
  }
  if (applied.query.repoOk === false) queryNote = applied.query.repoError;
  if (applied.query.agentOk === false) {
    queryNote = queryNote ? `${queryNote} ${applied.query.agentError}` : applied.query.agentError;
  }
  settingsDraft = draftFrom(settings);
  bindSession();
  boot();
}

startApp();
