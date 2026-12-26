// Fix, question, and vocab-manager overlays. Paint only; state lives in app.js.

import { ASK_CHIPS, FIX_CATEGORIES } from '../core/report.js';
import { lemmaHint } from '../core/vocab.js';
import { h } from './dom.js';

const STAGE_LABEL = { flip: '翻卡', mc: '选词义', spell: '默写', sentence: '造句' };
const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'new', label: '新词' },
  { id: 'weak', label: '待加强' },
  { id: 'mastered', label: '已掌握' },
  { id: 'due', label: '今日到期' },
];

function backdrop(kind, panel) {
  return h('div', { class: `overlay-backdrop ${kind}`, dataset: { testid: `${kind}-backdrop` } }, panel);
}

function contextCard(ctx) {
  if (!ctx) return null;
  return h(
    'div',
    { class: 'ctx-card', dataset: { testid: 'issue-context' } },
    h('p', { class: 'ctx-word', text: `${ctx.item.de}${ctx.item.zh ? ` · ${ctx.item.zh}` : ''}` }),
    h('p', { class: 'help', text: `${ctx.item.id} · ${STAGE_LABEL[ctx.stage] || ctx.stage}` }),
    h('p', { class: 'ctx-q', text: ctx.question || '（当前没有题干）' }),
  );
}

function resultBox(result) {
  if (!result) return null;
  return h(
    'div',
    { class: `callout ${result.ok ? '' : 'bad-callout'}`, dataset: { testid: 'issue-result' } },
    h('strong', { text: result.title }),
    result.text ? h('p', { text: result.text }) : null,
    result.url
      ? h('a', { href: result.url, target: '_blank', rel: 'noopener noreferrer', text: result.linkLabel || '打开议题' })
      : null,
  );
}

function fallbackActions(issue, copyAction, copyLabel, openLabel) {
  if (!issue) return null;
  return h(
    'div',
    { class: 'actions' },
    h('a', {
      class: 'btn btn-primary',
      href: issue.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      dataset: { action: 'open-issue-fallback', testid: 'open-issue' },
      text: openLabel || '打开 GitHub 提交',
    }),
    h('button', {
      class: 'btn',
      type: 'button',
      dataset: { action: copyAction, testid: copyAction },
      text: copyLabel,
    }),
  );
}

export function studyTools() {
  return h(
    'div',
    { class: 'card-tools', dataset: { testid: 'card-tools' } },
    h(
      'button',
      { class: 'tool-btn tool-fix', type: 'button', dataset: { action: 'open-fix', testid: 'open-fix' } },
      h('span', { text: '反馈' }),
      h('small', { text: '题目报错' }),
    ),
    h(
      'button',
      { class: 'tool-btn tool-ask', type: 'button', dataset: { action: 'open-ask', testid: 'open-ask' } },
      h('span', { text: '提问' }),
      h('small', { text: '知识点' }),
    ),
  );
}

export function vocabChip(open) {
  return h(
    'button',
    {
      class: 'vocab-chip',
      type: 'button',
      dataset: { action: 'open-vocab', testid: 'open-vocab' },
      'aria-haspopup': 'dialog',
      'aria-expanded': open ? 'true' : 'false',
      text: '词库',
    },
  );
}

