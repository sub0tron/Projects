import type {
  Bill,
  Bucket,
  CashAccount,
  FinanceState,
  Holding,
  ID,
  ISODate,
  Liability,
  PhysicalAsset,
  SavingsGoal,
  Settings,
  Transaction,
  TransactionType,
} from '../types';
import type { SyncResult } from '../services/bankAdapter';
import { bucketByRole, fundGoals, monthKey, splitIncome, toISODate, uid } from '../utils/finance';

/**
 * Pure state transitions. Each takes the current state and returns a new one —
 * easy to unit-test and to replay against a live bank feed in Phase 2.
 */

const r2 = (n: number) => Math.round(n * 100) / 100;

function primaryAccountId(s: FinanceState): ID {
  return (s.accounts.find((a) => a.isPrimary) ?? s.accounts[0])?.id ?? '';
}

function adjustAccount(accounts: CashAccount[], id: ID, delta: number): CashAccount[] {
  return accounts.map((a) => (a.id === id ? { ...a, balance: r2(a.balance + delta) } : a));
}

function adjustBucket(buckets: Bucket[], id: ID | undefined, delta: number): Bucket[] {
  if (!id) return buckets;
  return buckets.map((b) => (b.id === id ? { ...b, balance: r2(b.balance + delta) } : b));
}

/** Default bucket for an expense category. */
export function bucketForCategory(s: FinanceState, category: string): ID | undefined {
  const c = category.toLowerCase();
  const role: Bucket['role'] = /rent|utilit|subscript|insurance|bill|phone|internet/.test(c)
    ? 'bills'
    : /grocer|transport|gas|health|essential|pharmacy/.test(c)
      ? 'essentials'
      : /invest/.test(c)
        ? 'investments'
        : 'wants';
  return bucketByRole(s.buckets, role)?.id ?? s.buckets[0]?.id;
}

export interface NewTransaction {
  type: TransactionType;
  amount: number;
  description: string;
  category: string;
  date?: ISODate;
  accountId?: ID;
  bucketId?: ID;
  /** Income only: split across buckets (default true). */
  autoSplit?: boolean;
}

export function logTransaction(s: FinanceState, t: NewTransaction, today = new Date()): FinanceState {
  const amount = r2(Math.abs(t.amount));
  if (!(amount > 0)) return s;
  const accountId = t.accountId ?? primaryAccountId(s);
  const tx: Transaction = {
    id: uid('tx'),
    date: t.date ?? toISODate(today),
    description: t.description.trim() || (t.type === 'income' ? 'Income' : 'Expense'),
    amount,
    type: t.type,
    category: t.category || (t.type === 'income' ? 'Paycheck' : 'Other'),
    accountId,
    source: 'manual',
  };
  let next: FinanceState = { ...s, accounts: adjustAccount(s.accounts, accountId, t.type === 'income' ? amount : -amount) };

  if (t.type === 'income') {
    if (t.autoSplit !== false) {
      const splits = splitIncome(amount, next.buckets);
      let buckets = next.buckets;
      for (const sp of splits) buckets = adjustBucket(buckets, sp.bucketId, sp.amount);
      tx.splits = splits;
      const goalsBucket = bucketByRole(buckets, 'savings-goals');
      const toGoals = splits.filter((sp) => sp.bucketId === goalsBucket?.id).reduce((a, sp) => a + sp.amount, 0);
      let goals = next.goals;
      if (toGoals > 0) {
        const funded = fundGoals(toGoals, goals, today);
        goals = funded.goals;
        tx.goalContributions = funded.contributions;
      }
      next = { ...next, buckets, goals };
    }
  } else {
    const bucketId = t.bucketId ?? bucketForCategory(s, tx.category);
    tx.bucketId = bucketId;
    next = { ...next, buckets: adjustBucket(next.buckets, bucketId, -amount) };
  }
  return { ...next, transactions: [tx, ...next.transactions] };
}

