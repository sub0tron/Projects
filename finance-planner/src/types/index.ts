// ─────────────────────────────────────────────────────────────────────────────
// Core domain schemas. Everything persisted lives under `FinanceState`.
// Derived views (BalanceSheet, SafeToSpend, PurchaseSimulation) are computed
// from that state and never stored.
// ─────────────────────────────────────────────────────────────────────────────

export type ID = string;
export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // full ISO timestamp

export type RiskTolerance = 'conservative' | 'moderate' | 'aggressive';
export type Theme = 'dark' | 'light';

// ── Cash accounts & transactions ────────────────────────────────────────────

/** Where an account / transaction came from. `bank-api` is reserved for Phase 2. */
export type DataSource = 'manual' | 'csv' | 'bank-api' | 'sample';

export type CashAccountKind = 'checking' | 'savings' | 'cash';

export interface CashAccount {
  id: ID;
  name: string;
  kind: CashAccountKind;
  balance: number;
  institution?: string;
  /** Primary account receives quick-logged income/expenses. */
  isPrimary?: boolean;
  source: DataSource;
  /** Provider-specific id for later bank API sync (e.g. Plaid account_id). */
  externalId?: string;
  lastSyncedAt?: ISODateTime;
}

export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: ID;
  date: ISODate;
  description: string;
  /** Always positive; sign is implied by `type`. */
  amount: number;
  type: TransactionType;
  category: string;
  accountId: ID;
  /** Bucket the expense was drawn from (expenses) — income is auto-split. */
  bucketId?: ID;
  source: DataSource;
  externalId?: string;
  /** How an income deposit was split (kept so deleting the transaction can reverse it). */
  splits?: AllocationSplit[];
  /** Goal contributions made from this deposit's Savings Goals split. */
  goalContributions?: Record<ID, number>;
}

// ── Balance sheet line items ────────────────────────────────────────────────

export type PhysicalAssetCategory = 'vehicle' | 'real-estate' | 'electronics' | 'collectible' | 'other';

export interface PhysicalAsset {
  id: ID;
  name: string;
  category: PhysicalAssetCategory;
  value: number;
}

export type LiabilityKind = 'credit-card' | 'loan' | 'mortgage' | 'obligation';

export interface Liability {
  id: ID;
  name: string;
  kind: LiabilityKind;
  balance: number;
  apr?: number;
  minPayment?: number;
  /** Day of month the payment is due (1–31). */
  dueDay?: number;
}

/** Recurring fixed bill (rent, utilities, subscriptions). */
export interface Bill {
  id: ID;
  name: string;
  amount: number;
  dueDay: number;
  autopay: boolean;
  /** ISO month (YYYY-MM) the bill was last marked paid. */
  paidForMonth?: string;
}

export interface NetWorthSnapshot {
  date: ISODate;
  assets: number;
  liabilities: number;
  netWorth: number;
}

export interface BalanceSheetLine {
  id: ID;
  label: string;
  group: string;
  amount: number;
  note?: string;
}

/** Derived corporate-style statement of financial position. */
export interface BalanceSheet {
  asOf: ISODateTime;
  assets: {
    cash: BalanceSheetLine[];
    investments: BalanceSheetLine[];
    physical: BalanceSheetLine[];
    totalCash: number;
    totalInvestments: number;
    totalPhysical: number;
    total: number;
  };
  liabilities: {
    current: BalanceSheetLine[]; // credit cards + bills due this month
    longTerm: BalanceSheetLine[]; // loans, mortgages
    totalCurrent: number;
    totalLongTerm: number;
    total: number;
  };
  equity: {
    netWorth: number;
    /** Liquid cash minus current liabilities. */
    workingCapital: number;
    /** Liquid assets / current liabilities. */
    currentRatio: number | null;
    debtToAssets: number | null;
  };
}

// ── Buckets (envelopes) ─────────────────────────────────────────────────────

export type BucketRole = 'bills' | 'essentials' | 'savings-goals' | 'investments' | 'emergency' | 'wants' | 'custom';

export interface Bucket {
  id: ID;
  name: string;
  role: BucketRole;
  /** Index into the chart palette — color follows the entity, never its rank. */
  colorSlot: number;
  /** Percent of each income deposit (after fixed overrides). */
  percent: number;
  /** Optional fixed amount taken off the top of each income deposit. */
  fixedAmount?: number;
  /** Money currently sitting in this envelope. */
  balance: number;
  /** Monthly spending target (for essentials/wants). */
  monthlyTarget?: number;
  /** Protected buckets are excluded from safe-to-spend. */
  isProtected: boolean;
}

