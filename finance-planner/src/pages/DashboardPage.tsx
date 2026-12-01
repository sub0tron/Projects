import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Card, Stat } from '../components/ui/primitives';
import { SafeToSpendWidget } from '../components/dashboard/SafeToSpendWidget';
import { BucketsPanel } from '../components/dashboard/BucketsPanel';
import { BillsCard } from '../components/dashboard/BillsCard';
import { TransactionList } from '../components/dashboard/TransactionList';
import { SetBalanceModal } from '../components/dashboard/SetBalanceModal';
import { useFinance } from '../store/FinanceContext';
import { useBalanceSheet, useBucketStats, useSafeToSpend } from '../store/derived';
import { fmtMoney } from '../utils/finance';

export function DashboardPage() {
  const { state } = useFinance();
  const bs = useBalanceSheet();
  const sts = useSafeToSpend();
  const { unallocated } = useBucketStats();
  const [balOpen, setBalOpen] = useState(false);
  const prev = state.netWorthHistory.length > 1 ? state.netWorthHistory[state.netWorthHistory.length - 2] : null;
  const nwDelta = prev ? bs.equity.netWorth - prev.netWorth : null;

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Hero stats — horizontal swipe on mobile, grid on desktop */}
      <div className="no-scrollbar scroll-snap-x -mx-4 flex gap-3 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
        <div className="card min-w-[78%] p-4 sm:min-w-[45%] md:min-w-0">
          <div className="flex items-start justify-between">
            <Stat label="Liquid cash" value={fmtMoney(sts.liquidCash)} sub={`${state.accounts.length} account${state.accounts.length === 1 ? '' : 's'}`} big />
            <button type="button" className="btn btn-ghost !min-h-8 !px-2" onClick={() => setBalOpen(true)} aria-label="Update bank balance">
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="card min-w-[78%] p-4 sm:min-w-[45%] md:min-w-0">
          <Stat label="Net worth" value={fmtMoney(bs.equity.netWorth)} sub={nwDelta !== null ? `${nwDelta >= 0 ? '+' : '−'}${fmtMoney(Math.abs(nwDelta))} vs last snapshot` : 'Owner’s equity'} tone={bs.equity.netWorth >= 0 ? undefined : 'bad'} big />
        </div>
        <div className="card min-w-[78%] p-4 sm:min-w-[45%] md:min-w-0">
          <Stat label="Safe to spend today" value={fmtMoney(sts.scenarios.balanced.daily, { cents: true })} sub="Balanced mode" tone={sts.scenarios.balanced.daily > 0 ? 'good' : 'bad'} big />
        </div>
        <div className="card min-w-[78%] p-4 sm:min-w-[45%] md:min-w-0">
          <Stat label="Unallocated" value={fmtMoney(unallocated)} sub="Cash without a bucket" tone={unallocated < 0 ? 'bad' : undefined} big />
        </div>
      </div>

      <div className="grid gap-4 md:gap-5 xl:grid-cols-5">
        <div className="space-y-4 md:space-y-5 xl:col-span-3">
          <SafeToSpendWidget />
          <BucketsPanel />
        </div>
        <div className="space-y-4 md:space-y-5 xl:col-span-2">
          <BillsCard />
          <Card title="Recent activity" action={<a href="#/transactions" className="text-sm font-semibold text-accent">View all →</a>}>
            <TransactionList items={state.transactions.slice(0, 6)} />
          </Card>
        </div>
      </div>
      <SetBalanceModal open={balOpen} onClose={() => setBalOpen(false)} />
    </div>
  );
}
