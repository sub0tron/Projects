import { afterEach, describe, expect, it } from 'vitest';
import { fmtMoney, fmtUsd, formatCurrency, resolveUsdRate, setHomeCurrency } from '../utils/currency';
import { changeCurrency } from '../store/actions';
import { createSampleState } from '../data/sampleFinance';
import { buildBalanceSheet } from '../utils/finance';

afterEach(() => setHomeCurrency('USD'));

describe('currency formatting', () => {
  it('formats Aruban florins with the Afl. symbol', () => {
    expect(formatCurrency(1234.5, 'AWG')).toBe('Afl. 1,235');
    expect(formatCurrency(1234.5, 'AWG', { cents: true })).toBe('Afl. 1,234.50');
    expect(formatCurrency(99.5, 'AWG')).toBe('Afl. 99.50');
    expect(formatCurrency(-20, 'AWG')).toBe('-Afl. 20.00');
    expect(formatCurrency(12, 'AWG', { sign: true })).toBe('+Afl. 12.00');
  });
  it('fmtMoney follows the home currency, fmtUsd never changes', () => {
    setHomeCurrency('AWG');
    expect(fmtMoney(50)).toBe('Afl. 50.00');
    expect(fmtUsd(50)).toBe('$50.00');
    setHomeCurrency('EUR');
    expect(fmtMoney(50)).toBe('€50.00');
  });
  it('uses zero decimals for yen', () => {
    expect(formatCurrency(500, 'JPY')).toBe('¥500');
  });
});

describe('exchange rates', () => {
  it('prefers manual override, then live, then the official peg', () => {
    expect(resolveUsdRate('AWG', { AWG: 1.8 }, 1.77)).toEqual({ rate: 1.77, source: 'override' });
    expect(resolveUsdRate('AWG', { AWG: 1.8 })).toEqual({ rate: 1.8, source: 'live' });
    expect(resolveUsdRate('AWG', null)).toEqual({ rate: 1.79, source: 'peg' });
    expect(resolveUsdRate('EUR', null).source).toBe('fallback');
    expect(resolveUsdRate('USD', null).rate).toBe(1);
  });
});

describe('switching currency', () => {
  it('converts personal amounts but not USD investment holdings', () => {
    const s0 = createSampleState();
    const s1 = changeCurrency(s0, 'AWG', 1.79);
    expect(s1.settings.currency).toBe('AWG');
    expect(s1.accounts[0].balance).toBeCloseTo(s0.accounts[0].balance * 1.79, 2);
    expect(s1.goals[0].targetAmount).toBeCloseTo(s0.goals[0].targetAmount * 1.79, 2);
    expect(s1.bills[0].amount).toBeCloseTo(s0.bills[0].amount * 1.79, 2);
    expect(s1.settings.monthlyIncome).toBeCloseTo(s0.settings.monthlyIncome * 1.79, 2);
    expect(s1.holdings).toEqual(s0.holdings);
  });
  it('label-only switch keeps the numbers', () => {
    const s0 = createSampleState();
    const s1 = changeCurrency(s0, 'AWG', 1);
    expect(s1.accounts).toEqual(s0.accounts);
    expect(s1.settings.currency).toBe('AWG');
  });
  it('balance sheet converts USD investments into the home currency', () => {
    const s = createSampleState();
    const usd = buildBalanceSheet(s, {}, new Date(), 1);
    const awg = buildBalanceSheet(s, {}, new Date(), 1.79);
    expect(awg.assets.totalInvestments).toBeCloseTo(usd.assets.totalInvestments * 1.79, 0);
    expect(awg.assets.totalCash).toBe(usd.assets.totalCash);
  });
});
