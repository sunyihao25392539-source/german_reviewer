// Settings drawer: agent, repo, token, connection test, share link, setup prompt.

import { AGENTS, agentLabel, repoSlug } from '../adapters/config.js';
import { setupChecklist } from '../adapters/setup.js';
import { h } from './dom.js';

function field(label, input) {
  return h('label', { class: 'settings-field' }, h('span', { text: label }), input);
}

export function sessionChip(session) {
  const settings = session.settings;
  return h(
    'button',
    {
      class: 'session-chip',
      type: 'button',
      dataset: { action: 'open-settings', testid: 'session-chip' },
      'aria-haspopup': 'dialog',
      'aria-expanded': session.open ? 'true' : 'false',
    },
    h('span', { class: 'session-agent', text: agentLabel(settings.agent) }),
    h('span', { class: 'session-repo', text: repoSlug(settings) }),
  );
}

export function renderSettings(session) {
  if (!session || !session.open) return null;
  const draft = session.draft;
  const status = session.status;
  const checklist = setupChecklist({ ...session.settings, agent: draft.agent, owner: draft.owner, repo: draft.repo });
  return h(
    'div',
    { class: 'settings-backdrop', dataset: { testid: 'settings-backdrop' } },
    h(
      'div',
      {
        class: 'settings-panel',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'settings-title',
        dataset: { testid: 'settings-panel' },
      },
      h(
        'div',
        { class: 'settings-head' },
        h('h2', { id: 'settings-title', text: '学习设置' }),
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'close-settings', testid: 'close-settings' },
          text: '关闭',
        }),
      ),
      h('p', { class: 'help', text: '每位使用者选自己的助手和仓库。进度、缓存和 Token 只留在这台浏览器，并按仓库分开存放。' }),
      h(
        'fieldset',
        { class: 'settings-agents' },
        h('legend', { text: '助手' }),
        ...Object.values(AGENTS).map((agent) =>
          h(
            'label',
            { class: `agent-option${draft.agent === agent.id ? ' active' : ''}` },
            h('input', {
              type: 'radio',
              name: 'agent',
              value: agent.id,
              dataset: { field: 'agent', testid: `agent-${agent.id}` },
              checked: draft.agent === agent.id,
            }),
            agent.label,
          ),
        ),
      ),
      field(
        'GitHub 仓库（owner/repo）',
        h('input', {
          id: 'settings-repo',
          class: 'field',
          dataset: { field: 'repo', testid: 'settings-repo' },
          value: draft.repoText,
          placeholder: 'owner/repo',
          autocomplete: 'off',
          spellcheck: 'false',
        }),
      ),
      session.repoError ? h('p', { class: 'settings-error', dataset: { testid: 'repo-error' }, text: session.repoError }) : null,
      field(
        'GitHub Token（只存在这台浏览器）',
        h('input', {
          id: 'settings-token',
          class: 'field',
          type: session.showToken ? 'text' : 'password',
          dataset: { field: 'token', testid: 'settings-token' },
          value: draft.token,
          placeholder: '可选。私有仓库或提高限额时再填',
          autocomplete: 'off',
          spellcheck: 'false',
        }),
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', {
          class: 'btn btn-ghost',
          type: 'button',
          dataset: { action: 'toggle-token', testid: 'toggle-token' },
          text: session.showToken ? '隐藏 Token' : '显示 Token',
        }),
        h('button', {
          class: 'btn',
          type: 'button',
          dataset: { action: 'clear-token', testid: 'clear-token' },
          text: '清除 Token',
        }),
      ),
      h('p', { class: 'help', text: 'Token 不会写进链接，也不会提交到仓库。公开仓库读轮次可以不填；提交结果和私有仓库需要有 Issues 读写权限的 Token。' }),
      h(
        'div',
        { class: 'actions' },
        h('button', {
          class: 'btn btn-primary',
          type: 'button',
          dataset: { action: 'save-settings', testid: 'save-settings' },
          text: '保存并切换',
        }),
        h('button', {
          class: 'btn',
          type: 'button',
          dataset: { action: 'test-connection', testid: 'test-connection' },
          text: session.testing ? '正在测试…' : '测试连接',
        }),
        h('button', {
          class: 'btn',
          type: 'button',
          dataset: { action: 'copy-share', testid: 'copy-share' },
          text: '复制分享链接',
        }),
      ),
      status
        ? h('p', {
            class: `settings-status ${status.ok ? 'ok' : 'bad'}`,
            dataset: { testid: 'connection-status' },
            text: status.text,
          })
        : null,
      h('h3', { class: 'settings-sub', text: '初始化清单' }),
      h(
        'ol',
        { class: 'setup-list', dataset: { testid: 'setup-list' } },
        checklist.map((line) => h('li', { text: line })),
      ),
      h('button', {
        class: 'btn btn-primary',
        type: 'button',
        dataset: { action: 'copy-setup', testid: 'copy-setup' },
        text: '一键复制初始化指令',
      }),
      h('pre', { class: 'setup-prompt', dataset: { testid: 'setup-prompt' }, text: session.prompt }),
    ),
  );
}

export function renderSubmitHelper(ctx) {
  if (!ctx.submitHelp) return null;
  const help = ctx.submitHelp;
  return h(
    'div',
    { class: 'callout submit-help', dataset: { testid: 'submit-help' } },
    h('strong', { text: help.title }),
    h('p', { text: help.text }),
    help.issues && help.issues.length
      ? h(
          'ul',
          { class: 'issue-links' },
          help.issues.map((issue) =>
            h(
              'li',
              null,
              h('a', {
                href: issue.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                text: issue.number ? `Issue #${issue.number}` : issue.url,
              }),
            ),
          ),
        )
      : h('input', {
          id: 'issue-ref',
          class: 'field',
          dataset: { field: 'issue-ref', testid: 'issue-ref' },
          value: help.issueRef || '',
          placeholder: '议题编号或链接，例如 12',
          autocomplete: 'off',
        }),
    h(
      'div',
      { class: 'actions' },
      h('button', {
        class: 'btn btn-primary',
        type: 'button',
        dataset: { action: 'copy-grade', testid: 'copy-grade' },
        text: '复制发给助手的批改请求',
      }),
    ),
  );
}
