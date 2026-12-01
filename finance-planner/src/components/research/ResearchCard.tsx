import { useState, type ReactNode } from 'react';
import { AlertTriangle, Calculator, ChevronDown, Newspaper, ShieldAlert, Target, TrendingUp } from 'lucide-react';
import type { AssetResearchCard } from '../../types';
import { Citations } from '../ui/Citations';
import { DataBadge } from '../ui/DataBadge';
import { cx } from '../ui/primitives';
import { fmtUsd } from '../../utils/finance';
import { getCompanyNews } from '../../services/marketDataService';
import { useMarketQuery } from '../../store/useAsync';

const TONE = { good: 'text-good', warn: 'text-warn', bad: 'text-bad', neutral: 'text-ink' } as const;

export function ResearchCard({ card, onTest }: { card: AssetResearchCard; onTest?: (card: AssetResearchCard) => void }) {
  const [open, setOpen] = useState(card.fitsSelectedRisk);
  const [newsOpen, setNewsOpen] = useState(false);

  return (
    <article className={cx('card flex flex-col p-4', !card.fitsSelectedRisk && 'opacity-80')}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight">{card.symbol}</h3>
            {card.fitsSelectedRisk ? (
              <span className="rounded-full bg-good-bg px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-good">Fits your risk</span>
            ) : (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-ink-3">Outside profile</span>
            )}
          </div>
          <div className="truncate text-sm text-ink-2">{card.name}</div>
          <div className="text-xs text-ink-3">{card.subtitle} · suits {card.riskFit.join(', ')}</div>
        </div>
      </header>
      <DataBadge status={card.status} fetchedAt={card.citations.find((c) => c.fetchedAt)?.fetchedAt ?? null} className="mt-2 self-start" />

      {card.warnings?.map((w) => (
        <div key={w} className="mt-2 flex items-start gap-1.5 rounded-lg bg-warn-bg px-2.5 py-1.5 text-xs text-warn">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />{w}
        </div>
      ))}

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
        {card.metrics.map((m) => (
          <div key={m.label} className="min-w-0">
            <dt className="text-[11px] leading-tight text-ink-3">{m.label}<sup className="ml-0.5 text-[9px] text-ink-3" title={card.citations[m.citationIndex]?.label}>[{m.citationIndex + 1}]</sup></dt>
            <dd className={cx('tabular text-sm font-semibold break-words', TONE[m.tone ?? 'neutral'])}>{m.value}</dd>
          </div>
        ))}
      </dl>

      <button type="button" className="mt-3 flex min-h-10 items-center justify-between rounded-lg bg-surface-2 px-3 text-sm font-semibold" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        “Why This Fits” thesis
        <ChevronDown className={cx('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-2 space-y-3 text-sm">
          <ThesisBlock icon={<TrendingUp className="h-4 w-4 text-good" />} title="1 · Bull case" items={card.thesis.bullCase} />
          <ThesisBlock icon={<ShieldAlert className="h-4 w-4 text-bad" />} title="2 · Key risks & downside triggers" items={card.thesis.risks} />
          <ThesisBlock icon={<Target className="h-4 w-4 text-accent" />} title="3 · Position sizing suggestion" items={card.thesis.sizing} />
        </div>
      )}

      {card.assetClass === 'stocks' && (
        <div className="mt-3">
          <button type="button" className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-ink-2 hover:text-ink" onClick={() => setNewsOpen((o) => !o)} aria-expanded={newsOpen}>
            <Newspaper className="h-3.5 w-3.5" /> {newsOpen ? 'Hide' : 'Show'} recent headlines
          </button>
          {newsOpen && <Headlines symbol={card.symbol} />}
        </div>
      )}

      <div className="mt-auto space-y-3 pt-3">
        <Citations citations={card.citations} />
        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-xs text-ink-3">{card.assetClass === 'futures' ? 'Futures capital' : 'Suggested max'}: <b className="tabular text-ink">{fmtUsd(card.suggestedAllocation)}</b></span>
          {card.assetClass === 'futures' && onTest && (
            <button type="button" className="btn btn-primary !min-h-9 text-xs" onClick={() => onTest(card)}>
              <Calculator className="h-3.5 w-3.5" /> Test in Calculator
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ThesisBlock({ icon, title, items }: { icon: ReactNode; title: string; items: string[] }) {
  return (
    <section>
      <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-2 uppercase">{icon}{title}</h4>
      <ul className="space-y-1 pl-1">
        {items.map((t) => (
          <li key={t} className="flex gap-2 text-ink-2"><span aria-hidden className="text-ink-3">–</span><span>{t}</span></li>
        ))}
      </ul>
    </section>
  );
}

function Headlines({ symbol }: { symbol: string }) {
  const { data, loading } = useMarketQuery((force) => getCompanyNews(symbol, { force }), [symbol]);
  if (loading && !data) return <p className="mt-2 text-xs text-ink-3">Loading headlines…</p>;
  if (!data) return null;
  return (
    <div className="mt-2 space-y-2">
      <DataBadge status={data.status} fetchedAt={data.fetchedAt} reason={data.reason} />
      {data.data.length === 0 && <p className="text-xs text-ink-3">No company news in the last 7 days.</p>}
      <ul className="space-y-2">
        {data.data.map((n) => (
          <li key={n.id} className="text-sm">
            <a href={n.url} target="_blank" rel="noreferrer noopener" className="font-medium text-ink underline-offset-2 hover:underline">{n.headline}</a>
            <div className="text-[11px] text-ink-3">{n.source} · {new Date(n.datetime * 1000).toLocaleString()}</div>
          </li>
        ))}
      </ul>
      <Citations citations={[data.citation]} />
    </div>
  );
}
