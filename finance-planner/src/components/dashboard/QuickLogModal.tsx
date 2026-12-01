import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Field, Modal, NumberInput, Segmented, cx, seriesColor } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { bucketForCategory, logTransaction } from '../../store/actions';
import { fmtMoney, splitIncome, toISODate } from '../../utils/finance';
import type { TransactionType } from '../../types';
import { currencySymbol } from '../../utils/currency';

const EXPENSE_CATS = ['Groceries', 'Dining', 'Transport', 'Shopping', 'Entertainment', 'Utilities', 'Health', 'Subscriptions', 'Other'];
const INCOME_CATS = ['Paycheck', 'Side income', 'Refund', 'Gift', 'Interest', 'Other income'];

export function QuickLogModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useFinance();
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [category, setCategory] = useState('Groceries');
  const [bucketId, setBucketId] = useState<string>('');
  const [desc, setDesc] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [accountId, setAccountId] = useState('');
  const [autoSplit, setAutoSplit] = useState(true);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setAmount(null);
      setDesc('');
      setDate(toISODate(new Date()));
      setAccountId((state.accounts.find((a) => a.isPrimary) ?? state.accounts[0])?.id ?? '');
      setTimeout(() => wrap.current?.querySelector('input')?.focus(), 60);
    }
  }, [open, state.accounts]);

  useEffect(() => {
    setCategory(type === 'expense' ? 'Groceries' : 'Paycheck');
  }, [type]);

  useEffect(() => {
    if (type === 'expense') setBucketId(bucketForCategory(state, category) ?? '');
  }, [category, type, state]);

  const preview = useMemo(() => (type === 'income' && amount && autoSplit ? splitIncome(amount, state.buckets) : []), [type, amount, autoSplit, state.buckets]);

  const submit = () => {
    if (!amount || amount <= 0) return;
    dispatch((s) => logTransaction(s, { type, amount, category, description: desc || category, date, accountId, bucketId: bucketId || undefined, autoSplit }));
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick Log"
      footer={
        <>
          <button type="button" className="btn btn-ghost flex-1 md:flex-none" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary flex-1" disabled={!amount || amount <= 0} onClick={submit}>
            {type === 'income' ? 'Log income' : 'Log expense'} {amount ? fmtMoney(amount) : ''}
          </button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Segmented
          ariaLabel="Transaction type"
          value={type}
          onChange={setType}
          options={[
            { value: 'expense', label: <span className="inline-flex items-center gap-1"><ArrowUpRight className="h-4 w-4" />Expense</span> },
            { value: 'income', label: <span className="inline-flex items-center gap-1"><ArrowDownLeft className="h-4 w-4" />Income</span> },
          ]}
        />
        <div ref={wrap}>
          <NumberInput value={amount} onChange={setAmount} prefix={currencySymbol()} ariaLabel="Amount" placeholder="0.00" className="[&_input]:!text-2xl [&_input]:!min-h-14 [&_input]:font-semibold" />
        </div>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {(type === 'expense' ? EXPENSE_CATS : INCOME_CATS).map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCategory(c)}
              className={cx('min-h-9 shrink-0 rounded-full border px-3 text-sm font-medium', category === c ? 'border-accent bg-accent text-accent-ink' : 'border-border text-ink-2')}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Note (optional)" className="col-span-2">
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={category} />
          </Field>
          {type === 'expense' ? (
            <Field label="Pay from bucket">
              <select className="input" value={bucketId} onChange={(e) => setBucketId(e.target.value)}>
                {state.buckets.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({fmtMoney(b.balance)})</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Auto-split into buckets">
              <select className="input" value={autoSplit ? 'yes' : 'no'} onChange={(e) => setAutoSplit(e.target.value === 'yes')}>
                <option value="yes">Yes — apply split rules</option>
                <option value="no">No — leave unallocated</option>
              </select>
            </Field>
          )}
          <Field label="Date">
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          {state.accounts.length > 1 && (
            <Field label="Account" className="col-span-2">
              <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {preview.length > 0 && (
          <div className="rounded-xl bg-surface-2 p-3">
            <div className="mb-2 text-xs font-semibold text-ink-2">Split preview</div>
            <ul className="space-y-1.5 text-sm">
              {preview.map((p) => {
                const b = state.buckets.find((x) => x.id === p.bucketId)!;
                return (
                  <li key={p.bucketId + p.reason} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(b.colorSlot) }} />{b.name}<span className="text-xs text-ink-3">{p.reason === 'fixed' ? 'fixed' : `${b.percent}%`}</span></span>
                    <span className="tabular font-medium">{fmtMoney(p.amount)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
