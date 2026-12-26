// Sync port. GitHub issues today (public REST, no token); a WeChat build
// can replace loadLatestRound with a cloud function that returns a round.

import { issueBody } from '../core/report.js';
import { buildResultDocument, fenceJson } from '../core/result.js';
import { assembleRound, extractJsonBlocks, validateRound } from '../core/round.js';
import { assembleVocab } from '../core/vocab.js';
import {
  readLastRoundCache,
  readRoundCache,
  readVocabCache,
  writeRoundCache,
  writeVocabCache,
} from './storage.js';

export const DEFAULT_OWNER = 'sunyihao25392539-source';
export const DEFAULT_REPO = 'german_reviewer';
export const DEFAULT_ASSIGNEE = 'sunyihao25392539-source';
export const MAX_ISSUE_URL = 7000;

const SPELL_LIMITS = [Infinity, 120, 60, 24, 0];
const SENTENCE_LIMITS = [Infinity, 240, 120, 60, 0];
const SHRINK = [{ spellLimit: Infinity, sentenceLimit: Infinity }];
for (const spellLimit of SPELL_LIMITS) {
  if (spellLimit === Infinity) continue;
  SHRINK.push({ spellLimit, sentenceLimit: Infinity });
}
for (const sentenceLimit of SENTENCE_LIMITS) {
  if (sentenceLimit === Infinity) continue;
  SHRINK.push({ spellLimit: 0, sentenceLimit });
}

export function resolveTarget(opts = {}) {
  const owner = opts.owner || DEFAULT_OWNER;
  const repo = opts.repo || DEFAULT_REPO;
  const assignee = opts.assignee || owner || DEFAULT_ASSIGNEE;
  return { owner, repo, assignee, token: opts.token || '' };
}

export function buildGitHubIssueUrl({
  owner = DEFAULT_OWNER,
  repo = DEFAULT_REPO,
  title,
  body,
  labels = 'result',
  assignees,
}) {
  const params = new URLSearchParams();
  params.set('title', title);
  params.set('labels', labels);
  params.set('assignees', assignees || owner || DEFAULT_ASSIGNEE);
  params.set('body', body);
  return `https://github.com/${owner}/${repo}/issues/new?${params.toString()}`;
}

export function githubRequestHeaders(token) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['X-GitHub-Api-Version'] = '2022-11-28';
  }
  return headers;
}

function issueFor(round, state, date, itemList, limits, partMeta, opts) {
  const doc = buildResultDocument({ ...round, items: itemList }, state, date, limits);
  let title = `复习结果 ${doc.roundId} ${doc.date}`;
  if (partMeta) {
    doc.part = partMeta.part;
    doc.parts = partMeta.parts;
    title += ` (${partMeta.part}/${partMeta.parts})`;
  }
  const body = fenceJson(doc);
  const target = resolveTarget(opts);
  const url = buildGitHubIssueUrl({
    owner: target.owner,
    repo: target.repo,
    title,
    body,
    assignees: target.assignee,
  });
  return { doc, title, body, url };
}

function bestFit(round, state, date, itemList, partMeta, opts, maxUrl) {
  let last = null;
  for (const limits of SHRINK) {
    last = issueFor(round, state, date, itemList, limits, partMeta, opts);
    if (last.url.length <= maxUrl) return last;
  }
  return last;
}

/**
 * One prefilled issue when it fits. Otherwise several parts, each under the
 * URL limit, plus a short blank-issue link for pasting by hand.
 * Spelling text is shortened before senTyped. senTyped is shortened only
 * inside a part that still does not fit.
 */
function finish(round, date, parts, opts) {
  const first = parts[0];
  const result = { ...first, parts };
  if (parts.length > 1) {
    const title = `复习结果 ${round.roundId} ${date}`;
    const body =
      `结果分成 ${parts.length} 段。请把复制的 json 按顺序贴上：第一段放在正文，其余每一段各发一条评论。不要改代码块。`;
    const target = resolveTarget(opts);
    result.blankUrl = buildGitHubIssueUrl({
      owner: target.owner,
      repo: target.repo,
      title,
      body,
      assignees: target.assignee,
    });
  }
  return result;
}