export function renderFixModal(fix) {
  if (!fix || !fix.open) return null;
  const draft = fix.draft || {};
  return backdrop(
    'dialog-center',
    h(
      'div',
      {
        class: 'dialog-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'fix-title',
        dataset: { testid: 'fix-modal' },
      },
      h(
        'div',
        { class: 'settings-head' },
        h('h2', { id: 'fix-title', text: '题目报错 / 修正' }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'close-fix', testid: 'close-fix' },
          text: '关闭',
        }),
      ),
      h('p', { class: 'help', text: '这里只报告题目或词条需要改正的地方。语法或用法问题请用「提问」。' }),
      contextCard(fix.context),
      h('p', { class: 'subhead', text: '问题类别' }),
      h(
        'div',
        { class: 'chip-row' },
        FIX_CATEGORIES.map((item) =>
          h('button', {
            class: `chip${draft.category === item.id ? ' active' : ''}`,
            type: 'button',
            dataset: { action: 'fix-category', category: item.id, testid: `fix-${item.id}` },
            text: item.label,
          }),
        ),
      ),
      h('label', { class: 'settings-field' }, h('span', { text: '简要说明' }), h('textarea', {
        id: 'fix-note',
        class: 'field',
        rows: '3',
        dataset: { testid: 'fix-note' },
        placeholder: '哪里不对，应该改成什么',
        text: draft.note || '',
      })),
      resultBox(fix.result),
      fix.hasToken
        ? h(
            'div',
            { class: 'actions' },
            h('button', {
              class: 'btn btn-primary',
              type: 'button',
              dataset: { action: 'submit-fix', testid: 'submit-fix' },
              text: fix.busy ? '正在提交…' : '提交反馈',
            }),
            h('button', {
              class: 'btn',
              type: 'button',
              dataset: { action: 'copy-fix', testid: 'copy-fix' },
              text: '复制给助手',
            }),
          )
        : fallbackActions(fix.issue, 'copy-fix', '复制反馈内容'),
    ),
  );
}

export function renderAskModal(ask) {
  if (!ask || !ask.open) return null;
  return backdrop(
    'dialog-center',
    h(
      'div',
      {
        class: 'dialog-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'ask-title',
        dataset: { testid: 'ask-modal' },
      },
      h(
        'div',
        { class: 'settings-head' },
        h('h2', { id: 'ask-title', text: '知识点提问' }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'close-ask', testid: 'close-ask' },
          text: '关闭',
        }),
      ),
      h('p', { class: 'help', text: '这里问语法、词性或用法。题目本身写错了，请用「反馈」。' }),
      contextCard(ask.context),
      h(
        'div',
        { class: 'chip-row' },
        ASK_CHIPS.map((chip) =>
          h('button', {
            class: 'chip',
            type: 'button',
            dataset: { action: 'ask-chip', chip, testid: 'ask-chip' },
            text: chip,
          }),
        ),
      ),
      h('label', { class: 'settings-field' }, h('span', { text: '你的问题' }), h('textarea', {
        id: 'ask-text',
        class: 'field',
        rows: '4',
        dataset: { testid: 'ask-text' },
        placeholder: '想弄清哪一点？',
        text: ask.draft || '',
      })),
      resultBox(ask.result),
      h(
        'div',
        { class: 'actions' },
        ask.hasToken
          ? h('button', {
              class: 'btn btn-primary',
              type: 'button',
              dataset: { action: 'submit-ask', testid: 'submit-ask' },
              text: ask.busy ? '正在提交…' : '提交提问',
            })
          : ask.issue
            ? h('a', {
                class: 'btn btn-primary',
                href: ask.issue.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                dataset: { action: 'open-issue-fallback', testid: 'open-ask-issue' },
                text: '打开 GitHub 提交',
              })
            : null,
        h('button', {
          class: 'btn',
          type: 'button',
          dataset: { action: 'copy-ask', testid: 'copy-ask' },
          text: '复制问题去问助手',
        }),
      ),
    ),
  );
}

function knownLabel(known) {
  return known || '新词';
}

function masteredKnown(known) {
  return known === '认识' || known === '已掌握' || known === '较熟' || known === '熟悉' || known === '掌握';
}

