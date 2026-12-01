import type { FuturesCalcInput, FuturesCalcOutput, Verdict } from '../types';

/** Leverage above this is flagged yellow. */
export const LEVERAGE_WARN = 10;
/** Risk-per-trade thresholds (% of allocated capital). */
export const RISK_SAFE_PCT = 2;
export const RISK_DANGER_PCT = 5;
/** Stop→liquidation distance must be at least this multiple of entry→stop distance for "green". */
export const BUFFER_SAFE_RATIO = 1;

/**
 * Pure futures position-size, leverage & liquidation math.
 *
 *   recommended = floor(maxDollarRisk / (stopDistancePts × multiplier [+ fees]))
 *   notional    = entry × multiplier × contracts
 *   leverage    = notional / allocatedCapital
 *   liquidation = entry ∓ (capital − maintenanceMargin × contracts) / (multiplier × contracts)
 *                 (− for long, + for short): the price where equity hits maintenance margin.
 */
export function calcFutures(input: FuturesCalcInput): FuturesCalcOutput {
  const { spec, capital, direction, entry, stop, target, includeFees } = input;
  const errors: string[] = [];
  const mult = spec.multiplier;
  const isLong = direction === 'long';

  if (!(capital > 0)) errors.push('Allocated capital must be greater than $0.');
  if (!(entry > 0)) errors.push('Entry price must be greater than 0.');
  if (!(mult > 0)) errors.push('Point multiplier must be greater than 0.');
  if (!(spec.tickSize > 0)) errors.push('Tick size must be greater than 0.');
  if (isLong && !(stop < entry)) errors.push('For a LONG, the stop-loss must be below entry.');
  if (!isLong && !(stop > entry)) errors.push('For a SHORT, the stop-loss must be above entry.');
  if (target !== null && target > 0) {
    if (isLong && !(target > entry)) errors.push('For a LONG, the take-profit must be above entry.');
    if (!isLong && !(target < entry)) errors.push('For a SHORT, the take-profit must be below entry.');
  }

  const maxDollarRisk = input.riskMode === 'percent' ? (capital * input.riskPercent) / 100 : input.riskDollar;
  const stopDistancePts = Math.abs(entry - stop);
  const stopTicks = spec.tickSize > 0 ? stopDistancePts / spec.tickSize : 0;
  const fees = includeFees ? spec.roundTurnFees : 0;
  const riskPerContract = stopDistancePts * mult + fees;

  const recommendedContracts =
    riskPerContract > 0 && maxDollarRisk > 0 ? Math.max(0, Math.floor(maxDollarRisk / riskPerContract + 1e-9)) : 0;
  const oneContractExceedsRisk = riskPerContract > maxDollarRisk;

  const quantity = Math.max(1, Math.round(input.quantityOverride ?? Math.max(1, recommendedContracts)));
  const totalRisk = riskPerContract * quantity;
  const totalRiskPct = capital > 0 ? (totalRisk / capital) * 100 : Infinity;

  let rewardPerContract: number | null = null;
  let totalReward: number | null = null;
  let rewardRatio: number | null = null;
  if (target !== null && target > 0) {
    const gross = Math.abs(target - entry) * mult;
    rewardPerContract = gross - fees;
    totalReward = rewardPerContract * quantity;
    rewardRatio = riskPerContract > 0 ? rewardPerContract / riskPerContract : null;
  }

  const notional = entry * mult * quantity;
  const effectiveLeverage = capital > 0 ? notional / capital : Infinity;
  const intradayMarginRequired = spec.intradayMargin * quantity;
  const maintenanceMarginRequired = spec.maintenanceMargin * quantity;
  const excessMargin = capital - maintenanceMarginRequired;
  const marginInsufficient = excessMargin < 0;
  const intradayInsufficient = capital < intradayMarginRequired;

  let liquidationPrice: number | null = null;
  if (mult > 0 && quantity > 0 && entry > 0) {
    const move = excessMargin / (mult * quantity);
    liquidationPrice = isLong ? entry - move : entry + move;
    if (liquidationPrice < 0) liquidationPrice = 0;
  }

  let stopToLiquidationPts: number | null = null;
  let stopBeyondLiquidation = false;
  if (liquidationPrice !== null) {
    stopToLiquidationPts = isLong ? stop - liquidationPrice : liquidationPrice - stop;
    stopBeyondLiquidation = stopToLiquidationPts <= 0;
  }

  // ── Safety guardrails ──
  const red: string[] = [];
  const yellow: string[] = [];
  if (errors.length) red.push(...errors);
  if (marginInsufficient)
    red.push(
      `Margin insufficient: capital $${fmt(capital)} < maintenance margin $${fmt(maintenanceMarginRequired)} for ${quantity} contract(s).`,
    );
  else if (intradayInsufficient)
    red.push(`Capital is below the intraday margin of $${fmt(intradayMarginRequired)}.`);
  if (!marginInsufficient && stopBeyondLiquidation)
    red.push('Stop-loss is beyond the estimated liquidation price — you would be liquidated before your stop is hit.');
  if (totalRiskPct > RISK_DANGER_PCT)
    red.push(`Risk if stopped out is ${totalRiskPct.toFixed(1)}% of capital (> ${RISK_DANGER_PCT}%).`);
  else if (totalRiskPct > RISK_SAFE_PCT)
    yellow.push(`Risk if stopped out is ${totalRiskPct.toFixed(1)}% of capital (> ${RISK_SAFE_PCT}%).`);
  if (oneContractExceedsRisk)
    yellow.push(`Even 1 contract risks $${fmt(riskPerContract)}, above your max risk of $${fmt(maxDollarRisk)}.`);
  if (recommendedContracts > 0 && quantity > recommendedContracts)
    yellow.push(`Quantity (${quantity}) exceeds the recommended ${recommendedContracts} contract(s).`);
  if (effectiveLeverage > LEVERAGE_WARN)
    yellow.push(`Effective leverage is ${effectiveLeverage.toFixed(1)}x (> ${LEVERAGE_WARN}x).`);
  if (
    !stopBeyondLiquidation &&
    stopToLiquidationPts !== null &&
    stopDistancePts > 0 &&
    stopToLiquidationPts / stopDistancePts < BUFFER_SAFE_RATIO
  )
    yellow.push('Tight buffer: liquidation sits less than one stop-distance beyond your stop.');
  if (rewardRatio !== null && rewardRatio < 1) yellow.push(`Reward-to-risk is below 1 : 1 (1 : ${rewardRatio.toFixed(2)}).`);

  const safety: Verdict = red.length ? 'red' : yellow.length ? 'yellow' : 'green';
  const safetyReasons = red.length
    ? [...red, ...yellow]
    : yellow.length
      ? yellow
      : [
          `Risk ${totalRiskPct.toFixed(2)}% of capital (≤ ${RISK_SAFE_PCT}%).`,
          `Stop is ${stopToLiquidationPts !== null ? fmt(stopToLiquidationPts) : '—'} pts before liquidation.`,
          `Effective leverage ${effectiveLeverage.toFixed(1)}x.`,
        ];

  return {
    valid: errors.length === 0,
    errors,
    maxDollarRisk,
    stopDistancePts,
    stopTicks,
    riskPerContract,
    recommendedContracts,
    oneContractExceedsRisk,
    quantity,
    totalRisk,
    totalRiskPct,
    rewardPerContract,
    totalReward,
    rewardRatio,
    notional,
    effectiveLeverage,
    intradayMarginRequired,
    maintenanceMarginRequired,
    excessMargin,
    marginInsufficient,
    intradayInsufficient,
    liquidationPrice,
    stopBeyondLiquidation,
    stopToLiquidationPts,
    safety,
    safetyReasons,
  };
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
