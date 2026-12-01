import type {
  Citation,
  CoinMarket,
  DataStatus,
  FredObservation,
  FredSeries,
  FredSeriesId,
  MarketResult,
  NewsItem,
  Provider,
  StockMetrics,
  StockQuote,
} from '../types';
import {
  RateLimitError,
  TTL,
  acquireSlot,
  dedupe,
  getCached,
  isFresh,
  markRateLimited,
  setCached,
} from './apiCache';
import { getApiKeys } from './apiKeys';
import {
  FRED_META,
  SAMPLE_COINS,
  SAMPLE_FRED,
  SAMPLE_METRICS,
  SAMPLE_QUOTES,
  sampleNews,
} from '../data/sampleMarket';

/**
 * Free-tier market data adapters for CoinGecko, Finnhub and FRED.
 *
 * Every public function returns a MarketResult and NEVER throws:
 *   fresh cache  → status "live"   (fetched from the API within its TTL)
 *   fetch ok     → status "live"
 *   fetch failed → status "stale"  (last cached response, however old)
 *   no cache     → status "sample" (pre-loaded sample data)
 */

const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';
const FINNHUB_BASE = 'https://finnhub.io/api/v1';
const FRED_BASE = 'https://api.stlouisfed.org/fred';
const REQUEST_TIMEOUT_MS = 10_000;

export interface FetchOptions {
  /** Bypass the TTL (manual "Refresh Prices"). Rate limits still apply. */
  force?: boolean;
}

class HttpError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number | null) {
    super(message);
  }
}

class MissingKeyError extends Error {}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Remove secrets before showing/caching URLs. */
export function redactUrl(url: string): string {
  return url.replace(/([?&](?:token|api_key|x_cg_demo_api_key)=)[^&]*/gi, '$1•••');
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) {
      const ra = res.headers.get('retry-after');
      throw new HttpError(res.status, `HTTP ${res.status}`, ra ? Number(ra) : null);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function describeError(provider: Provider, err: unknown): string {
  if (err instanceof MissingKeyError) return `No ${provider} API key — add one in API Settings`;
  if (err instanceof RateLimitError) return err.message;
  if (err instanceof HttpError) {
    if (err.status === 429) return `${provider} rate limit hit (HTTP 429)`;
    if (err.status === 401 || err.status === 403) return `${provider} rejected the API key (HTTP ${err.status})`;
    return `${provider} error (HTTP ${err.status})`;
  }
  if (isOffline()) return 'Device is offline';
  if (err instanceof DOMException && err.name === 'AbortError') return `${provider} request timed out`;
  return `${provider} request failed${err instanceof Error && err.message ? `: ${err.message}` : ''}`;
}

interface CachedFetchSpec<T> {
  key: string;
  provider: Provider;
  ttlMs: number;
  /** Throws MissingKeyError when the call can't be made. */
  request: () => Promise<{ data: T; url: string }>;
  sample: () => T;
  citation: Omit<Citation, 'fetchedAt' | 'status'>;
  validate?: (data: T) => boolean;
}

async function cachedFetch<T>(spec: CachedFetchSpec<T>, opts: FetchOptions = {}): Promise<MarketResult<T>> {
  const cached = getCached<T>(spec.key);
  const cite = (status: DataStatus, fetchedAt: number | null, endpoint?: string): Citation => ({
    ...spec.citation,
    endpoint: endpoint ?? spec.citation.endpoint,
    status,
    fetchedAt,
  });

  if (cached && !opts.force && isFresh(cached)) {
    return { data: cached.data, status: 'live', fetchedAt: cached.fetchedAt, citation: cite('live', cached.fetchedAt, cached.url) };
  }

  try {
    if (isOffline()) throw new Error('offline');
    const { data, url } = await dedupe(spec.key + (opts.force ? ':force' : ''), async () => {
      await acquireSlot(spec.provider);
      return spec.request();
    });
    if (spec.validate && !spec.validate(data)) throw new Error('empty or unknown symbol');
    const entry = setCached(spec.key, spec.provider, data, spec.ttlMs, redactUrl(url));
    return { data, status: 'live', fetchedAt: entry.fetchedAt, citation: cite('live', entry.fetchedAt, entry.url) };
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) markRateLimited(spec.provider, err.retryAfter);
    const reason = describeError(spec.provider, err);
    if (cached) {
      return { data: cached.data, status: 'stale', fetchedAt: cached.fetchedAt, citation: cite('stale', cached.fetchedAt, cached.url), reason };
    }
    return { data: spec.sample(), status: 'sample', fetchedAt: null, citation: cite('sample', null), reason };
  }
}

