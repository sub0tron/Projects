/**
 * Currency support.
 *
 * - The HOME currency (Settings → currency) is used for all personal money:
 *   accounts, buckets, bills, goals, debts and transactions.
 * - Market data (stock/ETF/crypto quotes, futures contracts) is always USD,
 *   because that's what the APIs and exchanges quote. Where the two mix
 *   (e.g. net worth including investments) USD is converted at the live rate.
 */

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  /** Fixed rate per 1 USD for currencies officially pegged to the dollar. */
  peg?: number;
  /** Approximate rate per 1 USD used only when the live rate can't be fetched. */
  fallback: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', peg: 1, fallback: 1 },
  { code: 'AWG', name: 'Aruban Florin', symbol: 'Afl.', peg: 1.79, fallback: 1.79 },
  { code: 'XCG', name: 'Caribbean Guilder (Curaçao & Sint Maarten)', symbol: 'Cg', peg: 1.79, fallback: 1.79 },
  { code: 'EUR', name: 'Euro', symbol: '€', fallback: 0.87 },
  { code: 'GBP', name: 'British Pound', symbol: '£', fallback: 0.75 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', fallback: 1.38 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', fallback: 18.5 },
  { code: 'COP', name: 'Colombian Peso', symbol: 'COL$', fallback: 4000 },
  { code: 'DOP', name: 'Dominican Peso', symbol: 'RD$', fallback: 62 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', fallback: 5.5 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', fallback: 150 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', fallback: 0.8 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', fallback: 1.53 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', fallback: 87 },
];

export function currencyInfo(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? { code, name: code, symbol: code, fallback: 1 };
}

let home = 'USD';

/** Set by FinanceProvider from Settings on every render. */
export function setHomeCurrency(code: string): void {
  home = code || 'USD';
}

export function getHomeCurrency(): string {
  return home;
}

/** Symbol for input prefixes, e.g. "$" or "Afl.". */
export function currencySymbol(code = home): string {
  return currencyInfo(code).symbol;
}

const fractionCache = new Map<string, number>();
function currencyDecimals(code: string): number {
  let d = fractionCache.get(code);
  if (d === undefined) {
    try {
      d = new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
    } catch {
      d = 2;
    }
    fractionCache.set(code, d);
  }
  return d;
}

export interface MoneyFormatOptions {
  /** Show cents. Defaults to true below 1,000. */
  cents?: boolean;
  /** 1.2K / 3.4M style. */
  compact?: boolean;
  /** Prefix "+" on positive values. */
  sign?: boolean;
}

export function formatCurrency(n: number, code: string, opts: MoneyFormatOptions = {}): string {
  if (!Number.isFinite(n)) return '—';
  const maxDec = currencyDecimals(code);
  const { cents = Math.abs(n) < 1000, compact = false, sign = false } = opts;
  const digits = compact ? 0 : cents ? maxDec : 0;
  const num = new Intl.NumberFormat('en-US', {
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: digits,
    maximumFractionDigits: compact ? 1 : digits,
  }).format(Math.abs(n));
  const sym = currencyInfo(code).symbol;
  // Short symbols ($, €, £, ¥, ₹, R$…) attach directly; word-like ones (Afl., CHF, Cg) get a space.
  const body = /^[A-Za-z]{2,}\.?$/.test(sym) ? `${sym} ${num}` : `${sym}${num}`;
  if (n < 0) return `-${body}`;
  return sign && n > 0 ? `+${body}` : body;
}

/** Format an amount in the user's home currency. */
export function fmtMoney(n: number, opts?: MoneyFormatOptions): string {
  return formatCurrency(n, home, opts);
}

/** Format a market amount that is always US dollars (quotes, futures). */
export function fmtUsd(n: number, opts?: MoneyFormatOptions): string {
  return formatCurrency(n, 'USD', opts);
}

/**
 * Units of `code` per 1 USD: manual override → live table → official peg → approximate fallback.
 */
export function resolveUsdRate(code: string, liveRates: Record<string, number> | null, override?: number | null): { rate: number; source: 'override' | 'live' | 'peg' | 'fallback' } {
  if (code === 'USD') return { rate: 1, source: 'peg' };
  if (override && override > 0) return { rate: override, source: 'override' };
  const live = liveRates?.[code];
  if (live && live > 0) return { rate: live, source: 'live' };
  const info = currencyInfo(code);
  if (info.peg) return { rate: info.peg, source: 'peg' };
  return { rate: info.fallback, source: 'fallback' };
}