export function prepareSubmission(round, state, date, opts = {}) {
  const maxUrl = opts.maxUrl ?? MAX_ISSUE_URL;
  const full = buildResultDocument(round, state, date);
  const byId = new Map(round.items.map((item) => [item.id, item]));
  const items = full.items.map((item) => byId.get(item.id)).filter(Boolean);
  const fullLimits = { spellLimit: Infinity, sentenceLimit: Infinity };
  const singleFull = issueFor(round, state, date, items, fullLimits, null, opts);
  if (singleFull.url.length <= maxUrl) return finish(round, date, [singleFull], opts);
  for (const spellLimit of SPELL_LIMITS) {
    if (spellLimit === Infinity) continue;
    const shrunk = issueFor(round, state, date, items, { spellLimit, sentenceLimit: Infinity }, null, opts);
    if (shrunk.url.length <= maxUrl) return finish(round, date, [shrunk], opts);
  }

  const probe = { part: 1, parts: 99 };
  const chunks = [];
  let batch = [];
  for (const item of items) {
    const trial = issueFor(round, state, date, [...batch, item], fullLimits, probe, opts);
    if (trial.url.length <= maxUrl) {
      batch = [...batch, item];
      continue;
    }
    if (batch.length) chunks.push(batch);
    batch = [item];
  }
  if (batch.length) chunks.push(batch);
  const many = chunks.length > 1;
  const parts = chunks.map((chunk, index) =>
    bestFit(round, state, date, chunk, many ? { part: index + 1, parts: chunks.length } : null, opts, maxUrl),
  );
  return finish(round, date, parts, opts);
}

export function submissionClipboard(submission, opts = {}) {
  const parts = submission && submission.parts && submission.parts.length ? submission.parts : [submission];
  if (parts.length === 1) return `${parts[0].title}\n\n${parts[0].body}\n`;
  const doc = parts[0].doc;
  const assignee = resolveTarget(opts).assignee;
  return [
    `复习结果 ${doc.roundId} ${doc.date}`,
    '',
    `结果分成 ${parts.length} 段。请新建一个 Issue：标题用上面这一行，labels=result，assignees=${assignee}。`,
    '第一段 json 放在正文，后面每一段各发一条评论。不要改代码块。',
    '若每段都单独开了议题，也可以逐段提交，不必再贴评论。',
    '',
    ...parts.flatMap((part) => [part.body, '']),
  ].join('\n');
}

function cacheHit(cached, reason) {
  return {
    ok: true,
    round: cached.round,
    label: `本机缓存 #${cached.number || '?'}`,
    via: 'cache',
    number: cached.number,
    reason,
  };
}

