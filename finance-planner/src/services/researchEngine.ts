import type {
  AssetResearchCard,
  Citation,
  CoinMarket,
  FredSeries,
  FredSeriesId,
  MarketResult,
  ResearchMetric,
  RiskTolerance,
  StockMetrics,
  StockQuote,
} from '../types';
import { CRYPTO_UNIVERSE, SIZING, type CryptoUniverseItem, type UniverseItem } from '../data/researchUniverse';
import { getSpec } from '../data/futuresSpecs';
import { cpiYoY, latestFred } from './marketDataService';
import { fmtNum, fmtPct, fmtUsd } from '../utils/finance';
import { worstStatus } from '../components/ui/DataBadge';

/**
 * Turns raw API data into structured, cited research cards with a 3-part thesis.
 * Rules-based and transparent — every sentence is derived from a metric shown on the card.
 * Educational only; not investment advice.
 */

export interface ResearchContext {
  risk: RiskTolerance;
  investBalance: number;
}

const compact = (n: number) => fmtUsd(n, { compact: true });

function cmeCitation(specUrl: string, symbol: string): Citation {
  return { label: `CME Group Specs · ${symbol}`, provider: 'cme', url: specUrl, fetchedAt: null, status: 'live' };
}

// ── Stocks / ETFs ───────────────────────────────────────────────────────────

export function buildStockCard(
  item: UniverseItem,
  quote: MarketResult<StockQuote>,
  metrics: MarketResult<StockMetrics>,
  ctx: ResearchContext,
): AssetResearchCard {
  const q = quote.data;
  const m = metrics.data;
  const citations = [quote.citation, metrics.citation];
  const price = q.c;
  const range = m.week52High !== null && m.week52Low !== null && m.week52High > m.week52Low ? m.week52High - m.week52Low : null;
  const posInRange = range && price ? ((price - m.week52Low!) / range) * 100 : null;
  const offHigh = m.week52High && price ? ((price - m.week52High) / m.week52High) * 100 : null;

  const metricsOut: ResearchMetric[] = [
    { label: 'Price', value: price ? fmtUsd(price, { cents: true }) : '—', citationIndex: 0 },
    { label: 'Daily change', value: fmtPct(q.dp, 2, true), citationIndex: 0, tone: q.dp > 0 ? 'good' : q.dp < 0 ? 'bad' : 'neutral' },
    { label: 'P/E (TTM)', value: m.peTTM !== null ? fmtNum(m.peTTM, 1) : 'n/a', citationIndex: 1, tone: m.peTTM !== null && m.peTTM > 40 ? 'warn' : 'neutral' },
    { label: '52-week range', value: m.week52Low !== null && m.week52High !== null ? `${fmtUsd(m.week52Low, { cents: true })} – ${fmtUsd(m.week52High, { cents: true })}` : '—', citationIndex: 1 },
    { label: 'Position in range', value: posInRange !== null ? `${posInRange.toFixed(0)}%` : '—', citationIndex: 1 },
    { label: 'Beta', value: m.beta !== null ? fmtNum(m.beta, 2) : '—', citationIndex: 1, tone: m.beta !== null && m.beta > 1.5 ? 'warn' : 'neutral' },
  ];
  if (m.revenueGrowthTTMYoy !== null)
    metricsOut.push({ label: 'Revenue growth (YoY)', value: fmtPct(m.revenueGrowthTTMYoy, 1, true), citationIndex: 1, tone: m.revenueGrowthTTMYoy > 10 ? 'good' : m.revenueGrowthTTMYoy < 0 ? 'bad' : 'neutral' });
  if (m.dividendYield !== null && m.dividendYield > 0.05) metricsOut.push({ label: 'Dividend yield', value: fmtPct(m.dividendYield, 2), citationIndex: 1 });

  const bull = [item.staticBull];
  if (offHigh !== null && offHigh < -10) bull.push(`Trades ${Math.abs(offHigh).toFixed(1)}% below its 52-week high — a pullback entry relative to the past year.`);
  else if (posInRange !== null && posInRange > 80) bull.push(`Near the top of its 52-week range (${posInRange.toFixed(0)}%) — price momentum is positive.`);
  if (m.revenueGrowthTTMYoy !== null && m.revenueGrowthTTMYoy > 10) bull.push(`Revenue growing ${m.revenueGrowthTTMYoy.toFixed(1)}% year over year.`);
  if (m.beta !== null && m.beta < 0.9) bull.push(`Low beta (${m.beta.toFixed(2)}) — historically less volatile than the market.`);
  if (m.dividendYield !== null && m.dividendYield >= 2.5) bull.push(`${m.dividendYield.toFixed(2)}% dividend yield provides income while you hold.`);

  const risks = [item.staticRisk];
  if (m.peTTM !== null && m.peTTM > 35) risks.push(`Rich valuation: P/E of ${m.peTTM.toFixed(1)} leaves little room for an earnings miss.`);
  if (m.beta !== null && m.beta > 1.3) risks.push(`High beta (${m.beta.toFixed(2)}): expect roughly ${m.beta.toFixed(1)}× the market's swings.`);
  if (offHigh !== null && offHigh > -5) risks.push(`Within ${Math.abs(offHigh).toFixed(1)}% of its 52-week high — buying strength raises short-term drawdown risk.`);
  if (m.week52Low !== null && price) risks.push(`Downside trigger: a break below the 52-week low (${fmtUsd(m.week52Low, { cents: true })}, ${(((m.week52Low - price) / price) * 100).toFixed(1)}% away) signals a trend change.`);

  const maxPct = SIZING[item.kind][ctx.risk];
  const alloc = (ctx.investBalance * maxPct) / 100;
  const shares = price > 0 ? Math.floor(alloc / price) : 0;
  const sizing = [
    `Cap at ${maxPct}% of your Investments bucket for a ${ctx.risk} profile → ${fmtUsd(alloc)} of ${fmtUsd(ctx.investBalance)}.`,
    price > 0 ? (shares >= 1 ? `≈ ${shares} share${shares > 1 ? 's' : ''} at ${fmtUsd(price, { cents: true })} (fractional shares also work).` : `Less than 1 share at ${fmtUsd(price, { cents: true })} — use fractional shares or build up the bucket first.`) : 'Price unavailable.',
    item.kind === 'etf' ? 'Dollar-cost average in 3–4 equal buys over 2–3 months to reduce timing risk.' : 'For single stocks, build the position in 2–3 tranches and re-check the thesis after each earnings report.',
  ];

  return {
    id: `stock:${item.symbol}`,
    assetClass: 'stocks',
    symbol: item.symbol,
    name: item.name,
    subtitle: `${item.kind === 'etf' ? 'ETF' : 'Stock'} · ${item.blurb}`,
    riskFit: item.riskFit,
    fitsSelectedRisk: item.riskFit.includes(ctx.risk),
    metrics: metricsOut,
    thesis: { bullCase: bull, risks, sizing },
    citations,
    suggestedAllocation: alloc,
    status: worstStatus([quote.status, metrics.status]),
  };
}

