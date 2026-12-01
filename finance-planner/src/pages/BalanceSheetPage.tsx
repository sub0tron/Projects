import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, Collapsible, Field, Modal, NumberInput, Stat, cx } from '../components/ui/primitives';
import { DataBadge } from '../components/ui/DataBadge';
import { useFinance } from '../store/FinanceContext';
import { useMarket } from '../store/MarketContext';
import { useBalanceSheet } from '../store/derived';
import { payLiability, remove, upsert } from '../store/actions';
import { fmtDate, fmtMoney, uid } from '../utils/finance';
import type { BalanceSheetLine, Liability, LiabilityKind, PhysicalAsset, PhysicalAssetCategory } from '../types';
import { currencySymbol } from '../utils/currency';

function Section({ title, lines, total, onDelete, onEdit }: { title: string; lines: BalanceSheetLine[]; total: number; onDelete?: (id: string) => void; onEdit?: (id: string) => void }) {
  return (
    <div>
      <div className="flex items-center justify-between py-1.5 text-xs font-semibold tracking-wide text-ink-3 uppercase">
        <span>{title}</span>
        <span className="tabular">{fmtMoney(total)}</span>
      </div>
      <ul className="divide-y divide-border">
        {lines.length === 0 && <li className="py-2 text-sm text-ink-3">None</li>}
        {lines.map((l) => (
          <li key={l.id} className="group flex items-center justify-between gap-2 py-2">
            <button type="button" className="min-w-0 text-left" onClick={() => onEdit?.(l.id)} disabled={!onEdit}>
              <div className="truncate text-sm font-medium">{l.label}</div>
              {l.note && <div className="truncate text-xs text-ink-3">{l.note}</div>}
            </button>
            <div className="flex items-center gap-1">
              <span className="tabular text-sm">{fmtMoney(l.amount)}</span>
              {onDelete && (
                <button type="button" className="btn btn-ghost !min-h-7 !border-0 !px-1.5 opacity-60 hover:opacity-100" aria-label={`Remove ${l.label}`} onClick={() => confirm(`Remove ${l.label}?`) && onDelete(l.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BalanceSheetPage() {
  const { state, dispatch } = useFinance();
  const { lookup } = useMarket();
  const bs = useBalanceSheet();
  const [assetOpen, setAssetOpen] = useState<PhysicalAsset | null>(null);
  const [liabOpen, setLiabOpen] = useState<Liability | null>(null);
  const [payOpen, setPayOpen] = useState<Liability | null>(null);
  const [payAmt, setPayAmt] = useState<number | null>(null);

  const history = [...state.netWorthHistory];
  const liveStatus = lookup ? (Object.values(lookup.statuses).includes('sample') ? 'sample' : 'live') : 'sample';

  const assetsCol = (
    <Card title="Assets" subtitle="What you own" action={<span className="tabular text-lg font-semibold">{fmtMoney(bs.assets.total)}</span>}>
      <div className="space-y-3">
        <Section title="Cash & equivalents" lines={bs.assets.cash} total={bs.assets.totalCash} />
        <Section title="Investments (marked to market)" lines={bs.assets.investments} total={bs.assets.totalInvestments} />
        <Section
          title="Physical assets"
          lines={bs.assets.physical}
          total={bs.assets.totalPhysical}
          onDelete={(id) => dispatch((s) => remove(s, 'physicalAssets', id))}
          onEdit={(id) => setAssetOpen(state.physicalAssets.find((p) => p.id === id) ?? null)}
        />
        <button type="button" className="btn btn-ghost w-full" onClick={() => setAssetOpen({ id: uid('pa'), name: '', category: 'other', value: 0 })}>
          <Plus className="h-4 w-4" /> Add physical asset
        </button>
      </div>
    </Card>
  );

  const liabCol = (
    <Card title="Liabilities" subtitle="What you owe" action={<span className="tabular text-lg font-semibold">{fmtMoney(bs.liabilities.total)}</span>}>
      <div className="space-y-3">
        <Section
          title="Current (due ≤ 1 month)"
          lines={bs.liabilities.current}
          total={bs.liabilities.totalCurrent}
          onEdit={(id) => { const l = state.liabilities.find((x) => x.id === id); if (l) setLiabOpen(l); }}
        />
        <Section
          title="Long-term debt"
          lines={bs.liabilities.longTerm}
          total={bs.liabilities.totalLongTerm}
          onDelete={(id) => dispatch((s) => remove(s, 'liabilities', id))}
          onEdit={(id) => setLiabOpen(state.liabilities.find((x) => x.id === id) ?? null)}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={() => setLiabOpen({ id: uid('l'), name: '', kind: 'credit-card', balance: 0 })}>
            <Plus className="h-4 w-4" /> Add liability
          </button>
        </div>
        {state.liabilities.filter((l) => l.balance > 0).length > 0 && (
          <Collapsible title="Make a payment">
            <ul className="space-y-1.5">
              {state.liabilities.filter((l) => l.balance > 0).map((l) => (
                <li key={l.id} className="flex items-center justify-between text-sm">
                  <span>{l.name}</span>
                  <button type="button" className="btn btn-ghost !min-h-8 text-xs" onClick={() => { setPayOpen(l); setPayAmt(l.minPayment ?? null); }}>Pay</button>
                </li>
              ))}
            </ul>
          </Collapsible>
        )}
      </div>
    </Card>
  );

  return (
    <div className="space-y-4 md:space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Stat label="Owner’s equity (net worth)" value={fmtMoney(bs.equity.netWorth)} sub={`Assets ${fmtMoney(bs.assets.total)} − Liabilities ${fmtMoney(bs.liabilities.total)}`} big tone={bs.equity.netWorth < 0 ? 'bad' : undefined} />
          <DataBadge status={liveStatus} fetchedAt={lookup?.fetchedAt ?? null} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3">
          <Stat label="Working capital" value={fmtMoney(bs.equity.workingCapital)} sub="Cash − current liabilities" tone={bs.equity.workingCapital < 0 ? 'bad' : undefined} />
          <Stat label="Current ratio" value={bs.equity.currentRatio === null ? '—' : `${bs.equity.currentRatio.toFixed(2)}x`} sub="> 1.5x is healthy" tone={bs.equity.currentRatio !== null && bs.equity.currentRatio < 1 ? 'bad' : undefined} />
          <Stat label="Debt-to-assets" value={bs.equity.debtToAssets === null ? '—' : `${(bs.equity.debtToAssets * 100).toFixed(1)}%`} sub="< 40% is healthy" tone={bs.equity.debtToAssets !== null && bs.equity.debtToAssets > 0.5 ? 'warn' : undefined} />
        </div>
      </Card>

      {/* Side-by-side on desktop, stacked on mobile */}
      <div className="grid gap-4 md:grid-cols-2 md:gap-5">
        {assetsCol}
        {liabCol}
      </div>

      <Card title="Net worth over time" subtitle={`${history.length} snapshots · a snapshot is recorded automatically each day you open the app`}>
        {history.length < 2 ? (
          <p className="text-sm text-ink-3">Not enough history yet.</p>
        ) : (
          <div className="h-64 md:h-72" role="img" aria-label="Net worth area chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="nw" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--s1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--s1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" strokeDasharray="0" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d, { month: 'short', year: '2-digit' })} stroke="var(--ink-3)" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tickFormatter={(v) => fmtMoney(v, { compact: true })} stroke="var(--ink-3)" fontSize={11} tickLine={false} axisLine={false} width={56} />
                <Tooltip
                  cursor={{ stroke: 'var(--ink-3)', strokeWidth: 1 }}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--ink)', fontSize: 12 }}
                  labelFormatter={(d) => fmtDate(String(d))}
                  formatter={(v, name) => [fmtMoney(Number(v)), name === 'netWorth' ? 'Net worth' : String(name)]}
                />
                <Area type="monotone" dataKey="netWorth" stroke="var(--s1)" strokeWidth={2} fill="url(#nw)" activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
        <Collapsible title="Snapshot table">
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-ink-3"><tr><th className="py-1 text-left">Date</th><th className="text-right">Assets</th><th className="text-right">Liabilities</th><th className="text-right">Net worth</th></tr></thead>
              <tbody className="tabular divide-y divide-border">
                {[...history].reverse().map((h) => (
                  <tr key={h.date}><td className="py-1">{fmtDate(h.date)}</td><td className="text-right">{fmtMoney(h.assets)}</td><td className="text-right">{fmtMoney(h.liabilities)}</td><td className="text-right font-medium">{fmtMoney(h.netWorth)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Collapsible>
      </Card>

      <AssetModal item={assetOpen} onClose={() => setAssetOpen(null)} onSave={(a) => dispatch((s) => upsert(s, 'physicalAssets', a))} />
      <LiabilityModal item={liabOpen} onClose={() => setLiabOpen(null)} onSave={(l) => dispatch((s) => upsert(s, 'liabilities', l))} />
      <Modal
        open={!!payOpen}
        onClose={() => setPayOpen(null)}
        title={`Pay ${payOpen?.name ?? ''}`}
        footer={<button type="button" className="btn btn-primary w-full" disabled={!payAmt || payAmt <= 0} onClick={() => { dispatch((s) => payLiability(s, payOpen!.id, payAmt!)); setPayOpen(null); }}>Pay {payAmt ? fmtMoney(payAmt) : ''}</button>}
      >
        <Field label="Amount" hint={`Balance ${fmtMoney(payOpen?.balance ?? 0)} · paid from your primary account & Fixed Bills bucket`}>
          <NumberInput prefix={currencySymbol()} value={payAmt} onChange={setPayAmt} />
        </Field>
      </Modal>
    </div>
  );
}

function AssetModal({ item, onClose, onSave }: { item: PhysicalAsset | null; onClose: () => void; onSave: (a: PhysicalAsset) => void }) {
  const [a, setA] = useState<PhysicalAsset | null>(item);
  if (item && a?.id !== item.id) setA(item);
  if (!item || !a) return null;
  return (
    <Modal open onClose={onClose} title={a.name ? `Edit ${a.name}` : 'Add physical asset'} footer={<button type="button" className="btn btn-primary w-full" disabled={!a.name.trim()} onClick={() => { onSave(a); onClose(); }}>Save</button>}>
      <div className="grid gap-3">
        <Field label="Name"><input className="input" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} placeholder="e.g. 2019 Honda Civic" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className="input" value={a.category} onChange={(e) => setA({ ...a, category: e.target.value as PhysicalAssetCategory })}>
              <option value="vehicle">Vehicle</option><option value="real-estate">Real estate</option><option value="electronics">Electronics</option><option value="collectible">Collectible</option><option value="other">Other</option>
            </select>
          </Field>
          <Field label="Current market value"><NumberInput prefix={currencySymbol()} value={a.value} onChange={(v) => setA({ ...a, value: v ?? 0 })} /></Field>
        </div>
      </div>
    </Modal>
  );
}

function LiabilityModal({ item, onClose, onSave }: { item: Liability | null; onClose: () => void; onSave: (l: Liability) => void }) {
  const [l, setL] = useState<Liability | null>(item);
  if (item && l?.id !== item.id) setL(item);
  if (!item || !l) return null;
  const kinds: [LiabilityKind, string][] = [['credit-card', 'Credit card'], ['loan', 'Loan'], ['mortgage', 'Mortgage'], ['obligation', 'Other obligation']];
  return (
    <Modal open onClose={onClose} title={l.name ? `Edit ${l.name}` : 'Add liability'} footer={<button type="button" className="btn btn-primary w-full" disabled={!l.name.trim()} onClick={() => { onSave(l); onClose(); }}>Save</button>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" className="col-span-2"><input className="input" value={l.name} onChange={(e) => setL({ ...l, name: e.target.value })} placeholder="e.g. Visa card" /></Field>
        <Field label="Type">
          <select className="input" value={l.kind} onChange={(e) => setL({ ...l, kind: e.target.value as LiabilityKind })}>
            {kinds.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </Field>
        <Field label="Balance owed"><NumberInput prefix={currencySymbol()} value={l.balance} onChange={(v) => setL({ ...l, balance: v ?? 0 })} /></Field>
        <Field label="APR"><NumberInput suffix="%" value={l.apr ?? null} onChange={(v) => setL({ ...l, apr: v ?? undefined })} /></Field>
        <Field label="Min. payment"><NumberInput prefix={currencySymbol()} value={l.minPayment ?? null} onChange={(v) => setL({ ...l, minPayment: v ?? undefined })} /></Field>
        <Field label="Due day of month" className={cx('col-span-2')}><NumberInput value={l.dueDay ?? null} onChange={(v) => setL({ ...l, dueDay: v ? Math.min(31, Math.max(1, Math.round(v))) : undefined })} /></Field>
      </div>
    </Modal>
  );
}
