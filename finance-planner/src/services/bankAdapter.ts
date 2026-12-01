import type { CashAccount, ISODate, Transaction } from '../types';
import { uid } from '../utils/finance';

/**
 * Bank data adapter layer.
 *
 * Phase 1 ships two providers: manual entry and CSV statement import.
 * Phase 2 can add a live bank provider (Plaid, Teller, GoCardless…) by
 * implementing `BankDataProvider` — the rest of the app only consumes
 * `SyncResult`, so nothing else has to change.
 */

export interface SyncResult {
  accounts?: Partial<CashAccount>[];
  transactions: Omit<Transaction, 'id' | 'accountId' | 'bucketId'>[];
  /** Ending balance reported by the source (CSV running-balance column / API). */
  endingBalance?: number;
  warnings: string[];
}

export interface BankDataProvider {
  id: 'manual' | 'csv' | 'bank-api';
  label: string;
  /** Pull new data. `input` is provider-specific (a File for CSV, a token for APIs). */
  sync(input: unknown): Promise<SyncResult>;
}

/** Phase 2 placeholder — wire a real aggregator here. */
export const bankApiProvider: BankDataProvider = {
  id: 'bank-api',
  label: 'Bank connection (coming soon)',
  async sync() {
    throw new Error('Live bank sync is not configured yet. Implement BankDataProvider in services/bankAdapter.ts.');
  },
};

// ── CSV import ──────────────────────────────────────────────────────────────

/** RFC-4180-ish CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';' || ch === '\t') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

export function parseMoney(raw: string): number | null {
  if (!raw) return null;
  let s = raw.trim();
  const negParen = /^\(.*\)$/.test(s);
  s = s.replace(/AWG|Afl\.?|XCG|USD|EUR|ƒ/gi, '').replace(/[()$€£¥₹\s]/g, '').replace(/,/g, '');
  if (s.endsWith('-')) s = '-' + s.slice(0, -1);
  if (/CR$/i.test(s)) s = s.replace(/CR$/i, '');
  if (/DR$/i.test(s)) s = '-' + s.replace(/DR$/i, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negParen ? -Math.abs(n) : n;
}

export function parseDate(raw: string): ISODate | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    // Assume US M/D/Y unless the first part can't be a month.
    const [mo, d] = Number(m[1]) > 12 ? [m[2], m[1]] : [m[1], m[2]];
    return `${year}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return new Date(t).toISOString().slice(0, 10);
  return null;
}

const CATEGORY_RULES: [RegExp, string][] = [
  [/payroll|salary|direct dep|paycheck|deposit/i, 'Paycheck'],
  [/rent|mortgage|landlord/i, 'Rent'],
  [/grocery|market|whole foods|trader joe|safeway|kroger|aldi|costco/i, 'Groceries'],
  [/uber|lyft|shell|chevron|exxon|gas|fuel|transit/i, 'Transport'],
  [/netflix|spotify|hulu|disney|subscription|apple\.com|youtube/i, 'Subscriptions'],
  [/electric|water|utility|internet|comcast|verizon|at&t|t-mobile/i, 'Utilities'],
  [/restaurant|cafe|coffee|starbucks|doordash|grubhub|pizza|bar /i, 'Dining'],
  [/amazon|target|walmart|best buy/i, 'Shopping'],
  [/transfer|zelle|venmo/i, 'Transfer'],
  [/interest/i, 'Interest'],
];

export function guessCategory(desc: string, isIncome: boolean): string {
  for (const [re, cat] of CATEGORY_RULES) if (re.test(desc)) return cat;
  return isIncome ? 'Other income' : 'Other';
}

function findCol(headers: string[], patterns: RegExp[]): number {
  for (const p of patterns) {
    const i = headers.findIndex((h) => p.test(h));
    if (i >= 0) return i;
  }
  return -1;
}

/**
 * Parse a bank statement CSV. Supports either a single signed "Amount" column
 * or separate "Debit"/"Credit" (Withdrawal/Deposit) columns, plus an optional
 * running "Balance" column used to set the ending balance.
 */
export function parseBankCsv(text: string): SyncResult {
  const warnings: string[] = [];
  const rows = parseCsv(text);
  if (rows.length < 2) return { transactions: [], warnings: ['CSV has no data rows.'] };
  const headers = rows[0].map((h) => h.toLowerCase());

  const dateCol = findCol(headers, [/^date$/, /posted|posting|transaction date|trans\. date/, /date/]);
  const descCol = findCol(headers, [/description|memo|payee|merchant|name|details|narrative/]);
  const amountCol = findCol(headers, [/^amount$/, /amount/]);
  const debitCol = findCol(headers, [/debit|withdrawal|money out|paid out/]);
  const creditCol = findCol(headers, [/credit|deposit|money in|paid in/]);
  const balanceCol = findCol(headers, [/balance/]);

  if (dateCol < 0) return { transactions: [], warnings: ['Could not find a Date column.'] };
  if (amountCol < 0 && debitCol < 0 && creditCol < 0)
    return { transactions: [], warnings: ['Could not find an Amount (or Debit/Credit) column.'] };

  const txs: SyncResult['transactions'] = [];
  let endingBalance: number | undefined;
  let latestDate = '';
  rows.slice(1).forEach((r, i) => {
    const date = parseDate(r[dateCol] ?? '');
    if (!date) {
      warnings.push(`Row ${i + 2}: unreadable date "${r[dateCol] ?? ''}" — skipped.`);
      return;
    }
    let signed: number | null = null;
    if (amountCol >= 0 && debitCol < 0 && creditCol < 0) signed = parseMoney(r[amountCol] ?? '');
    else {
      const debit = debitCol >= 0 ? parseMoney(r[debitCol] ?? '') : null;
      const credit = creditCol >= 0 ? parseMoney(r[creditCol] ?? '') : null;
      if (credit) signed = Math.abs(credit);
      else if (debit) signed = -Math.abs(debit);
      else if (amountCol >= 0) signed = parseMoney(r[amountCol] ?? '');
    }
    if (signed === null || signed === 0) {
      warnings.push(`Row ${i + 2}: no amount — skipped.`);
      return;
    }
    const description = (descCol >= 0 ? r[descCol] : '') || 'Imported transaction';
    const isIncome = signed > 0;
    txs.push({
      date,
      description,
      amount: Math.abs(signed),
      type: isIncome ? 'income' : 'expense',
      category: guessCategory(description, isIncome),
      source: 'csv',
      externalId: `csv:${date}:${signed}:${description}`.slice(0, 120),
    });
    if (balanceCol >= 0 && date >= latestDate) {
      const b = parseMoney(r[balanceCol] ?? '');
      if (b !== null) {
        endingBalance = b;
        latestDate = date;
      }
    }
  });
  return { transactions: txs, endingBalance, warnings };
}

export const csvProvider: BankDataProvider = {
  id: 'csv',
  label: 'CSV statement import',
  async sync(input) {
    if (!(input instanceof Blob)) throw new Error('Expected a CSV file.');
    return parseBankCsv(await input.text());
  },
};

export function newTransactionId(): string {
  return uid('tx');
}
