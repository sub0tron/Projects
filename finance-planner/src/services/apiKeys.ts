import type { ApiKeys } from '../types';

/**
 * API keys resolve in this order:
 *   1. LocalStorage override (set via the in-app API Settings modal — no rebuild needed)
 *   2. Build-time env vars from `.env` (VITE_*)
 */

const STORAGE_KEY = 'ledger:apiKeys';
export const DEFAULT_CORS_PROXY = 'https://corsproxy.io/?url=';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

export function envKeys(): ApiKeys {
  return {
    coingecko: env.VITE_COINGECKO_API_KEY ?? '',
    finnhub: env.VITE_FINNHUB_API_KEY ?? '',
    fred: env.VITE_FRED_API_KEY ?? '',
    corsProxy: env.VITE_CORS_PROXY ?? '',
  };
}

export function overrideKeys(): Partial<ApiKeys> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<ApiKeys>) : {};
  } catch {
    return {};
  }
}

export function getApiKeys(): ApiKeys {
  const e = envKeys();
  const o = overrideKeys();
  const pick = (k: keyof ApiKeys) => (o[k]?.trim() ? o[k]!.trim() : e[k].trim());
  return {
    coingecko: pick('coingecko'),
    finnhub: pick('finnhub'),
    fred: pick('fred'),
    corsProxy: pick('corsProxy') || DEFAULT_CORS_PROXY,
  };
}

export function saveOverrideKeys(keys: Partial<ApiKeys>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
    window.dispatchEvent(new Event('ledger:apikeys'));
  } catch {
    /* storage unavailable */
  }
}

export function keySource(k: keyof ApiKeys): 'override' | 'env' | 'none' {
  if (overrideKeys()[k]?.trim()) return 'override';
  if (envKeys()[k].trim()) return 'env';
  return 'none';
}
