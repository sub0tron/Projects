import type { FinanceState } from '../types';
import { SCHEMA_VERSION, createSampleState } from '../data/sampleFinance';

/**
 * Local-first persistence. The app talks to a `StorageAdapter`, so swapping
 * LocalStorage for IndexedDB or a sync backend later is a one-file change.
 */
export interface StorageAdapter {
  load(): FinanceState | null;
  save(state: FinanceState): void;
  clear(): void;
}

const KEY = 'ledger:state';

export const localStorageAdapter: StorageAdapter = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? migrate(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },
  save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* quota / private mode — state stays in memory */
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};

/** Fill missing collections from defaults so older backups still load. */
export function migrate(raw: unknown): FinanceState {
  if (!raw || typeof raw !== 'object') throw new Error('Backup is not a JSON object.');
  const r = raw as Partial<FinanceState>;
  const base = createSampleState();
  const arr = <K extends keyof FinanceState>(k: K) => (Array.isArray(r[k]) ? r[k] : []) as FinanceState[K];
  if (!Array.isArray(r.accounts) || !Array.isArray(r.buckets)) throw new Error('Backup is missing accounts or buckets.');
  return {
    schemaVersion: SCHEMA_VERSION,
    accounts: arr('accounts'),
    transactions: arr('transactions'),
    buckets: arr('buckets'),
    goals: arr('goals'),
    holdings: arr('holdings'),
    physicalAssets: arr('physicalAssets'),
    liabilities: arr('liabilities'),
    bills: arr('bills'),
    netWorthHistory: arr('netWorthHistory'),
    settings: { ...base.settings, ...(r.settings ?? {}) },
  };
}

export function exportBackup(state: FinanceState): Blob {
  const payload = { app: 'ledger-finance', exportedAt: new Date().toISOString(), state };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export async function importBackup(file: Blob): Promise<FinanceState> {
  const json = JSON.parse(await file.text()) as { state?: unknown } | FinanceState;
  return migrate('state' in json && json.state ? json.state : json);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
