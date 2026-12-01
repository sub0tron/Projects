import { useEffect, useState } from 'react';
import { Field, Modal, NumberInput } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { remove, upsert } from '../../store/actions';
import { addDays, toISODate, uid } from '../../utils/finance';
import type { GoalPriority, SavingsGoal } from '../../types';
import { currencySymbol } from '../../utils/currency';

export function GoalEditor({ goal, open, onClose }: { goal: SavingsGoal | null; open: boolean; onClose: () => void }) {
  const { dispatch } = useFinance();
  const blank = (): SavingsGoal => ({
    id: uid('g'),
    name: '',
    targetAmount: 1000,
    savedAmount: 0,
    deadline: toISODate(addDays(new Date(), 180)),
    priority: 'medium',
    linkedToBucket: true,
    createdAt: toISODate(new Date()),
    emoji: '🎯',
  });
  const [g, setG] = useState<SavingsGoal>(goal ?? blank());
  useEffect(() => {
    if (open) setG(goal ?? blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal]);
  const set = (p: Partial<SavingsGoal>) => setG((o) => ({ ...o, ...p }));
  const valid = g.name.trim() && g.targetAmount > 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={goal ? 'Edit goal' : 'New goal'}
      footer={
        <>
          {goal && (
            <button type="button" className="btn btn-danger" onClick={() => { if (confirm(`Delete "${goal.name}"?`)) { dispatch((s) => remove(s, 'goals', goal.id)); onClose(); } }}>
              Delete
            </button>
          )}
          <button type="button" className="btn btn-primary flex-1" disabled={!valid} onClick={() => { dispatch((s) => upsert(s, 'goals', { ...g, name: g.name.trim() })); onClose(); }}>
            Save goal
          </button>
        </>
      }
    >
      <div className="grid grid-cols-[4rem_1fr] gap-3">
        <Field label="Icon"><input className="input text-center text-lg" maxLength={2} value={g.emoji ?? ''} onChange={(e) => set({ emoji: e.target.value })} /></Field>
        <Field label="Goal name"><input className="input" value={g.name} placeholder="e.g. New Laptop" onChange={(e) => set({ name: e.target.value })} /></Field>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field label="Target price"><NumberInput prefix={currencySymbol()} value={g.targetAmount} onChange={(v) => set({ targetAmount: v ?? 0 })} /></Field>
        <Field label="Saved so far"><NumberInput prefix={currencySymbol()} value={g.savedAmount} onChange={(v) => set({ savedAmount: v ?? 0 })} /></Field>
        <Field label="Target date"><input type="date" className="input" value={g.deadline} onChange={(e) => set({ deadline: e.target.value })} /></Field>
        <Field label="Priority">
          <select className="input" value={g.priority} onChange={(e) => set({ priority: e.target.value as GoalPriority })}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </Field>
      </div>
      <label className="mt-4 flex min-h-11 items-center gap-3 rounded-xl border border-border px-3">
        <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={g.linkedToBucket} onChange={(e) => set({ linkedToBucket: e.target.checked })} />
        <span className="text-sm">Auto-fund from the <b>Savings Goals</b> bucket when income is logged (priority order)</span>
      </label>
    </Modal>
  );
}
