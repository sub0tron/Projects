import type {
  AllocationSplit,
  BalanceSheet,
  BalanceSheetLine,
  Bill,
  Bucket,
  FinanceState,
  GoalDelay,
  GoalPriority,
  Holding,
  ISODate,
  PurchaseSimulation,
  SafeToSpend,
  SavePlan,
  SavingsGoal,
  SpendingScenario,
  Verdict,
} from '../types';

// ── Date helpers (local time, ISO dates) ────────────────────────────────────

export const DAY_MS = 86_400_000;
export const AVG_DAYS_PER_MONTH = 30.4375;

export function uid(prefix = 'id'): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rnd}`;
}

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function monthKey(d: Date): string {
  return toISODate(d).slice(0, 7);
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** Days remaining in the month, including today. */
export function daysLeftInMonth(d: Date): number {
  return daysInMonth(d) - d.getDate() + 1;
}

export function daysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / DAY_MS);
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}

const clamp0 = (n: number) => (n > 0 ? n : 0);
const round2 = (n: number) => Math.round(n * 100) / 100;

// ── Cash ────────────────────────────────────────────────────────────────────

export function liquidCash(state: Pick<FinanceState, 'accounts'>): number {
  return state.accounts.reduce((s, a) => s + a.balance, 0);
}

export function totalBucketBalance(buckets: Bucket[]): number {
  return buckets.reduce((s, b) => s + b.balance, 0);
}

export function bucketByRole(buckets: Bucket[], role: Bucket['role']): Bucket | undefined {
  return buckets.find((b) => b.role === role);
}

// ── Income allocation ───────────────────────────────────────────────────────

/**
 * Split an income deposit across buckets:
 *   1. fixed-amount overrides come off the top (in bucket order, capped by what's left)
 *   2. the remainder is split by percent (percents are normalised if they don't sum to 100)
 *   3. rounding pennies go to the largest-percent bucket
 */
export function splitIncome(amount: number, buckets: Bucket[]): AllocationSplit[] {
  if (!(amount > 0) || buckets.length === 0) return [];
  const splits: AllocationSplit[] = [];
  let remaining = amount;

  for (const b of buckets) {
    if (b.fixedAmount && b.fixedAmount > 0 && remaining > 0) {
      const take = Math.min(b.fixedAmount, remaining);
      splits.push({ bucketId: b.id, amount: round2(take), reason: 'fixed' });
      remaining -= take;
    }
  }

  const pctBuckets = buckets.filter((b) => !(b.fixedAmount && b.fixedAmount > 0) && b.percent > 0);
  const pctTotal = pctBuckets.reduce((s, b) => s + b.percent, 0);
  if (remaining > 0 && pctTotal > 0) {
    let allocated = 0;
    for (const b of pctBuckets) {
      const amt = Math.floor(((remaining * b.percent) / pctTotal) * 100) / 100;
      allocated += amt;
      splits.push({ bucketId: b.id, amount: amt, reason: 'percent' });
    }
    const pennies = round2(remaining - allocated);
    if (pennies !== 0) {
      const largest = [...pctBuckets].sort((a, b) => b.percent - a.percent)[0];
      const s = splits.find((x) => x.bucketId === largest.id && x.reason === 'percent')!;
      s.amount = round2(s.amount + pennies);
    }
    remaining = 0;
  }
  if (remaining > 0.004) {
    // Nothing percent-based to absorb it — park in the first bucket.
    splits.push({ bucketId: buckets[0].id, amount: round2(remaining), reason: 'remainder' });
  }
  return splits;
}

// ── Goals ───────────────────────────────────────────────────────────────────

const PRIORITY_RANK: Record<GoalPriority, number> = { high: 0, medium: 1, low: 2 };

export function sortGoalsByPriority(goals: SavingsGoal[]): SavingsGoal[] {
  return [...goals].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.deadline.localeCompare(b.deadline),
  );
}

export function goalRemaining(g: SavingsGoal): number {
  return clamp0(g.targetAmount - g.savedAmount);
}

export function goalProgress(g: SavingsGoal): number {
  return g.targetAmount > 0 ? Math.min(1, g.savedAmount / g.targetAmount) : 0;
}

/** Monthly contribution needed to hit the goal by its deadline. */
export function goalMonthlyNeeded(g: SavingsGoal, today: Date): number {
  const remaining = goalRemaining(g);
  if (remaining <= 0) return 0;
  const days = daysBetween(today, parseISODate(g.deadline));
  const months = Math.max(days / AVG_DAYS_PER_MONTH, 0.5);
  return remaining / months;
}

/**
 * Distribute money from the Savings Goals bucket into linked goals.
 * Pass 1: each goal (highest priority first) gets up to its required monthly pace.
 * Pass 2: anything left tops up goals in priority order until fully funded.
 */
export function fundGoals(
  amount: number,
  goals: SavingsGoal[],
  today: Date,
): { goals: SavingsGoal[]; contributions: Record<string, number>; leftover: number } {
  const next = goals.map((g) => ({ ...g }));
  const contributions: Record<string, number> = {};
  let left = amount;
  const ordered = sortGoalsByPriority(next.filter((g) => g.linkedToBucket && goalRemaining(g) > 0));

  const give = (g: SavingsGoal, amt: number) => {
    const take = round2(Math.min(amt, goalRemaining(g), left));
    if (take <= 0) return;
    g.savedAmount = round2(g.savedAmount + take);
    contributions[g.id] = round2((contributions[g.id] ?? 0) + take);
    left = round2(left - take);
  };

  for (const g of ordered) give(g, goalMonthlyNeeded(g, today));
  for (const g of ordered) give(g, Infinity);
  return { goals: next, contributions, leftover: left };
}

// ── Bills & obligations ─────────────────────────────────────────────────────

export function billIsPaid(b: Bill, today: Date): boolean {
  return b.paidForMonth === monthKey(today);
}

/** Bills still due between today and month end that haven't been marked paid. */
export function upcomingBills(state: Pick<FinanceState, 'bills'>, today: Date): Bill[] {
  return state.bills.filter((b) => !billIsPaid(b, today) && b.dueDay >= today.getDate());
}

export function upcomingDebtPayments(state: Pick<FinanceState, 'liabilities'>, today: Date): number {
  return state.liabilities
    .filter((l) => l.minPayment && l.balance > 0 && (l.dueDay ?? 99) >= today.getDate())
    .reduce((s, l) => s + Math.min(l.minPayment ?? 0, l.balance), 0);
}

export function monthlyFixedOutflow(state: Pick<FinanceState, 'bills' | 'liabilities'>): number {
  return (
    state.bills.reduce((s, b) => s + b.amount, 0) +
    state.liabilities.reduce((s, l) => s + (l.balance > 0 ? l.minPayment ?? 0 : 0), 0)
  );
}

/** Planned monthly surplus available for new savings goals/purchases. */
export function monthlySurplus(state: FinanceState): number {
  const wants = state.buckets.filter((b) => b.role === 'wants').reduce((s, b) => s + (b.monthlyTarget ?? 0), 0);
  return state.settings.monthlyIncome - monthlyFixedOutflow(state) - state.settings.monthlyEssentials - wants;
}

// ── Safe-to-spend engine ────────────────────────────────────────────────────

const PROTECTED_ROLES: Bucket['role'][] = ['savings-goals', 'investments', 'emergency'];

export function computeSafeToSpend(state: FinanceState, today = new Date()): SafeToSpend {
  const liquid = liquidCash(state);
  const bills = upcomingBills(state, today).reduce((s, b) => s + b.amount, 0);
  const debt = upcomingDebtPayments(state, today);
  const protectedReserves = state.buckets
    .filter((b) => b.isProtected && PROTECTED_ROLES.includes(b.role))
    .reduce((s, b) => s + clamp0(b.balance), 0);
  const emergencyReserve = state.buckets.filter((b) => b.role === 'emergency').reduce((s, b) => s + clamp0(b.balance), 0);
  const daysLeft = daysLeftInMonth(today);
  const dim = daysInMonth(today);
  const essentialsReserve = (state.settings.monthlyEssentials * daysLeft) / dim;

  const flexiblePool = clamp0(liquid - bills - debt - protectedReserves);
  const balancedPool = clamp0(flexiblePool - essentialsReserve);
  const buffer = 0.1 * state.settings.monthlyIncome;
  const conservativeBase = clamp0(balancedPool - buffer);
  const conservativePool = conservativeBase * 0.5;
  const sweep = conservativeBase - conservativePool + Math.min(buffer, balancedPool);

  const scen = (mode: SpendingScenario['mode'], pool: number, sweepAmt: number, explanation: string): SpendingScenario => ({
    mode,
    pool: round2(pool),
    daily: round2(pool / daysLeft),
    weekly: round2((pool / daysLeft) * Math.min(7, daysLeft)),
    sweep: round2(sweepAmt),
    explanation,
  });

  return {
    liquidCash: liquid,
    upcomingBills: bills,
    upcomingDebtPayments: debt,
    protectedReserves,
    emergencyReserve,
    essentialsReserve: round2(essentialsReserve),
    daysLeft,
    scenarios: {
      conservative: scen(
        'conservative',
        conservativePool,
        sweep,
        'Keeps a 10% income buffer and sweeps half of what is left into savings & investments. Strict daily cap.',
      ),
      balanced: scen(
        'balanced',
        balancedPool,
        0,
        'Reserves bills, debt minimums, protected buckets and the remaining month of essentials, then paces the rest evenly over the days left.',
      ),
      flexible: scen(
        'flexible',
        flexiblePool,
        0,
        'The maximum you can spend without touching bill money, goal/investment buckets or your emergency fund. Essentials come out of this too.',
      ),
    },
  };
}

// ── "Can I afford this?" ────────────────────────────────────────────────────

export function buildSavePlan(
  needed: number,
  targetDate: ISODate | null,
  surplus: number,
  today: Date,
): SavePlan {
  const n = clamp0(needed);
  let weekly = 0;
  let biweekly = 0;
  let monthly = 0;
  let feasibleByTarget: boolean | null = null;
  if (targetDate) {
    const days = Math.max(1, daysBetween(today, parseISODate(targetDate)));
    weekly = n / Math.max(days / 7, 1);
    biweekly = n / Math.max(days / 14, 1);
    monthly = n / Math.max(days / AVG_DAYS_PER_MONTH, 1);
    feasibleByTarget = monthly <= surplus + 0.005;
  }
  let projectedDateAtSurplus: ISODate | null = null;
  if (n === 0) projectedDateAtSurplus = toISODate(today);
  else if (surplus > 0) projectedDateAtSurplus = toISODate(addDays(today, Math.ceil((n / surplus) * AVG_DAYS_PER_MONTH)));
  return {
    needed: round2(n),
    targetDate,
    weekly: round2(weekly),
    biweekly: round2(biweekly),
    monthly: round2(monthly),
    projectedDateAtSurplus,
    monthlySurplus: round2(surplus),
    feasibleByTarget,
  };
}

export function simulatePurchase(
  state: FinanceState,
  amount: number,
  opts: { targetDate?: ISODate | null; alreadySaved?: number } = {},
  today = new Date(),
): PurchaseSimulation {
  const sts = computeSafeToSpend(state, today);
  const surplus = monthlySurplus(state);
  const savePlan = buildSavePlan(amount - (opts.alreadySaved ?? 0), opts.targetDate ?? null, surplus, today);

  const obligations = sts.upcomingBills + sts.upcomingDebtPayments;
  const flexible = sts.scenarios.flexible.pool;
  const balanced = sts.scenarios.balanced.pool;
  const goalsAndInvest = sts.protectedReserves - sts.emergencyReserve;
  const liquidAfter = sts.liquidCash - amount;

  const dipIntoGoals = round2(Math.min(clamp0(amount - flexible), goalsAndInvest));
  const dipIntoReserves = round2(clamp0(amount - flexible - goalsAndInvest));

  // Delays: dip is absorbed by lowest-priority goals first.
  const goalDelays: GoalDelay[] = [];
  let toAbsorb = dipIntoGoals;
  const lowFirst = sortGoalsByPriority(state.goals.filter((g) => g.linkedToBucket && goalRemaining(g) > 0)).reverse();
  const savingsBucket = bucketByRole(state.buckets, 'savings-goals');
  const monthlyGoalFunding = savingsBucket ? (state.settings.monthlyIncome * savingsBucket.percent) / 100 : 0;
  for (const [i, g] of lowFirst.entries()) {
    if (toAbsorb <= 0) break;
    // Each goal gives up at most what it has saved; the highest-priority goal absorbs any rest.
    const isLast = i === lowFirst.length - 1;
    const take = isLast ? toAbsorb : Math.min(toAbsorb, g.savedAmount);
    if (take <= 0) continue;
    toAbsorb -= take;
    const pace = Math.max(goalMonthlyNeeded(g, today), monthlyGoalFunding / Math.max(lowFirst.length, 1), 1);
    goalDelays.push({ goalId: g.id, name: g.name, delayDays: Math.ceil((take / pace) * AVG_DAYS_PER_MONTH) });
  }

  let verdict: Verdict;
  let headline: string;
  let detail: string;
  if (amount <= balanced) {
    verdict = 'green';
    headline = 'Safe to buy';
    detail = 'Fits inside your balanced spending pool. Bills, essentials and all protected buckets stay fully funded.';
  } else if (amount <= flexible) {
    verdict = 'yellow';
    headline = 'Tight — squeezes essentials';
    detail = 'Affordable without touching protected buckets, but it eats into money paced for groceries & essentials this month.';
  } else if (dipIntoReserves <= 0) {
    verdict = 'yellow';
    headline = 'Tight — delays other goals';
    detail = `You would need to pull ${fmtUsd(dipIntoGoals)} out of goal/investment buckets.`;
  } else {
    verdict = 'red';
    headline = 'Not safe — dips into bills / emergency reserves';
    detail =
      liquidAfter < obligations
        ? `After buying you'd have ${fmtUsd(liquidAfter)} but owe ${fmtUsd(obligations)} in bills & minimums this month.`
        : `This would use ${fmtUsd(dipIntoReserves)} of your emergency fund.`;
  }

  const flexibleAfter = clamp0(flexible - amount);
  return {
    amount,
    savePlan,
    buyNow: {
      liquidBefore: sts.liquidCash,
      liquidAfter: round2(liquidAfter),
      flexibleBefore: flexible,
      flexibleAfter: round2(flexibleAfter),
      dailySafeBefore: sts.scenarios.balanced.daily,
      dailySafeAfter: round2(clamp0(balanced - amount) / sts.daysLeft),
      dipIntoGoals,
      dipIntoReserves,
      goalDelays,
      verdict,
      headline,
      detail,
    },
  };
}