/** Delete a transaction and reverse its effect on balances, buckets and goals. */
export function deleteTransaction(s: FinanceState, id: ID): FinanceState {
  const tx = s.transactions.find((t) => t.id === id);
  if (!tx) return s;
  const sign = tx.type === 'income' ? -1 : 1;
  const accounts = adjustAccount(s.accounts, tx.accountId, sign * tx.amount);
  let buckets = s.buckets;
  let goals = s.goals;
  if (tx.type === 'income') {
    for (const sp of tx.splits ?? []) buckets = adjustBucket(buckets, sp.bucketId, -sp.amount);
    if (tx.goalContributions) {
      goals = goals.map((g) => (tx.goalContributions![g.id] ? { ...g, savedAmount: r2(Math.max(0, g.savedAmount - tx.goalContributions![g.id])) } : g));
    }
  } else {
    buckets = adjustBucket(buckets, tx.bucketId, tx.amount);
  }
  return { ...s, accounts, buckets, goals, transactions: s.transactions.filter((t) => t.id !== id) };
}

export interface CsvImportOptions {
  accountId: ID;
  /** Use the CSV's running balance column as the new account balance (if present). */
  useEndingBalance: boolean;
  /** Split imported income across buckets and debit expenses from buckets. */
  applyToBuckets: boolean;
}

export function importCsvTransactions(
  s: FinanceState,
  result: SyncResult,
  opts: CsvImportOptions,
): { state: FinanceState; added: number; duplicates: number } {
  const known = new Set(s.transactions.map((t) => t.externalId).filter(Boolean));
  let next = s;
  let added = 0;
  let duplicates = 0;
  const fresh = result.transactions.filter((t) => {
    if (t.externalId && known.has(t.externalId)) {
      duplicates++;
      return false;
    }
    return true;
  });
  // Oldest first so the newest ends up on top.
  for (const t of [...fresh].sort((a, b) => a.date.localeCompare(b.date))) {
    if (opts.applyToBuckets) {
      next = logTransaction(next, { ...t, accountId: opts.accountId, autoSplit: true }, new Date());
      const [head, ...rest] = next.transactions;
      next = { ...next, transactions: [{ ...head, source: 'csv', externalId: t.externalId, date: t.date }, ...rest] };
    } else {
      const tx: Transaction = { ...t, id: uid('tx'), accountId: opts.accountId };
      next = {
        ...next,
        accounts: adjustAccount(next.accounts, opts.accountId, t.type === 'income' ? t.amount : -t.amount),
        transactions: [tx, ...next.transactions],
      };
    }
    added++;
  }
  if (opts.useEndingBalance && result.endingBalance !== undefined) {
    next = setAccountBalance(next, opts.accountId, result.endingBalance);
  }
  next = {
    ...next,
    accounts: next.accounts.map((a) => (a.id === opts.accountId ? { ...a, lastSyncedAt: new Date().toISOString() } : a)),
    transactions: [...next.transactions].sort((a, b) => b.date.localeCompare(a.date)),
  };
  return { state: next, added, duplicates };
}

export function setAccountBalance(s: FinanceState, id: ID, balance: number): FinanceState {
  return { ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, balance: r2(balance), lastSyncedAt: new Date().toISOString() } : a)) };
}

// ── Generic upsert/delete ───────────────────────────────────────────────────

type Collection = 'accounts' | 'buckets' | 'goals' | 'holdings' | 'physicalAssets' | 'liabilities' | 'bills';
type ItemOf<K extends Collection> = FinanceState[K][number];

export function upsert<K extends Collection>(s: FinanceState, key: K, item: ItemOf<K>): FinanceState {
  const list = s[key] as ItemOf<K>[];
  const exists = list.some((x) => x.id === item.id);
  const nextList = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
  let next = { ...s, [key]: nextList } as FinanceState;
  if (key === 'accounts' && (item as CashAccount).isPrimary) {
    next = { ...next, accounts: next.accounts.map((a) => ({ ...a, isPrimary: a.id === item.id })) };
  }
  return next;
}

export function remove<K extends Collection>(s: FinanceState, key: K, id: ID): FinanceState {
  return { ...s, [key]: (s[key] as ItemOf<K>[]).filter((x) => x.id !== id) } as FinanceState;
}

