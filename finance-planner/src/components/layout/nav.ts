import { Briefcase, Home, LineChart, Receipt, Scale, Target } from 'lucide-react';

export type Route = 'dashboard' | 'goals' | 'balance' | 'investments' | 'research' | 'transactions';

export const NAV: { route: Route; label: string; short: string; Icon: typeof Home; mobile: boolean }[] = [
  { route: 'dashboard', label: 'Dashboard', short: 'Home', Icon: Home, mobile: true },
  { route: 'goals', label: 'Goals & Purchase Calc', short: 'Goals', Icon: Target, mobile: true },
  { route: 'balance', label: 'Balance Sheet', short: 'Balance', Icon: Scale, mobile: true },
  { route: 'investments', label: 'Investments', short: 'Invest', Icon: Briefcase, mobile: true },
  { route: 'research', label: 'Market Research', short: 'Research', Icon: LineChart, mobile: true },
  { route: 'transactions', label: 'Cash & Transactions', short: 'Cash', Icon: Receipt, mobile: false },
];
