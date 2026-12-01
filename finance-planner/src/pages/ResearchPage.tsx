import { useMemo, useRef, useState } from 'react';
import { Bitcoin, CandlestickChart, Info, LineChart } from 'lucide-react';
import { Card, Segmented, Stat } from '../components/ui/primitives';
import { ResearchCard } from '../components/research/ResearchCard';
import { MacroPanel } from '../components/research/MacroPanel';
import { FuturesCalculator, type CalcPreset } from '../components/futures/FuturesCalculator';
import { useFinance } from '../store/FinanceContext';
import { updateSettings } from '../store/actions';
import { useMarketQuery } from '../store/useAsync';
import { getCoinMarkets, getMacroDashboard, getStockMetrics, getStockQuote } from '../services/marketDataService';
import { CRYPTO_UNIVERSE, FUTURES_UNIVERSE, SIZING, STOCK_UNIVERSE } from '../data/researchUniverse';
import { buildCryptoCard, buildFuturesCard, buildStockCard } from '../services/researchEngine';
import { getSpec } from '../data/futuresSpecs';
import { bucketByRole, fmtMoney, fmtUsd } from '../utils/finance';
import { getHomeCurrency } from '../utils/currency';
import { useMarket } from '../store/MarketContext';
import type { AssetClass, AssetResearchCard, RiskTolerance } from '../types';

export function ResearchPage() {
  const { state, dispatch } = useFinance();
  const risk = state.settings.riskTolerance;
  const { usdToHome } = useMarket();
  const isUsd = getHomeCurrency() === 'USD';
  const investBalanceHome = Math.max(0, bucketByRole(state.buckets, 'investments')?.balance ?? 0);
  // Markets trade in USD, so all research sizing and the futures calculator work in USD.
  const investBalance = investBalanceHome / usdToHome;
  const [tab, setTab] = useState<AssetClass>('stocks');
  const [onlyFits, setOnlyFits] = useState(false);
  const [preset, setPreset] = useState<CalcPreset | null>(null);
  const calcRef = useRef<HTMLDivElement>(null);
  const ctx = { risk, investBalance };

  const macro = useMarketQuery((force) => getMacroDashboard({ force }), []);

  const stocks = useMarketQuery(
    (force) =>
      tab !== 'stocks'
        ? Promise.resolve(null)
        : Promise.all(STOCK_UNIVERSE.map((i) => Promise.all([getStockQuote(i.symbol, { force }), getStockMetrics(i.symbol, { force })]))),
    [tab],
  );
  const coins = useMarketQuery(
    (force) => (tab === 'stocks' ? Promise.resolve(null) : getCoinMarkets([...CRYPTO_UNIVERSE.map((c) => c.id)], { force })),
    [tab === 'stocks'],
  );
  const proxies = useMarketQuery(
    (force) => {
      if (tab !== 'futures') return Promise.resolve(null);
      const syms = [...new Set(FUTURES_UNIVERSE.map((f) => getSpec(f.specId).proxy).flatMap((p) => (p?.kind === 'finnhub' ? [p.symbol] : [])))];
      return Promise.all(syms.map((s) => getStockQuote(s, { force }))).then((rs) => Object.fromEntries(rs.map((r) => [r.data.symbol, r])));
    },
    [tab],
  );

  const cards: AssetResearchCard[] = useMemo(() => {
    let list: AssetResearchCard[] = [];
    if (tab === 'stocks' && stocks.data) list = STOCK_UNIVERSE.map((item, i) => buildStockCard(item, stocks.data![i][0], stocks.data![i][1], ctx));
    if (tab === 'crypto' && coins.data) list = CRYPTO_UNIVERSE.map((item) => buildCryptoCard(item, coins.data!.data[item.id], coins.data!, ctx)).filter((c): c is AssetResearchCard => !!c);
    if (tab === 'futures' && macro.data && proxies.data && coins.data)
      list = FUTURES_UNIVERSE.map((f) => {
        const p = getSpec(f.specId).proxy;
        return buildFuturesCard(
          f.specId,
          f.riskFit,
          p?.kind === 'finnhub' ? proxies.data![p.symbol] ?? null : null,
          p?.kind === 'coingecko' ? { result: coins.data!, coin: coins.data!.data[p.id] } : null,
          { series: macro.data! },
          ctx,
        );
      });
    list.sort((a, b) => Number(b.fitsSelectedRisk) - Number(a.fitsSelectedRisk));
    return onlyFits ? list.filter((c) => c.fitsSelectedRisk) : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, stocks.data, coins.data, proxies.data, macro.data, risk, investBalance, onlyFits]);

  const loading = (tab === 'stocks' && stocks.loading) || (tab === 'crypto' && coins.loading) || (tab === 'futures' && (proxies.loading || macro.loading || coins.loading));

  const testInCalc = (card: AssetResearchCard) => {
    setPreset({ specId: card.futuresSpecId!, price: card.referencePrice, nonce: Date.now() });
    setTimeout(() => calcRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  return (
    <div className="space-y-4 md:space-y-5">
      <Card>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="grid grid-cols-2 gap-4 md:flex md:gap-8">
            <Stat label="Investments bucket" value={fmtMoney(investBalanceHome)} sub={isUsd ? 'Basis for all position sizing' : `≈ ${fmtUsd(investBalance)} for USD-priced markets`} />
            <Stat label="Futures capital (profile)" value={fmtUsd((investBalance * SIZING.futuresCapital[risk]) / 100)} sub={`${SIZING.futuresCapital[risk]}% of bucket · ${SIZING.futuresRisk[risk]}% risk/trade`} />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-ink-2">Risk tolerance</div>
            <Segmented<RiskTolerance>
              ariaLabel="Risk tolerance"
              value={risk}
              onChange={(v) => dispatch((s) => updateSettings(s, { riskTolerance: v }))}
              options={[{ value: 'conservative', label: 'Conservative' }, { value: 'moderate', label: 'Moderate' }, { value: 'aggressive', label: 'Aggressive' }]}
            />
          </div>
        </div>
      </Card>

      <MacroPanel data={macro.data} />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segmented<AssetClass>
          ariaLabel="Asset class"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'stocks', label: <span className="inline-flex items-center gap-1.5"><LineChart className="h-4 w-4" />Stocks/ETFs</span> },
            { value: 'crypto', label: <span className="inline-flex items-center gap-1.5"><Bitcoin className="h-4 w-4" />Crypto</span> },
            { value: 'futures', label: <span className="inline-flex items-center gap-1.5"><CandlestickChart className="h-4 w-4" />Futures</span> },
          ]}
        />
        <label className="flex min-h-10 items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={onlyFits} onChange={(e) => setOnlyFits(e.target.checked)} />
          Only show ideas that fit my risk profile
        </label>
      </div>

      {loading && cards.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-80 animate-pulse" />)}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => <ResearchCard key={c.id + risk} card={c} onTest={testInCalc} />)}
        </div>
      )}

      <div ref={calcRef} className="scroll-mt-20">
        <FuturesCalculator investBalance={investBalance} homeBalanceLabel={isUsd ? undefined : fmtMoney(investBalanceHome)} preset={preset} />
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-3">
        <Info className="mt-px h-3.5 w-3.5 shrink-0" />
        Research cards are generated by transparent rules from the cited data — educational decision support, not personalised investment advice. Verify prices with your broker before trading. Futures and crypto can lose more than you expect.
      </p>
    </div>
  );
}