export interface AllocationSplit {
  bucketId: ID;
  amount: number;
  reason: 'fixed' | 'percent' | 'remainder';
}

// ── Goals ───────────────────────────────────────────────────────────────────

export type GoalPriority = 'high' | 'medium' | 'low';

export interface SavingsGoal {
  id: ID;
  name: string;
  targetAmount: number;
  savedAmount: number;
  deadline: ISODate;
  priority: GoalPriority;
  /** Auto-funded from the Savings Goals bucket when income is split. */
  linkedToBucket: boolean;
  createdAt: ISODate;
  emoji?: string;
}

export type Verdict = 'green' | 'yellow' | 'red';

export interface SavePlan {
  needed: number;
  targetDate: ISODate | null;
  weekly: number;
  biweekly: number;
  monthly: number;
  /** Date reachable at the current monthly surplus (null if surplus ≤ 0). */
  projectedDateAtSurplus: ISODate | null;
  monthlySurplus: number;
  feasibleByTarget: boolean | null;
}

export interface GoalDelay {
  goalId: ID;
  name: string;
  delayDays: number;
}

export interface PurchaseSimulation {
  amount: number;
  savePlan: SavePlan;
  buyNow: {
    liquidBefore: number;
    liquidAfter: number;
    flexibleBefore: number;
    flexibleAfter: number;
    dailySafeBefore: number;
    dailySafeAfter: number;
    dipIntoGoals: number;
    dipIntoReserves: number;
    goalDelays: GoalDelay[];
    verdict: Verdict;
    headline: string;
    detail: string;
  };
}

export type SpendingMode = 'conservative' | 'balanced' | 'flexible';

export interface SpendingScenario {
  mode: SpendingMode;
  pool: number;
  daily: number;
  weekly: number;
  /** Amount suggested to sweep into savings/investments (conservative). */
  sweep: number;
  explanation: string;
}

export interface SafeToSpend {
  liquidCash: number;
  upcomingBills: number;
  upcomingDebtPayments: number;
  protectedReserves: number;
  emergencyReserve: number;
  essentialsReserve: number;
  daysLeft: number;
  scenarios: Record<SpendingMode, SpendingScenario>;
}

// ── Investments ─────────────────────────────────────────────────────────────

export type AssetType = 'stock' | 'etf' | 'crypto';

export interface Holding {
  id: ID;
  /** Ticker for stocks/ETFs; display symbol for crypto. */
  symbol: string;
  /** CoinGecko id (e.g. "bitcoin") for crypto. */
  coinGeckoId?: string;
  name: string;
  assetType: AssetType;
  quantity: number;
  avgPrice: number;
}

// ── Settings ────────────────────────────────────────────────────────────────

export interface ApiKeys {
  coingecko: string;
  finnhub: string;
  fred: string;
  corsProxy: string;
}

export interface Settings {
  theme: Theme;
  riskTolerance: RiskTolerance;
  /** Home currency (ISO 4217) for all personal amounts. Market data stays in USD. */
  currency: string;
  /** Manual exchange rate: units of home currency per 1 USD. Overrides the live rate. */
  fxRateOverride?: number | null;
  /** Expected monthly take-home income (used for surplus projections). */
  monthlyIncome: number;
  /** Monthly essential spend (groceries, gas…) beyond fixed bills. */
  monthlyEssentials: number;
  /** Months of essentials+bills to hold as emergency floor. */
  emergencyMonths: number;
}

export interface FinanceState {
  schemaVersion: number;
  accounts: CashAccount[];
  transactions: Transaction[];
  buckets: Bucket[];
  goals: SavingsGoal[];
  holdings: Holding[];
  physicalAssets: PhysicalAsset[];
  liabilities: Liability[];
  bills: Bill[];
  netWorthHistory: NetWorthSnapshot[];
  settings: Settings;
}

// ── Market data ─────────────────────────────────────────────────────────────

export type Provider = 'coingecko' | 'finnhub' | 'fred' | 'exchangerate';
export type DataStatus = 'live' | 'cached' | 'stale' | 'sample';

export interface CachedApiResponse<T> {
  key: string;
  provider: Provider;
  data: T;
  fetchedAt: number; // epoch ms
  ttlMs: number;
  url: string; // request URL with secrets stripped
}

export interface Citation {
  /** e.g. "Finnhub Stock Metrics", "Federal Reserve FRED Series DGS10". */
  label: string;
  provider: Provider | 'cme' | 'news';
  /** Human-readable reference page (coin page, FRED series page, docs, news URL). */
  url: string;
  /** Exact API endpoint queried, with secrets stripped. */
  endpoint?: string;
  fetchedAt: number | null;
  status: DataStatus;
}

