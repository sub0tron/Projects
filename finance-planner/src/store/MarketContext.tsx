import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getFxRates, getHoldingPrices, type PriceLookup } from '../services/marketDataService';
import { resolveUsdRate } from '../utils/currency';
import type { MarketResult } from '../types';
import { useFinance } from './FinanceContext';

interface MarketCtx {
  lookup: PriceLookup | null;
  loading: boolean;
  /** Incremented on manual refresh; hooks include it in their deps and pass force=true. */
  refreshNonce: number;
  /** Bumped when API keys change so hooks refetch. */
  keysVersion: number;
  refresh: () => void;
  /** Units of home currency per 1 USD (1 when home is USD). */
  usdToHome: number;
  fxSource: 'override' | 'live' | 'peg' | 'fallback';
  /** Raw USD rate table result (for the settings screen & citations). */
  fx: MarketResult<Record<string, number>> | null;
}

const Ctx = createContext<MarketCtx | null>(null);

export function MarketProvider({ children }: { children: ReactNode }) {
  const { state } = useFinance();
  const [lookup, setLookup] = useState<PriceLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshNonce, setNonce] = useState(0);
  const [keysVersion, setKeysVersion] = useState(0);

  const stocks = useMemo(
    () => state.holdings.filter((h) => h.assetType !== 'crypto').map((h) => h.symbol.toUpperCase()).sort().join(','),
    [state.holdings],
  );
  const coins = useMemo(
    () => state.holdings.filter((h) => h.assetType === 'crypto').map((h) => h.coinGeckoId ?? h.symbol.toLowerCase()).sort().join(','),
    [state.holdings],
  );

  useEffect(() => {
    const onKeys = () => setKeysVersion((v) => v + 1);
    window.addEventListener('ledger:apikeys', onKeys);
    window.addEventListener('online', onKeys);
    return () => {
      window.removeEventListener('ledger:apikeys', onKeys);
      window.removeEventListener('online', onKeys);
    };
  }, []);

  const seen = useRef('0:0');
  useEffect(() => {
    const token = `${refreshNonce}:${keysVersion}`;
    const force = token !== seen.current;
    seen.current = token;
    let alive = true;
    setLoading(true);
    getHoldingPrices(stocks ? stocks.split(',') : [], coins ? coins.split(',') : [], { force })
      .then((l) => alive && setLookup(l))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [stocks, coins, refreshNonce, keysVersion]);

  // Exchange rates: only fetched when a non-USD currency is in use (or the settings screen asks).
  const [fx, setFx] = useState<MarketResult<Record<string, number>> | null>(null);
  const home = state.settings.currency || 'USD';
  useEffect(() => {
    if (home === 'USD') return;
    let alive = true;
    getFxRates({ force: refreshNonce > 0 }).then((r) => alive && setFx(r));
    return () => {
      alive = false;
    };
  }, [home, refreshNonce]);
  const { rate: usdToHome, source: fxSource } = resolveUsdRate(home, fx && fx.status !== 'sample' ? fx.data : null, state.settings.fxRateOverride);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const value = useMemo(
    () => ({ lookup, loading, refreshNonce, keysVersion, refresh, usdToHome, fxSource, fx }),
    [lookup, loading, refreshNonce, keysVersion, refresh, usdToHome, fxSource, fx],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMarket(): MarketCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMarket must be used inside MarketProvider');
  return c;
}
