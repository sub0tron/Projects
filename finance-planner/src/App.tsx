import { Suspense, lazy, useEffect, useState } from 'react';
import { Shell } from './components/layout/Shell';
import { useHashRoute } from './components/layout/useHashRoute';
import { QuickLogModal } from './components/dashboard/QuickLogModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { DashboardPage } from './pages/DashboardPage';

// Chart-heavy pages are split into their own chunks.
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const BalanceSheetPage = lazy(() => import('./pages/BalanceSheetPage').then((m) => ({ default: m.BalanceSheetPage })));
const InvestmentsPage = lazy(() => import('./pages/InvestmentsPage').then((m) => ({ default: m.InvestmentsPage })));
const ResearchPage = lazy(() => import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage })));
const TransactionsPage = lazy(() => import('./pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage })));
import { useAutoSnapshot } from './store/derived';

export default function App() {
  const [route, go] = useHashRoute();
  const [quickOpen, setQuickOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useAutoSnapshot();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === '+') {
        e.preventDefault();
        setQuickOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <Shell route={route} go={go} onQuickLog={() => setQuickOpen(true)} onSettings={() => setSettingsOpen(true)}>
      <Suspense fallback={<div className="card h-64 animate-pulse" />}>
        {route === 'dashboard' && <DashboardPage />}
        {route === 'goals' && <GoalsPage />}
        {route === 'balance' && <BalanceSheetPage />}
        {route === 'investments' && <InvestmentsPage />}
        {route === 'research' && <ResearchPage />}
        {route === 'transactions' && <TransactionsPage />}
      </Suspense>
      <QuickLogModal open={quickOpen} onClose={() => setQuickOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Shell>
  );
}
