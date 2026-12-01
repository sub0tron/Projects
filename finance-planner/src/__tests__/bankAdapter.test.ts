import { describe, expect, it } from 'vitest';
import { parseBankCsv, parseCsv, parseMoney } from '../services/bankAdapter';

describe('CSV import', () => {
  it('parses quoted fields', () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
  });
  it('parses money formats', () => {
    expect(parseMoney('$1,234.50')).toBe(1234.5);
    expect(parseMoney('(45.00)')).toBe(-45);
    expect(parseMoney('12.00-')).toBe(-12);
  });
  it('reads signed amount + balance columns', () => {
    const r = parseBankCsv('Date,Description,Amount,Balance\n11/02/2026,PAYROLL ACME,2650.00,5000\n2026-11-03,WHOLE FOODS,-72.18,4927.82');
    expect(r.transactions).toHaveLength(2);
    expect(r.transactions[0]).toMatchObject({ date: '2026-11-02', type: 'income', amount: 2650, category: 'Paycheck' });
    expect(r.transactions[1]).toMatchObject({ type: 'expense', amount: 72.18, category: 'Groceries' });
    expect(r.endingBalance).toBe(4927.82);
  });
  it('reads debit/credit columns', () => {
    const r = parseBankCsv('Posted Date,Payee,Debit,Credit\n2026-11-01,Rent,1450,\n2026-11-02,Refund,,20');
    expect(r.transactions.map((t) => [t.type, t.amount])).toEqual([['expense', 1450], ['income', 20]]);
  });
});
