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
  createGitHubIssue,
  createGitHubSync,
  createResultIssues,
  prepareLabeledIssue,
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
  readVocabPending,
  writeProgress,
  writeVocabCache,
  writeVocabPending,
} from '../adapters/storage.js';
import { builtinRound } from '../data/builtin-round.js';
import {
  appendAsk,
  buildFixDocument,
  buildQuestionDocument,
  fixClipboard,
  fixIssueTitle,
  questionClipboard,
  questionIssueTitle,
  studyContext,
  vocabEditTitle,
} from '../core/report.js';
import { localISODate } from '../core/result.js';
import { validateRound } from '../core/round.js';
import {
  applyVocabOps,
  entriesFromRound,
  filterVocab,
  findSimilarEntry,
  lemmaHint,
  makeEntryId,
  normalizeEntry,
  parseArticle,
  vocabEditDocument,
} from '../core/vocab.js';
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
let fixOpen = false;
let fixDraft = { category: 'wrong_answer', note: '' };
let fixResult = null;
let fixBusy = false;
let fixFocus = false;
let askOpen = false;
let askDraft = '';
let askResult = null;
let askBusy = false;
let askFocus = false;
let vocabOpen = false;
let vocabLoading = false;
let vocabBusy = false;
let vocabSnapshot = null;
let vocabSource = '';
let vocabNotice = '';
let vocabQuery = '';
let vocabFilter = 'all';
let vocabForm = null;
let vocabResult = null;
let vocabFocusSearch = false;
let vocabFocusForm = false;
let vocabPending = [];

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
  vocabPending = readVocabPending(storage);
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

function currentStudyContext() {
  return studyContext(round, state, quiz.currentItem(round, state));
}

function labeledIssue(title, doc, labels) {
  return prepareLabeledIssue({ title, doc, labels }, targetOpts());
}

function currentFixIssue() {
  const ctx = currentStudyContext();
  if (!ctx) return null;
  const doc = buildFixDocument(ctx, fixDraft, localISODate());
  return labeledIssue(fixIssueTitle(doc), doc, ['fix']);
}

function currentAskIssue() {
  const ctx = currentStudyContext();
  if (!ctx || !String(askDraft || '').trim()) return null;
  const doc = buildQuestionDocument(ctx, askDraft, localISODate());
  return labeledIssue(questionIssueTitle(doc), doc, ['question']);
}

function currentVocabIssue() {
  if (!vocabPending.length) return null;
  const date = localISODate();
  const doc = vocabEditDocument(vocabPending, date);
  return labeledIssue(vocabEditTitle(date), doc, ['vocab-edit']);
}

function baseVocabEntries() {
  if (vocabSnapshot && Array.isArray(vocabSnapshot.entries)) return vocabSnapshot.entries;
  return entriesFromRound(round, state.results);
}

function visibleVocabEntries() {
  return applyVocabOps(baseVocabEntries(), vocabPending);
}

function vocabView() {
  const all = visibleVocabEntries();
  const rows = filterVocab(all, { query: vocabQuery, filter: vocabFilter, today: localISODate() });
  const pendingIds = new Set();
  for (const op of vocabPending) {
    if (op.op === 'delete' && op.id) pendingIds.add(op.id);
    else if (op.entry && op.entry.id) pendingIds.add(op.entry.id);
    else if (op.id) pendingIds.add(op.id);
  }
  return {
    open: vocabOpen,
    loading: vocabLoading,
    busy: vocabBusy,
    notice: vocabNotice,
    sourceLabel: vocabSource,
    query: vocabQuery,
    filter: vocabFilter,
    rows,
    filteredCount: rows.length,
    totalCount: all.length,
    form: vocabForm,
    pendingCount: vocabPending.length,
    pendingIds,
    hasToken: !!settings.token,
    issue: currentVocabIssue(),
    result: vocabResult,
    focusSearch: vocabFocusSearch,
    focusForm: vocabFocusForm,
  };
}

function overlayOpen() {
  return settingsOpen || fixOpen || askOpen || vocabOpen;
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
    fix: {
      open: fixOpen,
      draft: fixDraft,
      context: currentStudyContext(),
      result: fixResult,
      busy: fixBusy,
      hasToken: !!settings.token,
      issue: currentFixIssue(),
      focus: fixFocus,
    },
    ask: {
      open: askOpen,
      draft: askDraft,
      context: currentStudyContext(),
      result: askResult,
      busy: askBusy,
      hasToken: !!settings.token,
      issue: currentAskIssue(),
      focus: askFocus,
    },
    vocab: vocabView(),
  });
  settingsFocus = false;
  fixFocus = false;
  askFocus = false;
  vocabFocusSearch = false;
  vocabFocusForm = false;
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
  fixOpen = false;
  askOpen = false;
  vocabOpen = false;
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
  vocabSnapshot = null;
  vocabPending = readVocabPending(storage);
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

