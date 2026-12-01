import { useEffect, useRef, useState } from 'react';
import { useMarket } from './MarketContext';

/**
 * Run an async market fetch, re-running when deps change. Passes force=true only
 * on the run triggered by "Refresh Prices" or an API-key change.
 */
export function useMarketQuery<T>(fn: (force: boolean) => Promise<T>, deps: unknown[]): { data: T | null; loading: boolean } {
  const { refreshNonce, keysVersion } = useMarket();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const seen = useRef(`${refreshNonce}:${keysVersion}`);
  useEffect(() => {
    const token = `${refreshNonce}:${keysVersion}`;
    const force = token !== seen.current;
    seen.current = token;
    let alive = true;
    setLoading(true);
    fn(force)
      .then((d) => alive && setData(d))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, refreshNonce, keysVersion]);
  return { data, loading };
}
