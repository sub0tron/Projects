import { describe, expect, it } from 'vitest';
import { calcFutures } from '../utils/futuresMath';
import { getSpec } from '../data/futuresSpecs';
import type { FuturesCalcInput } from '../types';

const base = (patch: Partial<FuturesCalcInput> = {}): FuturesCalcInput => ({
  spec: getSpec('MES'),
  capital: 5000,
  direction: 'long',
  entry: 6000,
  stop: 5990,
  target: 6030,
  riskMode: 'percent',
  riskPercent: 2,
  riskDollar: 0,
  quantityOverride: null,
  includeFees: false,
  ...patch,
});

describe('calcFutures', () => {
  it('sizes /MES by max risk: floor($100 / (10pts × $5)) = 2', () => {
    const o = calcFutures(base());
    expect(o.maxDollarRisk).toBe(100);
    expect(o.stopDistancePts).toBe(10);
    expect(o.stopTicks).toBe(40);
    expect(o.riskPerContract).toBe(50);
    expect(o.recommendedContracts).toBe(2);
    expect(o.quantity).toBe(2);
    expect(o.totalRisk).toBe(100);
    expect(o.rewardRatio).toBe(3);
  });

  it('computes notional, leverage and liquidation for a long', () => {
    const o = calcFutures(base());
    expect(o.notional).toBe(6000 * 5 * 2); // 60,000
    expect(o.effectiveLeverage).toBe(12);
    expect(o.maintenanceMarginRequired).toBe(3000);
    expect(o.excessMargin).toBe(2000);
    // 6000 − 2000 / (5 × 2) = 5800
    expect(o.liquidationPrice).toBe(5800);
    expect(o.stopBeyondLiquidation).toBe(false);
  });

  it('mirrors liquidation for a short', () => {
    const o = calcFutures(base({ direction: 'short', stop: 6010, target: 5970 }));
    expect(o.liquidationPrice).toBe(6200);
    expect(o.valid).toBe(true);
  });

  it('flags red when the stop sits beyond liquidation', () => {
    const o = calcFutures(base({ stop: 5700, riskPercent: 10, quantityOverride: 2 }));
    expect(o.liquidationPrice).toBe(5800);
    expect(o.stopBeyondLiquidation).toBe(true);
    expect(o.safety).toBe('red');
  });

  it('flags red when capital is below maintenance margin', () => {
    const o = calcFutures(base({ capital: 1000, quantityOverride: 1 }));
    expect(o.marginInsufficient).toBe(true);
    expect(o.safety).toBe('red');
  });

  it('warns when even one contract exceeds max risk', () => {
    const o = calcFutures(base({ spec: getSpec('ES'), capital: 30000, riskPercent: 1, stop: 5980 }));
    // $300 max risk; 20pts × $50 = $1,000 per contract
    expect(o.recommendedContracts).toBe(0);
    expect(o.oneContractExceedsRisk).toBe(true);
    expect(o.quantity).toBe(1);
  });

  it('includes round-turn fees in risk per contract', () => {
    const o = calcFutures(base({ includeFees: true }));
    expect(o.riskPerContract).toBeCloseTo(51.24);
    expect(o.recommendedContracts).toBe(1);
  });

  it('rejects a long stop above entry', () => {
    const o = calcFutures(base({ stop: 6010 }));
    expect(o.valid).toBe(false);
    expect(o.safety).toBe('red');
  });

  it('green when risk ≤ 2%, leverage modest and buffer wide', () => {
    const o = calcFutures(base({ spec: getSpec('MCL'), capital: 5000, entry: 62, stop: 61.5, target: 63.5, riskPercent: 1 }));
    // risk/contract = 0.5 × 100 = $50 → 1 contract; notional 6,200 → 1.24x
    expect(o.recommendedContracts).toBe(1);
    expect(o.safety).toBe('green');
  });

  it('uses tick values from CME specs', () => {
    expect(getSpec('MES').tickValue).toBe(1.25);
    expect(getSpec('MNQ').tickValue).toBe(0.5);
    expect(getSpec('MGC').tickValue).toBe(1);
    expect(getSpec('MCL').tickValue).toBe(1);
    expect(getSpec('MBT').tickValue).toBe(0.5);
    expect(getSpec('MSL').tickValue).toBe(1.25);
  });
});
