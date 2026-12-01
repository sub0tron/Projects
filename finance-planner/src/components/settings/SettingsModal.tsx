import { useEffect, useRef, useState } from 'react';
import { Download, ExternalLink, RotateCcw, Trash2, Upload } from 'lucide-react';
import { Field, Modal, NumberInput, Segmented } from '../ui/primitives';
import { CurrencySettings } from './CurrencySettings';
import { useFinance } from '../../store/FinanceContext';
import { updateSettings } from '../../store/actions';
import { DEFAULT_CORS_PROXY, getApiKeys, keySource, overrideKeys, saveOverrideKeys } from '../../services/apiKeys';
import { cacheStats, clearApiCache } from '../../services/apiCache';
import { downloadBlob, exportBackup, importBackup } from '../../services/storage';
import { createEmptyState, createSampleState } from '../../data/sampleFinance';
import type { ApiKeys, RiskTolerance } from '../../types';
import { toISODate } from '../../utils/finance';
import { currencySymbol } from '../../utils/currency';

type Tab = 'keys' | 'currency' | 'prefs' | 'data';

const KEY_INFO: { k: keyof ApiKeys; label: string; help: string; link: string }[] = [
  { k: 'finnhub', label: 'Finnhub API key', help: 'Free tier, 60 calls/min — stock & ETF quotes, metrics, news.', link: 'https://finnhub.io/register' },
  { k: 'coingecko', label: 'CoinGecko Demo key (optional)', help: 'Works keyless; a free Demo key raises limits to 10,000 calls/mo.', link: 'https://www.coingecko.com/en/api/pricing' },
  { k: 'fred', label: 'FRED API key', help: 'Free forever — Fed funds, CPI, 10Y yield, unemployment.', link: 'https://fred.stlouisfed.org/docs/api/api_key.html' },
  { k: 'corsProxy', label: 'CORS proxy (FRED only)', help: `FRED blocks browser requests, so calls are relayed. Default: ${DEFAULT_CORS_PROXY}`, link: 'https://corsproxy.io/' },
];

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch, replace } = useFinance();
  const [tab, setTab] = useState<Tab>('keys');
  const [keys, setKeys] = useState<Partial<ApiKeys>>({});
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setKeys(overrideKeys());
      setMsg('');
    }
  }, [open]);

  const saveKeys = () => {
    saveOverrideKeys(keys);
    setMsg('API keys saved on this device. Prices will refresh.');
  };

  const s = state.settings;
  const stats = cacheStats();

  return (
    <Modal open={open} onClose={onClose} title="Settings" wide>
      <div className="mb-4">
        <Segmented ariaLabel="Settings section" value={tab} onChange={setTab} options={[{ value: 'keys', label: 'API Keys' }, { value: 'currency', label: 'Currency' }, { value: 'prefs', label: 'Budget' }, { value: 'data', label: 'Data' }]} />
      </div>

      {tab === 'keys' && (
        <div className="space-y-4">
          <p className="text-sm text-ink-3">
            Keys are stored only in this browser's LocalStorage and override any <code className="font-mono">VITE_*</code> values baked in at build time. Without keys, the app runs on labelled sample data.
          </p>
          {KEY_INFO.map(({ k, label, help, link }) => {
            const src = keySource(k);
            return (
              <Field
                key={k}
                label={
                  <span className="flex items-center justify-between gap-2">
                    <span>{label}</span>
                    <span className="text-[11px] font-normal text-ink-3">{src === 'override' ? 'Using device override' : src === 'env' ? 'Using .env value' : k === 'corsProxy' ? 'Using default' : 'Not set'}</span>
                  </span>
                }
                hint={
                  <span>
                    {help}{' '}
                    <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-accent hover:underline">
                      Get one <ExternalLink className="h-3 w-3" />
                    </a>
                  </span>
                }
              >
                <input
                  className="input font-mono"
                  type={k === 'corsProxy' ? 'url' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={k === 'corsProxy' ? DEFAULT_CORS_PROXY : src === 'env' ? '•••• (from .env) — paste to override' : 'Paste key'}
                  value={keys[k] ?? ''}
                  onChange={(e) => setKeys((o) => ({ ...o, [k]: e.target.value }))}
                />
              </Field>
            );
          })}
          <p className="text-xs text-ink-3">Note: requests relayed through a public CORS proxy include your FRED key in the URL. Use your own proxy for stricter privacy.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={saveKeys}>Save keys</button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setKeys({});
                saveOverrideKeys({});
                setMsg('Device overrides cleared.');
              }}
            >
              Clear overrides
            </button>
          </div>
          <p className="text-xs text-ink-3">
            Active: Finnhub {getApiKeys().finnhub ? '✓' : '✗'} · CoinGecko {getApiKeys().coingecko ? 'Demo key ✓' : 'keyless'} · FRED {getApiKeys().fred ? '✓' : '✗'}
          </p>
        </div>
      )}

      {tab === 'currency' && <CurrencySettings onMessage={setMsg} />}

      {tab === 'prefs' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Monthly take-home income" hint="Used for surplus projections & goal timelines.">
            <NumberInput prefix={currencySymbol()} value={s.monthlyIncome} onChange={(v) => dispatch((st) => updateSettings(st, { monthlyIncome: v ?? 0 }))} />
          </Field>
          <Field label="Monthly essentials (beyond fixed bills)" hint="Groceries, gas, household — reserved by the safe-to-spend engine.">
            <NumberInput prefix={currencySymbol()} value={s.monthlyEssentials} onChange={(v) => dispatch((st) => updateSettings(st, { monthlyEssentials: v ?? 0 }))} />
          </Field>
          <Field label="Emergency fund target (months)">
            <NumberInput value={s.emergencyMonths} onChange={(v) => dispatch((st) => updateSettings(st, { emergencyMonths: v ?? 0 }))} />
          </Field>
          <Field label="Investment risk tolerance">
            <select className="input" value={s.riskTolerance} onChange={(e) => dispatch((st) => updateSettings(st, { riskTolerance: e.target.value as RiskTolerance }))}>
              <option value="conservative">Conservative</option>
              <option value="moderate">Moderate</option>
              <option value="aggressive">Aggressive</option>
            </select>
          </Field>
        </div>
      )}

      {tab === 'data' && (
        <div className="space-y-4">
          <p className="text-sm text-ink-3">Everything is stored locally on this device. Export a JSON backup to move your data between phone and desktop.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => downloadBlob(exportBackup(state), `ledger-backup-${toISODate(new Date())}.json`)}>
              <Download className="h-4 w-4" /> Export JSON backup
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" /> Import backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const next = await importBackup(f);
                  if (confirm('Replace all current data with this backup?')) {
                    replace(next);
                    setMsg(`Imported backup with ${next.transactions.length} transactions.`);
                  }
                } catch (err) {
                  setMsg(`Import failed: ${(err as Error).message}`);
                }
              }}
            />
          </div>
          <hr className="border-border" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => confirm('Reload the sample profile? Current data will be replaced.') && replace(createSampleState())}>
              <RotateCcw className="h-4 w-4" /> Load sample profile
            </button>
            <button type="button" className="btn btn-danger" onClick={() => confirm('Start fresh? All data on this device will be cleared.') && replace(createEmptyState())}>
              <Trash2 className="h-4 w-4" /> Start fresh (empty)
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                clearApiCache();
                setMsg('API cache cleared.');
              }}
            >
              Clear API cache ({stats.entries} entries, {(stats.bytes / 1024).toFixed(0)} KB)
            </button>
          </div>
        </div>
      )}
      {msg && <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm" role="status">{msg}</p>}
    </Modal>
  );
}
