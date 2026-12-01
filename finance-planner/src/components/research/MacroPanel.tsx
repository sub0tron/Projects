import type { FredSeriesId, FredSeries, MarketResult } from '../../types';
import { Card } from '../ui/primitives';
import { DataBadge, worstStatus } from '../ui/DataBadge';
import { Citations } from '../ui/Citations';
import { cpiYoY, latestFred } from '../../services/marketDataService';
import { fmtDate } from '../../utils/finance';

const LABELS: Record<FredSeriesId, string> = { FEDFUNDS: 'Fed Funds Rate', CPIAUCSL: 'CPI Inflation (YoY)', DGS10: '10Y Treasury', UNRATE: 'Unemployment' };

export function MacroPanel({ data }: { data: Record<FredSeriesId, MarketResult<FredSeries>> | null }) {
  if (!data) return <Card title="Macro catalysts (FRED)"><p className="text-sm text-ink-3">Loading…</p></Card>;
  const ids = Object.keys(LABELS) as FredSeriesId[];
  const status = worstStatus(ids.map((i) => data[i].status));
  const fetched = Math.min(...ids.map((i) => data[i].fetchedAt ?? Infinity));
  return (
    <Card title="Macro catalysts · Federal Reserve FRED" subtitle="Rates & inflation drive index, gold, oil and crypto futures" action={<DataBadge status={status} fetchedAt={Number.isFinite(fetched) ? fetched : null} reason={ids.map((i) => data[i].reason).find(Boolean)} />}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ids.map((id) => {
          const s = data[id].data;
          const l = latestFred(s);
          const value = id === 'CPIAUCSL' ? cpiYoY(s) : l.value;
          const change = id === 'CPIAUCSL' ? null : l.change;
          return (
            <a key={id} href={data[id].citation.url} target="_blank" rel="noreferrer" className="rounded-xl border border-border p-3 hover:bg-surface-2">
              <div className="text-[11px] font-medium text-ink-3">{LABELS[id]} <span className="font-mono">{id}</span></div>
              <div className="tabular text-xl font-bold">{value !== null ? `${value.toFixed(2)}%` : '—'}</div>
              <div className="tabular text-[11px] text-ink-3">
                {change !== null && <span className={change > 0 ? 'text-warn' : change < 0 ? 'text-good' : ''}>{change > 0 ? '▲' : change < 0 ? '▼' : '■'} {Math.abs(change).toFixed(2)} · </span>}
                {l.date ? fmtDate(l.date, { month: 'short', day: id === 'DGS10' ? 'numeric' : undefined, year: 'numeric' }) : ''}
              </div>
            </a>
          );
        })}
      </div>
      <Citations className="mt-3" citations={ids.map((i) => data[i].citation)} />
    </Card>
  );
}
