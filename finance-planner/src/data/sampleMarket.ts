import type { CoinMarket, FredSeries, FredSeriesId, NewsItem, StockMetrics, StockQuote } from '../types';

/**
 * Pre-loaded fallback data used when an API key is missing, a provider rate-limits
 * us, or the device is offline. Values are illustrative placeholders — the UI always
 * labels them "Sample Data" so they are never mistaken for live quotes.
 */

const q = (symbol: string, c: number, dp: number, range = 0.012): StockQuote => {
  const pc = +(c / (1 + dp / 100)).toFixed(2);
  return {
    symbol,
    c,
    d: +(c - pc).toFixed(2),
    dp,
    h: +(c * (1 + range / 2)).toFixed(2),
    l: +(c * (1 - range / 2)).toFixed(2),
    o: pc,
    pc,
    t: 0,
  };
};

export const SAMPLE_QUOTES: Record<string, StockQuote> = {
  SPY: q('SPY', 672.4, 0.42),
  QQQ: q('QQQ', 604.15, 0.68),
  VTI: q('VTI', 331.8, 0.39),
  SCHD: q('SCHD', 28.62, 0.18),
  BND: q('BND', 74.1, -0.05, 0.004),
  AAPL: q('AAPL', 262.3, -0.35),
  MSFT: q('MSFT', 507.9, 0.81),
  NVDA: q('NVDA', 184.6, 1.92, 0.035),
  AMD: q('AMD', 221.4, -1.24, 0.04),
  GLD: q('GLD', 378.2, 0.27),
  USO: q('USO', 74.85, -0.94, 0.02),
  IBIT: q('IBIT', 53.4, 1.1, 0.03),
};

const m = (
  symbol: string,
  peTTM: number | null,
  week52Low: number,
  week52High: number,
  beta: number | null,
  revenueGrowthTTMYoy: number | null,
  dividendYield: number | null,
): StockMetrics => ({ symbol, peTTM, week52Low, week52High, beta, revenueGrowthTTMYoy, dividendYield });

export const SAMPLE_METRICS: Record<string, StockMetrics> = {
  SPY: m('SPY', 27.1, 540.2, 690.1, 1.0, null, 1.1),
  QQQ: m('QQQ', 33.4, 452.6, 620.5, 1.15, null, 0.5),
  VTI: m('VTI', 26.2, 265.4, 340.2, 1.02, null, 1.2),
  SCHD: m('SCHD', 16.8, 24.9, 29.6, 0.78, null, 3.8),
  BND: m('BND', null, 71.8, 75.2, 0.2, null, 3.7),
  AAPL: m('AAPL', 35.2, 196.2, 275.1, 1.12, 6.4, 0.4),
  MSFT: m('MSFT', 36.8, 380.4, 555.4, 0.92, 15.1, 0.7),
  NVDA: m('NVDA', 52.3, 98.7, 212.2, 1.78, 62.5, 0.02),
  AMD: m('AMD', 118.4, 82.1, 267.1, 1.95, 31.2, null),
  GLD: m('GLD', null, 245.3, 401.2, 0.12, null, null),
  USO: m('USO', null, 62.4, 84.9, 0.65, null, null),
  IBIT: m('IBIT', null, 36.2, 71.8, 1.6, null, null),
};

export function sampleNews(symbol: string): NewsItem[] {
  return [1, 2, 3].map((i) => ({
    id: `sample-${symbol}-${i}`,
    headline: `Sample headline ${i} for ${symbol} — add a Finnhub key to load live company news`,
    source: 'Sample',
    url: 'https://finnhub.io/docs/api/company-news',
    datetime: Math.floor(Date.now() / 1000) - i * 6 * 3600,
  }));
}

export const SAMPLE_COINS: Record<string, CoinMarket> = {
  bitcoin: {
    id: 'bitcoin',
    symbol: 'btc',
    name: 'Bitcoin',
    current_price: 94850,
    market_cap: 1_888_000_000_000,
    total_volume: 41_200_000_000,
    circulating_supply: 19_960_000,
    max_supply: 21_000_000,
    price_change_percentage_24h: 1.34,
  },
  ethereum: {
    id: 'ethereum',
    symbol: 'eth',
    name: 'Ethereum',
    current_price: 3380,
    market_cap: 408_000_000_000,
    total_volume: 22_600_000_000,
    circulating_supply: 120_700_000,
    max_supply: null,
    price_change_percentage_24h: 2.05,
  },
  solana: {
    id: 'solana',
    symbol: 'sol',
    name: 'Solana',
    current_price: 178.4,
    market_cap: 98_500_000_000,
    total_volume: 5_900_000_000,
    circulating_supply: 552_000_000,
    max_supply: null,
    price_change_percentage_24h: -0.82,
  },
  chainlink: {
    id: 'chainlink',
    symbol: 'link',
    name: 'Chainlink',
    current_price: 18.2,
    market_cap: 12_300_000_000,
    total_volume: 640_000_000,
    circulating_supply: 678_000_000,
    max_supply: 1_000_000_000,
    price_change_percentage_24h: 0.4,
  },
};

function monthly(start: string, values: number[]): { date: string; value: number }[] {
  // values are newest-first; dates step back one month from `start`
  const [y, mo] = start.split('-').map(Number);
  return values.map((value, i) => {
    const d = new Date(Date.UTC(y, mo - 1 - i, 1));
    return { date: d.toISOString().slice(0, 10), value };
  });
}

function daily(start: string, values: number[]): { date: string; value: number }[] {
  const base = new Date(start + 'T00:00:00Z');
  const out: { date: string; value: number }[] = [];
  let d = new Date(base);
  for (const value of values) {
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d = new Date(d.getTime() - 86400000);
    out.push({ date: d.toISOString().slice(0, 10), value });
    d = new Date(d.getTime() - 86400000);
  }
  return out;
}

export const FRED_META: Record<FredSeriesId, { title: string; units: string }> = {
  FEDFUNDS: { title: 'Effective Federal Funds Rate', units: 'Percent' },
  CPIAUCSL: { title: 'Consumer Price Index for All Urban Consumers', units: 'Index 1982-1984=100' },
  DGS10: { title: '10-Year Treasury Constant Maturity Yield', units: 'Percent' },
  UNRATE: { title: 'Unemployment Rate', units: 'Percent' },
};

export const SAMPLE_FRED: Record<FredSeriesId, FredSeries> = {
  FEDFUNDS: {
    seriesId: 'FEDFUNDS',
    ...FRED_META.FEDFUNDS,
    observations: monthly('2026-10', [3.63, 3.64, 3.88, 3.89, 3.88]),
  },
  CPIAUCSL: {
    seriesId: 'CPIAUCSL',
    ...FRED_META.CPIAUCSL,
    // 13 months so year-over-year inflation can be derived.
    observations: monthly(
      '2026-10',
      [332.1, 331.6, 331.0, 330.5, 330.0, 329.4, 328.9, 328.2, 327.5, 326.9, 326.3, 325.6, 324.4],
    ),
  },
  DGS10: {
    seriesId: 'DGS10',
    ...FRED_META.DGS10,
    observations: daily('2026-11-27', [4.08, 4.11, 4.06, 4.12, 4.15]),
  },
  UNRATE: {
    seriesId: 'UNRATE',
    ...FRED_META.UNRATE,
    observations: monthly('2026-10', [4.4, 4.4, 4.3, 4.3, 4.2]),
  },
};