function persistPending() {
  writeVocabPending(storage, vocabPending);
}

function onOpenFix() {
  if (!currentStudyContext()) return;
  askOpen = false;
  vocabOpen = false;
  settingsOpen = false;
  fixOpen = true;
  fixResult = null;
  fixFocus = true;
  paint();
}

function onCloseFix() {
  fixOpen = false;
  paint();
}

function onOpenAsk() {
  if (!currentStudyContext()) return;
  fixOpen = false;
  vocabOpen = false;
  settingsOpen = false;
  askOpen = true;
  askResult = null;
  askFocus = true;
  paint();
}

function onCloseAsk() {
  askOpen = false;
  paint();
}

async function submitLabeled(issue, labels) {
  return createGitHubIssue(
    { title: issue.title, body: issue.body, labels, assignees: [settings.owner] },
    { ...targetOpts() },
  );
}

async function onSubmitFix() {
  if (fixBusy) return;
  const issue = currentFixIssue();
  if (!issue) return;
  if (!String(fixDraft.note || '').trim()) {
    setToast('请先写一句说明。');
    paint();
    return;
  }
  if (!settings.token) {
    paint();
    return;
  }
  fixBusy = true;
  paint();
  const posted = await submitLabeled(issue, ['fix']);
  fixBusy = false;
  if (!posted.ok) {
    fixResult = { ok: false, title: '没能直接提交', text: CONNECT_REASON[posted.reason] || '请改用打开 GitHub 提交。' };
    paint();
    return;
  }
  const doc = issue.doc;
  fixResult = {
    ok: true,
    title: '反馈已提交',
    text: settings.agent === 'chatgpt-dot' ? '如果 Dot 没有自动看到，把复制的内容发给它。' : '助手会按这张议题修正题目。',
    url: posted.issue.url,
    linkLabel: posted.issue.number ? `Issue #${posted.issue.number}` : '打开议题',
  };
  setToast('题目反馈已提交');
  paint();
  fixResult.clipboard = fixClipboard(doc, posted.issue);
}

async function onCopyFix() {
  const issue = currentFixIssue();
  if (!issue) return;
  const posted = fixResult && fixResult.url ? { url: fixResult.url } : null;
  await copyText(fixClipboard(issue.doc, posted), '已复制反馈内容');
}

async function onSubmitAsk() {
  if (askBusy) return;
  const issue = currentAskIssue();
  if (!issue) {
    setToast('请先写下你的问题。');
    paint();
    return;
  }
  if (!settings.token) {
    paint();
    return;
  }
  askBusy = true;
  paint();
  const posted = await submitLabeled(issue, ['question']);
  askBusy = false;
  if (!posted.ok) {
    askResult = { ok: false, title: '没能直接提交', text: CONNECT_REASON[posted.reason] || '请改用复制问题去问助手。' };
    paint();
    return;
  }
  askResult = {
    ok: true,
    title: '提问已提交',
    text: '助手会在对话里回答这个知识点，不会把它当成改题。',
    url: posted.issue.url,
    linkLabel: posted.issue.number ? `Issue #${posted.issue.number}` : '打开议题',
  };
  setToast('知识点提问已提交');
  paint();
}

async function onCopyAsk() {
  const ctx = currentStudyContext();
  if (!ctx) return;
  if (!String(askDraft || '').trim()) {
    setToast('请先写下你的问题。');
    paint();
    return;
  }
  const doc = buildQuestionDocument(ctx, askDraft, localISODate());
  await copyText(questionClipboard(doc, askResult && askResult.url ? { url: askResult.url } : null), '已复制问题');
}

async function loadVocab() {
  vocabLoading = true;
  vocabNotice = '';
  paint();
  let remote;
  try {
    remote = await sync.loadLatestVocab();
  } catch {
    remote = { ok: false, reason: 'offline' };
  }
  vocabLoading = false;
  if (remote.ok) {
    vocabSnapshot = remote.snapshot;
    vocabSource = remote.label || 'GitHub 词库';
    vocabNotice = remote.via === 'cache' ? '暂时读不到最新词库，已用本机缓存。' : '';
  } else {
    vocabSnapshot = null;
    vocabSource = '当前轮次词表';
    vocabNotice =
      remote.reason === 'empty'
        ? '这个仓库还没有打开的 vocab 快照。你可以先浏览本轮单词，并新增词条；提交后助手会发布词库快照。'
        : '暂时读不到词库快照。下面先显示本轮单词，仍可新增或修改。';
  }
  paint();
}

async function onOpenVocab() {
  fixOpen = false;
  askOpen = false;
  settingsOpen = false;
  vocabOpen = true;
  vocabResult = null;
  vocabFocusSearch = true;
  paint();
  await loadVocab();
}

