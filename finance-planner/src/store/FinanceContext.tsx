import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FinanceState, Theme } from '../types';
import { createSampleState } from '../data/sampleFinance';
import { localStorageAdapter, type StorageAdapter } from '../services/storage';
import { setHomeCurrency } from '../utils/currency';

type Recipe = (s: FinanceState) => FinanceState;

interface FinanceCtx {
  state: FinanceState;
  /** Apply a pure state transition (see store/actions.ts). */
  dispatch: (recipe: Recipe) => void;
  replace: (s: FinanceState) => void;
  isSample: boolean;
}

const Ctx = createContext<FinanceCtx | null>(null);

export function FinanceProvider({ children, adapter = localStorageAdapter }: { children: ReactNode; adapter?: StorageAdapter }) {
  const loaded = useRef(adapter.load());
  const [state, setState] = useState<FinanceState>(() => loaded.current ?? createSampleState());
  const [isSample, setIsSample] = useState(!loaded.current);
  // Formatters read the home currency from module scope; keep it in sync before children render.
  setHomeCurrency(state.settings.currency);

  // Debounced persistence.
  useEffect(() => {
    const t = setTimeout(() => adapter.save(state), 250);
    return () => clearTimeout(t);
  }, [state, adapter]);

  useEffect(() => {
    applyTheme(state.settings.theme);
  }, [state.settings.theme]);

  const dispatch = useCallback((recipe: Recipe) => {
    setState((s) => recipe(s));
    setIsSample(false);
  }, []);
  const replace = useCallback((s: FinanceState) => {
    setState(s);
    setIsSample(false);
  }, []);

  const value = useMemo(() => ({ state, dispatch, replace, isSample }), [state, dispatch, replace, isSample]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFinance(): FinanceCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFinance must be used inside FinanceProvider');
  return c;
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
  try {
    localStorage.setItem('ledger:theme', theme);
  } catch {
    /* ignore */
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0f17' : '#f6f7f9');
}