// ── CoinGecko ───────────────────────────────────────────────────────────────

function sampleCoin(id: string): CoinMarket | null {
  return SAMPLE_COINS[id] ?? null;
}

/**
 * GET /coins/markets?vs_currency=usd&ids=...
 * Works keyless; sends `x-cg-demo-api-key` when a demo key is configured.
 */
export async function getCoinMarkets(ids: string[], opts?: FetchOptions): Promise<MarketResult<Record<string, CoinMarket>>> {
  const unique = [...new Set(ids.map((i) => i.trim().toLowerCase()).filter(Boolean))].sort();
  const idsParam = unique.join(',');
  const url = `${COINGECKO_BASE}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(idsParam)}&price_change_percentage=24h`;
  return cachedFetch<Record<string, CoinMarket>>(
    {
      key: `cg:markets:${idsParam}`,
      provider: 'coingecko',
      ttlMs: TTL.quote,
      request: async () => {
        const key = getApiKeys().coingecko;
        const rows = await fetchJson<CoinMarket[]>(url, {
          headers: key ? { 'x-cg-demo-api-key': key, accept: 'application/json' } : { accept: 'application/json' },
        });
        const map: Record<string, CoinMarket> = {};
        for (const r of rows) {
          map[r.id] = {
            id: r.id,
            symbol: r.symbol,
            name: r.name,
            current_price: r.current_price,
            market_cap: r.market_cap,
            total_volume: r.total_volume,
            circulating_supply: r.circulating_supply,
            max_supply: r.max_supply,
            price_change_percentage_24h: r.price_change_percentage_24h,
          };
        }
        return { data: map, url };
      },
      sample: () => Object.fromEntries(unique.map((id) => [id, sampleCoin(id)]).filter(([, v]) => v)) as Record<string, CoinMarket>,
      citation: {
        label: 'CoinGecko Markets API',
        provider: 'coingecko',
        url: unique.length === 1 ? `https://www.coingecko.com/en/coins/${unique[0]}` : 'https://www.coingecko.com/',
        endpoint: url,
      },
      validate: (d) => unique.length === 0 || Object.keys(d).length > 0,
    },
    opts,
  );
}

// ── Finnhub ─────────────────────────────────────────────────────────────────

function finnhubUrl(path: string, params: Record<string, string>): string {
  const token = getApiKeys().finnhub;
  if (!token) throw new MissingKeyError('finnhub');
  const qs = new URLSearchParams({ ...params, token });
  return `${FINNHUB_BASE}${path}?${qs.toString()}`;
}

function fallbackQuote(symbol: string): StockQuote {
  return SAMPLE_QUOTES[symbol] ?? { symbol, c: 0, d: 0, dp: 0, h: 0, l: 0, o: 0, pc: 0, t: 0 };
}

/** GET /quote — current price (c), change % (dp), day high/low. */
export function getStockQuote(symbol: string, opts?: FetchOptions): Promise<MarketResult<StockQuote>> {
  const sym = symbol.trim().toUpperCase();
  return cachedFetch<StockQuote>(
    {
      key: `fh:quote:${sym}`,
      provider: 'finnhub',
      ttlMs: TTL.quote,
      request: async () => {
        const url = finnhubUrl('/quote', { symbol: sym });
        const r = await fetchJson<Omit<StockQuote, 'symbol'>>(url);
        return { data: { ...r, symbol: sym }, url };
      },
      sample: () => fallbackQuote(sym),
      validate: (d) => !(d.c === 0 && d.t === 0),
      citation: {
        label: `Finnhub Quote · ${sym}`,
        provider: 'finnhub',
        url: 'https://finnhub.io/docs/api/quote',
        endpoint: `${FINNHUB_BASE}/quote?symbol=${sym}`,
      },
    },
    opts,
  );
}

interface FinnhubMetricResponse {
  metric?: Record<string, number | null | undefined>;
}

