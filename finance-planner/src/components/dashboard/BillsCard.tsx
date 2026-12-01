import { Check, Clock } from 'lucide-react';
import { Card, cx } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { markBillPaid } from '../../store/actions';
import { billIsPaid, fmtMoney, ordinal } from '../../utils/finance';

export function BillsCard() {
  const { state, dispatch } = useFinance();
  const today = new Date();
  const bills = [...state.bills].sort((a, b) => a.dueDay - b.dueDay);
  const debts = state.liabilities.filter((l) => l.minPayment && l.balance > 0);
  const unpaid = bills.filter((b) => !billIsPaid(b, today) && b.dueDay >= today.getDate());
  return (
    <Card title="Upcoming obligations" subtitle={`${fmtMoney(unpaid.reduce((s, b) => s + b.amount, 0))} in bills still due this month`}>
      <ul className="divide-y divide-border">
        {bills.map((b) => {
          const paid = billIsPaid(b, today);
          const past = !paid && b.dueDay < today.getDate();
          return (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className={cx('truncate text-sm font-medium', paid && 'text-ink-3 line-through')}>{b.name}</div>
                <div className="text-xs text-ink-3">Due {ordinal(b.dueDay)}{b.autopay ? ' · autopay' : ''}{past ? ' · already passed this month' : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="tabular text-sm">{fmtMoney(b.amount)}</span>
                {paid ? (
                  <Check className="h-4 w-4 text-good" aria-label="Paid" />
                ) : (
                  <button type="button" className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={() => dispatch((s) => markBillPaid(s, b.id))}>
                    Mark paid
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {debts.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{l.name} minimum</div>
              <div className="flex items-center gap-1 text-xs text-ink-3"><Clock className="h-3 w-3" />Due {l.dueDay ? ordinal(l.dueDay) : '—'}</div>
            </div>
            <span className="tabular text-sm">{fmtMoney(l.minPayment ?? 0)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
