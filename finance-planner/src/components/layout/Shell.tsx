import type { ReactNode } from 'react';
import { KeyRound, Moon, Plus, RefreshCw, Sun } from 'lucide-react';
import { NAV, type Route } from './nav';
import { cx } from '../ui/primitives';
import { useFinance } from '../../store/FinanceContext';
import { useMarket } from '../../store/MarketContext';
import { updateSettings } from '../../store/actions';

interface Props {
  route: Route;
  go: (r: Route) => void;
  onQuickLog: () => void;
  onSettings: () => void;
  children: ReactNode;
}

export function Shell({ route, go, onQuickLog, onSettings, children }: Props) {
  const { state, dispatch, isSample } = useFinance();
  const { refresh, loading } = useMarket();
  const theme = state.settings.theme;
  const toggleTheme = () => dispatch((s) => updateSettings(s, { theme: theme === 'dark' ? 'light' : 'dark' }));
  const current = NAV.find((n) => n.route === route)!;

  const actions = (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={refresh} className="btn btn-ghost !px-2.5" title="Refresh prices" aria-label="Refresh prices">
        <RefreshCw className={cx('h-4 w-4', loading && 'animate-spin')} />
        <span className="hidden lg:inline">Refresh Prices</span>
      </button>
      <button type="button" onClick={toggleTheme} className="btn btn-ghost !px-2.5" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
      <button type="button" onClick={onSettings} className="btn btn-ghost !px-2.5" aria-label="API & app settings">
        <KeyRound className="h-4 w-4" />
        <span className="hidden lg:inline">Settings</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-full md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface px-3 py-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <img src="./icons/favicon.svg" alt="" className="h-8 w-8" />
          <div>
            <div className="text-[15px] font-bold tracking-tight">Ledger</div>
            <div className="text-[11px] text-ink-3">Personal finance OS</div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ route: r, label, Icon }) => (
            <a
              key={r}
              href={`#/${r}`}
              aria-current={route === r ? 'page' : undefined}
              className={cx(
                'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                route === r ? 'bg-surface-2 text-ink' : 'text-ink-3 hover:bg-surface-2 hover:text-ink',
              )}
            >
              <Icon className={cx('h-4 w-4', route === r && 'text-accent')} />
              {label}
            </a>
          ))}
        </nav>
        <button type="button" onClick={onQuickLog} className="btn btn-primary w-full">
          <Plus className="h-4 w-4" /> Quick Log
        </button>
        {isSample && <p className="mt-3 px-1 text-[11px] text-ink-3">Showing sample profile — edit anything to make it yours.</p>}
      </aside>

      <div className="min-w-0 flex-1">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-border bg-bg/85 backdrop-blur-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <img src="./icons/favicon.svg" alt="" className="h-7 w-7 md:hidden" />
              <h1 className="truncate text-base font-semibold md:text-lg">{current.label}</h1>
            </div>
            {actions}
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 pt-4 pb-32 md:px-6 md:pt-6 md:pb-12">{children}</main>
      </div>

      {/* Mobile FAB */}
      <button
        type="button"
        onClick={onQuickLog}
        aria-label="Quick log income or expense"
        className="btn btn-primary fixed right-4 z-40 !h-14 !w-14 !rounded-full shadow-lg shadow-black/30 md:hidden"
        style={{ bottom: 'calc(76px + env(safe-area-inset-bottom))' }}
      >
        <Plus className="h-6 w-6" />
      </button>
      {/* Desktop FAB */}
      <button
        type="button"
        onClick={onQuickLog}
        aria-label="Quick log income or expense"
        title="Quick log (N)"
        className="btn btn-primary fixed right-8 bottom-8 z-40 hidden !h-14 !w-14 !rounded-full shadow-lg shadow-black/30 md:inline-flex"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Mobile bottom nav */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md md:hidden" aria-label="Main">
        <div className="grid grid-cols-5">
          {NAV.filter((n) => n.mobile).map(({ route: r, short, Icon }) => (
            <button
              key={r}
              type="button"
              onClick={() => go(r)}
              aria-current={route === r ? 'page' : undefined}
              className={cx('flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium', route === r ? 'text-accent' : 'text-ink-3')}
            >
              <Icon className="h-5 w-5" />
              {short}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