// ── Buckets ─────────────────────────────────────────────────────────────────

export function moveBetweenBuckets(s: FinanceState, fromId: ID | null, toId: ID | null, amount: number): FinanceState {
  let buckets = s.buckets;
  if (fromId) buckets = adjustBucket(buckets, fromId, -amount);
  if (toId) buckets = adjustBucket(buckets, toId, amount);
  return { ...s, buckets };
}

// ── Goals ───────────────────────────────────────────────────────────────────

/** Move money into a goal. Optionally draws from a bucket (defaults to Savings Goals). */
export function contributeToGoal(s: FinanceState, goalId: ID, amount: number, fromBucketId?: ID | null): FinanceState {
  const goals = s.goals.map((g: SavingsGoal) => (g.id === goalId ? { ...g, savedAmount: r2(g.savedAmount + amount) } : g));
  const src = fromBucketId === undefined ? bucketByRole(s.buckets, 'savings-goals')?.id : fromBucketId ?? undefined;
  return { ...s, goals, buckets: adjustBucket(s.buckets, src, -amount) };
}

/** Auto-fund linked goals (priority order) from the Savings Goals bucket balance not yet earmarked. */
export function sweepGoalsBucket(s: FinanceState, today = new Date()): FinanceState {
  const bucket = bucketByRole(s.buckets, 'savings-goals');
  if (!bucket) return s;
  const earmarked = s.goals.filter((g) => g.linkedToBucket).reduce((a, g) => a + g.savedAmount, 0);
  const free = r2(bucket.balance - earmarked);
  if (free <= 0) return s;
  const { goals } = fundGoals(free, s.goals, today);
  return { ...s, goals };
}

// ── Investments ─────────────────────────────────────────────────────────────

/** Record a buy: merges into an existing holding (weighted avg cost) and optionally funds it from the Investments bucket + primary account. */
export function buyHolding(
  s: FinanceState,
  h: Omit<Holding, 'id'>,
  opts: { fundFromBucket: boolean; /** home currency per 1 USD (prices are USD) */ usdToHome?: number },
): FinanceState {
  const key = (x: Pick<Holding, 'symbol' | 'assetType'>) => `${x.assetType}:${x.symbol.toUpperCase()}`;
  const existing = s.holdings.find((x) => key(x) === key(h));
  let holdings: Holding[];
  if (existing) {
    const qty = existing.quantity + h.quantity;
    const avg = qty > 0 ? (existing.quantity * existing.avgPrice + h.quantity * h.avgPrice) / qty : h.avgPrice;
    holdings = s.holdings.map((x) => (x.id === existing.id ? { ...x, quantity: +qty.toFixed(8), avgPrice: r2(avg) } : x));
  } else {
    holdings = [...s.holdings, { ...h, id: uid('h') }];
  }
  let next: FinanceState = { ...s, holdings };
  if (opts.fundFromBucket) {
    // avgPrice is USD; the bucket and bank account are in the home currency.
    const cost = r2(h.quantity * h.avgPrice * (opts.usdToHome ?? 1));
    const inv = bucketByRole(s.buckets, 'investments');
    const acc = primaryAccountId(s);
    next = {
      ...next,
      buckets: adjustBucket(next.buckets, inv?.id, -cost),
      accounts: adjustAccount(next.accounts, acc, -cost),
      transactions: [
        {
          id: uid('tx'),
          date: toISODate(new Date()),
          description: `Buy ${h.quantity} ${h.symbol.toUpperCase()}`,
          amount: cost,
          type: 'expense',
          category: 'Investment transfer',
          accountId: acc,
          bucketId: inv?.id,
          source: 'manual',
        },
        ...next.transactions,
      ],
    };
  }
  return next;
}

// ── Bills ───────────────────────────────────────────────────────────────────

