import { useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import type { Citation } from '../../types';
import { cx } from './primitives';

const PROVIDER_LABEL: Record<Citation['provider'], string> = {
  coingecko: 'CoinGecko',
  finnhub: 'Finnhub',
  fred: 'FRED',
  exchangerate: 'ExchangeRate-API',
  cme: 'CME Group',
  news: 'News',
};

function stamp(c: Citation): string {
  if (c.status === 'sample' || !c.fetchedAt) return 'Sample data — not fetched';
  return `Fetched ${new Date(c.fetchedAt).toLocaleString()}${c.status === 'stale' ? ' (last known)' : ''}`;
}

/** Clickable "Sources & Citations" badges with exact source, link and fetch timestamp. */
export function Citations({ citations, className, defaultOpen = false }: { citations: Citation[]; className?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const unique = citations.filter((c, i, arr) => arr.findIndex((x) => x.label === c.label && x.url === c.url) === i);
  return (
    <div className={cx('text-xs', className)}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-ink-2 hover:text-ink">
        <BookOpen className="h-3.5 w-3.5" aria-hidden />
        Sources & Citations ({unique.length})
      </button>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {unique.map((c) => (
          <a
            key={c.label + c.url}
            href={c.url}
            target="_blank"
            rel="noreferrer noopener"
            title={`${c.label}\n${stamp(c)}${c.endpoint ? `\n${c.endpoint}` : ''}`}
            className={cx(
              'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-medium hover:bg-surface-2',
              c.status === 'sample' ? 'border-border text-ink-3' : c.status === 'stale' ? 'border-warn/40 text-warn' : 'border-good/40 text-good',
            )}
          >
            {PROVIDER_LABEL[c.provider]}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ))}
      </div>
      {open && (
        <ul className="mt-2 space-y-2 rounded-lg border border-border bg-surface-2 p-2.5">
          {unique.map((c) => (
            <li key={c.label + c.url} className="min-w-0">
              <a href={c.url} target="_blank" rel="noreferrer noopener" className="font-semibold text-ink underline-offset-2 hover:underline">
                {c.label}
              </a>
              <div className="text-ink-3">{stamp(c)}</div>
              {c.endpoint && <div className="font-mono break-all text-[10.5px] text-ink-3">{c.endpoint}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
