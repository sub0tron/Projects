import type { FinanceState, NetWorthSnapshot, Transaction } from '../types';
import { addDays, toISODate } from '../utils/finance';

export const SCHEMA_VERSION = 1;

/** Rich sample profile, dated relative to "today" so it always looks current. */
export function createSampleState(today = new Date()): FinanceState {
  const d = (offset: number) => toISODate(addDays(today, offset));
  const inMonths = (m: number) => {
    const x = new Date(today);
    x.setMonth(x.getMonth() + m);
    return toISODate(x);
  };

  const thisMonth = toISODate(today).slice(0, 7);
  const transactions: Transaction[] = [
    { id: 'tx_s0', date: d(0), description: 'Rent', amount: 1450, type: 'expense', category: 'Rent', accountId: 'acc_chk', bucketId: 'b_bills', source: 'sample' },
    { id: 'tx_s1', date: d(-1), description: 'Trader Joe’s', amount: 86.42, type: 'expense', category: 'Groceries', accountId: 'acc_chk', bucketId: 'b_ess', source: 'sample' },
    { id: 'tx_s2', date: d(-2), description: 'Shell gas station', amount: 48.1, type: 'expense', category: 'Transport', accountId: 'acc_chk', bucketId: 'b_ess', source: 'sample' },
    { id: 'tx_s3', date: d(-3), description: 'Dinner with friends', amount: 64.0, type: 'expense', category: 'Dining', accountId: 'acc_chk', bucketId: 'b_wants', source: 'sample' },
    { id: 'tx_s4', date: d(-5), description: 'Payroll — ACME Corp', amount: 2650, type: 'income', category: 'Paycheck', accountId: 'acc_chk', source: 'sample' },
    { id: 'tx_s5', date: d(-6), description: 'Spotify', amount: 11.99, type: 'expense', category: 'Subscriptions', accountId: 'acc_chk', bucketId: 'b_bills', source: 'sample' },
    { id: 'tx_s6', date: d(-8), description: 'Costco', amount: 142.77, type: 'expense', category: 'Groceries', accountId: 'acc_chk', bucketId: 'b_ess', source: 'sample' },
    { id: 'tx_s7', date: d(-11), description: 'Concert tickets', amount: 120, type: 'expense', category: 'Entertainment', accountId: 'acc_chk', bucketId: 'b_wants', source: 'sample' },
    { id: 'tx_s8', date: d(-14), description: 'Electric bill', amount: 94.3, type: 'expense', category: 'Utilities', accountId: 'acc_chk', bucketId: 'b_bills', source: 'sample' },
    { id: 'tx_s9', date: d(-19), description: 'Payroll — ACME Corp', amount: 2650, type: 'income', category: 'Paycheck', accountId: 'acc_chk', source: 'sample' },
    { id: 'tx_s10', date: d(-20), description: 'Rent', amount: 1450, type: 'expense', category: 'Rent', accountId: 'acc_chk', bucketId: 'b_bills', source: 'sample' },
  ];

  // 12 months of net worth history trending upward with a little noise.
  const history: NetWorthSnapshot[] = [];
  for (let i = 12; i >= 1; i--) {
    const x = new Date(today);
    x.setMonth(x.getMonth() - i);
    const t = 12 - i;
    const assets = Math.round(52_500 + t * 1_350 + Math.sin(t * 1.3) * 900);
    const liabilities = Math.round(21_800 - t * 420 + Math.cos(t) * 150);
    history.push({ date: toISODate(x), assets, liabilities, netWorth: assets - liabilities });
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    accounts: [
      { id: 'acc_chk', name: 'Everyday Checking', kind: 'checking', balance: 8840.25, institution: 'Sample Bank', isPrimary: true, source: 'sample' },
      { id: 'acc_sav', name: 'High-Yield Savings', kind: 'savings', balance: 12500, institution: 'Sample Bank', source: 'sample' },
    ],
    transactions,
    buckets: [
      { id: 'b_bills', name: 'Fixed Bills', role: 'bills', colorSlot: 0, percent: 35, balance: 3820, isProtected: true },
      { id: 'b_ess', name: 'Groceries & Essentials', role: 'essentials', colorSlot: 2, percent: 15, balance: 520, monthlyTarget: 700, isProtected: false },
      { id: 'b_emer', name: 'Emergency Fund', role: 'emergency', colorSlot: 6, percent: 5, balance: 9000, isProtected: true },
      { id: 'b_goals', name: 'Savings Goals', role: 'savings-goals', colorSlot: 3, percent: 15, balance: 4480, isProtected: true },
      { id: 'b_inv', name: 'Investments', role: 'investments', colorSlot: 1, percent: 15, balance: 2750, isProtected: true },
      { id: 'b_wants', name: 'Guilt-Free Spending', role: 'wants', colorSlot: 4, percent: 15, balance: 410, monthlyTarget: 450, isProtected: false },
    ],
    goals: [
      { id: 'g_emer', name: 'Emergency Fund (6 mo)', targetAmount: 18000, savedAmount: 9000, deadline: inMonths(14), priority: 'high', linkedToBucket: false, createdAt: d(-200), emoji: '🛟' },
      { id: 'g_laptop', name: 'New Laptop', targetAmount: 2200, savedAmount: 1380, deadline: inMonths(3), priority: 'high', linkedToBucket: true, createdAt: d(-90), emoji: '💻' },
      { id: 'g_trip', name: 'Japan Vacation', targetAmount: 4800, savedAmount: 1700, deadline: inMonths(9), priority: 'medium', linkedToBucket: true, createdAt: d(-120), emoji: '✈️' },
      { id: 'g_car', name: 'Car Down Payment', targetAmount: 8000, savedAmount: 1400, deadline: inMonths(18), priority: 'low', linkedToBucket: true, createdAt: d(-60), emoji: '🚗' },
    ],
    holdings: [
      { id: 'h_vti', symbol: 'VTI', name: 'Vanguard Total Stock Market ETF', assetType: 'etf', quantity: 28, avgPrice: 268.4 },
      { id: 'h_qqq', symbol: 'QQQ', name: 'Invesco QQQ Trust', assetType: 'etf', quantity: 6, avgPrice: 455.1 },
      { id: 'h_msft', symbol: 'MSFT', name: 'Microsoft', assetType: 'stock', quantity: 8, avgPrice: 402.5 },
      { id: 'h_aapl', symbol: 'AAPL', name: 'Apple', assetType: 'stock', quantity: 12, avgPrice: 198.3 },
      { id: 'h_btc', symbol: 'BTC', coinGeckoId: 'bitcoin', name: 'Bitcoin', assetType: 'crypto', quantity: 0.085, avgPrice: 61200 },
      { id: 'h_eth', symbol: 'ETH', coinGeckoId: 'ethereum', name: 'Ethereum', assetType: 'crypto', quantity: 1.6, avgPrice: 2450 },
    ],
    physicalAssets: [
      { id: 'pa_car', name: '2019 Honda Civic', category: 'vehicle', value: 14200 },
      { id: 'pa_tech', name: 'Electronics & equipment', category: 'electronics', value: 2400 },
    ],
    liabilities: [
      { id: 'l_cc', name: 'Visa Signature', kind: 'credit-card', balance: 1284.5, apr: 24.99, minPayment: 45, dueDay: 22 },
      { id: 'l_auto', name: 'Auto Loan', kind: 'loan', balance: 7650, apr: 5.9, minPayment: 310, dueDay: 15 },
      { id: 'l_student', name: 'Student Loan', kind: 'loan', balance: 9420, apr: 4.5, minPayment: 145, dueDay: 28 },
    ],
    bills: [
      { id: 'bill_rent', name: 'Rent', amount: 1450, dueDay: 1, autopay: true, paidForMonth: thisMonth },
      { id: 'bill_elec', name: 'Electric', amount: 95, dueDay: 12, autopay: true },
      { id: 'bill_net', name: 'Internet', amount: 65, dueDay: 18, autopay: true },
      { id: 'bill_phone', name: 'Phone', amount: 55, dueDay: 20, autopay: false },
      { id: 'bill_ins', name: 'Car Insurance', amount: 132, dueDay: 25, autopay: true },
      { id: 'bill_subs', name: 'Streaming & Subscriptions', amount: 38, dueDay: 27, autopay: true },
    ],
    netWorthHistory: history,
    settings: {
      theme: 'dark',
      riskTolerance: 'moderate',
      currency: 'USD',
      monthlyIncome: 5300,
      monthlyEssentials: 700,
      emergencyMonths: 6,
    },
  };
}

export function createEmptyState(): FinanceState {
  const s = createSampleState();
  return {
    ...s,
    accounts: [{ id: 'acc_chk', name: 'Checking', kind: 'checking', balance: 0, isPrimary: true, source: 'manual' }],
    transactions: [],
    buckets: s.buckets.map((b) => ({ ...b, balance: 0 })),
    goals: [],
    holdings: [],
    physicalAssets: [],
    liabilities: [],
    bills: [],
    netWorthHistory: [],
  };
}
