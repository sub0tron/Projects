import { useMemo, useRef, useState } from 'react';
import { FileUp, Landmark, Pencil, Search } from 'lucide-react';
import { Card, Empty, Field, Modal, Segmented, Stat } from '../components/ui/primitives';
import { TransactionList } from '../components/dashboard/TransactionList';
import { SetBalanceModal } from '../components/dashboard/SetBalanceModal';
import { useFinance } from '../store/FinanceContext';
import { importCsvTransactions } from '../store/actions';
import { csvProvider, type SyncResult } from '../services/bankAdapter';
import { fmtDate, fmtMoney, liquidCash, monthKey } from '../utils/finance';

const SAMPLE_CSV = `Date,Description,Amount,Balance
2026-11-28,PAYROLL ACME CORP,2650.00,7420.10
2026-11-27,WHOLE FOODS #123,-72.18,4770.10
2026-11-26,NETFLIX.COM,-15.49,4842.28`;

export function TransactionsPage() {
  const { state, dispatch } = useFinance();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all');
  const [balOpen, setBalOpen] = useState(false);
  const [parsed, setParsed] = useState<SyncResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? '');
  const [useEnding, setUseEnding] = useState(true);
  const [applyBuckets, setApplyBuckets] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const mk = monthKey(new Date());
  const month = state.transactions.filter((t) => t.date.startsWith(mk));
  const income = month.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const spend = month.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  const filtered = useMemo(
    () =>
      state.transactions.filter(
        (t) => (type === 'all' || t.type === type) && (!q || `${t.description} ${t.category}`.toLowerCase().includes(q.toLowerCase())),
      ),
    [state.transactions, q, type],
  );

  const onFile = async (f: File) => {
    setFileName(f.name);
    try {
      setParsed(await csvProvider.sync(f));
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const confirmImport = () => {
    if (!parsed) return;
    let added = 0;
    let dup = 0;
    dispatch((s) => {
      const r = importCsvTransactions(s, parsed, { accountId, useEndingBalance: useEnding, applyToBuckets: applyBuckets });
      added = r.added;
      dup = r.duplicates;
      return r.state;
    });
    setTimeout(() => setMsg(`Imported ${added} transactions${dup ? ` (${dup} duplicates skipped)` : ''}.`), 0);
    setParsed(null);
  };

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-start justify-between">
            <Stat label="Liquid cash" value={fmtMoney(liquidCash(state))} />
            <button type="button" className="btn btn-ghost !min-h-8 !px-2" onClick={() => setBalOpen(true)} aria-label="Edit balances"><Pencil className="h-3.5 w-3.5" /></button>
          </div>
        </div>
        <div className="card p-4"><Stat label="Income this month" value={fmtMoney(income)} tone="good" /></div>
        <div className="card p-4"><Stat label="Spent this month" value={fmtMoney(spend)} /></div>
        <div className="card p-4"><Stat label="Net this month" value={fmtMoney(income - spend, { sign: true })} tone={income - spend >= 0 ? 'good' : 'bad'} /></div>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <Card title="Accounts" action={<button type="button" className="btn btn-ghost !min-h-8 text-xs" onClick={() => setBalOpen(true)}>Update</button>}>
            <ul className="space-y-2">
              {state.accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Landmark className="h-4 w-4 shrink-0 text-ink-3" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{a.name}{a.isPrimary && <span className="ml-1 text-[10px] text-ink-3">PRIMARY</span>}</div>
                      <div className="text-xs text-ink-3">{a.kind} · {a.source}{a.lastSyncedAt ? ` · ${fmtDate(a.lastSyncedAt.slice(0, 10))}` : ''}</div>
                    </div>
                  </div>
                  <span className="tabular text-sm font-semibold">{fmtMoney(a.balance)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Import bank statement (CSV)" subtitle="Date + Description + Amount (or Debit/Credit), optional Balance">
            <button type="button" className="btn btn-primary w-full" onClick={() => fileRef.current?.click()}>
              <FileUp className="h-4 w-4" /> Choose CSV file
            </button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
            <details className="mt-3 text-xs text-ink-3">
              <summary className="cursor-pointer font-medium">Example format</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-2 font-mono text-[11px]">{SAMPLE_CSV}</pre>
            </details>
            <p className="mt-3 text-xs text-ink-3">Duplicates are detected automatically. Live bank sync (Plaid etc.) plugs into the same adapter in Phase 2.</p>
            {msg && <p className="mt-2 rounded-lg bg-surface-2 px-2.5 py-1.5 text-sm" role="status">{msg}</p>}
          </Card>
        </div>

        <Card className="lg:col-span-2" title="Transactions" subtitle={`${filtered.length} shown`}>
          <div className="mb-3 flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <input className="input pl-9" placeholder="Search description or category" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Segmented ariaLabel="Filter by type" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expenses' }]} />
          </div>
          {filtered.length ? <TransactionList items={filtered.slice(0, 200)} showDelete /> : <Empty title="No transactions">Use the + button to log one in seconds, or import a CSV.</Empty>}
        </Card>
      </div>

      <SetBalanceModal open={balOpen} onClose={() => setBalOpen(false)} />
      <Modal
        open={!!parsed}
        onClose={() => setParsed(null)}
        title={`Import ${fileName}`}
        wide
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setParsed(null)}>Cancel</button>
            <button type="button" className="btn btn-primary flex-1" disabled={!parsed?.transactions.length} onClick={confirmImport}>
              Import {parsed?.transactions.length ?? 0} transactions
            </button>
          </>
        }
      >
        {parsed && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Into account">
                <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  {state.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Balance update" hint={parsed.endingBalance !== undefined ? `CSV ending balance: ${fmtMoney(parsed.endingBalance)}` : 'No balance column found'}>
                <select className="input" value={useEnding && parsed.endingBalance !== undefined ? 'ending' : 'delta'} onChange={(e) => setUseEnding(e.target.value === 'ending')} disabled={parsed.endingBalance === undefined}>
                  <option value="ending">Set to CSV ending balance</option>
                  <option value="delta">Apply transactions to balance</option>
                </select>
              </Field>
              <Field label="Buckets">
                <select className="input" value={applyBuckets ? 'y' : 'n'} onChange={(e) => setApplyBuckets(e.target.value === 'y')}>
                  <option value="n">Record only</option>
                  <option value="y">Split income & debit buckets</option>
                </select>
              </Field>
            </div>
            {parsed.warnings.length > 0 && (
              <ul className="rounded-lg bg-warn-bg p-2.5 text-xs text-warn">
                {parsed.warnings.slice(0, 5).map((w) => <li key={w}>{w}</li>)}
                {parsed.warnings.length > 5 && <li>…and {parsed.warnings.length - 5} more</li>}
              </ul>
            )}
            <div className="max-h-72 overflow-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface-2 text-xs text-ink-3">
                  <tr><th className="px-2 py-1.5 text-left">Date</th><th className="px-2 py-1.5 text-left">Description</th><th className="px-2 py-1.5 text-left">Category</th><th className="px-2 py-1.5 text-right">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsed.transactions.slice(0, 100).map((t) => (
                    <tr key={t.externalId}>
                      <td className="px-2 py-1.5 whitespace-nowrap">{t.date}</td>
                      <td className="max-w-[12rem] truncate px-2 py-1.5">{t.description}</td>
                      <td className="px-2 py-1.5 text-ink-3">{t.category}</td>
                      <td className={`tabular px-2 py-1.5 text-right ${t.type === 'income' ? 'text-good' : ''}`}>{t.type === 'income' ? '+' : '−'}{fmtMoney(t.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