function onCloseVocab() {
  vocabOpen = false;
  vocabForm = null;
  paint();
}

function emptyVocabForm(mode, entry) {
  return {
    mode,
    id: entry ? entry.id : '',
    de: entry ? entry.de : '',
    art: entry ? entry.art || '' : '',
    pos: entry ? entry.pos || '' : '',
    plural: entry ? entry.plural || '' : '',
    forms: entry ? entry.forms || '' : '',
    zh: entry ? entry.zh || '' : '',
    note: entry ? entry.note || '' : '',
    error: '',
  };
}

function onAddVocab() {
  vocabForm = emptyVocabForm('add');
  vocabFocusForm = true;
  paint();
}

function onEditVocab(id) {
  const entry = visibleVocabEntries().find((item) => item.id === id);
  if (!entry) return;
  vocabForm = emptyVocabForm('edit', entry);
  vocabFocusForm = true;
  paint();
}

function onDeleteVocab(id) {
  const entry = visibleVocabEntries().find((item) => item.id === id);
  if (!entry) return;
  if (!globalThis.confirm(`确定删除「${entry.de}」？`)) return;
  vocabPending = [...vocabPending, { op: 'delete', id }];
  persistPending();
  if (vocabForm && vocabForm.id === id) vocabForm = null;
  paint();
}

function readVocabFormFromDom() {
  if (!vocabForm) return;
  const take = (id) => {
    const node = root.querySelector(`#${id}`);
    return node ? node.value : '';
  };
  vocabForm.de = take('vocab-de');
  vocabForm.art = take('vocab-art');
  vocabForm.pos = take('vocab-pos');
  vocabForm.plural = take('vocab-plural');
  vocabForm.forms = take('vocab-forms');
  vocabForm.zh = take('vocab-zh');
  vocabForm.note = take('vocab-note');
}

function refreshLemmaHint() {
  if (!vocabForm) return;
  const hint = root.querySelector('[data-testid="lemma-hint"]');
  if (!hint) return;
  const text = lemmaHint(vocabForm);
  hint.textContent = text;
  hint.classList.toggle('lemma-warn', /可能是复数|不定式/.test(text));
}

function onSaveVocabForm() {
  if (!vocabForm) return;
  readVocabFormFromDom();
  const parsed = parseArticle(vocabForm.de);
  const art = ['der', 'die', 'das'].includes(vocabForm.art) ? vocabForm.art : parsed ? parsed.art : '';
  const de = vocabForm.de.trim();
  if (!de) {
    vocabForm.error = '请填写德语原型。';
    paint();
    return;
  }
  if (!String(vocabForm.zh || '').trim()) {
    vocabForm.error = '请填写中文义。';
    paint();
    return;
  }
  const hint = lemmaHint({ de, art, pos: vocabForm.pos, plural: vocabForm.plural });
  if (/可能是复数/.test(hint)) {
    vocabForm.error = hint;
    paint();
    return;
  }
  if (vocabForm.mode !== 'edit') {
    const similar = findSimilarEntry(visibleVocabEntries(), de, vocabForm.plural);
    if (similar) {
      vocabForm.error = `词库里已有「${similar.de}」${similar.plural ? `，复数 ${similar.plural}` : ''}。请编辑已有词条，不要重复新增。`;
      paint();
      return;
    }
  }
  const ids = new Set(visibleVocabEntries().map((entry) => entry.id));
  const id = vocabForm.mode === 'edit' && vocabForm.id ? vocabForm.id : makeEntryId(de, ids);
  const entry = normalizeEntry({
    id,
    de,
    art,
    pos: vocabForm.pos,
    plural: vocabForm.plural,
    forms: vocabForm.forms,
    zh: vocabForm.zh,
    note: vocabForm.note,
    source: 'vocab-manager',
  });
  if (!entry) {
    vocabForm.error = '词条不完整。';
    paint();
    return;
  }
  if (vocabForm.mode === 'edit') vocabPending = [...vocabPending, { op: 'update', id, entry }];
  else vocabPending = [...vocabPending, { op: 'add', entry }];
  persistPending();
  vocabForm = null;
  paint();
}

function onUndoVocab() {
  if (!vocabPending.length) return;
  vocabPending = vocabPending.slice(0, -1);
  persistPending();
  paint();
}

function onClearVocabPending() {
  if (!vocabPending.length) return;
  if (!globalThis.confirm('取消全部未同步变更？')) return;
  vocabPending = [];
  persistPending();
  paint();
}

