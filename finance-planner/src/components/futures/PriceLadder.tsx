import type { Direction } from '../../types';

interface Marker {
  key: 'liq' | 'stop' | 'entry' | 'target';
  label: string;
  price: number;
  color: string;
}

/**
 * Horizontal price ladder: Liquidation vs Stop vs Entry vs Take-Profit.
 * Low prices on the left. Shaded zones show the loss (entry→stop), profit (entry→target)
 * and forced-liquidation regions.
 */
export function PriceLadder({ direction, entry, stop, target, liquidation, format }: { direction: Direction; entry: number | null; stop: number | null; target: number | null; liquidation: number | null; format: (n: number) => string }) {
  const markers: Marker[] = [];
  if (liquidation !== null && Number.isFinite(liquidation)) markers.push({ key: 'liq', label: 'Liquidation', price: liquidation, color: 'var(--bad)' });
  if (stop) markers.push({ key: 'stop', label: 'Stop', price: stop, color: 'var(--warn)' });
  if (entry) markers.push({ key: 'entry', label: 'Entry', price: entry, color: 'var(--ink)' });
  if (target) markers.push({ key: 'target', label: 'Target', price: target, color: 'var(--good)' });
  if (markers.length < 2) return null;

  const prices = markers.map((m) => m.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.01 || 1;
  const min = lo - pad;
  const max = hi + pad;
  const pos = (p: number) => ((p - min) / (max - min)) * 100;

  /** Keep edge labels inside the track. */
  const align = (p: number) => ({ left: `${pos(p)}%`, transform: `translateX(${pos(p) < 12 ? '-15%' : pos(p) > 88 ? '-85%' : '-50%'})` });

  const sorted = [...markers].sort((a, b) => a.price - b.price);
  const zone = (a: number | null | undefined, b: number | null | undefined, cls: string, title: string) =>
    a && b ? (
      <div className={`absolute inset-y-0 ${cls}`} style={{ left: `${pos(Math.min(a, b))}%`, width: `${Math.abs(pos(b) - pos(a))}%` }} title={title} />
    ) : null;

  const liqBeyond = liquidation !== null ? (direction === 'long' ? { from: min, to: liquidation } : { from: liquidation, to: max }) : null;

  return (
    <figure className="rounded-xl border border-border p-3" aria-label="Price ladder">
      <figcaption className="mb-1 flex items-center justify-between text-xs font-medium text-ink-3">
        <span>Price ladder · {direction.toUpperCase()}</span>
        <span>low → high</span>
      </figcaption>
      <div className="relative h-[92px]">
        {/* Labels above (even) */}
        {sorted.map((m, i) =>
          i % 2 === 0 ? (
            <div key={m.key} className="absolute top-0 text-center whitespace-nowrap" style={align(m.price)}>
              <div className="text-[10px] font-semibold" style={{ color: m.color }}>{m.label}</div>
              <div className="tabular text-[11px] font-medium text-ink">{format(m.price)}</div>
            </div>
          ) : null,
        )}
        {/* Track */}
        <div className="absolute inset-x-0 top-[38px] h-4 overflow-hidden rounded-md bg-surface-2">
          {liqBeyond && zone(liqBeyond.from, liqBeyond.to, 'bg-[repeating-linear-gradient(135deg,var(--bad)_0_2px,transparent_2px_7px)] opacity-60', 'Forced liquidation zone')}
          {zone(entry, stop, 'bg-[var(--bad)] opacity-25', 'Loss zone (entry → stop)')}
          {zone(entry, target, 'bg-[var(--good)] opacity-25', 'Profit zone (entry → target)')}
        </div>
        {/* Ticks */}
        {sorted.map((m) => (
          <div key={m.key + 't'} className="absolute top-[32px] h-7 w-[3px] -translate-x-1/2 rounded-full" style={{ left: `${pos(m.price)}%`, background: m.color, boxShadow: '0 0 0 2px var(--surface)' }} />
        ))}
        {/* Labels below (odd) */}
        {sorted.map((m, i) =>
          i % 2 === 1 ? (
            <div key={m.key + 'b'} className="absolute top-[62px] text-center whitespace-nowrap" style={align(m.price)}>
              <div className="tabular text-[11px] font-medium text-ink">{format(m.price)}</div>
              <div className="text-[10px] font-semibold" style={{ color: m.color }}>{m.label}</div>
            </div>
          ) : null,
        )}
      </div>
    </figure>
  );
}