/** GET /stock/metric?metric=all — P/E, 52-week range, beta, revenue growth. */
export function getStockMetrics(symbol: string, opts?: FetchOptions): Promise<MarketResult<StockMetrics>> {
  const sym = symbol.trim().toUpperCase();
  return cachedFetch<StockMetrics>(
    {
      key: `fh:metric:${sym}`,
      provider: 'finnhub',
      ttlMs: TTL.fundamentals,
      request: async () => {
        const url = finnhubUrl('/stock/metric', { symbol: sym, metric: 'all' });
        const r = await fetchJson<FinnhubMetricResponse>(url);
        const mm = r.metric ?? {};
        const num = (...keys: string[]): number | null => {
          for (const k of keys) {
            const v = mm[k];
            if (typeof v === 'number' && Number.isFinite(v)) return v;
          }
          return null;
        };
        return {
          url,
          data: {
            symbol: sym,
            peTTM: num('peTTM', 'peBasicExclExtraTTM', 'peNormalizedAnnual'),
            week52High: num('52WeekHigh'),
            week52Low: num('52WeekLow'),
            beta: num('beta'),
            revenueGrowthTTMYoy: num('revenueGrowthTTMYoy', 'revenueGrowthQuarterlyYoy'),
            dividendYield: num('currentDividendYieldTTM', 'dividendYieldIndicatedAnnual'),
          },
        };
      },
      sample: () =>
        SAMPLE_METRICS[sym] ?? {
          symbol: sym,
          peTTM: null,
          week52High: null,
          week52Low: null,
          beta: null,
          revenueGrowthTTMYoy: null,
          dividendYield: null,
        },
      citation: {
        label: `Finnhub Stock Metrics · ${sym}`,
        provider: 'finnhub',
        url: 'https://finnhub.io/docs/api/company-basic-financials',
        endpoint: `${FINNHUB_BASE}/stock/metric?symbol=${sym}&metric=all`,
      },
    },
    opts,
  );
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** GET /company-news — latest headlines with source URLs (last 7 days). */
export function getCompanyNews(symbol: string, opts?: FetchOptions): Promise<MarketResult<NewsItem[]>> {
  const sym = symbol.trim().toUpperCase();
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 86400000);
  return cachedFetch<NewsItem[]>(
    {
      key: `fh:news:${sym}`,
      provider: 'finnhub',
      ttlMs: TTL.fundamentals,
      request: async () => {
        const url = finnhubUrl('/company-news', { symbol: sym, from: ymd(from), to: ymd(to) });
        const rows = await fetchJson<NewsItem[]>(url);
        const data = rows
          .filter((n) => n.headline && n.url)
          .sort((a, b) => b.datetime - a.datetime)
          .slice(0, 5)
          .map(({ id, headline, source, url: u, datetime, summary }) => ({ id, headline, source, url: u, datetime, summary: summary?.slice(0, 240) }));
        return { data, url };
      },
      sample: () => sampleNews(sym),
      citation: {
        label: `Finnhub Company News · ${sym}`,
        provider: 'finnhub',
        url: 'https://finnhub.io/docs/api/company-news',
        endpoint: `${FINNHUB_BASE}/company-news?symbol=${sym}&from=${ymd(from)}&to=${ymd(to)}`,
      },
    },
    opts,
  );
}

// ── FRED ────────────────────────────────────────────────────────────────────

interface FredResponse {
  observations: { date: string; value: string }[];
}

/** FRED does not send CORS headers, so after one failed direct call we go straight to the proxy. */
let fredDirectBlocked = false;

async function fredFetch(url: string): Promise<FredResponse> {
  if (!fredDirectBlocked) {
    try {
      return await fetchJson<FredResponse>(url);
    } catch (err) {
      if (err instanceof HttpError) throw err; // real API error, not CORS
      fredDirectBlocked = true;
    }
  }
  const proxy = getApiKeys().corsProxy;
  return fetchJson<FredResponse>(proxy + encodeURIComponent(url));
}

/**
 * GET /fred/series/observations?series_id=...&sort_order=desc&limit=5
 * CPIAUCSL pulls 13 observations so year-over-year inflation can be derived.
 */
export function getFredSeries(seriesId: FredSeriesId, opts?: FetchOptions): Promise<MarketResult<FredSeries>> {
  const limit = seriesId === 'CPIAUCSL' ? 13 : 5;
  return cachedFetch<FredSeries>(
    {
      key: `fred:${seriesId}:${limit}`,
      provider: 'fred',
      ttlMs: TTL.macro,
      request: async () => {
        const apiKey = getApiKeys().fred;
        if (!apiKey) throw new MissingKeyError('fred');
        const qs = new URLSearchParams({
          series_id: seriesId,
          api_key: apiKey,
          file_type: 'json',
          sort_order: 'desc',
          limit: String(limit),
        });
        const url = `${FRED_BASE}/series/observations?${qs.toString()}`;
        const r = await fredFetch(url);
        const observations: FredObservation[] = r.observations.map((o) => ({
          date: o.date,
          value: o.value === '.' ? null : Number(o.value),
        }));
        return { url, data: { seriesId, ...FRED_META[seriesId], observations } };
      },
      sample: () => SAMPLE_FRED[seriesId],
      validate: (d) => d.observations.some((o) => o.value !== null),
      citation: {
        label: `Federal Reserve FRED Series ${seriesId}`,
        provider: 'fred',
        url: `https://fred.stlouisfed.org/series/${seriesId}`,
        endpoint: `${FRED_BASE}/series/observations?series_id=${seriesId}&file_type=json&sort_order=desc&limit=${limit}`,
      },
    },
    opts,
  );
}

