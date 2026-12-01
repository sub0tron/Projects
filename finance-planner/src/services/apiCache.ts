import type { CachedApiResponse, Provider } from '../types';

/**
 * TTL cache for API responses, persisted to LocalStorage so cached prices
 * survive reloads and work offline. Entries are never evicted on expiry —
 * a stale entry is still the best fallback when the network/API fails.
 */

const PREFIX = 'ledger:api:';
const MAX_ENTRIES = 300;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const TTL = {
  /** CoinGecko markets & Finnhub /quote */
  quote: 5 * MINUTE,
  /** Finnhub /stock/metric & /company-news */
  fundamentals: 6 * HOUR,
  /** FRED observations */
  macro: 24 * HOUR,
  /** Exchange rates (published daily) */
  fx: 12 * HOUR,
} as const;

// In-memory mirror so hot reads don't hit JSON.parse every render.
const memory = new Map<string, CachedApiResponse<unknown>>();

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function getCached<T>(key: string): CachedApiResponse<T> | null {
  const hit = memory.get(key);
  if (hit) return hit as CachedApiResponse<T>;
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedApiResponse<T>;
    memory.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function isFresh(entry: Pick<CachedApiResponse<unknown>, 'fetchedAt' | 'ttlMs'>, now = Date.now()): boolean {
  return now - entry.fetchedAt < entry.ttlMs;
}

export function setCached<T>(key: string, provider: Provider, data: T, ttlMs: number, url: string): CachedApiResponse<T> {
  const entry: CachedApiResponse<T> = { key, provider, data, fetchedAt: Date.now(), ttlMs, url };
  memory.set(key, entry);
  const store = safeStorage();
  if (store) {
    try {
      store.setItem(PREFIX + key, JSON.stringify(entry));
    } catch {
      // Quota exceeded — prune oldest and retry once.
      pruneCache(Math.floor(MAX_ENTRIES / 2));
      try {
        store.setItem(PREFIX + key, JSON.stringify(entry));
      } catch {
        /* give up silently; memory cache still holds it */
      }
    }
  }
  return entry;
}

function listKeys(): string[] {
  const store = safeStorage();
  if (!store) return [];
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) keys.push(k);
  }
  return keys;
}

/** Keep only the `keep` most recent entries. */
export function pruneCache(keep = MAX_ENTRIES): void {
  const store = safeStorage();
  if (!store) return;
  const entries = listKeys()
    .map((k) => {
      try {
        return { k, t: (JSON.parse(store.getItem(k) ?? '{}') as { fetchedAt?: number }).fetchedAt ?? 0 };
      } catch {
        return { k, t: 0 };
      }
    })
    .sort((a, b) => b.t - a.t);
  entries.slice(keep).forEach(({ k }) => {
    store.removeItem(k);
    memory.delete(k.slice(PREFIX.length));
  });
}

export function clearApiCache(): void {
  const store = safeStorage();
  listKeys().forEach((k) => store?.removeItem(k));
  memory.clear();
}

export function cacheStats(): { entries: number; bytes: number } {
  const store = safeStorage();
  const keys = listKeys();
  const bytes = keys.reduce((sum, k) => sum + (store?.getItem(k)?.length ?? 0) * 2, 0);
  return { entries: keys.length, bytes };
}

// ── Rate limiting ───────────────────────────────────────────────────────────

interface Limiter {
  perMinute: number;
  calls: number[];
  /** Epoch ms until which the provider is cooling down after a 429. */
  cooldownUntil: number;
}

const limiters: Record<Provider, Limiter> = {
  // Keyless CoinGecko is ~5–15 req/min depending on load; demo keys get 30/min.
  coingecko: { perMinute: 10, calls: [], cooldownUntil: 0 },
  // Finnhub free tier: 60/min — keep headroom.
  finnhub: { perMinute: 50, calls: [], cooldownUntil: 0 },
  fred: { perMinute: 60, calls: [], cooldownUntil: 0 },
  // open.er-api.com updates once a day; a few calls per session is plenty.
  exchangerate: { perMinute: 10, calls: [], cooldownUntil: 0 },
};

export class RateLimitError extends Error {
  constructor(public provider: Provider, public retryAt: number) {
    super(`${provider} rate limit — retry after ${new Date(retryAt).toLocaleTimeString()}`);
  }
}

export function setProviderLimit(provider: Provider, perMinute: number): void {
  limiters[provider].perMinute = perMinute;
}

/**
 * Reserve a slot for a request. Waits up to `maxWaitMs` for a slot;
 * throws RateLimitError if the provider is cooling down or the wait is too long.
 */
export async function acquireSlot(provider: Provider, maxWaitMs = 4000): Promise<void> {
  const l = limiters[provider];
  const now = Date.now();
  if (now < l.cooldownUntil) throw new RateLimitError(provider, l.cooldownUntil);
  l.calls = l.calls.filter((t) => now - t < MINUTE);
  if (l.calls.length < l.perMinute) {
    l.calls.push(now);
    return;
  }
  const waitMs = MINUTE - (now - l.calls[0]) + 50;
  if (waitMs > maxWaitMs) throw new RateLimitError(provider, now + waitMs);
  await new Promise((r) => setTimeout(r, waitMs));
  return acquireSlot(provider, 0);
}

/** Called on HTTP 429: back off this provider for `ms` (default 60s, honouring Retry-After). */
export function markRateLimited(provider: Provider, retryAfterSec?: number | null): number {
  const ms = (retryAfterSec && retryAfterSec > 0 ? retryAfterSec : 60) * 1000;
  limiters[provider].cooldownUntil = Date.now() + ms;
  return limiters[provider].cooldownUntil;
}

export function providerCooldown(provider: Provider): number {
  return Math.max(0, limiters[provider].cooldownUntil - Date.now());
}

// ── In-flight de-duplication ────────────────────────────────────────────────

const inflight = new Map<string, Promise<unknown>>();

export function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
