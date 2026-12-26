// Fix / question / vocab-edit issue payloads. Pure.

import { fenceJson } from './result.js';

export const FIX_CATEGORIES = [
  { id: 'wrong_answer', label: '题干/答案有误' },
  { id: 'lemma_form', label: '原型/词形不对' },
  { id: 'meaning', label: '中文释义不准' },
  { id: 'other', label: '其他问题' },
];

export const ASK_CHIPS = ['词性/冠词怎么记？', '和近义词有什么区别？', '这里为什么这样变形？'];

const STAGES = new Set(['flip', 'mc', 'spell', 'sentence']);
const CATEGORIES = new Set(FIX_CATEGORIES.map((item) => item.id));

function clip(text, max) {
  const value = String(text || '').trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function studyContext(round, state, item) {
  if (!item || !state || !STAGES.has(state.stage)) return null;
  let question = '';
  if (state.stage === 'flip') question = item.de;
  else if (state.stage === 'mc') question = item.mc && item.mc.q ? item.mc.q : item.de;
  else if (state.stage === 'spell') question = item.sp && item.sp.prompt ? item.sp.prompt : item.zh;
  else question = item.sen && item.sen.zh ? item.sen.zh : item.de;
  return {
    roundId: round.roundId,
    stage: state.stage,
    item: { id: item.id, de: item.de, zh: item.zh || '' },
    question: clip(question, 500),
  };
}

export function buildFixDocument(ctx, draft, date) {
  const category = CATEGORIES.has(draft && draft.category) ? draft.category : 'other';
  return {
    v: 1,
    type: 'fix',
    roundId: ctx.roundId,
    date,
    stage: ctx.stage,
    item: { id: ctx.item.id, de: ctx.item.de, zh: ctx.item.zh || '' },
    question: ctx.question || '',
    category,
    note: clip(draft && draft.note, 2000),
  };
}

export function buildQuestionDocument(ctx, ask, date) {
  return {
    v: 1,
    type: 'question',
    roundId: ctx.roundId,
    date,
    stage: ctx.stage,
    item: { id: ctx.item.id, de: ctx.item.de, zh: ctx.item.zh || '' },
    question: ctx.question || '',
    ask: clip(ask, 2000),
  };
}

export function fixIssueTitle(doc) {
  return `题目反馈 ${doc.roundId} ${doc.item.id}`;
}

export function questionIssueTitle(doc) {
  return `知识点提问 ${doc.item.de}`;
}

export function vocabEditTitle(date) {
  return `词库变更 ${date}`;
}

export function issueBody(doc) {
  return fenceJson(doc);
}

export function fixClipboard(doc, issue) {
  const lines = [
    `题目反馈 ${doc.roundId} ${doc.item.id}`,
    issue && issue.number ? `Issue #${issue.number} ${issue.url || ''}`.trim() : '',
    `词：${doc.item.de}（${doc.item.id}）`,
    `阶段：${doc.stage}`,
    `题目：${doc.question}`,
    `类别：${doc.category}`,
    doc.note ? `说明：${doc.note}` : '',
    '请按 fix 议题修正题目或词条，不要把它当成知识点提问。',
  ];
  return lines.filter(Boolean).join('\n');
}

export function questionClipboard(doc, issue) {
  const lines = [
    `我想问一个德语知识点，请直接在对话里回答。`,
    issue && issue.number ? `相关议题：#${issue.number} ${issue.url || ''}`.trim() : '',
    `词：${doc.item.de}${doc.item.zh ? ` · ${doc.item.zh}` : ''}`,
    `当前题目：${doc.question}`,
    `阶段：${doc.stage}`,
    `我的问题：${doc.ask}`,
  ];
  return lines.filter(Boolean).join('\n');
}

export function appendAsk(current, chip) {
  const text = String(current || '').trim();
  const extra = String(chip || '').trim();
  if (!extra) return text;
  if (!text) return extra;
  if (text.includes(extra)) return text;
  return `${text}\n${extra}`;
}
