import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { Field, NumberInput, VerdictBanner } from '../ui/primitives';
import { DataBadge } from '../ui/DataBadge';
import { useFinance } from '../../store/FinanceContext';
import { useMarket } from '../../store/MarketContext';
import { changeCurrency, updateSettings } from '../../store/actions';
import { getFxRates } from '../../services/marketDataService';
import { CURRENCIES, currencyInfo, formatCurrency, resolveUsdRate } from '../../utils/currency';
import { liquidCash } from '../../utils/finance';
import type { MarketResult } from '../../types';

const SOURCE_LABEL = {
  live: 'live daily rate',
  peg: 'official fixed peg',
  fallback: 'approximate offline rate — connect to the internet for the live rate',
  override: 'your manual rate',
} as const;

export function CurrencySettings({ onMessage }: { onMessage: (m: string) => void }) {
  const { state, dispatch } = useFinance();
  const { usdToHome, fxSource } = useMarket();
  const current = state.settings.currency || 'USD';
  const [target, setTarget] = useState(current);
  const [fx, setFx] = useState<MarketResult<Record<string, number>> | null>(null);

  useEffect(() => {
    let alive = true;
    getFxRates().then((r) => alive && setFx(r));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => setTarget(current), [current]);

  const live = fx && fx.status !== 'sample' ? fx.data : null;
  // Rate for the current home currency respects the manual override; the target uses live/peg/fallback.
  const fromRate = resolveUsdRate(current, live, state.settings.fxRateOverride).rate;
  const to = resolveUsdRate(target, live);
  const factor = to.rate / fromRate;
  const info = currencyInfo(current);
  const sample = liquidCash(state);

  const apply = (convert: boolean) => {
    dispatch((s) => changeCurrency(s, target, convert ? factor : 1));
    onMessage(
      convert
        ? `Converted all amounts to ${target} at 1 ${current} = ${factor.toFixed(4)} ${target}.`
        : `Currency label changed to ${target}. Amounts were not converted.`,
    );
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-3">
        Your <b>home currency</b> is used for bank balances, buckets, bills, goals and debts. Stock, crypto and futures prices are always quoted in <b>US dollars</b> and are converted to your currency wherever they are combined with your own money (for example net worth).
      </p>

      <Field label="Home currency">
        <select className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} — {c.name} ({c.symbol})
            </option>
          ))}
        </select>
      </Field>

      {target !== current && (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{current}</span>
            <ArrowRight className="h-4 w-4 text-ink-3" />
            <span className="font-semibold">{target}</span>
            <span className="text-ink-3">· 1 {current} = {factor.toFixed(4)} {target} ({SOURCE_LABEL[to.source]})</span>
          </div>
          <p className="text-sm text-ink-2">
            Example: your cash of <b>{formatCurrency(sample, current)}</b> becomes <b>{formatCurrency(sample * factor, target)}</b> if converted.
          </p>
          {to.source === 'fallback' && (
            <VerdictBanner verdict="yellow" title="Using an approximate rate">The live rate couldn't be loaded. You can convert now and fine-tune the rate below afterwards, or try again when online.</VerdictBanner>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn btn-primary flex-1" onClick={() => apply(true)}>
              Convert my amounts to {target}
            </button>
            <button type="button" className="btn btn-ghost flex-1" onClick={() => apply(false)}>
              Only change the symbol
            </button>
          </div>
          <p className="text-xs text-ink-3">
            <b>Convert</b> if your numbers were entered in {current} (e.g. you're switching from the sample data). <b>Only change the symbol</b> if you already typed your numbers in {target}.
          </p>
        </div>
      )}

      {current !== 'USD' && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Exchange rate used for market data</h3>
            {fx && fxSource === 'live' && <DataBadge status={fx.status} fetchedAt={fx.fetchedAt} reason={fx.reason} />}
          </div>
          <p className="text-sm">
            <span className="tabular font-semibold">1 USD = {usdToHome.toFixed(4)} {current}</span>{' '}
            <span className="text-ink-3">({SOURCE_LABEL[fxSource]})</span>
          </p>
          <Field label={`Manual rate (${info.symbol} per 1 USD)`} hint="Leave empty to use the automatic rate. Useful if your bank or cambio uses a different buy/sell rate.">
            <NumberInput
              value={state.settings.fxRateOverride ?? null}
              placeholder={resolveUsdRate(current, live).rate.toFixed(4)}
              onChange={(v) => dispatch((s) => updateSettings(s, { fxRateOverride: v && v > 0 ? v : null }))}
            />
          </Field>
          <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink">
            Rates By Exchange Rate API <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
    </div>
  );
}
