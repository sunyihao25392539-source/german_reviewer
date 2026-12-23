// Per-browser study target: agent, GitHub repo, and optional token.
// Token stays in localStorage. It is never written into a URL.

import { DEFAULT_OWNER, DEFAULT_REPO } from './sync.js';

export const SETTINGS_KEY = 'german-review:settings';
export const DEFAULT_AGENT = 'grok-bot';
export const DEFAULT_REPO_SLUG = `${DEFAULT_OWNER}/${DEFAULT_REPO}`;

export const AGENTS = {
  'grok-bot': { id: 'grok-bot', label: 'Grok Bot' },
  'chatgpt-dot': { id: 'chatgpt-dot', label: 'ChatGPT Dot' },
};

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

export function defaultSettings() {
  return {
    v: 1,
    agent: DEFAULT_AGENT,
    owner: DEFAULT_OWNER,
    repo: DEFAULT_REPO,
    token: '',
  };
}

export function repoSlug(settings) {
  const owner = settings && settings.owner ? settings.owner : DEFAULT_OWNER;
  const repo = settings && settings.repo ? settings.repo : DEFAULT_REPO;
  return `${owner}/${repo}`;
}

export function isDefaultRepo(settings) {
  return repoSlug(settings).toLowerCase() === DEFAULT_REPO_SLUG.toLowerCase();
}

export function agentLabel(agent) {
  return (AGENTS[agent] && AGENTS[agent].label) || AGENTS[DEFAULT_AGENT].label;
}

export function normalizeAgent(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-');
  if (raw === 'chatgpt-dot' || raw === 'chatgpt' || raw === 'dot' || raw === 'chatgpt-dots') {
    return 'chatgpt-dot';
  }
  if (raw === 'grok-bot' || raw === 'grok' || raw === 'grokbot') return 'grok-bot';
  return '';
}

/**
 * Accepts owner/repo, a github.com URL, or owner/repo.git.
 * @returns {{ok:true, owner:string, repo:string, slug:string}|{ok:false, error:string}}
 */
export function parseRepoSlug(input) {
  let text = String(input || '').trim();
  if (!text) return { ok: false, error: '请填写 GitHub 仓库，格式为 owner/repo。' };
  text = text.replace(/\/+$/, '');
  const urlMatch = text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)/i);
  if (urlMatch) text = `${urlMatch[1]}/${urlMatch[2]}`;
  text = text.replace(/\.git$/i, '');
  const parts = text.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: '仓库格式不对。请写成 owner/repo，例如 sunyihao25392539-source/german_reviewer。' };
  }
  const owner = parts[0];
  const repo = parts[1];
  if (!OWNER_RE.test(owner)) {
    return { ok: false, error: 'owner 只能包含字母、数字和连字符，且不能以连字符开头或结尾。' };
  }
  if (!REPO_RE.test(repo) || repo === '.' || repo === '..') {
    return { ok: false, error: 'repo 只能包含字母、数字、点、下划线和连字符。' };
  }
  return { ok: true, owner, repo, slug: `${owner}/${repo}` };
}

export function sanitizeSettings(raw) {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const agent = normalizeAgent(raw.agent) || DEFAULT_AGENT;
  const parsed = parseRepoSlug(raw.slug || (raw.owner && raw.repo ? `${raw.owner}/${raw.repo}` : ''));
  const token = typeof raw.token === 'string' ? raw.token.trim() : '';
  if (!parsed.ok) return { ...base, agent, token };
  return { v: 1, agent, owner: parsed.owner, repo: parsed.repo, token };
}

export function readSettings(storage) {
  const raw = storage && storage.getItem ? storage.getItem(SETTINGS_KEY) : null;
  if (!raw) return defaultSettings();
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
}

export function writeSettings(storage, settings) {
  const clean = sanitizeSettings(settings);
  const ok = storage.setItem(SETTINGS_KEY, JSON.stringify(clean));
  return ok ? clean : null;
}

/**
 * Query params: ?repo=owner/repo&agent=chatgpt-dot|grok-bot
 * Token is ignored even if someone puts it in the URL.
 */
export function readQueryOverrides(search) {
  const params = new URLSearchParams(search || '');
  const out = {};
  if (params.has('repo')) {
    const parsed = parseRepoSlug(params.get('repo'));
    if (parsed.ok) {
      out.owner = parsed.owner;
      out.repo = parsed.repo;
      out.repoOk = true;
    } else {
      out.repoOk = false;
      out.repoError = parsed.error;
    }
  }
  if (params.has('agent')) {
    const agent = normalizeAgent(params.get('agent'));
    if (agent) {
      out.agent = agent;
      out.agentOk = true;
    } else {
      out.agentOk = false;
      out.agentError = 'agent 只能是 grok-bot 或 chatgpt-dot。';
    }
  }
  return out;
}

export function applyQueryOverrides(settings, search) {
  const next = sanitizeSettings(settings);
  const query = readQueryOverrides(search);
  if (query.repoOk) {
    next.owner = query.owner;
    next.repo = query.repo;
  }
  if (query.agentOk) next.agent = query.agent;
  return { settings: next, query };
}

export function shareUrl(settings, loc) {
  const clean = sanitizeSettings(settings);
  const locationLike = loc || {};
  const origin = locationLike.origin || '';
  const pathname = locationLike.pathname || '/';
  const params = new URLSearchParams();
  params.set('repo', repoSlug(clean));
  params.set('agent', clean.agent);
  return `${origin}${pathname}?${params.toString()}`;
}

export function githubHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
