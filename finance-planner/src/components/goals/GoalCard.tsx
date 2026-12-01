import { Link2, Pencil, PiggyBank } from 'lucide-react';
import { ProgressBar, cx } from '../ui/primitives';
import { fmtDate, fmtMoney, goalMonthlyNeeded, goalProgress, goalRemaining } from '../../utils/finance';
import type { SavingsGoal } from '../../types';

const PRIORITY_CLS = { high: 'bg-bad-bg text-bad', medium: 'bg-warn-bg text-warn', low: 'bg-surface-2 text-ink-3' };

export function GoalCard({ goal, onEdit, onContribute, onTest, funded }: { goal: SavingsGoal; onEdit: () => void; onContribute: () => void; onTest: () => void; funded: boolean | null }) {
  const p = goalProgress(goal);
  const monthly = goalMonthlyNeeded(goal, new Date());
  const done = goalRemaining(goal) <= 0;
  return (
    <article className="card flex min-w-[85%] flex-col p-4 sm:min-w-[60%] md:min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl" aria-hidden>{goal.emoji || '🎯'}</span>
          <div className="min-w-0">
            <h3 className="truncate font-semibold">{goal.name}</h3>
            <div className="flex items-center gap-1.5 text-xs text-ink-3">
              <span className={cx('rounded px-1.5 py-px font-semibold capitalize', PRIORITY_CLS[goal.priority])}>{goal.priority}</span>
              by {fmtDate(goal.deadline, { month: 'short', year: 'numeric' })}
              {goal.linkedToBucket && <Link2 className="h-3 w-3" aria-label="Linked to Savings Goals bucket" />}
            </div>
          </div>
        </div>
        <button type="button" className="btn btn-ghost !min-h-8 !px-2" onClick={onEdit} aria-label={`Edit ${goal.name}`}><Pencil className="h-3.5 w-3.5" /></button>
      </div>
      <div className="mt-4 flex items-baseline justify-between">
        <span className="tabular text-2xl font-bold">{fmtMoney(goal.savedAmount)}</span>
        <span className="tabular text-sm text-ink-3">of {fmtMoney(goal.targetAmount)}</span>
      </div>
      <ProgressBar className="mt-2" value={p} color={done ? 'var(--good)' : 'var(--accent)'} label={`${goal.name} progress`} />
      <div className="mt-2 flex justify-between text-xs text-ink-3">
        <span>{Math.round(p * 100)}%</span>
        <span>{done ? 'Funded 🎉' : `${fmtMoney(monthly)}/mo needed`}</span>
      </div>
      {!done && funded !== null && (
        <div className={cx('mt-2 rounded-lg px-2 py-1 text-xs font-medium', funded ? 'bg-good-bg text-good' : 'bg-warn-bg text-warn')}>
          {funded ? 'On track — covered by your bucket split' : 'Behind — bucket split doesn’t cover this pace'}
        </div>
      )}
      <div className="mt-auto flex gap-2 pt-3">
        <button type="button" className="btn btn-ghost flex-1 !min-h-9 text-xs" onClick={onContribute}><PiggyBank className="h-3.5 w-3.5" />Add money</button>
        <button type="button" className="btn btn-ghost flex-1 !min-h-9 text-xs" onClick={onTest}>Can I buy it now?</button>
      </div>
    </article>
  );
}