async function githubFetch(doFetch, url, { token, timeoutMs, method, body } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs ?? 6000) : null;
  let res;
  try {
    res = await doFetch(url, {
      method: method || 'GET',
      headers: {
        ...githubRequestHeaders(token),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, reason: 'offline' };
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (res.status === 401) return { ok: false, reason: 'auth', status: 401 };
  if (res.status === 404) return { ok: false, reason: 'missing', status: 404 };
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers && res.headers.get ? res.headers.get('x-ratelimit-remaining') : null;
    if (res.status === 429 || remaining === '0') return { ok: false, reason: 'rate-limit', status: res.status };
    return { ok: false, reason: 'forbidden', status: 403 };
  }
  if (!res.ok) return { ok: false, reason: 'http', status: res.status };
  if (res.status === 204) return { ok: true, data: null, status: 204 };
  try {
    return { ok: true, data: await res.json(), status: res.status };
  } catch {
    return { ok: false, reason: 'invalid', status: res.status };
  }
}

/**
 * Check that the configured repo exists and that Issues can be listed.
 * Does not create or modify anything.
 */
export async function testGitHubConnection(opts = {}) {
  const target = resolveTarget(opts);
  const doFetch = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 8000;
  const repoRes = await githubFetch(
    doFetch,
    `https://api.github.com/repos/${target.owner}/${target.repo}`,
    { token: target.token, timeoutMs },
  );
  if (!repoRes.ok) return { ...repoRes, owner: target.owner, repo: target.repo };
  const repoInfo = repoRes.data || {};
  if (repoInfo.has_issues === false) {
    return {
      ok: false,
      reason: 'issues-disabled',
      owner: target.owner,
      repo: target.repo,
      private: !!repoInfo.private,
    };
  }
  const issuesRes = await githubFetch(
    doFetch,
    `https://api.github.com/repos/${target.owner}/${target.repo}/issues?state=open&per_page=1`,
    { token: target.token, timeoutMs },
  );
  if (!issuesRes.ok) return { ...issuesRes, owner: target.owner, repo: target.repo };
  const permissions = repoInfo.permissions || {};
  return {
    ok: true,
    owner: target.owner,
    repo: target.repo,
    private: !!repoInfo.private,
    canPush: permissions.push === true || permissions.admin === true,
    openIssuesSample: Array.isArray(issuesRes.data) ? issuesRes.data.length : 0,
    authenticated: !!target.token,
  };
}

export async function createResultIssues(submission, opts = {}) {
  const target = resolveTarget(opts);
  if (!target.token) return { ok: false, reason: 'auth' };
  const doFetch = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 12000;
  const parts = submission && submission.parts && submission.parts.length ? submission.parts : [submission];
  const created = [];
  for (const part of parts) {
    const posted = await createGitHubIssue(
      {
        title: part.title,
        body: part.body,
        labels: ['result'],
        assignees: [target.assignee],
      },
      { ...opts, fetchImpl: doFetch, timeoutMs },
    );
    if (!posted.ok) return { ok: false, reason: posted.reason, created };
    created.push(posted.issue);
  }
  return { ok: true, issues: created };
}

export function prepareLabeledIssue({ title, doc, labels }, opts = {}) {
  const target = resolveTarget(opts);
  const body = issueBody(doc);
  const labelText = Array.isArray(labels) ? labels.join(',') : labels;
  const url = buildGitHubIssueUrl({
    owner: target.owner,
    repo: target.repo,
    title,
    body,
    labels: labelText,
    assignees: target.assignee,
  });
  return { title, body, url, doc, labels: Array.isArray(labels) ? labels : [labelText] };
}

export async function createGitHubIssue(issue, opts = {}) {
  const target = resolveTarget(opts);
  if (!target.token) return { ok: false, reason: 'auth' };
  const doFetch = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 12000;
  const posted = await githubFetch(doFetch, `https://api.github.com/repos/${target.owner}/${target.repo}/issues`, {
    token: target.token,
    timeoutMs,
    method: 'POST',
    body: {
      title: issue.title,
      body: issue.body,
      labels: issue.labels,
      assignees: issue.assignees || [target.assignee],
    },
  });
  if (!posted.ok) return posted;
  return {
    ok: true,
    issue: {
      number: posted.data && posted.data.number,
      url: (posted.data && posted.data.html_url) || '',
      title: issue.title,
    },
  };
}

/**
 * @param {{owner?:string, repo?:string, token?:string, fetchImpl?:typeof fetch, timeoutMs?:number, storage?:object}} [opts]
 */
export function createGitHubSync(opts = {}) {
  const target = resolveTarget(opts);
  const owner = target.owner;
  const repo = target.repo;
  const token = target.token;
  const doFetch = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 6000;
  const storage = opts.storage || null;

  async function fetchJson(url) {
    return githubFetch(doFetch, url, { token, timeoutMs });
  }

  function remember(issue, round) {
    if (!storage) return;
    writeRoundCache(storage, { number: issue.number, updatedAt: issue.updated_at || '', round });
  }

  function cachedRound(roundId) {
    if (!storage || !roundId) return null;
    return readRoundCache(storage, roundId);
  }

  return {
    owner,
    repo,
    /**
     * Newest open issue labeled `round`.
     * One issues-list request. A second request loads comments only when
     * the body says parts > 1 and the cached copy is stale.
     * On network or rate-limit failure, returns the cached round when one exists.
     */
    async loadLatestRound() {
      const listed = await fetchJson(
        `https://api.github.com/repos/${owner}/${repo}/issues` +
          '?state=open&labels=round&sort=created&direction=desc&per_page=10',
      );
      if (!listed.ok) {
        const last = storage ? readLastRoundCache(storage) : null;
        if (last) return cacheHit(last, listed.reason);
        return listed;
      }
      if (!Array.isArray(listed.data)) return { ok: false, reason: 'invalid' };
      const issues = listed.data.filter((issue) => issue && !issue.pull_request);
      if (!issues.length) return { ok: false, reason: 'empty' };
      issues.sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
      const newest = issues[0];
      const blocks = extractJsonBlocks(newest.body || '');
      const multipart = blocks.find(
        (block) => block && block.v === 1 && Number.isInteger(block.parts) && block.parts > 1,
      );
      if (!multipart) {
        for (const block of blocks) {
          const checked = validateRound(block);
          if (!checked.ok) continue;
          const round = { ...checked.round };
          delete round.parts;
          remember(newest, round);
          return {
            ok: true,
            round,
            label: `GitHub #${newest.number}`,
            via: 'github',
            number: newest.number,
          };
        }
        return { ok: false, reason: 'invalid' };
      }
      const cached = cachedRound(multipart.roundId);
      if (cached && cached.number === newest.number && cached.updatedAt === (newest.updated_at || '')) {
        return {
          ok: true,
          round: cached.round,
          label: `GitHub #${newest.number}`,
          via: 'github',
          number: newest.number,
        };
      }
      const comments = await fetchJson(
        `https://api.github.com/repos/${owner}/${repo}/issues/${newest.number}/comments?per_page=100`,
      );
      if (!comments.ok) {
        if (cached && cached.round.roundId === multipart.roundId) return cacheHit(cached, comments.reason);
        return { ok: false, reason: comments.reason };
      }
      if (!Array.isArray(comments.data)) return { ok: false, reason: 'invalid' };
      const assembled = assembleRound(newest.body || '', comments.data);
      if (!assembled.ok) return { ok: false, reason: 'invalid' };
      remember(newest, assembled.round);
      return {
        ok: true,
        round: assembled.round,
        label: `GitHub #${newest.number}`,
        via: 'github',
        number: newest.number,
      };
    },

    /**
     * Newest open issue labeled `vocab`. Same cache and comment rules as rounds.
     */
    async loadLatestVocab() {
      const listed = await fetchJson(
        `https://api.github.com/repos/${owner}/${repo}/issues` +
          '?state=open&labels=vocab&sort=created&direction=desc&per_page=10',
      );
      const cached = storage ? readVocabCache(storage) : null;
      if (!listed.ok) {
        if (cached) {
          return {
            ok: true,
            snapshot: cached.snapshot,
            label: `本机缓存 #${cached.number || '?'}`,
            via: 'cache',
            number: cached.number,
            reason: listed.reason,
          };
        }
        return listed;
      }
      if (!Array.isArray(listed.data)) return { ok: false, reason: 'invalid' };
      const issues = listed.data.filter((issue) => issue && !issue.pull_request);
      if (!issues.length) return { ok: false, reason: 'empty' };
      issues.sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
      const newest = issues[0];
      if (cached && cached.number === newest.number && cached.updatedAt === (newest.updated_at || '')) {
        return {
          ok: true,
          snapshot: cached.snapshot,
          label: `GitHub #${newest.number}`,
          via: 'github',
          number: newest.number,
        };
      }
      const blocks = extractJsonBlocks(newest.body || '');
      const multipart = blocks.find(
        (block) => block && block.v === 1 && Number.isInteger(block.parts) && block.parts > 1,
      );
      let assembled;
      if (!multipart) {
        assembled = { ok: false, errors: ['body'] };
        for (const block of blocks) {
          assembled = assembleVocab(
            '```json\n' + JSON.stringify(block) + '\n```',
            [],
            extractJsonBlocks,
          );
          if (assembled.ok) break;
        }
      } else {
        const comments = await fetchJson(
          `https://api.github.com/repos/${owner}/${repo}/issues/${newest.number}/comments?per_page=100`,
        );
        if (!comments.ok) {
          if (cached) {
            return {
              ok: true,
              snapshot: cached.snapshot,
              label: `本机缓存 #${cached.number || '?'}`,
              via: 'cache',
              number: cached.number,
              reason: comments.reason,
            };
          }
          return { ok: false, reason: comments.reason };
        }
        if (!Array.isArray(comments.data)) return { ok: false, reason: 'invalid' };
        assembled = assembleVocab(newest.body || '', comments.data, extractJsonBlocks);
      }
      if (!assembled.ok) return { ok: false, reason: 'invalid' };
      if (storage) {
        writeVocabCache(storage, {
          number: newest.number,
          updatedAt: newest.updated_at || '',
          snapshot: assembled.snapshot,
        });
      }
      return {
        ok: true,
        snapshot: assembled.snapshot,
        label: `GitHub #${newest.number}`,
        via: 'github',
        number: newest.number,
      };
    },
  };
}
