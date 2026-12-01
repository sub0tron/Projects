import { describe, expect, it } from 'vitest';
import { buildSavePlan, computeSafeToSpend, fundGoals, simulatePurchase, splitIncome } from '../utils/finance';
import { createSampleState } from '../data/sampleFinance';
import { deleteTransaction, logTransaction } from '../store/actions';
import type { Bucket, SavingsGoal } from '../types';

const bucket = (id: string, percent: number, fixedAmount?: number): Bucket => ({ id, name: id, role: 'custom', colorSlot: 0, percent, fixedAmount, balance: 0, isProtected: false });

describe('splitIncome', () => {
  it('splits by percent and sums exactly to the deposit', () => {
    const s = splitIncome(1000.01, [bucket('a', 50), bucket('b', 30), bucket('c', 20)]);
    expect(s.reduce((t, x) => t + x.amount, 0)).toBeCloseTo(1000.01, 2);
    expect(s.find((x) => x.bucketId === 'a')!.amount).toBeCloseTo(500.01, 2);
  });
  it('takes fixed overrides off the top first', () => {
    const s = splitIncome(1000, [bucket('rent', 0, 600), bucket('a', 50), bucket('b', 50)]);
    expect(s).toEqual([
      { bucketId: 'rent', amount: 600, reason: 'fixed' },
      { bucketId: 'a', amount: 200, reason: 'percent' },
      { bucketId: 'b', amount: 200, reason: 'percent' },
    ]);
  });
  it('normalises percents that do not sum to 100', () => {
    const s = splitIncome(300, [bucket('a', 10), bucket('b', 20)]);
    expect(s.map((x) => x.amount)).toEqual([100, 200]);
  });
});

describe('fundGoals', () => {
  const today = new Date(2026, 0, 1);
  const g = (id: string, priority: SavingsGoal['priority'], target: number, deadline: string): SavingsGoal => ({ id, name: id, targetAmount: target, savedAmount: 0, deadline, priority, linkedToBucket: true, createdAt: '2026-01-01' });
  it('funds high priority first up to its monthly pace, then tops up', () => {
    const r = fundGoals(500, [g('low', 'low', 1200, '2027-01-01'), g('high', 'high', 600, '2026-07-01')], today);
    // high needs ~$100/mo, low ~$100/mo → pass 1 = 200, remaining 300 to high
    expect(r.contributions.high).toBeGreaterThan(r.contributions.low);
    expect(r.contributions.high + r.contributions.low).toBeCloseTo(500, 2);
  });
});

describe('safe-to-spend & purchases', () => {
  const today = new Date(2026, 10, 10); // Nov 10
  const state = createSampleState(today);

  it('orders scenarios conservative ≤ balanced ≤ flexible', () => {
    const s = computeSafeToSpend(state, today);
    expect(s.scenarios.conservative.pool).toBeLessThanOrEqual(s.scenarios.balanced.pool);
    expect(s.scenarios.balanced.pool).toBeLessThanOrEqual(s.scenarios.flexible.pool);
    expect(s.daysLeft).toBe(21);
  });

  it('gives green for a small purchase and red for one that eats reserves', () => {
    expect(simulatePurchase(state, 50, {}, today).buyNow.verdict).toBe('green');
    expect(simulatePurchase(state, 18_000, {}, today).buyNow.verdict).toBe('red');
  });

  it('save plan computes contributions to a target date', () => {
    const p = buildSavePlan(1200, '2027-11-10', 300, today);
    expect(p.monthly).toBeCloseTo(100, 0);
    expect(p.feasibleByTarget).toBe(true);
    expect(p.projectedDateAtSurplus).not.toBeNull();
  });
});

describe('transactions', () => {
  it('income auto-splits into buckets and deleting reverses it exactly', () => {
    const s0 = createSampleState();
    const s1 = logTransaction(s0, { type: 'income', amount: 1000, description: 'Pay', category: 'Paycheck' });
    const total0 = s0.buckets.reduce((a, b) => a + b.balance, 0);
    const total1 = s1.buckets.reduce((a, b) => a + b.balance, 0);
    expect(total1 - total0).toBeCloseTo(1000, 2);
    const s2 = deleteTransaction(s1, s1.transactions[0].id);
    expect(s2.buckets).toEqual(s0.buckets);
    expect(s2.accounts).toEqual(s0.accounts);
    expect(s2.goals.map((g) => g.savedAmount)).toEqual(s0.goals.map((g) => g.savedAmount));
  });
});