export const MACRO_SERIES: FredSeriesId[] = ['FEDFUNDS', 'CPIAUCSL', 'DGS10', 'UNRATE'];

export async function getMacroDashboard(opts?: FetchOptions): Promise<Record<FredSeriesId, MarketResult<FredSeries>>> {
  const results = await Promise.all(MACRO_SERIES.map((id) => getFredSeries(id, opts)));
  return Object.fromEntries(MACRO_SERIES.map((id, i) => [id, results[i]])) as Record<FredSeriesId, MarketResult<FredSeries>>;
}

/** Latest non-null value plus change vs. the previous observation. */
export function latestFred(series: FredSeries): { value: number | null; date: string | null; change: number | null } {
  const obs = series.observations.filter((o) => o.value !== null);
  if (!obs.length) return { value: null, date: null, change: null };
  const [a, b] = obs;
  return { value: a.value, date: a.date, change: b && a.value !== null && b.value !== null ? a.value - b.value : null };
}

/** CPI year-over-year % from 13 monthly observations (newest first). */
export function cpiYoY(series: FredSeries): number | null {
  const obs = series.observations.filter((o) => o.value !== null);
  if (obs.length < 13) return null;
  return ((obs[0].value! - obs[12].value!) / obs[12].value!) * 100;
}

// ── Exchange rates ──────────────────────────────────────────────────────────

interface ErApiResponse {
  result: string;
  rates?: Record<string, number>;
  time_last_update_unix?: number;
}

/**
 * Daily USD-based exchange rates from ExchangeRate-API's free open endpoint
 * (no key, CORS-enabled, includes AWG/XCG). Falls back to official pegs and
 * approximate rates in utils/currency.ts.
 */
export function getFxRates(opts?: FetchOptions): Promise<MarketResult<Record<string, number>>> {
  const url = 'https://open.er-api.com/v6/latest/USD';
  return cachedFetch<Record<string, number>>(
    {
      key: 'fx:USD',
      provider: 'exchangerate',
      ttlMs: TTL.fx,
      request: async () => {
        const r = await fetchJson<ErApiResponse>(url);
        if (r.result !== 'success' || !r.rates) throw new Error('exchange rate API returned no rates');
        return { data: r.rates, url };
      },
      sample: () => ({}),
      validate: (d) => Object.keys(d).length > 0,
      citation: {
        label: 'Rates By Exchange Rate API',
        provider: 'exchangerate',
        url: 'https://www.exchangerate-api.com',
        endpoint: url,
      },
    },
    opts,
  );
}

// ── Convenience: price lookup for holdings ──────────────────────────────────

export interface PriceLookup {
  prices: Record<string, number>; // keyed by holding symbol (stocks) or coin id (crypto)
  change24h: Record<string, number>;
  statuses: Record<string, MarketResult<unknown>['status']>;
  citations: Citation[];
  fetchedAt: number | null;
}

export async function getHoldingPrices(
  stockSymbols: string[],
  coinIds: string[],
  opts?: FetchOptions,
): Promise<PriceLookup> {
  const out: PriceLookup = { prices: {}, change24h: {}, statuses: {}, citations: [], fetchedAt: null };
  const [coins, ...quotes] = await Promise.all([
    coinIds.length ? getCoinMarkets(coinIds, opts) : Promise.resolve(null),
    ...[...new Set(stockSymbols.map((s) => s.toUpperCase()))].map((s) => getStockQuote(s, opts)),
  ]);
  if (coins) {
    for (const id of coinIds) {
      const c = coins.data[id.toLowerCase()];
      if (c) {
        out.prices[id] = c.current_price;
        out.change24h[id] = c.price_change_percentage_24h;
        out.statuses[id] = coins.status;
      }
    }
    out.citations.push(coins.citation);
    out.fetchedAt = coins.fetchedAt;
  }
  for (const q of quotes) {
    if (q.data.c > 0) {
      out.prices[q.data.symbol] = q.data.c;
      out.change24h[q.data.symbol] = q.data.dp;
    }
    out.statuses[q.data.symbol] = q.status;
    out.citations.push(q.citation);
    if (q.fetchedAt && (!out.fetchedAt || q.fetchedAt < out.fetchedAt)) out.fetchedAt = q.fetchedAt;
  }
  return out;
}