function applyPendingLocally() {
  const entries = applyVocabOps(baseVocabEntries(), vocabPending);
  vocabSnapshot = {
    v: 1,
    updated: localISODate(),
    total: entries.length,
    entries,
  };
  writeVocabCache(storage, { number: null, updatedAt: '', snapshot: vocabSnapshot });
  vocabPending = [];
  persistPending();
}

async function onSubmitVocab() {
  if (vocabBusy) return;
  const issue = currentVocabIssue();
  if (!issue) return;
  if (!settings.token) {
    paint();
    return;
  }
  vocabBusy = true;
  paint();
  const posted = await submitLabeled(issue, ['vocab-edit']);
  vocabBusy = false;
  if (!posted.ok) {
    vocabResult = { ok: false, title: '没能直接同步', text: CONNECT_REASON[posted.reason] || '请改用打开 GitHub 提交。' };
    paint();
    return;
  }
  applyPendingLocally();
  vocabResult = {
    ok: true,
    title: '词库变更已提交',
    text: '页面已先显示这些变更。助手处理后会发布新的 vocab 快照。',
    url: posted.issue.url,
    linkLabel: posted.issue.number ? `Issue #${posted.issue.number}` : '打开议题',
  };
  setToast('词库变更已提交');
  paint();
}

function onOpenVocabIssue() {
  applyPendingLocally();
  setToast('已打开 GitHub。提交后助手会更新词库快照。');
  paint();
}

async function onCopyVocab() {
  const issue = currentVocabIssue();
  if (!issue) return;
  await copyText(`${issue.title}\n\n${issue.body}\n`, '已复制词库变更');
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
  if (overlayOpen()) return;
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
    if (e.target.classList.contains('vocab-backdrop')) onCloseVocab();
    else onCloseSettings();
    return;
  }
  if (e.target.classList && e.target.classList.contains('dialog-center')) {
    if (fixOpen) onCloseFix();
    else if (askOpen) onCloseAsk();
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
  }   else if (action === 'clear-token') {
    syncDraftFromDom();
    settingsDraft.token = '';
    paint();
  } else if (action === 'open-fix') onOpenFix();
  else if (action === 'close-fix') onCloseFix();
  else if (action === 'fix-category') {
    fixDraft.category = node.dataset.category || 'other';
    paint();
  } else if (action === 'submit-fix') onSubmitFix();
  else if (action === 'copy-fix') onCopyFix();
  else if (action === 'open-ask') onOpenAsk();
  else if (action === 'close-ask') onCloseAsk();
  else if (action === 'ask-chip') {
    const area = root.querySelector('#ask-text');
    askDraft = appendAsk(area ? area.value : askDraft, node.dataset.chip || '');
    askFocus = true;
    paint();
  } else if (action === 'submit-ask') onSubmitAsk();
  else if (action === 'copy-ask') onCopyAsk();
  else if (action === 'open-vocab') onOpenVocab();
  else if (action === 'close-vocab') onCloseVocab();
  else if (action === 'reload-vocab') loadVocab();
  else if (action === 'vocab-filter') {
    vocabFilter = node.dataset.filter || 'all';
    paint();
  } else if (action === 'add-vocab') onAddVocab();
  else if (action === 'edit-vocab') onEditVocab(node.dataset.id);
  else if (action === 'delete-vocab') onDeleteVocab(node.dataset.id);
  else if (action === 'save-vocab-form') onSaveVocabForm();
  else if (action === 'cancel-vocab-form') {
    vocabForm = null;
    paint();
  } else if (action === 'undo-vocab') onUndoVocab();
  else if (action === 'clear-vocab-pending') onClearVocabPending();
  else if (action === 'submit-vocab') onSubmitVocab();
  else if (action === 'open-vocab-issue') onOpenVocabIssue();
  else if (action === 'copy-vocab') onCopyVocab();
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
  } else if (e.target.id === 'fix-note') {
    fixDraft.note = e.target.value;
  } else if (e.target.id === 'ask-text') {
    askDraft = e.target.value;
  } else if (e.target.id === 'vocab-search') {
    vocabQuery = e.target.value;
    vocabFocusSearch = true;
    paint();
  } else if (e.target.dataset && String(e.target.dataset.field || '').startsWith('vocab-')) {
    readVocabFormFromDom();
    if (vocabForm) vocabForm.error = '';
    const err = root.querySelector('.vocab-form .settings-error');
    if (err) err.remove();
    refreshLemmaHint();
  }
});

root.addEventListener('change', (e) => {
  if (e.target && e.target.name === 'agent') {
    settingsDraft.agent = e.target.value;
    paint();
  }
});

root.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && overlayOpen()) {
    e.preventDefault();
    if (fixOpen) onCloseFix();
    else if (askOpen) onCloseAsk();
    else if (vocabOpen) onCloseVocab();
    else onCloseSettings();
    return;
  }
  if (overlayOpen()) return;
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
