import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Card, Segmented, cx } from '../ui/primitives';
import { useSafeToSpend } from '../../store/derived';
import { fmtMoney } from '../../utils/finance';
import type { SpendingMode } from '../../types';

export function SafeToSpendWidget() {
  const sts = useSafeToSpend();
  const [mode, setMode] = useState<SpendingMode>('balanced');
  const sc = sts.scenarios[mode];

  const steps: { label: string; amount: number; show: boolean }[] = [
    { label: 'Liquid cash', amount: sts.liquidCash, show: true },
    { label: 'Bills still due this month', amount: -sts.upcomingBills, show: true },
    { label: 'Debt minimums due', amount: -sts.upcomingDebtPayments, show: true },
    { label: 'Protected buckets (goals, investments, emergency)', amount: -sts.protectedReserves, show: true },
    { label: `Essentials for ${sts.daysLeft} days left`, amount: -sts.essentialsReserve, show: mode !== 'flexible' },
    { label: 'Conservative buffer + sweep', amount: -(sts.scenarios.balanced.pool - sc.pool), show: mode === 'conservative' },
  ];

  return (
    <Card
      title={<span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-accent" />Realistic Safe-to-Spend</span>}
      subtitle={`${sts.daysLeft} days left this month`}
    >
      <Segmented
        ariaLabel="Spending mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'conservative', label: 'Conservative' },
          { value: 'balanced', label: 'Balanced' },
          { value: 'flexible', label: 'Flexible' },
        ]}
      />
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="col-span-3 md:col-span-1">
          <div className="text-xs text-ink-3">Per day</div>
          <div className={cx('tabular text-4xl font-bold tracking-tight', sc.daily <= 0 ? 'text-bad' : 'text-ink')}>{fmtMoney(sc.daily, { cents: true })}</div>
        </div>
        <div>
          <div className="text-xs text-ink-3">Per week</div>
          <div className="tabular text-xl font-semibold">{fmtMoney(sc.weekly)}</div>
        </div>
        <div>
          <div className="text-xs text-ink-3">Rest of month</div>
          <div className="tabular text-xl font-semibold">{fmtMoney(sc.pool)}</div>
        </div>
        {mode === 'conservative' && (
          <div className="col-span-3 rounded-lg bg-good-bg px-3 py-2 text-sm text-good md:col-span-1 md:col-start-auto">
            Sweep <b className="tabular">{fmtMoney(sc.sweep)}</b> → savings & investments
          </div>
        )}
      </div>
      <p className="mt-3 text-sm text-ink-3">{sc.explanation}</p>
      <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
        {steps
          .filter((s) => s.show)
          .map((s) => (
            <li key={s.label} className="flex justify-between gap-3">
              <span className="text-ink-2">{s.label}</span>
              <span className={cx('tabular', s.amount < 0 ? 'text-ink-3' : 'font-medium')}>{s.amount < 0 ? `− ${fmtMoney(-s.amount)}` : fmtMoney(s.amount)}</span>
            </li>
          ))}
        <li className="flex justify-between gap-3 border-t border-border pt-1.5 font-semibold">
          <span>Safe to spend</span>
          <span className="tabular">{fmtMoney(sc.pool)}</span>
        </li>
      </ul>
    </Card>
  );
}