function vocabRow(entry, pendingIds) {
  const pending = pendingIds && pendingIds.has(entry.id);
  return h(
    'article',
    { class: `vocab-row${pending ? ' pending' : ''}`, dataset: { testid: 'vocab-row', id: entry.id } },
    h(
      'div',
      { class: 'vocab-main' },
      h(
        'h3',
        null,
        entry.art ? h('span', { class: `art ${entry.art}`, text: entry.art }) : null,
        entry.art ? ' ' : '',
        entry.de.replace(/^(der|die|das)\s+/i, ''),
      ),
      h(
        'p',
        { class: 'vocab-sub' },
        [entry.pos, entry.plural, entry.forms].filter(Boolean).join(' · ') || '—',
      ),
      h('p', { class: 'vocab-zh', text: entry.zh || '（还没有中文义）' }),
    ),
    h(
      'div',
      { class: 'vocab-side' },
      h('span', { class: `pill ${masteredKnown(entry.known) ? 'new' : entry.known ? 'error' : ''}`, text: knownLabel(entry.known) }),
      entry.next_review ? h('small', { text: entry.next_review }) : null,
      h(
        'div',
        { class: 'vocab-row-actions' },
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'edit-vocab', id: entry.id, testid: 'edit-vocab' },
          text: '编辑',
        }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'delete-vocab', id: entry.id, testid: 'delete-vocab' },
          text: '删除',
        }),
      ),
    ),
  );
}

function vocabForm(form) {
  if (!form) return null;
  const hint = lemmaHint(form);
  return h(
    'div',
    { class: 'vocab-form', dataset: { testid: 'vocab-form' } },
    h('h3', { text: form.id && form.mode === 'edit' ? '编辑词条' : '新增词条' }),
    h('p', {
      class: /可能是复数|不定式/.test(hint) ? 'help lemma-warn' : 'help',
      dataset: { testid: 'lemma-hint' },
      text: hint,
    }),
    h('label', { class: 'settings-field' }, h('span', { text: '德语原型' }), h('input', {
      id: 'vocab-de',
      class: 'field',
      dataset: { field: 'vocab-de', testid: 'vocab-de' },
      value: form.de || '',
      placeholder: 'der Automat / ablegen',
      autocomplete: 'off',
    })),
    h(
      'div',
      { class: 'form-grid' },
      h('label', { class: 'settings-field' }, h('span', { text: '冠词' }), h('input', {
        id: 'vocab-art',
        class: 'field',
        dataset: { field: 'vocab-art' },
        value: form.art || '',
        placeholder: 'der / die / das',
      })),
      h('label', { class: 'settings-field' }, h('span', { text: '词性' }), h('input', {
        id: 'vocab-pos',
        class: 'field',
        dataset: { field: 'vocab-pos' },
        value: form.pos || '',
        placeholder: '名词 / 动词',
      })),
    ),
    h(
      'div',
      { class: 'form-grid' },
      h('label', { class: 'settings-field' }, h('span', { text: '复数' }), h('input', {
        id: 'vocab-plural',
        class: 'field',
        dataset: { field: 'vocab-plural', testid: 'vocab-plural' },
        value: form.plural || '',
        placeholder: 'die Automaten',
      })),
      h('label', { class: 'settings-field' }, h('span', { text: '词形' }), h('input', {
        id: 'vocab-forms',
        class: 'field',
        dataset: { field: 'vocab-forms' },
        value: form.forms || '',
        placeholder: 'n-Deklination',
      })),
    ),
    h('label', { class: 'settings-field' }, h('span', { text: '中文义' }), h('input', {
      id: 'vocab-zh',
      class: 'field',
      dataset: { field: 'vocab-zh', testid: 'vocab-zh' },
      value: form.zh || '',
    })),
    h('label', { class: 'settings-field' }, h('span', { text: '备注' }), h('input', {
      id: 'vocab-note',
      class: 'field',
      dataset: { field: 'vocab-note' },
      value: form.note || '',
    })),
    form.error ? h('p', { class: 'settings-error', text: form.error }) : null,
    h(
      'div',
      { class: 'actions' },
      h('button', {
        class: 'btn btn-primary',
        type: 'button',
        dataset: { action: 'save-vocab-form', testid: 'save-vocab-form' },
        text: '写入待同步',
      }),
      h('button', {
        class: 'btn',
        type: 'button',
        dataset: { action: 'cancel-vocab-form' },
        text: '取消',
      }),
    ),
  );
}

