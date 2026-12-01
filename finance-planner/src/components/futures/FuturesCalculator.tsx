import { useEffect, useMemo, useState } from 'react';
import { Calculator, Minus, Plus, RotateCcw, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, Field, NumberInput, Segmented, VerdictBanner, cx } from '../ui/primitives';
import { CUSTOM_SPEC, FUTURES_SPECS, getSpec, roundToTick, tickDecimals } from '../../data/futuresSpecs';
import { calcFutures } from '../../utils/futuresMath';
import { fmtNum, fmtUsd } from '../../utils/finance';
import type { Direction, FuturesContractSpec } from '../../types';
import { PriceLadder } from './PriceLadder';

export interface CalcPreset {
  specId: string;
  price?: number;
  /** Changes on every "Test in Calculator" click so the same contract can be re-applied. */
  nonce: number;
}

function defaultLevels(entry: number, dir: Direction, tick: number) {
  const s = dir === 'long' ? -1 : 1;
  return {
    stop: roundToTick(entry * (1 + s * 0.01), tick),
    target: roundToTick(entry * (1 - s * 0.02), tick),
  };
}

/** `investBalance` is in USD (futures are USD contracts); `homeBalanceLabel` shows the bucket in the home currency. */
export function FuturesCalculator({ investBalance, preset, homeBalanceLabel }: { investBalance: number; preset: CalcPreset | null; homeBalanceLabel?: string }) {
  const [spec, setSpec] = useState<FuturesContractSpec>(FUTURES_SPECS[0]);
  const bucketCap = Math.max(0, Math.round(investBalance));
  const [capital, setCapital] = useState<number>(bucketCap > 0 ? bucketCap : 2000);
  const [direction, setDirection] = useState<Direction>('long');
  const [entry, setEntry] = useState<number | null>(spec.referencePrice);
  const [stop, setStop] = useState<number | null>(defaultLevels(spec.referencePrice, 'long', spec.tickSize).stop);
  const [target, setTarget] = useState<number | null>(defaultLevels(spec.referencePrice, 'long', spec.tickSize).target);
  const [riskMode, setRiskMode] = useState<'percent' | 'dollar'>('percent');
  const [riskPercent, setRiskPercent] = useState(1.5);
  const [riskDollar, setRiskDollar] = useState<number | null>(50);
  const [qtyOverride, setQtyOverride] = useState<number | null>(null);
  const [includeFees, setIncludeFees] = useState(true);

  const loadSpec = (s: FuturesContractSpec, price?: number) => {
    const p = roundToTick(price ?? s.referencePrice, s.tickSize);
    setSpec({ ...s });
    setEntry(p);
    const lv = defaultLevels(p, direction, s.tickSize);
    setStop(lv.stop);
    setTarget(lv.target);
    setQtyOverride(null);
  };

  useEffect(() => {
    if (preset) loadSpec(getSpec(preset.specId), preset.price);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.nonce]);

  const flipDirection = (d: Direction) => {
    if (d === direction) return;
    setDirection(d);
    if (entry) {
      const lv = defaultLevels(entry, d, spec.tickSize);
      setStop(lv.stop);
      setTarget(lv.target);
    }
  };

  const out = useMemo(
    () =>
      calcFutures({
        spec,
        capital,
        direction,
        entry: entry ?? 0,
        stop: stop ?? 0,
        target: target && target > 0 ? target : null,
        riskMode,
        riskPercent,
        riskDollar: riskDollar ?? 0,
        quantityOverride: qtyOverride,
        includeFees,
      }),
    [spec, capital, direction, entry, stop, target, riskMode, riskPercent, riskDollar, qtyOverride, includeFees],
  );

  const dp = tickDecimals(spec.tickSize);
  const px = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : fmtNum(n, dp));
  const stepStop = (ticks: number) => stop !== null && setStop(roundToTick(stop + ticks * spec.tickSize, spec.tickSize));
  const stepTarget = (ticks: number) => target !== null && setTarget(roundToTick(target + ticks * spec.tickSize, spec.tickSize));
  const pctLevel = (pct: number, kind: 'stop' | 'target') => {
    if (!entry) return;
    const sgn = (direction === 'long' ? 1 : -1) * (kind === 'stop' ? -1 : 1);
    const v = roundToTick(entry * (1 + (sgn * pct) / 100), spec.tickSize);
    if (kind === 'stop') setStop(v);
    else setTarget(v);
  };
  const sliderMax = Math.max(5000, bucketCap);
  const custom = spec.id === 'CUSTOM';
  const editSpec = (patch: Partial<FuturesContractSpec>) =>
    setSpec((s) => {
      const n = { ...s, ...patch };
      return { ...n, tickValue: +(n.tickSize * n.multiplier).toFixed(4) };
    });

  return (
    <Card
      title={<span className="inline-flex items-center gap-2"><Calculator className="h-4 w-4 text-accent" />Futures Position Size & Liquidation Calculator</span>}
      subtitle="All amounts in USD · micro-first defaults · margins are broker-dependent — edit to match yours"
    >
      <div className="grid gap-5 xl:grid-cols-5">
        {/* ── Inputs ── */}
        <div className="space-y-4 xl:col-span-2">
          <Field label="Contract">
            <select
              className="input"
              value={spec.id}
              onChange={(e) => loadSpec(e.target.value === 'CUSTOM' ? CUSTOM_SPEC : getSpec(e.target.value))}
            >
              <optgroup label="Micro contracts">
                {FUTURES_SPECS.filter((s) => s.isMicro).map((s) => <option key={s.id} value={s.id}>{s.symbol} — {s.name}</option>)}
              </optgroup>
              <optgroup label="Standard / E-mini">
                {FUTURES_SPECS.filter((s) => !s.isMicro).map((s) => <option key={s.id} value={s.id}>{s.symbol} — {s.name}</option>)}
              </optgroup>
              <option value="CUSTOM">Custom contract…</option>
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-2 p-3 md:grid-cols-3">
            <Field label="$ per point"><NumberInput value={spec.multiplier} onChange={(v) => editSpec({ multiplier: v ?? 0 })} ariaLabel="Point multiplier" /></Field>
            <Field label="Tick size"><NumberInput value={spec.tickSize} onChange={(v) => editSpec({ tickSize: v ?? 0 })} ariaLabel="Tick size" /></Field>
            <Field label="Tick value"><div className="input tabular flex items-center !bg-transparent">{fmtUsd(spec.tickValue, { cents: true })}</div></Field>
            <Field label="Intraday margin"><NumberInput prefix="$" value={spec.intradayMargin} onChange={(v) => editSpec({ intradayMargin: v ?? 0 })} /></Field>
            <Field label="Maint. margin"><NumberInput prefix="$" value={spec.maintenanceMargin} onChange={(v) => editSpec({ maintenanceMargin: v ?? 0 })} /></Field>
            <Field label="Round-turn fees"><NumberInput prefix="$" value={spec.roundTurnFees} onChange={(v) => editSpec({ roundTurnFees: v ?? 0 })} /></Field>
            {custom && <p className="col-span-full text-xs text-ink-3">Custom contract: enter the exchange's multiplier, tick size and your broker's margins.</p>}
            {!custom && (
              <div className="col-span-full flex items-center justify-between text-xs text-ink-3">
                <a href={spec.specUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">CME contract specs ↗</a>
                <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={() => loadSpec(getSpec(spec.id), entry ?? undefined)}><RotateCcw className="h-3 w-3" />Reset specs</button>
              </div>
            )}
          </div>

          <Field
            label={
              <span className="flex justify-between">
                <span>Allocated futures capital</span>
                <span className="tabular font-semibold text-ink">{fmtUsd(capital)}</span>
              </span>
            }
            hint={
              <span className="flex flex-wrap justify-between gap-1">
                <span>Investments bucket: {homeBalanceLabel ? `${homeBalanceLabel} ≈ ${fmtUsd(investBalance)}` : fmtUsd(investBalance)}</span>
                {capital > bucketCap && <span className="text-warn">Exceeds bucket balance</span>}
                {bucketCap > 0 && capital !== bucketCap && <button type="button" className="font-semibold text-accent" onClick={() => setCapital(bucketCap)}>Use full bucket</button>}
              </span>
            }
          >
            <input type="range" min={100} max={sliderMax} step={50} value={Math.min(capital, sliderMax)} onChange={(e) => setCapital(Number(e.target.value))} aria-label="Allocated futures capital" />
            <NumberInput prefix="$" value={capital} onChange={(v) => setCapital(Math.max(0, v ?? 0))} className="mt-1" ariaLabel="Allocated futures capital amount" />
          </Field>

          <Segmented
            ariaLabel="Direction"
            value={direction}
            onChange={flipDirection}
            options={[
              { value: 'long', label: <span className="inline-flex items-center gap-1"><TrendingUp className="h-4 w-4" />LONG</span> },
              { value: 'short', label: <span className="inline-flex items-center gap-1"><TrendingDown className="h-4 w-4" />SHORT</span> },
            ]}
          />

          <Field label={`Entry price (${spec.priceUnit})`}>
            <NumberInput value={entry} onChange={setEntry} ariaLabel="Entry price" />
          </Field>

          <LevelInput label="Stop-loss" value={stop} onChange={setStop} onStep={stepStop} onPct={(p) => pctLevel(p, 'stop')} pcts={[0.25, 0.5, 1, 2]} tick={spec.tickSize} tone="bad" />
          <LevelInput label="Take-profit (optional)" value={target} onChange={setTarget} onStep={stepTarget} onPct={(p) => pctLevel(p, 'target')} pcts={[0.5, 1, 2, 4]} tick={spec.tickSize} tone="good" />

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-medium text-ink-2">Max risk per trade</span>
              <Segmented size="sm" ariaLabel="Risk mode" value={riskMode} onChange={setRiskMode} options={[{ value: 'percent', label: '%' }, { value: 'dollar', label: '$' }]} />
            </div>
            {riskMode === 'percent' ? (
              <>
                <div className="flex items-center gap-3">
                  <input type="range" min={0.5} max={10} step={0.25} value={riskPercent} onChange={(e) => setRiskPercent(Number(e.target.value))} aria-label="Max risk percent" />
                  <span className={cx('tabular w-14 text-right text-sm font-semibold', riskPercent > 2 ? 'text-warn' : 'text-ink')}>{riskPercent.toFixed(2)}%</span>
                </div>
                <div className="text-xs text-ink-3">= {fmtUsd(out.maxDollarRisk, { cents: true })} of {fmtUsd(capital)} · 1–2% is the common guideline</div>
              </>
            ) : (
              <NumberInput prefix="$" value={riskDollar} onChange={setRiskDollar} ariaLabel="Max risk dollars" />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div>
              <div className="text-xs font-medium text-ink-2">Contracts</div>
              <div className="text-xs text-ink-3">Recommended: <b className="tabular text-ink">{out.recommendedContracts}</b>{qtyOverride !== null && <button type="button" className="ml-2 font-semibold text-accent" onClick={() => setQtyOverride(null)}>reset</button>}</div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-ghost !h-11 !w-11 !p-0" aria-label="Fewer contracts" onClick={() => setQtyOverride(Math.max(1, out.quantity - 1))}><Minus className="h-4 w-4" /></button>
              <span className={cx('tabular w-10 text-center text-2xl font-bold', qtyOverride !== null && out.quantity > out.recommendedContracts && 'text-warn')}>{out.quantity}</span>
              <button type="button" className="btn btn-ghost !h-11 !w-11 !p-0" aria-label="More contracts" onClick={() => setQtyOverride(out.quantity + 1)}><Plus className="h-4 w-4" /></button>
            </div>
          </div>

          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={includeFees} onChange={(e) => setIncludeFees(e.target.checked)} />
            Include est. round-turn commission & fees ({fmtUsd(spec.roundTurnFees, { cents: true })}/contract)
          </label>
        </div>

        {/* ── Outputs ── */}
        <div className="space-y-4 xl:col-span-3">
          <VerdictBanner
            verdict={out.safety}
            title={out.safety === 'green' ? 'Safe: risk within limits, stop well before liquidation' : out.safety === 'yellow' ? 'Caution: elevated leverage or tight buffer' : 'Danger: do not take this trade as configured'}
            reasons={out.safetyReasons}
          />

          {out.oneContractExceedsRisk && out.valid && (
            <div className="rounded-xl border border-warn/40 bg-warn-bg p-3 text-sm text-warn">
              Even <b>1 contract</b> risks {fmtUsd(out.riskPerContract, { cents: true })} — more than your {fmtUsd(out.maxDollarRisk, { cents: true })} max. Tighten the stop, raise capital, or choose a smaller (micro) contract.
            </div>
          )}

          <PriceLadder direction={direction} entry={entry} stop={stop} target={target && target > 0 ? target : null} liquidation={out.liquidationPrice} format={px} />

          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
            <Out label="Recommended max contracts" value={String(out.recommendedContracts)} sub={`floor(${fmtUsd(out.maxDollarRisk, { cents: true })} ÷ ${fmtUsd(out.riskPerContract, { cents: true })})`} tone={out.recommendedContracts === 0 ? 'bad' : undefined} />
            <Out label="Stop distance" value={`${px(out.stopDistancePts)} pts`} sub={`${fmtNum(out.stopTicks, 0)} ticks`} />
            <Out label="Dollar risk if stopped" value={fmtUsd(out.totalRisk, { cents: true })} sub={`${fmtNum(out.totalRiskPct, 2)}% of capital${includeFees ? ' · incl. fees' : ''}`} tone={out.totalRiskPct > 5 ? 'bad' : out.totalRiskPct > 2 ? 'warn' : 'good'} />
            <Out label="Risk : Reward" value={out.rewardRatio !== null ? `1 : ${fmtNum(out.rewardRatio, 2)}` : '—'} sub={out.totalReward !== null ? `Target pays ${fmtUsd(out.totalReward, { cents: true })}` : 'Add a take-profit'} tone={out.rewardRatio !== null ? (out.rewardRatio >= 2 ? 'good' : out.rewardRatio < 1 ? 'warn' : undefined) : undefined} />
            <Out label="Notional exposure" value={fmtUsd(out.notional)} sub={`${px(entry)} × ${fmtUsd(spec.multiplier, { cents: spec.multiplier < 1 })} × ${out.quantity}`} />
            <Out label="Effective leverage" value={Number.isFinite(out.effectiveLeverage) ? `${fmtNum(out.effectiveLeverage, 1)}x` : '∞'} sub="Notional ÷ allocated capital" tone={out.effectiveLeverage > 10 ? 'warn' : undefined} />
            <Out label="Margin required" value={fmtUsd(out.maintenanceMarginRequired)} sub={`Maint. · intraday ${fmtUsd(out.intradayMarginRequired)}`} tone={out.marginInsufficient ? 'bad' : undefined} />
            <Out label="Excess margin buffer" value={fmtUsd(out.excessMargin)} sub="Capital − maintenance margin" tone={out.excessMargin < 0 ? 'bad' : out.excessMargin < out.totalRisk ? 'warn' : 'good'} />
            <Out label="Est. liquidation price" value={px(out.liquidationPrice)} sub={out.stopToLiquidationPts !== null ? (out.stopBeyondLiquidation ? 'Stop is BEYOND liquidation' : `${px(out.stopToLiquidationPts)} pts past your stop`) : '—'} tone={out.stopBeyondLiquidation || out.marginInsufficient ? 'bad' : undefined} />
          </div>
          <details className="text-xs text-ink-3">
            <summary className="cursor-pointer font-medium">Formulas</summary>
            <ul className="mt-2 space-y-1 font-mono text-[11px]">
              <li>contracts = floor(maxRisk ÷ (|entry − stop| × multiplier{includeFees ? ' + fees' : ''}))</li>
              <li>notional = entry × multiplier × contracts</li>
              <li>leverage = notional ÷ allocated capital</li>
              <li>liquidation = entry {direction === 'long' ? '−' : '+'} (capital − maint. margin × contracts) ÷ (multiplier × contracts)</li>
            </ul>
            <p className="mt-2">Estimates only. Brokers may liquidate earlier (e.g. at intraday margin thresholds or session close). Educational tool — not trading advice.</p>
          </details>
        </div>
      </div>
    </Card>
  );
}

function Out({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className={cx('rounded-xl border p-3', tone === 'bad' ? 'border-bad/40 bg-bad-bg' : tone === 'warn' ? 'border-warn/40 bg-warn-bg' : 'border-border')}>
      <div className="text-[11px] font-medium text-ink-3">{label}</div>
      <div className={cx('tabular mt-0.5 text-lg font-semibold', tone === 'bad' && 'text-bad', tone === 'warn' && 'text-warn', tone === 'good' && 'text-good')}>{value}</div>
      {sub && <div className="tabular mt-0.5 truncate text-[11px] text-ink-3" title={sub}>{sub}</div>}
    </div>
  );
}

function LevelInput({ label, value, onChange, onStep, onPct, pcts, tick, tone }: { label: string; value: number | null; onChange: (n: number | null) => void; onStep: (ticks: number) => void; onPct: (p: number) => void; pcts: number[]; tick: number; tone: 'good' | 'bad' }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-medium text-ink-2">{label}</span>
        <span className="text-[11px] text-ink-3">tick {tick}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" className="btn btn-ghost !h-11 !min-w-11 !px-1 text-xs" onClick={() => onStep(-10)} aria-label={`${label} −10 ticks`}>−10</button>
        <button type="button" className="btn btn-ghost !h-11 !min-w-11 !px-1" onClick={() => onStep(-1)} aria-label={`${label} −1 tick`}><Minus className="h-4 w-4" /></button>
        <NumberInput value={value} onChange={onChange} className="flex-1" ariaLabel={label} />
        <button type="button" className="btn btn-ghost !h-11 !min-w-11 !px-1" onClick={() => onStep(1)} aria-label={`${label} +1 tick`}><Plus className="h-4 w-4" /></button>
        <button type="button" className="btn btn-ghost !h-11 !min-w-11 !px-1 text-xs" onClick={() => onStep(10)} aria-label={`${label} +10 ticks`}>+10</button>
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {pcts.map((p) => (
          <button key={p} type="button" onClick={() => onPct(p)} className={cx('min-h-8 flex-1 rounded-lg border border-border text-xs font-medium hover:bg-surface-2', tone === 'bad' ? 'text-bad' : 'text-good')}>
            {p}%
          </button>
        ))}
      </div>
    </div>
  );
}
