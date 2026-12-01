import { useEffect, useMemo } from 'react';
import { useFinance } from './FinanceContext';
import { useMarket } from './MarketContext';
import { recordSnapshot } from './actions';
import { buildBalanceSheet, computeSafeToSpend, monthKey, totalBucketBalance, liquidCash } from '../utils/finance';

export function useSafeToSpend() {
  const { state } = useFinance();
  return useMemo(() => computeSafeToSpend(state), [state]);
}

export function useBalanceSheet() {
  const { state } = useFinance();
  const { lookup, usdToHome } = useMarket();
  return useMemo(() => buildBalanceSheet(state, lookup?.prices ?? {}, new Date(), usdToHome), [state, lookup, usdToHome]);
}

/** Record today's net-worth snapshot once live prices have loaded. */
export function useAutoSnapshot() {
  const { dispatch } = useFinance();
  const { lookup } = useMarket();
  const bs = useBalanceSheet();
  useEffect(() => {
    if (!lookup) return;
    const t = setTimeout(() => dispatch((s) => recordSnapshot(s, bs.assets.total, bs.liabilities.total)), 1500);
    return () => clearTimeout(t);
  }, [lookup, bs.assets.total, bs.liabilities.total, dispatch]);
}

export function useBucketStats() {
  const { state } = useFinance();
  return useMemo(() => {
    const mk = monthKey(new Date());
    const spent: Record<string, number> = {};
    for (const t of state.transactions) {
      if (t.type === 'expense' && t.bucketId && t.date.startsWith(mk)) spent[t.bucketId] = (spent[t.bucketId] ?? 0) + t.amount;
    }
    const allocated = totalBucketBalance(state.buckets);
    const liquid = liquidCash(state);
    return { spent, allocated, liquid, unallocated: Math.round((liquid - allocated) * 100) / 100 };
  }, [state]);
}