export function renderVocabManager(vocab) {
  if (!vocab || !vocab.open) return null;
  const pendingCount = vocab.pendingCount || 0;
  return h(
    'div',
    { class: 'settings-backdrop vocab-backdrop', dataset: { testid: 'vocab-backdrop' } },
    h(
      'div',
      {
        class: 'settings-panel vocab-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'vocab-title',
        dataset: { testid: 'vocab-panel' },
      },
      h(
        'div',
        { class: 'settings-head' },
        h('h2', { id: 'vocab-title', text: '词库管理' }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'close-vocab', testid: 'close-vocab' },
          text: '关闭',
        }),
      ),
      vocab.notice ? h('p', { class: 'note', dataset: { testid: 'vocab-notice' }, text: vocab.notice }) : null,
      h('p', { class: 'help', text: vocab.sourceLabel || '' }),
      h('input', {
        id: 'vocab-search',
        class: 'field',
        dataset: { testid: 'vocab-search' },
        value: vocab.query || '',
        placeholder: '搜索德语、复数、词形、中文或备注',
        autocomplete: 'off',
      }),
      h(
        'div',
        { class: 'chip-row', dataset: { testid: 'vocab-filters' } },
        FILTERS.map((item) =>
          h('button', {
            class: `chip${vocab.filter === item.id ? ' active' : ''}`,
            type: 'button',
            dataset: { action: 'vocab-filter', filter: item.id },
            text: item.label,
          }),
        ),
      ),
      h('p', {
        class: 'help',
        dataset: { testid: 'vocab-count' },
        text: `显示 ${vocab.filteredCount || 0} / ${vocab.totalCount || 0}`,
      }),
      h(
        'div',
        { class: 'actions' },
        h('button', {
          class: 'btn btn-primary',
          type: 'button',
          dataset: { action: 'add-vocab', testid: 'add-vocab' },
          text: '新增词条',
        }),
        h('button', {
          class: 'btn',
          type: 'button',
          dataset: { action: 'reload-vocab', testid: 'reload-vocab' },
          text: vocab.loading ? '正在读取…' : '重新读取',
        }),
      ),
      pendingCount
        ? h(
            'div',
            { class: 'sync-bar', dataset: { testid: 'vocab-sync-bar' } },
            h('p', { text: `有 ${pendingCount} 条未同步变更` }),
            h(
              'div',
              { class: 'actions' },
              vocab.hasToken
                ? h('button', {
                    class: 'btn btn-primary',
                    type: 'button',
                    dataset: { action: 'submit-vocab', testid: 'submit-vocab' },
                    text: vocab.busy ? '正在同步…' : '同步保存变更',
                  })
                : vocab.issue
                  ? h('a', {
                      class: 'btn btn-primary',
                      href: vocab.issue.url,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      dataset: { action: 'open-vocab-issue', testid: 'open-vocab-issue' },
                      text: '打开 GitHub 提交',
                    })
                  : null,
              h('button', {
                class: 'btn',
                type: 'button',
                dataset: { action: 'copy-vocab', testid: 'copy-vocab' },
                text: '复制变更',
              }),
              h('button', {
                class: 'btn btn-ghost',
                type: 'button',
                dataset: { action: 'undo-vocab', testid: 'undo-vocab' },
                text: '撤销上一条',
              }),
              h('button', {
                class: 'btn btn-ghost',
                type: 'button',
                dataset: { action: 'clear-vocab-pending', testid: 'clear-vocab-pending' },
                text: '取消全部',
              }),
            ),
          )
        : null,
      vocabForm(vocab.form),
      h(
        'div',
        { class: 'vocab-list', dataset: { testid: 'vocab-list' } },
        (vocab.rows || []).map((entry) => vocabRow(entry, vocab.pendingIds)),
      ),
      resultBox(vocab.result),
    ),
  );
}
