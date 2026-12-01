import { useMemo } from 'react';
import { CalendarClock, ShoppingCart } from 'lucide-react';
import { Card, Field, NumberInput, VerdictBanner, cx } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { fmtDate, fmtMoney, simulatePurchase } from '../../utils/finance';
import { currencySymbol } from '../../utils/currency';

export interface AffordInput {
  amount: number | null;
  targetDate: string;
  alreadySaved: number | null;
  label: string;
}

export function AffordCalculator({ input, onChange }: { input: AffordInput; onChange: (i: AffordInput) => void }) {
  const { state } = useFinance();
  const sim = useMemo(
    () => (input.amount && input.amount > 0 ? simulatePurchase(state, input.amount, { targetDate: input.targetDate || null, alreadySaved: input.alreadySaved ?? 0 }) : null),
    [state, input],
  );
  const set = (p: Partial<AffordInput>) => onChange({ ...input, ...p });

  return (
    <Card title={<span className="inline-flex items-center gap-2"><ShoppingCart className="h-4 w-4 text-accent" />Can I Afford This?</span>} subtitle="Compare saving up vs. buying today">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="What is it?" className="col-span-2 md:col-span-1">
          <input className="input" value={input.label} placeholder="e.g. New laptop" onChange={(e) => set({ label: e.target.value })} />
        </Field>
        <Field label="Purchase price"><NumberInput prefix={currencySymbol()} value={input.amount} onChange={(v) => set({ amount: v })} placeholder="0" /></Field>
        <Field label="Already saved"><NumberInput prefix={currencySymbol()} value={input.alreadySaved} onChange={(v) => set({ alreadySaved: v })} placeholder="0" /></Field>
        <Field label="Target date (optional)" className="col-span-2 md:col-span-1"><input type="date" className="input" value={input.targetDate} onChange={(e) => set({ targetDate: e.target.value })} /></Field>
      </div>

      {!sim ? (
        <p className="mt-4 text-sm text-ink-3">Enter a price to see both paths.</p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {/* Save-up plan */}
          <section className="rounded-xl border border-border p-3.5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><CalendarClock className="h-4 w-4 text-ink-3" />Save-Up Plan</h3>
            {sim.savePlan.needed === 0 ? (
              <p className="text-sm text-good">Already fully saved.</p>
            ) : (
              <>
                {sim.savePlan.targetDate ? (
                  <>
                    <p className="text-xs text-ink-3">To reach {fmtMoney(sim.savePlan.needed)} by {fmtDate(sim.savePlan.targetDate)}:</p>
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                      {([['Weekly', sim.savePlan.weekly], ['Bi-weekly', sim.savePlan.biweekly], ['Monthly', sim.savePlan.monthly]] as const).map(([l, v]) => (
                        <div key={l} className="rounded-lg bg-surface-2 px-1 py-2">
                          <dt className="text-[11px] text-ink-3">{l}</dt>
                          <dd className="tabular text-sm font-semibold">{fmtMoney(v, { cents: true })}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className={cx('mt-2 text-xs font-medium', sim.savePlan.feasibleByTarget ? 'text-good' : 'text-warn')}>
                      {sim.savePlan.feasibleByTarget
                        ? `Fits within your ${fmtMoney(sim.savePlan.monthlySurplus)}/mo planned surplus.`
                        : `Exceeds your ${fmtMoney(sim.savePlan.monthlySurplus)}/mo planned surplus — extend the date or trim spending.`}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-ink-3">No target date — projecting from your monthly surplus.</p>
                )}
                <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-sm">
                  {sim.savePlan.projectedDateAtSurplus ? (
                    <>Saving your full <b className="tabular">{fmtMoney(sim.savePlan.monthlySurplus)}/mo</b> surplus, you can buy it on <b>{fmtDate(sim.savePlan.projectedDateAtSurplus)}</b>.</>
                  ) : (
                    <span className="text-bad">You have no monthly surplus right now — raise income or lower fixed costs to save for this.</span>
                  )}
                </div>
              </>
            )}
          </section>

          {/* Buy-now impact */}
          <section className="rounded-xl border border-border p-3.5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="h-4 w-4 text-ink-3" />Buy-Now Impact Check</h3>
            <VerdictBanner verdict={sim.buyNow.verdict} title={sim.buyNow.headline}>{sim.buyNow.detail}</VerdictBanner>
            <table className="mt-3 w-full text-sm">
              <thead className="text-xs text-ink-3"><tr><th className="text-left font-medium"></th><th className="text-right font-medium">Now</th><th className="text-right font-medium">After</th></tr></thead>
              <tbody className="tabular">
                <tr><td className="py-0.5 text-ink-2">Liquid cash</td><td className="text-right">{fmtMoney(sim.buyNow.liquidBefore)}</td><td className={cx('text-right font-medium', sim.buyNow.liquidAfter < 0 && 'text-bad')}>{fmtMoney(sim.buyNow.liquidAfter)}</td></tr>
                <tr><td className="py-0.5 text-ink-2">Flexible pool</td><td className="text-right">{fmtMoney(sim.buyNow.flexibleBefore)}</td><td className="text-right font-medium">{fmtMoney(sim.buyNow.flexibleAfter)}</td></tr>
                <tr><td className="py-0.5 text-ink-2">Safe / day</td><td className="text-right">{fmtMoney(sim.buyNow.dailySafeBefore, { cents: true })}</td><td className={cx('text-right font-medium', sim.buyNow.dailySafeAfter <= 0 && 'text-bad')}>{fmtMoney(sim.buyNow.dailySafeAfter, { cents: true })}</td></tr>
              </tbody>
            </table>
            {(sim.buyNow.dipIntoGoals > 0 || sim.buyNow.dipIntoReserves > 0) && (
              <ul className="mt-2 space-y-1 text-xs">
                {sim.buyNow.dipIntoGoals > 0 && <li className="text-warn">Pulls {fmtMoney(sim.buyNow.dipIntoGoals)} from goal/investment buckets</li>}
                {sim.buyNow.dipIntoReserves > 0 && <li className="text-bad">Pulls {fmtMoney(sim.buyNow.dipIntoReserves)} from bills/emergency reserves</li>}
                {sim.buyNow.goalDelays.map((d) => <li key={d.goalId} className="text-ink-3">↳ {d.name} delayed ~{d.delayDays} days</li>)}
              </ul>
            )}
          </section>
        </div>
      )}
    </Card>
  );
}
