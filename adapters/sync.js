// Sync port. GitHub issues today (public REST, no token); a WeChat build
// can replace loadLatestRound with a cloud function that returns a round.

import { buildResultDocument, fenceJson } from '../core/result.js';
import { extractJsonBlocks, validateRound } from '../core/round.js';

export const DEFAULT_OWNER = 'sunyihao25392539-source';
export const DEFAULT_REPO = 'german_reviewer';
export const DEFAULT_ASSIGNEE = 'sunyihao25392539-source';
export const MAX_ISSUE_URL = 7000;

const SPELL_LIMITS = [Infinity, 120, 60, 24, 0];
const SENTENCE_LIMITS = [Infinity, 240, 120, 60, 0];

export function buildGitHubIssueUrl({
  owner = DEFAULT_OWNER,
  repo = DEFAULT_REPO,
  title,
  body,
  labels = 'result',
  assignees = DEFAULT_ASSIGNEE,
}) {
  const params = new URLSearchParams();
  params.set('title', title);
  params.set('labels', labels);
  params.set('assignees', assignees);
  params.set('body', body);
  return `https://github.com/${owner}/${repo}/issues/new?${params.toString()}`;
}

/**
 * Shrink the prefilled issue URL to MAX_ISSUE_URL.
 * Spelling text is shortened first. senTyped is shortened only after
 * spTyped has already been dropped and the URL is still too long.
 */
export function prepareSubmission(round, state, date, opts = {}) {
  const maxUrl = opts.maxUrl ?? MAX_ISSUE_URL;
  const pack = (spellLimit, sentenceLimit) => {
    const doc = buildResultDocument(round, state, date, { spellLimit, sentenceLimit });
    const title = `复习结果 ${doc.roundId} ${doc.date}`;
    const body = fenceJson(doc);
    const url = buildGitHubIssueUrl({
      owner: opts.owner,
      repo: opts.repo,
      title,
      body,
      assignees: opts.assignee,
    });
    return { doc, title, body, url };
  };
  let last = null;
  for (const spellLimit of SPELL_LIMITS) {
    last = pack(spellLimit, Infinity);
    if (last.url.length <= maxUrl) return last;
  }
  for (const sentenceLimit of SENTENCE_LIMITS) {
    if (sentenceLimit === Infinity) continue;
    last = pack(0, sentenceLimit);
    if (last.url.length <= maxUrl) return last;
  }
  return last;
}

export function submissionClipboard(title, body) {
  return `${title}\n\n${body}\n`;
}

/**
 * @param {{owner?:string, repo?:string, fetchImpl?:typeof fetch, timeoutMs?:number}} [opts]
 */
export function createGitHubSync(opts = {}) {
  const owner = opts.owner || DEFAULT_OWNER;
  const repo = opts.repo || DEFAULT_REPO;
  const doFetch = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? 6000;

  return {
    owner,
    repo,
    /**
     * Newest open issue labeled `round`.
     * Resolves {ok:true, round, label, via, number} or {ok:false, reason}.
     * reason is one of: offline, rate-limit, empty, invalid, http.
     */
    async loadLatestRound() {
      const url =
        `https://api.github.com/repos/${owner}/${repo}/issues` +
        '?state=open&labels=round&sort=created&direction=desc&per_page=10';
      let res;
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        res = await doFetch(url, {
          headers: { Accept: 'application/vnd.github+json' },
          cache: 'no-store',
          signal: ctrl ? ctrl.signal : undefined,
        });
      } catch {
        return { ok: false, reason: 'offline' };
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (res.status === 403 || res.status === 429) {
        const remaining = res.headers && res.headers.get ? res.headers.get('x-ratelimit-remaining') : null;
        if (res.status === 429 || remaining === '0') return { ok: false, reason: 'rate-limit' };
        return { ok: false, reason: 'http' };
      }
      if (!res.ok) return { ok: false, reason: 'http' };
      let data;
      try {
        data = await res.json();
      } catch {
        return { ok: false, reason: 'invalid' };
      }
      if (!Array.isArray(data)) return { ok: false, reason: 'invalid' };
      const issues = data.filter((issue) => issue && !issue.pull_request);
      if (!issues.length) return { ok: false, reason: 'empty' };
      issues.sort((a, b) => Date.parse(b.created_at || 0) - Date.parse(a.created_at || 0));
      const newest = issues[0];
      const blocks = extractJsonBlocks(newest.body || '');
      for (const block of blocks) {
        const checked = validateRound(block);
        if (checked.ok) {
          return {
            ok: true,
            round: checked.round,
            label: `GitHub #${newest.number}`,
            via: 'github',
            number: newest.number,
          };
        }
      }
      return { ok: false, reason: 'invalid' };
    },
  };
}
