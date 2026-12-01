import type { FuturesContractSpec } from '../types';

/**
 * Contract specs. Multipliers & tick sizes follow CME Group contract specs.
 * Margins are broker-dependent defaults — always editable in the calculator.
 * Reference prices are rough placeholders; crypto contracts are prefilled from
 * live CoinGecko spot when available. Always confirm with your broker's quote.
 */

const spec = (s: Omit<FuturesContractSpec, 'tickValue'>): FuturesContractSpec => ({
  ...s,
  tickValue: +(s.tickSize * s.multiplier).toFixed(4),
});

export const FUTURES_SPECS: FuturesContractSpec[] = [
  // ── Micros (default) ──
  spec({
    id: 'MES',
    symbol: '/MES',
    name: 'Micro E-mini S&P 500',
    exchange: 'CME',
    category: 'equity-index',
    isMicro: true,
    multiplier: 5,
    tickSize: 0.25,
    intradayMargin: 50,
    maintenanceMargin: 1500,
    roundTurnFees: 1.24,
    referencePrice: 6750,
    priceUnit: 'index pts',
    proxy: { kind: 'finnhub', symbol: 'SPY' },
    specUrl: 'https://www.cmegroup.com/markets/equities/sp/micro-e-mini-sandp-500.contractSpecs.html',
  }),
  spec({
    id: 'MNQ',
    symbol: '/MNQ',
    name: 'Micro E-mini Nasdaq-100',
    exchange: 'CME',
    category: 'equity-index',
    isMicro: true,
    multiplier: 2,
    tickSize: 0.25,
    intradayMargin: 100,
    maintenanceMargin: 2100,
    roundTurnFees: 1.24,
    referencePrice: 24800,
    priceUnit: 'index pts',
    proxy: { kind: 'finnhub', symbol: 'QQQ' },
    specUrl: 'https://www.cmegroup.com/markets/equities/nasdaq/micro-e-mini-nasdaq-100.contractSpecs.html',
  }),
  spec({
    id: 'MGC',
    symbol: '/MGC',
    name: 'Micro Gold',
    exchange: 'COMEX',
    category: 'metals',
    isMicro: true,
    multiplier: 10,
    tickSize: 0.1,
    intradayMargin: 125,
    maintenanceMargin: 2200,
    roundTurnFees: 1.54,
    referencePrice: 4100,
    priceUnit: '$/oz',
    proxy: { kind: 'finnhub', symbol: 'GLD' },
    specUrl: 'https://www.cmegroup.com/markets/metals/precious/e-micro-gold.contractSpecs.html',
  }),
  spec({
    id: 'MCL',
    symbol: '/MCL',
    name: 'Micro WTI Crude Oil',
    exchange: 'NYMEX',
    category: 'energy',
    isMicro: true,
    multiplier: 100,
    tickSize: 0.01,
    intradayMargin: 200,
    maintenanceMargin: 1200,
    roundTurnFees: 1.54,
    referencePrice: 62,
    priceUnit: '$/bbl',
    proxy: { kind: 'finnhub', symbol: 'USO' },
    specUrl: 'https://www.cmegroup.com/markets/energy/crude-oil/micro-wti-crude-oil.contractSpecs.html',
  }),
  spec({
    id: 'MBT',
    symbol: '/MBT',
    name: 'Micro Bitcoin (0.1 BTC)',
    exchange: 'CME',
    category: 'crypto',
    isMicro: true,
    multiplier: 0.1,
    tickSize: 5,
    intradayMargin: 1000,
    maintenanceMargin: 2500,
    roundTurnFees: 5.0,
    referencePrice: 95000,
    priceUnit: '$/BTC',
    proxy: { kind: 'coingecko', id: 'bitcoin' },
    specUrl: 'https://www.cmegroup.com/markets/cryptocurrencies/bitcoin/micro-bitcoin.contractSpecs.html',
  }),
  spec({
    id: 'MSL',
    symbol: '/MSL',
    name: 'Micro Solana (25 SOL)',
    exchange: 'CME',
    category: 'crypto',
    isMicro: true,
    multiplier: 25,
    tickSize: 0.05,
    intradayMargin: 250,
    maintenanceMargin: 900,
    roundTurnFees: 3.0,
    referencePrice: 180,
    priceUnit: '$/SOL',
    proxy: { kind: 'coingecko', id: 'solana' },
    specUrl: 'https://www.cmegroup.com/markets/cryptocurrencies/solana/micro-solana.contractSpecs.html',
  }),
  // ── Standard E-minis / full-size ──
  spec({
    id: 'ES',
    symbol: '/ES',
    name: 'E-mini S&P 500',
    exchange: 'CME',
    category: 'equity-index',
    isMicro: false,
    multiplier: 50,
    tickSize: 0.25,
    intradayMargin: 500,
    maintenanceMargin: 22000,
    roundTurnFees: 4.5,
    referencePrice: 6750,
    priceUnit: 'index pts',
    proxy: { kind: 'finnhub', symbol: 'SPY' },
    specUrl: 'https://www.cmegroup.com/markets/equities/sp/e-mini-sandp500.contractSpecs.html',
  }),
  spec({
    id: 'NQ',
    symbol: '/NQ',
    name: 'E-mini Nasdaq-100',
    exchange: 'CME',
    category: 'equity-index',
    isMicro: false,
    multiplier: 20,
    tickSize: 0.25,
    intradayMargin: 1000,
    maintenanceMargin: 30000,
    roundTurnFees: 4.5,
    referencePrice: 24800,
    priceUnit: 'index pts',
    proxy: { kind: 'finnhub', symbol: 'QQQ' },
    specUrl: 'https://www.cmegroup.com/markets/equities/nasdaq/e-mini-nasdaq-100.contractSpecs.html',
  }),
  spec({
    id: 'GC',
    symbol: '/GC',
    name: 'Gold (100 oz)',
    exchange: 'COMEX',
    category: 'metals',
    isMicro: false,
    multiplier: 100,
    tickSize: 0.1,
    intradayMargin: 1250,
    maintenanceMargin: 16500,
    roundTurnFees: 4.8,
    referencePrice: 4100,
    priceUnit: '$/oz',
    proxy: { kind: 'finnhub', symbol: 'GLD' },
    specUrl: 'https://www.cmegroup.com/markets/metals/precious/gold.contractSpecs.html',
  }),
  spec({
    id: 'CL',
    symbol: '/CL',
    name: 'WTI Crude Oil (1,000 bbl)',
    exchange: 'NYMEX',
    category: 'energy',
    isMicro: false,
    multiplier: 1000,
    tickSize: 0.01,
    intradayMargin: 1000,
    maintenanceMargin: 6000,
    roundTurnFees: 4.8,
    referencePrice: 62,
    priceUnit: '$/bbl',
    proxy: { kind: 'finnhub', symbol: 'USO' },
    specUrl: 'https://www.cmegroup.com/markets/energy/crude-oil/light-sweet-crude.contractSpecs.html',
  }),
];

export const CUSTOM_SPEC: FuturesContractSpec = spec({
  id: 'CUSTOM',
  symbol: 'Custom',
  name: 'Custom contract',
  exchange: 'Custom',
  category: 'custom',
  isMicro: false,
  multiplier: 10,
  tickSize: 0.1,
  intradayMargin: 500,
  maintenanceMargin: 1000,
  roundTurnFees: 2,
  referencePrice: 100,
  priceUnit: 'pts',
  specUrl: 'https://www.cmegroup.com/markets.html',
});

export function getSpec(id: string): FuturesContractSpec {
  return FUTURES_SPECS.find((s) => s.id === id) ?? CUSTOM_SPEC;
}

/** Number of decimals implied by a tick size (0.25 → 2, 5 → 0, 0.01 → 2). */
export function tickDecimals(tickSize: number): number {
  const s = String(tickSize);
  return s.includes('.') ? s.split('.')[1].length : 0;
}

export function roundToTick(price: number, tickSize: number): number {
  if (!(tickSize > 0)) return price;
  return +(Math.round(price / tickSize) * tickSize).toFixed(tickDecimals(tickSize));
}
