import { ArrowDownLeft, ArrowUpRight, Trash2 } from 'lucide-react';
import type { Transaction } from '../../types';
import { useFinance } from '../../store/FinanceContext';
import { deleteTransaction } from '../../store/actions';
import { fmtDate, fmtMoney } from '../../utils/finance';
import { cx } from '../ui/primitives';

export function TransactionList({ items, showDelete = false }: { items: Transaction[]; showDelete?: boolean }) {
  const { state, dispatch } = useFinance();
  const bucketName = (id?: string) => state.buckets.find((b) => b.id === id)?.name;
  return (
    <ul className="divide-y divide-border">
      {items.map((t) => (
        <li key={t.id} className="flex items-center gap-3 py-2.5">
          <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', t.type === 'income' ? 'bg-good-bg text-good' : 'bg-surface-2 text-ink-2')}>
            {t.type === 'income' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{t.description}</div>
            <div className="truncate text-xs text-ink-3">
              {fmtDate(t.date, { month: 'short', day: 'numeric' })} · {t.category}
              {t.bucketId && bucketName(t.bucketId) ? ` · ${bucketName(t.bucketId)}` : ''}
              {t.splits?.length ? ` · split ${t.splits.length} ways` : ''}
              {t.source === 'csv' ? ' · CSV' : ''}
            </div>
          </div>
          <span className={cx('tabular text-sm font-semibold', t.type === 'income' ? 'text-good' : 'text-ink')}>
            {t.type === 'income' ? '+' : '−'}{fmtMoney(t.amount)}
          </span>
          {showDelete && (
            <button type="button" className="btn btn-ghost !min-h-8 !px-1.5" aria-label={`Delete ${t.description}`} onClick={() => confirm('Delete this transaction and reverse its effects?') && dispatch((s) => deleteTransaction(s, t.id))}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