export interface MarketResult<T> {
  data: T;
  status: DataStatus;
  fetchedAt: number | null;
  citation: Citation;
  /** Why we fell back (missing key, 429, offline…). */
  reason?: string;
}

export interface CoinMarket {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  circulating_supply: number;
  max_supply: number | null;
  price_change_percentage_24h: number;
}

export interface StockQuote {
  symbol: string;
  c: number; // current
  d: number; // change
  dp: number; // change %
  h: number;
  l: number;
  o: number;
  pc: number; // prev close
  t: number;
}

export interface StockMetrics {
  symbol: string;
  peTTM: number | null;
  week52High: number | null;
  week52Low: number | null;
  beta: number | null;
  revenueGrowthTTMYoy: number | null;
  dividendYield: number | null;
}

export interface NewsItem {
  id: number | string;
  headline: string;
  source: string;
  url: string;
  datetime: number; // epoch seconds
  summary?: string;
}

export interface FredObservation {
  date: ISODate;
  value: number | null;
}

export interface FredSeries {
  seriesId: FredSeriesId;
  title: string;
  units: string;
  observations: FredObservation[];
}

export type FredSeriesId = 'FEDFUNDS' | 'CPIAUCSL' | 'DGS10' | 'UNRATE';

// ── Research ────────────────────────────────────────────────────────────────

export type AssetClass = 'stocks' | 'crypto' | 'futures';

export interface ResearchMetric {
  label: string;
  value: string;
  /** Which citation (by index) backs this metric. */
  citationIndex: number;
  tone?: 'good' | 'warn' | 'bad' | 'neutral';
}

export interface ThesisBreakdown {
  bullCase: string[];
  risks: string[];
  sizing: string[];
}

export interface AssetResearchCard {
  id: string;
  assetClass: AssetClass;
  symbol: string;
  name: string;
  subtitle: string;
  riskFit: RiskTolerance[];
  fitsSelectedRisk: boolean;
  metrics: ResearchMetric[];
  thesis: ThesisBreakdown;
  citations: Citation[];
  headlines?: NewsItem[];
  suggestedAllocation: number;
  status: DataStatus;
  /** For futures cards: the spec id to load into the calculator. */
  futuresSpecId?: string;
  /** For futures cards: live/reference price used to prefill the calculator. */
  referencePrice?: number;
  warnings?: string[];
}

// ── Futures ─────────────────────────────────────────────────────────────────

export interface FuturesContractSpec {
  id: string;
  symbol: string; // e.g. "/MES"
  name: string;
  exchange: 'CME' | 'COMEX' | 'NYMEX' | 'CBOT' | 'Custom';
  category: 'equity-index' | 'metals' | 'energy' | 'crypto' | 'custom';
  isMicro: boolean;
  /** Dollar value of a 1.0 point move per contract. */
  multiplier: number;
  tickSize: number;
  /** = tickSize × multiplier, stored for display/validation. */
  tickValue: number;
  intradayMargin: number;
  maintenanceMargin: number;
  /** Typical round-turn commission + exchange fees. */
  roundTurnFees: number;
  /** Approximate reference price (editable in the calculator). */
  referencePrice: number;
  priceUnit: string;
  proxy?: { kind: 'finnhub'; symbol: string } | { kind: 'coingecko'; id: string };
  specUrl: string;
}

export type Direction = 'long' | 'short';

export interface FuturesCalcInput {
  spec: FuturesContractSpec;
  capital: number;
  direction: Direction;
  entry: number;
  stop: number;
  target: number | null;
  riskMode: 'percent' | 'dollar';
  riskPercent: number;
  riskDollar: number;
  quantityOverride: number | null;
  includeFees: boolean;
}

export interface FuturesCalcOutput {
  valid: boolean;
  errors: string[];
  maxDollarRisk: number;
  stopDistancePts: number;
  stopTicks: number;
  riskPerContract: number;
  recommendedContracts: number;
  oneContractExceedsRisk: boolean;
  quantity: number;
  totalRisk: number;
  totalRiskPct: number;
  rewardPerContract: number | null;
  totalReward: number | null;
  rewardRatio: number | null;
  notional: number;
  effectiveLeverage: number;
  intradayMarginRequired: number;
  maintenanceMarginRequired: number;
  excessMargin: number;
  marginInsufficient: boolean;
  intradayInsufficient: boolean;
  liquidationPrice: number | null;
  stopBeyondLiquidation: boolean;
  /** Points between stop and liquidation (positive = stop is hit first). */
  stopToLiquidationPts: number | null;
  safety: Verdict;
  safetyReasons: string[];
}