// ── Balance sheet ───────────────────────────────────────────────────────────

export function holdingValue(h: Holding, prices: Record<string, number>): { price: number; value: number; live: boolean } {
  const key = h.assetType === 'crypto' ? h.coinGeckoId ?? h.symbol.toLowerCase() : h.symbol.toUpperCase();
  const p = prices[key];
  const price = p && p > 0 ? p : h.avgPrice;
  return { price, value: price * h.quantity, live: !!(p && p > 0) };
}

export function buildBalanceSheet(state: FinanceState, prices: Record<string, number>, today = new Date()): BalanceSheet {
  const sum = (lines: BalanceSheetLine[]) => round2(lines.reduce((s, l) => s + l.amount, 0));

  const cash: BalanceSheetLine[] = state.accounts.map((a) => ({
    id: a.id,
    label: a.name,
    group: a.kind,
    amount: a.balance,
    note: a.institution,
  }));
  const investments: BalanceSheetLine[] = state.holdings.map((h) => {
    const v = holdingValue(h, prices);
    return {
      id: h.id,
      label: `${h.symbol} · ${h.name}`,
      group: h.assetType,
      amount: round2(v.value),
      note: v.live ? `${h.quantity} @ ${fmtUsd(v.price)}` : `${h.quantity} @ cost (no live price)`,
    };
  });
  const physical: BalanceSheetLine[] = state.physicalAssets.map((p) => ({ id: p.id, label: p.name, group: p.category, amount: p.value }));

  const current: BalanceSheetLine[] = [
    ...state.liabilities
      .filter((l) => l.kind === 'credit-card' || l.kind === 'obligation')
      .map((l) => ({ id: l.id, label: l.name, group: l.kind, amount: l.balance, note: l.apr ? `${l.apr}% APR` : undefined })),
    ...upcomingBills(state, today).map((b) => ({
      id: b.id,
      label: `${b.name} (due ${ordinal(b.dueDay)})`,
      group: 'accrued-bill',
      amount: b.amount,
      note: 'Fixed bill due this month',
    })),
  ];
  const longTerm: BalanceSheetLine[] = state.liabilities
    .filter((l) => l.kind === 'loan' || l.kind === 'mortgage')
    .map((l) => ({ id: l.id, label: l.name, group: l.kind, amount: l.balance, note: l.apr ? `${l.apr}% APR` : undefined }));

  const totalCash = sum(cash);
  const totalInvestments = sum(investments);
  const totalPhysical = sum(physical);
  const totalAssets = round2(totalCash + totalInvestments + totalPhysical);
  const totalCurrent = sum(current);
  const totalLongTerm = sum(longTerm);
  const totalLiab = round2(totalCurrent + totalLongTerm);

  return {
    asOf: new Date().toISOString(),
    assets: { cash, investments, physical, totalCash, totalInvestments, totalPhysical, total: totalAssets },
    liabilities: { current, longTerm, totalCurrent, totalLongTerm, total: totalLiab },
    equity: {
      netWorth: round2(totalAssets - totalLiab),
      workingCapital: round2(totalCash - totalCurrent),
      currentRatio: totalCurrent > 0 ? totalCash / totalCurrent : null,
      debtToAssets: totalAssets > 0 ? totalLiab / totalAssets : null,
    },
  };
}

// ── Formatting ──────────────────────────────────────────────────────────────

export function fmtUsd(n: number, opts: { cents?: boolean; compact?: boolean; sign?: boolean } = {}): string {
  if (!Number.isFinite(n)) return '—';
  const { cents = Math.abs(n) < 1000, compact = false, sign = false } = opts;
  const s = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: compact ? 0 : cents ? 2 : 0,
    maximumFractionDigits: compact ? 1 : cents ? 2 : 0,
  }).format(n);
  return sign && n > 0 ? `+${s}` : s;
}

export function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtPct(n: number | null | undefined, digits = 2, sign = false): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const s = `${n.toFixed(digits)}%`;
  return sign && n > 0 ? `+${s}` : s;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function fmtDate(iso: ISODate | null, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  if (!iso) return '—';
  return parseISODate(iso).toLocaleDateString('en-US', opts);
}

export function timeAgo(ms: number | null, now = Date.now()): string {
  if (!ms) return 'never';
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