// ── Crypto ──────────────────────────────────────────────────────────────────

export function buildCryptoCard(item: CryptoUniverseItem, coin: CoinMarket | undefined, res: MarketResult<Record<string, CoinMarket>>, ctx: ResearchContext): AssetResearchCard | null {
  if (!coin) return null;
  const cite: Citation = { ...res.citation, label: `CoinGecko Markets API · ${coin.name}`, url: `https://www.coingecko.com/en/coins/${coin.id}` };
  const volRatio = coin.market_cap > 0 ? (coin.total_volume / coin.market_cap) * 100 : null;
  const supplyRatio = coin.max_supply ? (coin.circulating_supply / coin.max_supply) * 100 : null;

  const metrics: ResearchMetric[] = [
    { label: 'Price', value: fmtUsd(coin.current_price, { cents: true }), citationIndex: 0 },
    { label: '24h change', value: fmtPct(coin.price_change_percentage_24h, 2, true), citationIndex: 0, tone: coin.price_change_percentage_24h > 0 ? 'good' : 'bad' },
    { label: 'Market cap', value: compact(coin.market_cap), citationIndex: 0 },
    { label: '24h volume', value: compact(coin.total_volume), citationIndex: 0 },
    { label: 'Volume / market cap', value: volRatio !== null ? fmtPct(volRatio, 2) : '—', citationIndex: 0, tone: volRatio !== null && volRatio < 1.5 ? 'warn' : 'neutral' },
    {
      label: 'Circulating / max supply',
      value: supplyRatio !== null ? `${fmtPct(supplyRatio, 1)} (${compact(coin.circulating_supply).replace('$', '')} / ${compact(coin.max_supply!).replace('$', '')})` : `No max supply (${compact(coin.circulating_supply).replace('$', '')} circulating)`,
      citationIndex: 0,
      tone: supplyRatio === null ? 'warn' : 'neutral',
    },
  ];

  const bull = [item.staticBull];
  if (coin.market_cap > 100e9) bull.push(`Large-cap asset (${compact(coin.market_cap)}) — among the most liquid in crypto.`);
  if (volRatio !== null && volRatio >= 3) bull.push(`Healthy liquidity: 24h volume is ${volRatio.toFixed(1)}% of market cap.`);
  if (supplyRatio !== null && supplyRatio > 90) bull.push(`${supplyRatio.toFixed(1)}% of max supply already circulating — limited future dilution.`);

  const risks = [item.staticRisk];
  if (supplyRatio === null) risks.push('No hard supply cap — ongoing issuance can dilute holders.');
  else if (supplyRatio < 70) risks.push(`Only ${supplyRatio.toFixed(0)}% of max supply is circulating — future unlocks may add sell pressure.`);
  if (volRatio !== null && volRatio < 1.5) risks.push(`Thin trading relative to size (${volRatio.toFixed(2)}% vol/mcap) — slippage risk on exits.`);
  if (Math.abs(coin.price_change_percentage_24h) > 5) risks.push(`Moved ${coin.price_change_percentage_24h.toFixed(1)}% in 24h — elevated short-term volatility.`);

  const maxPct = SIZING.crypto[ctx.risk];
  const alloc = (ctx.investBalance * maxPct) / 100;
  const sizing = [
    `Cap crypto at ${maxPct}% of your Investments bucket for a ${ctx.risk} profile → ${fmtUsd(alloc)}.`,
    `≈ ${(alloc / coin.current_price).toFixed(coin.current_price > 1000 ? 5 : 3)} ${coin.symbol.toUpperCase()} at today's price.`,
    'Size so that a 70% drawdown would not change your plans; never fund crypto from bill or emergency buckets.',
  ];

  return {
    id: `crypto:${coin.id}`,
    assetClass: 'crypto',
    symbol: coin.symbol.toUpperCase(),
    name: coin.name,
    subtitle: 'Cryptocurrency',
    riskFit: item.riskFit,
    fitsSelectedRisk: item.riskFit.includes(ctx.risk),
    metrics,
    thesis: { bullCase: bull, risks, sizing },
    citations: [cite],
    suggestedAllocation: alloc,
    status: res.status,
    warnings: ctx.risk === 'conservative' ? ['Crypto is highly volatile and generally unsuitable for a conservative profile.'] : undefined,
  };
}

