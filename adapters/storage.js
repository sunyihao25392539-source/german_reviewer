// Storage port. localStorage today; a WeChat build can wrap wx.setStorageSync
// behind the same getItem / setItem / removeItem methods.

export const LAST_KEY = 'german-review:last';
export const ROUND_CACHE_LAST = 'german-review:round-cache';
export const VOCAB_CACHE_KEY = 'german-review:vocab';
export const VOCAB_PENDING_KEY = 'german-review:vocab-pending';
export const DEFAULT_STORAGE_SLUG = 'sunyihao25392539-source/german_reviewer';

export function progressKey(roundId) {
  return `german-review:progress:${encodeURIComponent(roundId)}`;
}

export function roundCacheKey(roundId) {
  return `german-review:round:${encodeURIComponent(roundId)}`;
}

/**
 * Default repo keeps the original keys so existing progress still loads.
 * Any other owner/repo gets its own prefix and cannot overwrite that data.
 */
export function scopedStorageKey(key, repoSlug) {
  const slug = String(repoSlug || DEFAULT_STORAGE_SLUG).trim();
  if (!slug || slug.toLowerCase() === DEFAULT_STORAGE_SLUG.toLowerCase()) return key;
  if (typeof key !== 'string' || !key.startsWith('german-review:')) return key;
  return `german-review:repo:${slug}:${key.slice('german-review:'.length)}`;
}

export function createScopedStorage(storage, repoSlug) {
  const inner = storage;
  return {
    getItem(key) {
      return inner.getItem(scopedStorageKey(key, repoSlug));
    },
    setItem(key, value) {
      return inner.setItem(scopedStorageKey(key, repoSlug), value);
    },
    removeItem(key) {
      return inner.removeItem(scopedStorageKey(key, repoSlug));
    },
  };
}

export function createMemoryStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
      return true;
    },
    removeItem(key) {
      map.delete(key);
      return true;
    },
  };
}

export function createLocalStorageAdapter(storage) {
  const box = storage || globalThis.localStorage;
  return {
    getItem(key) {
      try {
        return box.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        box.setItem(key, String(value));
        return true;
      } catch {
        return false;
      }
    },
    removeItem(key) {
      try {
        box.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function readProgress(storage, roundId) {
  const raw = storage.getItem(progressKey(roundId));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || !data.state || !data.round) return null;
    return data;
  } catch {
    return null;
  }
}

export function readRoundCache(storage, roundId) {
  const raw = storage.getItem(roundCacheKey(roundId));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || !data.round || data.round.roundId !== roundId) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeRoundCache(storage, record) {
  if (!record || !record.round || !record.round.roundId) return false;
  const payload = {
    v: 1,
    number: record.number ?? null,
    updatedAt: record.updatedAt || '',
    round: record.round,
  };
  const ok = storage.setItem(roundCacheKey(record.round.roundId), JSON.stringify(payload));
  if (ok) storage.setItem(ROUND_CACHE_LAST, record.round.roundId);
  return ok;
}

export function readLastRoundCache(storage) {
  const roundId = storage.getItem(ROUND_CACHE_LAST);
  if (!roundId) return null;
  return readRoundCache(storage, roundId);
}

export function readVocabCache(storage) {
  const raw = storage.getItem(VOCAB_CACHE_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || !data.snapshot) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeVocabCache(storage, record) {
  if (!record || !record.snapshot) return false;
  return storage.setItem(
    VOCAB_CACHE_KEY,
    JSON.stringify({
      v: 1,
      number: record.number ?? null,
      updatedAt: record.updatedAt || '',
      snapshot: record.snapshot,
    }),
  );
}

export function readVocabPending(storage) {
  const raw = storage.getItem(VOCAB_PENDING_KEY);
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return data && data.v === 1 && Array.isArray(data.ops) ? data.ops : [];
  } catch {
    return [];
  }
}

export function writeVocabPending(storage, ops) {
  return storage.setItem(VOCAB_PENDING_KEY, JSON.stringify({ v: 1, ops: Array.isArray(ops) ? ops : [] }));
}

export function writeProgress(storage, round, state) {
  const payload = {
    v: 1,
    savedAt: new Date().toISOString(),
    round,
    state,
  };
  const ok = storage.setItem(progressKey(round.roundId), JSON.stringify(payload));
  if (ok) storage.setItem(LAST_KEY, round.roundId);
  return ok;
}