export function markBillPaid(s: FinanceState, billId: ID, today = new Date()): FinanceState {
  const bill = s.bills.find((b: Bill) => b.id === billId);
  if (!bill) return s;
  const bucketId = bucketByRole(s.buckets, 'bills')?.id;
  const next = logTransaction(s, { type: 'expense', amount: bill.amount, description: bill.name, category: 'Bills', bucketId }, today);
  return { ...next, bills: next.bills.map((b) => (b.id === billId ? { ...b, paidForMonth: monthKey(today) } : b)) };
}

// ── Liabilities ─────────────────────────────────────────────────────────────

export function payLiability(s: FinanceState, id: ID, amount: number): FinanceState {
  const l = s.liabilities.find((x: Liability) => x.id === id);
  if (!l) return s;
  const pay = Math.min(amount, l.balance);
  const next = logTransaction(s, {
    type: 'expense',
    amount: pay,
    description: `Payment — ${l.name}`,
    category: 'Debt payment',
    bucketId: bucketByRole(s.buckets, 'bills')?.id,
  });
  return { ...next, liabilities: next.liabilities.map((x) => (x.id === id ? { ...x, balance: r2(x.balance - pay) } : x)) };
}

// ── Net worth snapshots ─────────────────────────────────────────────────────

export function recordSnapshot(s: FinanceState, assets: number, liabilities: number, today = new Date()): FinanceState {
  const date = toISODate(today);
  const snap = { date, assets: r2(assets), liabilities: r2(liabilities), netWorth: r2(assets - liabilities) };
  const last = s.netWorthHistory[s.netWorthHistory.length - 1];
  if (last && last.date === date) {
    if (last.netWorth === snap.netWorth && last.assets === snap.assets) return s;
    return { ...s, netWorthHistory: [...s.netWorthHistory.slice(0, -1), snap] };
  }
  return { ...s, netWorthHistory: [...s.netWorthHistory, snap].slice(-730) };
}

// ── Currency ────────────────────────────────────────────────────────────────

/**
 * Switch the home currency.
 * - `factor` = new units per old unit (e.g. USD→AWG = 1.79). Pass 1 to only relabel.
 * Converts every personal amount; investment holdings stay in USD (market currency).
 */
export function changeCurrency(s: FinanceState, newCode: string, factor: number): FinanceState {
  const c = (n: number) => r2(n * factor);
  const cOpt = (n: number | undefined) => (n === undefined ? undefined : c(n));
  if (factor === 1) return { ...s, settings: { ...s.settings, currency: newCode, fxRateOverride: null } };
  return {
    ...s,
    accounts: s.accounts.map((a) => ({ ...a, balance: c(a.balance) })),
    transactions: s.transactions.map((t) => ({
      ...t,
      amount: c(t.amount),
      splits: t.splits?.map((sp) => ({ ...sp, amount: c(sp.amount) })),
      goalContributions: t.goalContributions && Object.fromEntries(Object.entries(t.goalContributions).map(([k, v]) => [k, c(v)])),
    })),
    buckets: s.buckets.map((b) => ({ ...b, balance: c(b.balance), fixedAmount: cOpt(b.fixedAmount), monthlyTarget: cOpt(b.monthlyTarget) })),
    goals: s.goals.map((g) => ({ ...g, targetAmount: c(g.targetAmount), savedAmount: c(g.savedAmount) })),
    physicalAssets: s.physicalAssets.map((p) => ({ ...p, value: c(p.value) })),
    liabilities: s.liabilities.map((l) => ({ ...l, balance: c(l.balance), minPayment: cOpt(l.minPayment) })),
    bills: s.bills.map((b) => ({ ...b, amount: c(b.amount) })),
    netWorthHistory: s.netWorthHistory.map((h) => ({ ...h, assets: c(h.assets), liabilities: c(h.liabilities), netWorth: c(h.netWorth) })),
    settings: {
      ...s.settings,
      currency: newCode,
      fxRateOverride: null,
      monthlyIncome: c(s.settings.monthlyIncome),
      monthlyEssentials: c(s.settings.monthlyEssentials),
    },
  };
}

export function updateSettings(s: FinanceState, patch: Partial<Settings>): FinanceState {
  return { ...s, settings: { ...s.settings, ...patch } };
}

export type { PhysicalAsset };