export { CRYPTO_UNIVERSE };

// ── Futures ─────────────────────────────────────────────────────────────────

export interface MacroBundle {
  series: Record<FredSeriesId, MarketResult<FredSeries>>;
}

export function macroSnapshot(m: MacroBundle) {
  const ff = latestFred(m.series.FEDFUNDS.data);
  const ten = latestFred(m.series.DGS10.data);
  const un = latestFred(m.series.UNRATE.data);
  const cpi = cpiYoY(m.series.CPIAUCSL.data);
  const realYield = ten.value !== null && cpi !== null ? ten.value - cpi : null;
  return { ff, ten, un, cpi, realYield };
}

export function buildFuturesCard(
  specId: string,
  riskFit: RiskTolerance[],
  proxy: MarketResult<StockQuote> | null,
  coin: { result: MarketResult<Record<string, CoinMarket>>; coin?: CoinMarket } | null,
  macro: MacroBundle,
  ctx: ResearchContext,
): AssetResearchCard {
  const spec = getSpec(specId);
  const mac = macroSnapshot(macro);
  const citations: Citation[] = [cmeCitation(spec.specUrl, spec.symbol), macro.series.FEDFUNDS.citation, macro.series.CPIAUCSL.citation, macro.series.DGS10.citation];
  const idx = { cme: 0, ff: 1, cpi: 2, ten: 3 };
  let refPrice = spec.referencePrice;
  let proxyIdx = -1;
  if (proxy) {
    citations.push(proxy.citation);
    proxyIdx = citations.length - 1;
  }
  if (coin?.coin) {
    citations.push({ ...coin.result.citation, label: `CoinGecko Markets API · ${coin.coin.name}`, url: `https://www.coingecko.com/en/coins/${coin.coin.id}` });
    proxyIdx = citations.length - 1;
    refPrice = coin.coin.current_price;
  }
  if (spec.category === 'energy' || spec.category === 'equity-index') {
    citations.push(macro.series.UNRATE.citation);
  }
  const unIdx = citations.findIndex((c) => c.label.endsWith('UNRATE'));

  const notional1 = refPrice * spec.multiplier;
  const capital = (ctx.investBalance * SIZING.futuresCapital[ctx.risk]) / 100;
  const riskPct = SIZING.futuresRisk[ctx.risk];
  const maxRisk = (capital * riskPct) / 100;
  const leverage1 = capital > 0 ? notional1 / capital : Infinity;
  const affordableStopPts = maxRisk / spec.multiplier;

  const metrics: ResearchMetric[] = [
    { label: 'Contract', value: `${spec.symbol} · ${spec.exchange}`, citationIndex: idx.cme },
    { label: 'Tick size / value', value: `${spec.tickSize} = ${fmtUsd(spec.tickValue, { cents: true })}`, citationIndex: idx.cme },
    { label: 'Point multiplier', value: `${fmtUsd(spec.multiplier, { cents: spec.multiplier < 1 })} / ${spec.priceUnit.replace('$/', '')}`, citationIndex: idx.cme },
    { label: 'Margin (intraday / maint.)', value: `${fmtUsd(spec.intradayMargin)} / ${fmtUsd(spec.maintenanceMargin)}`, citationIndex: idx.cme, tone: 'neutral' },
    { label: '1-contract notional', value: fmtUsd(notional1), citationIndex: proxyIdx >= 0 && coin?.coin ? proxyIdx : idx.cme },
    { label: 'Fed funds rate', value: mac.ff.value !== null ? `${fmtPct(mac.ff.value, 2)}${mac.ff.change !== null ? ` (${mac.ff.change > 0 ? '+' : ''}${mac.ff.change.toFixed(2)})` : ''}` : '—', citationIndex: idx.ff },
    { label: 'CPI inflation (YoY)', value: fmtPct(mac.cpi, 1), citationIndex: idx.cpi, tone: mac.cpi !== null && mac.cpi > 3 ? 'warn' : 'neutral' },
    { label: '10Y Treasury yield', value: mac.ten.value !== null ? fmtPct(mac.ten.value, 2) : '—', citationIndex: idx.ten },
  ];
  if (proxy) metrics.push({ label: `Proxy ETF ${proxy.data.symbol}`, value: `${fmtUsd(proxy.data.c, { cents: true })} (${fmtPct(proxy.data.dp, 2, true)})`, citationIndex: proxyIdx, tone: proxy.data.dp > 0 ? 'good' : proxy.data.dp < 0 ? 'bad' : 'neutral' });
  if (unIdx >= 0 && mac.un.value !== null) metrics.push({ label: 'Unemployment rate', value: fmtPct(mac.un.value, 1), citationIndex: unIdx });

  const easing = mac.ff.change !== null && mac.ff.change < -0.05;
  const tightening = mac.ff.change !== null && mac.ff.change > 0.05;
  const bull: string[] = [];
  const risks: string[] = [];

  switch (spec.category) {
    case 'equity-index':
      bull.push(`Liquid, nearly 24-hour exposure to the ${spec.id.includes('NQ') ? 'Nasdaq-100' : 'S&P 500'} with defined tick economics (${fmtUsd(spec.tickValue, { cents: true })}/tick).`);
      if (easing) bull.push(`Fed funds fell ${Math.abs(mac.ff.change!).toFixed(2)} pts last print — an easing cycle has historically supported equity multiples.`);
      if (mac.cpi !== null && mac.cpi < 3) bull.push(`Inflation at ${mac.cpi.toFixed(1)}% YoY gives the Fed room to stay accommodative.`);
      if (mac.ten.value !== null && mac.ten.value > 4.5) risks.push(`10Y yield at ${mac.ten.value.toFixed(2)}% raises the discount rate on equities.`);
      if (mac.cpi !== null && mac.cpi >= 3) risks.push(`Sticky inflation (${mac.cpi.toFixed(1)}% YoY) could delay further rate cuts.`);
      if (mac.un.change !== null && mac.un.change > 0) risks.push(`Unemployment ticked up to ${mac.un.value?.toFixed(1)}% — watch for earnings slowdown.`);
      if (tightening) risks.push('Rates rose on the last print — tighter financial conditions weigh on index futures.');
      break;
    case 'metals':
      bull.push('Gold tends to benefit from falling real yields, a weaker dollar and geopolitical stress.');
      if (mac.realYield !== null) (mac.realYield < 1.5 ? bull : risks).push(`Approx. real 10Y yield (10Y − CPI YoY) is ${mac.realYield.toFixed(2)}% — ${mac.realYield < 1.5 ? 'a low opportunity cost for holding non-yielding gold' : 'a high opportunity cost that can cap gold'}.`);
      if (easing) bull.push('Falling policy rates reduce the carry cost of holding gold.');
      risks.push('Sharp dollar rallies or a hawkish Fed surprise can trigger fast 3–5% gold drops.');
      break;
    case 'energy':
      bull.push('Oil reacts quickly to OPEC+ supply decisions and inventory draws — clear catalysts to trade around.');
      if (mac.cpi !== null && mac.cpi >= 3) bull.push(`Inflation at ${mac.cpi.toFixed(1)}% YoY often coincides with firm energy prices.`);
      if (mac.un.change !== null && mac.un.change > 0) risks.push(`Rising unemployment (${mac.un.value?.toFixed(1)}%) can signal weaker fuel demand.`);
      risks.push('Weekly EIA inventory reports and OPEC headlines cause gap moves that can jump past stops.');
      break;
    case 'crypto':
      bull.push('Regulated CME exposure to crypto price without custody or exchange counterparty risk.');
      if (easing) bull.push('Easing liquidity conditions have historically been supportive for crypto assets.');
      risks.push('Crypto futures can move 10%+ in a day; CME weekend gaps can open far beyond your stop.');
      if (tightening) risks.push('Rising rates drain speculative liquidity.');
      break;
  }
  risks.push(`Leverage: 1 contract controls ${fmtUsd(notional1)} — ${Number.isFinite(leverage1) ? `${leverage1.toFixed(1)}x` : '∞'} your suggested futures capital. A ${((spec.maintenanceMargin / notional1) * 100).toFixed(1)}% adverse move consumes the full maintenance margin.`);

  const sizing =
    capital <= 0
      ? [
          `A ${ctx.risk} profile allocates 0% of the Investments bucket to futures. Use the calculator for education only.`,
          'Consider the proxy ETF instead for unlevered exposure.',
        ]
      : [
          `Treat ${SIZING.futuresCapital[ctx.risk]}% of your Investments bucket (${fmtUsd(capital)}) as futures capital; risk ${riskPct}% per trade → max ${fmtUsd(maxRisk)} loss.`,
          affordableStopPts >= spec.tickSize
            ? `That budget allows a stop of ≈ ${fmtNum(affordableStopPts, 2)} pts (${Math.floor(affordableStopPts / spec.tickSize)} ticks) on 1 contract.`
            : `Even a 1-tick stop on 1 contract (${fmtUsd(spec.tickValue, { cents: true })}) exceeds that budget — this contract is too large for your capital.`,
          capital < spec.maintenanceMargin ? `Capital is below the ${fmtUsd(spec.maintenanceMargin)} maintenance margin — holding overnight would trigger a margin call.` : 'Always place the stop well before the estimated liquidation price (check in the calculator).',
        ];

  const warnings = ['Futures are leveraged: losses can exceed your deposit.'];
  if (ctx.risk === 'conservative') warnings.push('Not suitable for a conservative profile.');

  return {
    id: `fut:${spec.id}`,
    assetClass: 'futures',
    symbol: spec.symbol,
    name: spec.name,
    subtitle: `${spec.isMicro ? 'Micro' : 'Standard'} futures · ${spec.exchange}`,
    riskFit,
    fitsSelectedRisk: riskFit.includes(ctx.risk),
    metrics,
    thesis: { bullCase: bull, risks, sizing },
    citations,
    suggestedAllocation: capital,
    status: worstStatus([macro.series.FEDFUNDS.status, macro.series.DGS10.status, ...(proxy ? [proxy.status] : []), ...(coin ? [coin.result.status] : [])]),
    futuresSpecId: spec.id,
    referencePrice: refPrice,
    warnings,
  };
}
