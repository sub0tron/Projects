# Ledger — Personal Finance, Balance Sheet, Goals & Futures Planner

A local-first, installable personal finance PWA built with React, Vite, TypeScript and Tailwind CSS. It runs on desktop and on a phone home screen.

| Desktop | Mobile |
|---|---|
| ![Desktop dashboard](docs/desktop-dashboard.png) | ![Mobile dashboard](docs/mobile-dashboard.png) |

![Futures calculator](docs/desktop-futures-calculator.png)

## Quick start

```bash
cd finance-planner
cp .env.example .env        # optional: add free API keys
npm install
npm run dev                 # http://localhost:5173
npm test                    # unit tests (futures math, allocation, CSV, API fallback)
npm run build && npm run preview   # production build with service worker
```

The app loads a **sample profile** on first launch. Every market widget works with no keys. It runs on labelled sample data and shows a `Sample Data • Add API Key for Live Feed` badge. To add keys, use the `.env` file or the **Settings → API Keys** modal. The modal saves keys to LocalStorage, so there is no rebuild. It works on mobile too.

### Install as an app
- **iOS Safari:** Share → *Add to Home Screen*
- **Android Chrome / desktop Chrome / Edge:** the install icon in the address bar, or menu → *Install app*

The app shell is precached by the service worker, so it opens offline. Market API responses are cached too, with a network-first strategy.

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Liquid cash, net worth, daily safe-to-spend, unallocated cash; three spending scenarios; buckets; upcoming bills; recent activity |
| **Quick Log** | Floating **+** button (or press `N`). Logs income or an expense in a few taps. Income is auto-split into buckets, with a live preview |
| **Buckets** | Percent splits plus fixed-amount overrides, presets, protected flag, move money, monthly targets vs. spent |
| **Safe-to-spend** | Conservative / Balanced / Flexible scenarios, built up step by step from cash − bills − debt minimums − protected buckets − essentials |
| **Goals** | Priority-ranked goal cards, auto-funded from the Savings Goals bucket (high priority first, each up to its monthly pace) |
| **Can I Afford This?** | Save-up plan (weekly / bi-weekly / monthly, or the projected date at your surplus) next to a buy-now impact check with a Green / Yellow / Red verdict and goal delays |
| **Balance Sheet** | Corporate-style statement: current vs. long-term liabilities, working capital, current ratio, debt-to-assets, daily net-worth snapshots with a chart |
| **Investments** | Stocks, ETFs and crypto at live prices; allocation donut; unrealized P/L; buys can be funded from the Investments bucket |
| **Market Research** | Rules-based idea cards for Stocks/ETFs, Crypto and Futures. Each card shows cited metrics, a 3-part thesis (bull case / risks / sizing), Finnhub headlines and FRED macro data |
| **Futures Calculator** | Position size, R:R, notional, effective leverage, margin buffer, estimated liquidation price, price ladder, safety guardrails |
| **Cash & CSV** | CSV statement import (signed amount or debit/credit columns, running balance, duplicate detection) and a full transaction list. Deleting a transaction reverses its bucket and goal effects |
| **Currency** | Settings → Currency: pick a home currency (USD, AWG Aruban florin, XCG, EUR, GBP, CAD, MXN, COP, DOP, BRL, JPY, CHF, AUD, INR). You can convert all existing amounts or only change the symbol. Market prices stay in USD and are converted at the daily rate from ExchangeRate-API, at the official peg (AWG/XCG 1.79) when offline, or at your own manual rate |
| **Backup** | JSON export / import to move data between devices; reset to the sample profile or start empty |

## Data sources (free tiers only)

| Provider | Endpoints | Cache TTL |
|---|---|---|
| CoinGecko | `/coins/markets` (keyless, or `x-cg-demo-api-key`) | 5 min |
| Finnhub | `/quote` | 5 min |
| Finnhub | `/stock/metric?metric=all`, `/company-news` | 6 h |
| FRED | `/fred/series/observations` for `FEDFUNDS`, `CPIAUCSL` (13 obs → YoY), `DGS10`, `UNRATE` | 24 h |

- FRED sends no CORS headers. After one failed direct call, requests go through a configurable CORS proxy (`VITE_CORS_PROXY`, default `corsproxy.io`). The FRED key is then visible to that proxy, so use your own proxy for stricter privacy.
- **Fallback chain:** fresh cache → live fetch → last cached response (`stale`) → sample data. The app never crashes on a missing key, an HTTP 429 or offline mode.
- **Rate limits:** a per-provider sliding window (CoinGecko 10/min keyless, Finnhub 50/min, FRED 60/min). A 429 triggers a cooldown that honours `Retry-After`. Identical requests in flight are de-duplicated.
- Every metric links to a **Sources & Citations** badge. Each badge shows the source name, a reference link, the exact endpoint (secrets stripped) and the fetch timestamp.

## Futures calculator math

```
maxRisk       = capital × risk%            (or a fixed $)
riskPerContr. = |entry − stop| × multiplier (+ round-turn fees, optional)
recommended   = floor(maxRisk ÷ riskPerContract)
notional      = entry × multiplier × contracts
leverage      = notional ÷ capital
liquidation   = entry ∓ (capital − maintMargin × contracts) ÷ (multiplier × contracts)
```

**Guardrails**
- **Red:** stop beyond liquidation, margin insufficient, invalid stop or target, or risk above 5%.
- **Yellow:** risk above 2%, leverage above 10x, quantity above the recommended size, R:R below 1, or a tight stop-to-liquidation buffer.
- **Green:** none of the above.

Contract specs (multiplier and tick size) follow CME specs. Margins and fees are broker-dependent defaults, and every value is editable.

## Project structure

```
src/
  types/index.ts              All schemas (BalanceSheet, Bucket, SavingsGoal, PurchaseSimulation,
                              CachedApiResponse, AssetResearchCard, FuturesContractSpec, …)
  services/
    apiCache.ts               TTL cache, rate limiter, 429 cooldown, in-flight de-dupe
    marketDataService.ts      CoinGecko / Finnhub / FRED adapters with sample fallback
    apiKeys.ts                .env + LocalStorage override resolution
    researchEngine.ts         Metrics → cited research cards & theses
    bankAdapter.ts            BankDataProvider interface, CSV provider, Phase-2 bank API stub
    storage.ts                StorageAdapter (LocalStorage), backup export/import, migrations
  utils/finance.ts            Allocation, goal funding, safe-to-spend, purchase sim, balance sheet
  utils/futuresMath.ts        Pure futures sizing / liquidation math
  store/                      React context, pure state actions, derived hooks
  data/                       Sample profile, sample market data, futures specs, research universe
  components/ & pages/        UI (mobile bottom nav + FAB, desktop sidebar)
```

**Adding live bank sync later:** implement `BankDataProvider.sync()` in `services/bankAdapter.ts` (Plaid, Teller, …) so it returns a `SyncResult`. Then feed that result to `importCsvTransactions`, which already handles de-duplication and balance updates.

> Educational decision-support tool, not financial advice. Futures and crypto are high risk.
