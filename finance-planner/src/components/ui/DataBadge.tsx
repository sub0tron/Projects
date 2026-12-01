import { useEffect, useState } from 'react';
import { CloudOff, Database, KeyRound, Radio } from 'lucide-react';
import type { DataStatus } from '../../types';
import { timeAgo } from '../../utils/finance';
import { cx } from './primitives';

/** "Live Data • Updated 2m ago" vs "Sample Data • Add API Key for Live Feed". */
export function DataBadge({ status, fetchedAt, reason, className }: { status: DataStatus; fetchedAt: number | null; reason?: string; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const cfg = {
    live: { Icon: Radio, cls: 'border-good/40 text-good bg-good-bg', text: `Live Data • Updated ${timeAgo(fetchedAt)}` },
    cached: { Icon: Database, cls: 'border-good/40 text-good bg-good-bg', text: `Cached • ${timeAgo(fetchedAt)}` },
    stale: { Icon: CloudOff, cls: 'border-warn/40 text-warn bg-warn-bg', text: `Last known • ${timeAgo(fetchedAt)}` },
    sample: { Icon: KeyRound, cls: 'border-border text-ink-3 bg-surface-2', text: 'Sample Data • Add API Key for Live Feed' },
  }[status];
  return (
    <span title={reason} className={cx('inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[11px] font-medium', cfg.cls, className)}>
      <cfg.Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{cfg.text}</span>
    </span>
  );
}

/** Pick the "worst" status from a set (sample < stale < live) for an aggregate badge. */
export function worstStatus(statuses: DataStatus[]): DataStatus {
  if (statuses.includes('sample')) return 'sample';
  if (statuses.includes('stale')) return 'stale';
  if (statuses.includes('cached')) return 'cached';
  return 'live';
}
