import { useState } from 'react';
import { ArrowRightLeft, Lock, Plus, Settings2, Trash2 } from 'lucide-react';
import { Card, Field, Modal, NumberInput, ProgressBar, cx, seriesColor } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { useBucketStats } from '../../store/derived';
import { moveBetweenBuckets, remove, sweepGoalsBucket, upsert } from '../../store/actions';
import { fmtMoney, uid } from '../../utils/finance';
import type { Bucket, BucketRole } from '../../types';
import { currencySymbol } from '../../utils/currency';

export function BucketsPanel() {
  const { state, dispatch } = useFinance();
  const { spent, unallocated } = useBucketStats();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);

  const earmarked = state.goals.filter((g) => g.linkedToBucket).reduce((s, g) => s + g.savedAmount, 0);

  return (
    <Card
      title="Money Buckets"
      subtitle="Every dollar has a job"
      action={
        <div className="flex gap-1.5">
          <button type="button" className="btn btn-ghost !px-2.5" onClick={() => setMoveOpen(true)} aria-label="Move money between buckets">
            <ArrowRightLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Move</span>
          </button>
          <button type="button" className="btn btn-ghost !px-2.5" onClick={() => setRulesOpen(true)} aria-label="Edit split rules">
            <Settings2 className="h-4 w-4" />
            <span className="hidden sm:inline">Split rules</span>
          </button>
        </div>
      }
    >
      {/* Stacked allocation bar */}
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" aria-hidden>
        {state.buckets.filter((b) => b.balance > 0).map((b) => (
          <div key={b.id} style={{ flexGrow: b.balance, background: seriesColor(b.colorSlot) }} />
        ))}
        {unallocated > 0 && <div style={{ flexGrow: unallocated }} className="bg-surface-2" />}
      </div>

      {Math.abs(unallocated) >= 0.01 && (
        <div className={cx('mt-3 flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm', unallocated > 0 ? 'bg-surface-2' : 'bg-bad-bg text-bad')}>
          <span>{unallocated > 0 ? 'Unallocated cash' : 'Buckets exceed cash by'} <b className="tabular">{fmtMoney(Math.abs(unallocated))}</b></span>
          {unallocated > 0 && (
            <button type="button" className="text-sm font-semibold text-accent" onClick={() => setMoveOpen(true)}>Assign →</button>
          )}
        </div>
      )}

      <ul className="mt-3 grid gap-2.5 lg:grid-cols-2">
        {state.buckets.map((b) => {
          const s = spent[b.id] ?? 0;
          const target = b.monthlyTarget ?? 0;
          return (
            <li key={b.id} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: seriesColor(b.colorSlot) }} />
                  <span className="truncate font-medium">{b.name}</span>
                  {b.isProtected && <Lock className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-label="Protected" />}
                </div>
                <span className={cx('tabular font-semibold', b.balance < 0 && 'text-bad')}>{fmtMoney(b.balance)}</span>
              </div>
              <div className="mt-1 flex justify-between text-xs text-ink-3">
                <span>{b.fixedAmount ? `${fmtMoney(b.fixedAmount)} fixed / deposit` : `${b.percent}% of income`}</span>
                {target > 0 ? <span className="tabular">{fmtMoney(s)} of {fmtMoney(target)} spent</span> : s > 0 ? <span className="tabular">{fmtMoney(s)} spent this month</span> : null}
              </div>
              {target > 0 && <ProgressBar className="mt-2" value={s / target} color={s > target ? 'var(--bad)' : seriesColor(b.colorSlot)} label={`${b.name} spent`} />}
              {b.role === 'savings-goals' && (
                <div className="mt-2 flex items-center justify-between text-xs text-ink-3">
                  <span>Earmarked to goals: <span className="tabular">{fmtMoney(earmarked)}</span></span>
                  {b.balance - earmarked > 1 && (
                    <button type="button" className="font-semibold text-accent" onClick={() => dispatch((st) => sweepGoalsBucket(st))}>Fund goals →</button>
                  )}
                </div>
              )}
              {b.role === 'investments' && <div className="mt-2 text-xs text-ink-3">Feeds the futures calculator & research sizing</div>}
            </li>
          );
        })}
      </ul>
      <SplitRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <MoveMoneyModal open={moveOpen} onClose={() => setMoveOpen(false)} unallocated={unallocated} />
    </Card>
  );
}

function SplitRulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useFinance();
  const total = state.buckets.filter((b) => !b.fixedAmount).reduce((s, b) => s + b.percent, 0);
  const set = (b: Bucket, patch: Partial<Bucket>) => dispatch((s) => upsert(s, 'buckets', { ...b, ...patch }));
  const presets: { label: string; map: Partial<Record<BucketRole, number>> }[] = [
    { label: '50 / 30 / 20', map: { bills: 35, essentials: 15, wants: 30, 'savings-goals': 10, investments: 10, emergency: 0 } },
    { label: 'Aggressive saver', map: { bills: 35, essentials: 15, wants: 10, 'savings-goals': 15, investments: 20, emergency: 5 } },
  ];
  return (
    <Modal open={open} onClose={onClose} title="Bucket split rules" wide footer={<button type="button" className="btn btn-primary ml-auto" onClick={onClose}>Done</button>}>
      <p className="mb-3 text-sm text-ink-3">
        Each income deposit first fills <b>fixed amounts</b> (top to bottom), then splits the rest by <b>percent</b>. Protected buckets are excluded from safe-to-spend.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {presets.map((p) => (
          <button key={p.label} type="button" className="btn btn-ghost !min-h-8 text-xs" onClick={() => dispatch((s) => ({ ...s, buckets: s.buckets.map((b) => (p.map[b.role] !== undefined ? { ...b, percent: p.map[b.role]!, fixedAmount: undefined } : b)) }))}>
            Preset: {p.label}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {state.buckets.map((b) => (
          <div key={b.id} className="rounded-xl border border-border p-3">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: seriesColor(b.colorSlot) }} />
              <input className="input !min-h-9 flex-1 font-medium" value={b.name} onChange={(e) => set(b, { name: e.target.value })} aria-label="Bucket name" />
              <button type="button" className="btn btn-ghost !min-h-9 !px-2" aria-label={`Delete ${b.name}`} onClick={() => confirm(`Delete "${b.name}"? Its balance becomes unallocated.`) && dispatch((s) => remove(s, 'buckets', b.id))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              <Field label="Percent">
                <NumberInput value={b.percent} suffix="%" onChange={(v) => set(b, { percent: Math.max(0, v ?? 0) })} />
              </Field>
              <Field label="Fixed override">
                <NumberInput value={b.fixedAmount ?? null} prefix={currencySymbol()} placeholder="—" onChange={(v) => set(b, { fixedAmount: v && v > 0 ? v : undefined })} />
              </Field>
              <Field label="Monthly target">
                <NumberInput value={b.monthlyTarget ?? null} prefix={currencySymbol()} placeholder="—" onChange={(v) => set(b, { monthlyTarget: v && v > 0 ? v : undefined })} />
              </Field>
              <Field label="Protected">
                <select className="input" value={b.isProtected ? 'y' : 'n'} onChange={(e) => set(b, { isProtected: e.target.value === 'y' })}>
                  <option value="y">Yes</option>
                  <option value="n">No</option>
                </select>
              </Field>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() =>
            dispatch((s) => upsert(s, 'buckets', { id: uid('b'), name: 'New bucket', role: 'custom', colorSlot: s.buckets.length % 8, percent: 0, balance: 0, isProtected: false }))
          }
        >
          <Plus className="h-4 w-4" /> Add bucket
        </button>
        <span className={cx('tabular text-sm font-semibold', Math.abs(total - 100) > 0.01 ? 'text-warn' : 'text-good')}>
          Percent total: {total}% {Math.abs(total - 100) > 0.01 && '(normalised on split)'}
        </span>
      </div>
    </Modal>
  );
}

function MoveMoneyModal({ open, onClose, unallocated }: { open: boolean; onClose: () => void; unallocated: number }) {
  const { state, dispatch } = useFinance();
  const [from, setFrom] = useState<string>('__unallocated');
  const [to, setTo] = useState<string>(state.buckets[0]?.id ?? '');
  const [amount, setAmount] = useState<number | null>(null);
  const fromBal = from === '__unallocated' ? unallocated : state.buckets.find((b) => b.id === from)?.balance ?? 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Move money"
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={!amount || amount <= 0 || from === to}
          onClick={() => {
            dispatch((s) => moveBetweenBuckets(s, from === '__unallocated' ? null : from, to === '__unallocated' ? null : to, amount!));
            setAmount(null);
            onClose();
          }}
        >
          Move {amount ? fmtMoney(amount) : ''}
        </button>
      }
    >
      <div className="grid gap-3">
        <Field label="From" hint={`Available: ${fmtMoney(fromBal)}`}>
          <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="__unallocated">Unallocated cash</option>
            {state.buckets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="To">
          <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            {state.buckets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="__unallocated">Unallocated cash</option>
          </select>
        </Field>
        <Field label="Amount">
          <NumberInput prefix={currencySymbol()} value={amount} onChange={setAmount} />
        </Field>
        {fromBal > 0 && (
          <button type="button" className="text-left text-sm font-semibold text-accent" onClick={() => setAmount(Math.round(fromBal * 100) / 100)}>
            Use all {fmtMoney(fromBal)}
          </button>
        )}
      </div>
    </Modal>
  );
}
