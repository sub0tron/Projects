import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getHoldingPrices, type PriceLookup } from '../services/marketDataService';
import { useFinance } from './FinanceContext';

interface MarketCtx {
  lookup: PriceLookup | null;
  loading: boolean;
  /** Incremented on manual refresh; hooks include it in their deps and pass force=true. */
  refreshNonce: number;
  /** Bumped when API keys change so hooks refetch. */
  keysVersion: number;
  refresh: () => void;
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

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const value = useMemo(() => ({ lookup, loading, refreshNonce, keysVersion, refresh }), [lookup, loading, refreshNonce, keysVersion, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMarket(): MarketCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMarket must be used inside MarketProvider');
  return c;
}
