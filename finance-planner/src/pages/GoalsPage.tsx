import { useMemo, useRef, useState } from 'react';
import { Plus, Target } from 'lucide-react';
import { Card, Empty, Field, Modal, NumberInput, ProgressBar, Stat } from '../components/ui/primitives';
import { GoalCard } from '../components/goals/GoalCard';
import { GoalEditor } from '../components/goals/GoalEditor';
import { AffordCalculator, type AffordInput } from '../components/goals/AffordCalculator';
import { useFinance } from '../store/FinanceContext';
import { contributeToGoal } from '../store/actions';
import { bucketByRole, fmtMoney, goalMonthlyNeeded, goalRemaining, monthlySurplus, sortGoalsByPriority } from '../utils/finance';
import type { SavingsGoal } from '../types';
import { currencySymbol } from '../utils/currency';

export function GoalsPage() {
  const { state, dispatch } = useFinance();
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [contrib, setContrib] = useState<SavingsGoal | null>(null);
  const [contribAmt, setContribAmt] = useState<number | null>(null);
  const [afford, setAfford] = useState<AffordInput>({ amount: 1500, targetDate: '', alreadySaved: 0, label: '' });
  const calcRef = useRef<HTMLDivElement>(null);

  const goals = sortGoalsByPriority(state.goals);
  const bucket = bucketByRole(state.buckets, 'savings-goals');
  const monthlyFunding = bucket ? (state.settings.monthlyIncome * bucket.percent) / 100 : 0;

  // Walk goals in priority order; each takes its monthly pace from the bucket's monthly funding.
  const fundedMap = useMemo(() => {
    let left = monthlyFunding;
    const m: Record<string, boolean | null> = {};
    for (const g of goals) {
      if (!g.linkedToBucket) { m[g.id] = null; continue; }
      const need = goalMonthlyNeeded(g, new Date());
      m[g.id] = need <= left + 0.5;
      left = Math.max(0, left - need);
    }
    return m;
  }, [goals, monthlyFunding]);

  const totalTarget = state.goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalSaved = state.goals.reduce((s, g) => s + Math.min(g.savedAmount, g.targetAmount), 0);
  const totalMonthly = state.goals.filter((g) => goalRemaining(g) > 0).reduce((s, g) => s + goalMonthlyNeeded(g, new Date()), 0);

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card col-span-2 p-4 md:col-span-1">
          <Stat label="Saved toward goals" value={fmtMoney(totalSaved)} sub={`of ${fmtMoney(totalTarget)}`} />
          <ProgressBar className="mt-2" value={totalTarget ? totalSaved / totalTarget : 0} />
        </div>
        <div className="card p-4"><Stat label="Needed / month" value={fmtMoney(totalMonthly)} sub="to hit every deadline" /></div>
        <div className="card p-4"><Stat label="Bucket funding / month" value={fmtMoney(monthlyFunding)} sub={bucket ? `${bucket.percent}% of income` : 'No Savings Goals bucket'} tone={monthlyFunding >= totalMonthly ? 'good' : 'warn'} /></div>
        <div className="card col-span-2 p-4 md:col-span-1"><Stat label="Planned monthly surplus" value={fmtMoney(monthlySurplus(state))} sub="income − bills − essentials − wants" /></div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Your goals</h2>
        <button type="button" className="btn btn-primary" onClick={() => { setEditing(null); setEditorOpen(true); }}><Plus className="h-4 w-4" />New goal</button>
      </div>
      {goals.length === 0 ? (
        <Empty icon={<Target className="h-8 w-8" />} title="No goals yet">Create an Emergency Fund, Vacation or Laptop goal and link it to your Savings Goals bucket.</Empty>
      ) : (
        <div className="no-scrollbar scroll-snap-x -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3">
          {goals.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              funded={fundedMap[g.id] ?? null}
              onEdit={() => { setEditing(g); setEditorOpen(true); }}
              onContribute={() => { setContrib(g); setContribAmt(null); }}
              onTest={() => {
                setAfford({ amount: g.targetAmount, alreadySaved: g.savedAmount, targetDate: g.deadline, label: g.name });
                calcRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          ))}
        </div>
      )}

      <div ref={calcRef} className="scroll-mt-20">
        <AffordCalculator input={afford} onChange={setAfford} />
      </div>

      <Card title="How auto-funding works">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">
          <li>When you log income, the <b>Savings Goals</b> bucket receives its split ({bucket?.percent ?? 0}%).</li>
          <li>That money flows to linked goals in priority order (High → Low, earliest deadline first), each up to its monthly pace.</li>
          <li>Anything left over tops up the highest-priority unfinished goal.</li>
        </ol>
      </Card>

      <GoalEditor goal={editing} open={editorOpen} onClose={() => setEditorOpen(false)} />
      <Modal
        open={!!contrib}
        onClose={() => setContrib(null)}
        title={`Add money · ${contrib?.name ?? ''}`}
        footer={
          <button type="button" className="btn btn-primary w-full" disabled={!contribAmt || contribAmt <= 0} onClick={() => { dispatch((s) => contributeToGoal(s, contrib!.id, contribAmt!, null)); setContrib(null); }}>
            Contribute {contribAmt ? fmtMoney(contribAmt) : ''}
          </button>
        }
      >
        <Field label="Amount" hint={contrib?.linkedToBucket ? 'Earmarks money already in your Savings Goals bucket.' : 'Records a contribution (not linked to a bucket).'}>
          <NumberInput prefix={currencySymbol()} value={contribAmt} onChange={setContribAmt} />
        </Field>
      </Modal>
    </div>
  );
}
