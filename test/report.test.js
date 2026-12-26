import assert from 'node:assert/strict';
import test from 'node:test';
import { builtinRound } from '../data/builtin-round.js';
import { createGitHubIssue, prepareLabeledIssue } from '../adapters/sync.js';
import { initialState, start } from '../core/quiz.js';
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
import { vocabEditDocument } from '../core/vocab.js';
import { setupPrompt } from '../adapters/setup.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    async json() {
      return body;
    },
  };
}

test('study context captures the current word, stage, and prompt', () => {
  const state = start(initialState(builtinRound));
  const item = builtinRound.items[0];
  const ctx = studyContext(builtinRound, { ...state, stage: 'mc' }, item);
  assert.equal(ctx.stage, 'mc');
  assert.equal(ctx.item.id, item.id);
  assert.equal(ctx.question, item.mc.q);
});

test('fix and question documents match the issue schema', () => {
  const ctx = {
    roundId: 'r-20261201-1',
    stage: 'spell',
    item: { id: 'paket', de: 'Paket', zh: '包裹' },
    question: '包裹（名词）',
  };
  const fix = buildFixDocument(ctx, { category: 'lemma_form', note: '应收录 das Paket' }, '2026-12-26');
  assert.equal(fix.v, 1);
  assert.equal(fix.type, 'fix');
  assert.equal(fix.category, 'lemma_form');
  assert.equal(fixIssueTitle(fix), '题目反馈 r-20261201-1 paket');
  const question = buildQuestionDocument(ctx, '这里为什么这样变形？', '2026-12-26');
  assert.equal(question.type, 'question');
  assert.equal(questionIssueTitle(question), '知识点提问 Paket');
  assert.match(fixClipboard(fix), /不要把它当成知识点提问/);
  assert.match(questionClipboard(question), /请直接在对话里回答/);
  assert.equal(appendAsk('', '词性/冠词怎么记？'), '词性/冠词怎么记？');
  assert.match(appendAsk('冠词呢', '词性/冠词怎么记？'), /词性\/冠词怎么记/);
});

test('fallback issue URLs carry labels, assignee, and fenced json', () => {
  const ctx = {
    roundId: 'r-20261201-1',
    stage: 'flip',
    item: { id: 'automat', de: 'Automat', zh: '机器' },
    question: 'Automat',
  };
  const fix = prepareLabeledIssue(
    { title: fixIssueTitle(buildFixDocument(ctx, { category: 'other', note: 'x' }, '2026-12-26')), doc: buildFixDocument(ctx, { category: 'other', note: 'x' }, '2026-12-26'), labels: ['fix'] },
    { owner: 'alice', repo: 'notes' },
  );
  const url = new URL(fix.url);
  assert.equal(url.searchParams.get('labels'), 'fix');
  assert.equal(url.searchParams.get('assignees'), 'alice');
  assert.match(url.searchParams.get('title'), /题目反馈/);
  assert.match(fix.body, /```json/);
  const edit = vocabEditDocument([{ op: 'delete', id: 'automat' }], '2026-12-26');
  assert.equal(vocabEditTitle('2026-12-26'), '词库变更 2026-12-26');
  const prepared = prepareLabeledIssue(
    { title: vocabEditTitle('2026-12-26'), doc: edit, labels: ['vocab-edit'] },
    { owner: 'alice', repo: 'notes' },
  );
  assert.equal(new URL(prepared.url).searchParams.get('labels'), 'vocab-edit');
});

test('token submit posts fix and question issues', async () => {
  const calls = [];
  const posted = await createGitHubIssue(
    {
      title: '题目反馈 r-1 paket',
      body: '```json\n{"v":1}\n```',
      labels: ['fix'],
      assignees: ['alice'],
    },
    {
      owner: 'alice',
      repo: 'notes',
      token: 'ghp_test',
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return jsonResponse(201, { number: 18, html_url: 'https://github.com/alice/notes/issues/18' });
      },
    },
  );
  assert.equal(posted.ok, true);
  assert.equal(posted.issue.number, 18);
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.labels, ['fix']);
  assert.deepEqual(body.assignees, ['alice']);
  const question = await createGitHubIssue(
    { title: '知识点提问 Paket', body: '```json\n{}\n```', labels: ['question'] },
    {
      owner: 'alice',
      repo: 'notes',
      token: 'ghp_test',
      fetchImpl: async () => jsonResponse(201, { number: 19, html_url: 'https://github.com/alice/notes/issues/19' }),
    },
  );
  assert.equal(question.issue.number, 19);
});

test('setup prompts teach lemma collection and the new issue labels', () => {
  const grok = setupPrompt({ agent: 'grok-bot', owner: 'bob', repo: 'deutsch' });
  const dot = setupPrompt({ agent: 'chatgpt-dot', owner: 'alice', repo: 'notes' });
  for (const prompt of [grok, dot]) {
    assert.match(prompt, /die Automaten/);
    assert.match(prompt, /原型/);
    assert.match(prompt, /标签 `fix`|标签：.*fix/);
    assert.match(prompt, /question/);
    assert.match(prompt, /vocab-edit/);
    assert.match(prompt, /vocab/);
  }
});
