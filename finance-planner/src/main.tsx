import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';
import { FinanceProvider } from './store/FinanceContext';
import { MarketProvider } from './store/MarketContext';

// Offline support + auto-update of the installed PWA.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FinanceProvider>
      <MarketProvider>
        <App />
      </MarketProvider>
    </FinanceProvider>
  </StrictMode>,
);
