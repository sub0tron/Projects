import type { RiskTolerance } from '../types';

export interface UniverseItem {
  symbol: string;
  name: string;
  kind: 'etf' | 'stock';
  riskFit: RiskTolerance[];
  blurb: string;
  staticBull: string;
  staticRisk: string;
}

export const STOCK_UNIVERSE: UniverseItem[] = [
  { symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', kind: 'etf', riskFit: ['conservative', 'moderate'], blurb: 'Entire US equity market in one fund', staticBull: 'Owns ~3,600 US companies with a very low expense ratio — maximum diversification for a core holding.', staticRisk: 'Fully exposed to US equity bear markets (2008: roughly −50% peak-to-trough).' },
  { symbol: 'SCHD', name: 'Schwab US Dividend Equity ETF', kind: 'etf', riskFit: ['conservative', 'moderate'], blurb: 'Quality dividend payers', staticBull: 'Screens for cash-flow quality and dividend durability; income stream cushions drawdowns.', staticRisk: 'Value/dividend tilt can lag growth-led markets for long stretches.' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', kind: 'etf', riskFit: ['conservative', 'moderate', 'aggressive'], blurb: 'S&P 500 large caps', staticBull: '500 leading US companies; deepest liquidity of any ETF and the benchmark most futures are priced off.', staticRisk: 'Top-10 concentration in mega-cap tech means less diversification than the name suggests.' },
  { symbol: 'QQQ', name: 'Invesco QQQ Trust', kind: 'etf', riskFit: ['moderate', 'aggressive'], blurb: 'Nasdaq-100 growth', staticBull: 'Concentrated exposure to the largest innovation & platform companies with strong earnings growth.', staticRisk: 'Growth/tech concentration: fell ~80% in 2000–02 and ~35% in 2022.' },
  { symbol: 'MSFT', name: 'Microsoft', kind: 'stock', riskFit: ['moderate', 'aggressive'], blurb: 'Cloud, software & AI platform', staticBull: 'Recurring enterprise revenue (Azure, Office 365) and a fortress balance sheet.', staticRisk: 'Single-stock risk; AI capex must keep translating into revenue.' },
  { symbol: 'AAPL', name: 'Apple', kind: 'stock', riskFit: ['moderate'], blurb: 'Consumer hardware & services', staticBull: 'Installed base of 2B+ devices drives a high-margin services business and buybacks.', staticRisk: 'Slower hardware growth; regulatory pressure on App Store economics.' },
  { symbol: 'NVDA', name: 'NVIDIA', kind: 'stock', riskFit: ['aggressive'], blurb: 'AI accelerators', staticBull: 'Dominant share of AI training/inference compute with a deep software moat (CUDA).', staticRisk: 'Cyclical semis demand; customer concentration and export restrictions.' },
  { symbol: 'AMD', name: 'Advanced Micro Devices', kind: 'stock', riskFit: ['aggressive'], blurb: 'CPUs & AI GPUs', staticBull: 'Share gains in data-center CPUs plus a second-source AI GPU roadmap.', staticRisk: 'Execution risk vs. larger rivals; very high valuation multiple and beta.' },
];

export interface CryptoUniverseItem {
  id: string;
  symbol: string;
  riskFit: RiskTolerance[];
  staticBull: string;
  staticRisk: string;
}

export const CRYPTO_UNIVERSE: CryptoUniverseItem[] = [
  { id: 'bitcoin', symbol: 'BTC', riskFit: ['moderate', 'aggressive'], staticBull: 'Fixed 21M supply, the deepest crypto liquidity, and spot ETF access for institutions.', staticRisk: 'Has suffered multiple 75%+ drawdowns; no cash flows to anchor valuation.' },
  { id: 'ethereum', symbol: 'ETH', riskFit: ['moderate', 'aggressive'], staticBull: 'Largest smart-contract platform; fee burn can offset issuance during high activity.', staticRisk: 'Competition from faster L1s; uncapped supply; regulatory classification risk.' },
  { id: 'solana', symbol: 'SOL', riskFit: ['aggressive'], staticBull: 'High-throughput chain with fast-growing developer and consumer app activity.', staticRisk: 'History of network outages; higher volatility and concentration of early holders.' },
  { id: 'chainlink', symbol: 'LINK', riskFit: ['aggressive'], staticBull: 'Leading oracle network securing price feeds across DeFi.', staticRisk: 'Small cap relative to BTC/ETH; token value accrual is indirect.' },
];

export const FUTURES_UNIVERSE: { specId: string; riskFit: RiskTolerance[] }[] = [
  { specId: 'MES', riskFit: ['moderate', 'aggressive'] },
  { specId: 'MGC', riskFit: ['moderate', 'aggressive'] },
  { specId: 'MNQ', riskFit: ['aggressive'] },
  { specId: 'MCL', riskFit: ['aggressive'] },
  { specId: 'MBT', riskFit: ['aggressive'] },
  { specId: 'MSL', riskFit: ['aggressive'] },
];

/** Max position as % of the Investments bucket. */
export const SIZING = {
  etf: { conservative: 40, moderate: 30, aggressive: 25 },
  stock: { conservative: 5, moderate: 10, aggressive: 15 },
  crypto: { conservative: 2, moderate: 5, aggressive: 10 },
  /** Share of the bucket to treat as futures trading capital. */
  futuresCapital: { conservative: 0, moderate: 10, aggressive: 25 },
  /** Risk per futures trade as % of that capital. */
  futuresRisk: { conservative: 0.5, moderate: 1, aggressive: 2 },
} as const;
