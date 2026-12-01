import { useEffect, useState } from 'react';
import { Field, Modal, NumberInput } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { setAccountBalance, upsert } from '../../store/actions';
import { fmtMoney, uid } from '../../utils/finance';
import type { CashAccountKind } from '../../types';
import { currencySymbol } from '../../utils/currency';

export function SetBalanceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useFinance();
  const [values, setValues] = useState<Record<string, number | null>>({});
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<CashAccountKind>('savings');
  useEffect(() => {
    if (open) setValues(Object.fromEntries(state.accounts.map((a) => [a.id, a.balance])));
  }, [open, state.accounts]);
  const save = () => {
    dispatch((s) => Object.entries(values).reduce((acc, [id, v]) => (v === null ? acc : setAccountBalance(acc, id, v)), s));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Update bank balances" footer={<button type="button" className="btn btn-primary w-full" onClick={save}>Save balances</button>}>
      <p className="mb-3 text-sm text-ink-3">Enter the current balance shown in your banking app. Bank API sync can plug in here later.</p>
      <div className="space-y-3">
        {state.accounts.map((a) => (
          <Field key={a.id} label={`${a.name} · ${a.kind}`} hint={`Currently ${fmtMoney(a.balance)}${a.lastSyncedAt ? ` · updated ${new Date(a.lastSyncedAt).toLocaleDateString()}` : ''}`}>
            <NumberInput prefix={currencySymbol()} value={values[a.id] ?? null} onChange={(v) => setValues((o) => ({ ...o, [a.id]: v }))} />
          </Field>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-dashed border-border p-3">
        <div className="mb-2 text-xs font-semibold text-ink-2">Add account</div>
        <div className="flex gap-2">
          <input className="input flex-1" placeholder="Account name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <select className="input !w-32" value={newKind} onChange={(e) => setNewKind(e.target.value as CashAccountKind)}>
            <option value="checking">Checking</option>
            <option value="savings">Savings</option>
            <option value="cash">Cash</option>
          </select>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!newName.trim()}
            onClick={() => {
              dispatch((s) => upsert(s, 'accounts', { id: uid('acc'), name: newName.trim(), kind: newKind, balance: 0, source: 'manual' }));
              setNewName('');
            }}
          >
            Add
          </button>
        </div>
      </div>
    </Modal>
  );
}
