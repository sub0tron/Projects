import { useEffect, useId, useState, type ReactNode } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, ChevronDown, X } from 'lucide-react';
import type { Verdict } from '../../types';

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ');
}

export const seriesColor = (slot: number) => `var(--s${(Math.abs(slot) % 8) + 1})`;

export function Card({ children, className, title, action, subtitle }: { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('card p-4 md:p-5', className)}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone, big }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad'; big?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-medium text-ink-3">{label}</div>
      <div
        className={cx(
          'tabular truncate font-semibold tracking-tight',
          big ? 'text-3xl md:text-4xl' : 'text-lg md:text-xl',
          tone === 'good' && 'text-good',
          tone === 'warn' && 'text-warn',
          tone === 'bad' && 'text-bad',
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-ink-3">{sub}</div>}
    </div>
  );
}

export function ProgressBar({ value, color = 'var(--accent)', className, label }: { value: number; color?: string; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

const VERDICT_STYLE: Record<Verdict, { cls: string; Icon: typeof CheckCircle2; label: string }> = {
  green: { cls: 'bg-good-bg text-good border-good/40', Icon: CheckCircle2, label: 'Safe' },
  yellow: { cls: 'bg-warn-bg text-warn border-warn/40', Icon: AlertTriangle, label: 'Caution' },
  red: { cls: 'bg-bad-bg text-bad border-bad/40', Icon: AlertOctagon, label: 'Danger' },
};

export function VerdictBanner({ verdict, title, children, reasons }: { verdict: Verdict; title: ReactNode; children?: ReactNode; reasons?: string[] }) {
  const { cls, Icon, label } = VERDICT_STYLE[verdict];
  return (
    <div className={cx('rounded-xl border p-3.5', cls)} role="status">
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            <span className="sr-only">{label}: </span>
            {title}
          </div>
          {children && <div className="mt-1 text-sm text-ink-2">{children}</div>}
          {reasons && reasons.length > 0 && (
            <ul className="mt-1.5 space-y-1 text-sm text-ink-2">
              {reasons.map((r) => (
                <li key={r} className="flex gap-1.5">
                  <span aria-hidden>•</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export function VerdictPill({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  const { cls, Icon, label } = VERDICT_STYLE[verdict];
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold', cls)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {children ?? label}
    </span>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md', ariaLabel }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md'; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex w-full rounded-xl border border-border bg-surface-2 p-1 md:w-auto">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-lg font-semibold whitespace-nowrap transition-colors md:flex-none',
            size === 'sm' ? 'min-h-8 px-2.5 text-xs' : 'min-h-10 px-3.5 text-sm md:min-h-8',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: ReactNode; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-xs font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}

/** Numeric input that keeps a local string so users can type "1." or clear the field. */
export function NumberInput({ value, onChange, step, min, prefix, suffix, className, ariaLabel, placeholder }: { value: number | null; onChange: (n: number | null) => void; step?: number; min?: number; prefix?: string; suffix?: string; className?: string; ariaLabel?: string; placeholder?: string }) {
  const [text, setText] = useState(value === null || Number.isNaN(value) ? '' : String(value));
  useEffect(() => {
    const parsed = text === '' ? null : Number(text);
    if (parsed !== value) setText(value === null || Number.isNaN(value) ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cx('relative', className)}>
      {prefix && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3">{prefix}</span>}
      <input
        className={cx('input tabular', prefix && 'pl-7', suffix && 'pr-10')}
        inputMode="decimal"
        type="text"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={text}
        step={step}
        min={min}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9.\-]/g, '');
          setText(t);
          if (t === '' || t === '-' || t === '.') onChange(null);
          else if (!Number.isNaN(Number(t))) onChange(Number(t));
        }}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-ink-3">{suffix}</span>}
    </div>
  );
}

/** Bottom sheet on mobile, centered dialog on desktop. */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx('card animate-slide-up relative flex max-h-[92dvh] w-full flex-col rounded-b-none md:animate-fade-in md:rounded-2xl', wide ? 'md:max-w-2xl' : 'md:max-w-lg')}>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border md:hidden" aria-hidden />
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
          <h2 id={id} className="text-base font-semibold">{title}</h2>
          <button type="button" className="btn btn-ghost !min-h-9 !px-2" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="overflow-y-auto px-4 py-4 md:px-5">{children}</div>
        {footer && <footer className="safe-bottom flex gap-2 border-t border-border px-4 py-3 md:px-5">{footer}</footer>}
      </div>
    </div>
  );
}

/** Collapsible section — used for dense tables on mobile. */
export function Collapsible({ title, children, defaultOpen = false, right }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-border">
      <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-semibold" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex-1">{title}</span>
        {right}
        <ChevronDown className={cx('h-4 w-4 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="border-t border-border px-3 py-3">{children}</div>}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-4 py-8 text-center">
      {icon && <div className="mb-2 text-ink-3">{icon}</div>}
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-3">{children}</div>}
    </div>
  );
}

export function Delta({ value, suffix = '%', digits = 2 }: { value: number | null | undefined; suffix?: string; digits?: number }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className="text-ink-3">—</span>;
  const up = value > 0;
  const flat = value === 0;
  return (
    <span className={cx('tabular font-medium', flat ? 'text-ink-3' : up ? 'text-good' : 'text-bad')}>
      {up ? '▲' : flat ? '' : '▼'} {Math.abs(value).toFixed(digits)}
      {suffix}
    </span>
  );
}
