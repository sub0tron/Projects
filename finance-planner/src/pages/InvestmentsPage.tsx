import { useMemo, useState } from 'react';
import { Briefcase, Plus, Trash2 } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, Delta, Empty, Field, Modal, NumberInput, Segmented, Stat, cx, seriesColor } from '../components/ui/primitives';
import { DataBadge, worstStatus } from '../components/ui/DataBadge';
import { Citations } from '../components/ui/Citations';
import { useFinance } from '../store/FinanceContext';
import { useMarket } from '../store/MarketContext';
import { buyHolding, remove } from '../store/actions';
import { bucketByRole, fmtMoney, fmtNum, fmtPct, fmtUsd, holdingValue } from '../utils/finance';
import { getHomeCurrency } from '../utils/currency';
import type { AssetType, DataStatus, Holding } from '../types';

const TYPE_SLOT: Record<AssetType, number> = { etf: 0, stock: 1, crypto: 2 };
const TYPE_LABEL: Record<AssetType, string> = { etf: 'ETFs', stock: 'Stocks', crypto: 'Crypto' };

export const COIN_IDS: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', ADA: 'cardano', XRP: 'ripple', DOGE: 'dogecoin', LINK: 'chainlink',
  AVAX: 'avalanche-2', DOT: 'polkadot', LTC: 'litecoin', BNB: 'binancecoin', TRX: 'tron', XLM: 'stellar', ATOM: 'cosmos',
};

export function InvestmentsPage() {
  const { state, dispatch } = useFinance();
  const { lookup, loading, usdToHome } = useMarket();
  const home = getHomeCurrency();
  const usdTag = home === 'USD' ? '' : ' (USD)';
  const [addOpen, setAddOpen] = useState(false);
  const prices = lookup?.prices ?? {};

  const rows = useMemo(
    () =>
      state.holdings.map((h) => {
        const key = h.assetType === 'crypto' ? h.coinGeckoId ?? h.symbol.toLowerCase() : h.symbol.toUpperCase();
        const v = holdingValue(h, prices); // USD
        const cost = h.quantity * h.avgPrice * usdToHome;
        const valueHome = v.value * usdToHome;
        return { h, key, price: v.price, live: v.live, value: valueHome, cost, pl: valueHome - cost, plPct: cost > 0 ? ((valueHome - cost) / cost) * 100 : 0, change: lookup?.change24h[key] ?? null, status: (lookup?.statuses[key] ?? 'sample') as DataStatus };
      }),
    [state.holdings, prices, lookup, usdToHome],
  );
  const invested = rows.reduce((s, r) => s + r.cost, 0);
  const value = rows.reduce((s, r) => s + r.value, 0);
  const pl = value - invested;
  const byType = (['etf', 'stock', 'crypto'] as AssetType[])
    .map((t) => ({ type: t, name: TYPE_LABEL[t], value: rows.filter((r) => r.h.assetType === t).reduce((s, r) => s + r.value, 0) }))
    .filter((d) => d.value > 0);
  const invBucket = bucketByRole(state.buckets, 'investments');
  const status = worstStatus(rows.map((r) => r.status));

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <DataBadge status={status} fetchedAt={lookup?.fetchedAt ?? null} />
        <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add / buy holding</button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><Stat label="Current value" value={fmtMoney(value)} /></div>
        <div className="card p-4"><Stat label="Total invested" value={fmtMoney(invested)} /></div>
        <div className="card p-4"><Stat label="Unrealized P/L" value={fmtMoney(pl, { sign: true })} sub={fmtPct(invested ? (pl / invested) * 100 : 0, 2, true)} tone={pl >= 0 ? 'good' : 'bad'} /></div>
        <div className="card p-4"><Stat label="Investments bucket" value={fmtMoney(invBucket?.balance ?? 0)} sub="Cash ready to deploy" /></div>
      </div>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-3">
        <Card title="Asset allocation" subtitle="By asset type, at current prices">
          {byType.length === 0 ? (
            <Empty title="No holdings" />
          ) : (
            <>
              <div className="relative h-52" role="img" aria-label="Asset allocation donut chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byType} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
                      {byType.map((d) => <Cell key={d.type} fill={seriesColor(TYPE_SLOT[d.type])} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--ink)', fontSize: 12 }} formatter={(v) => [`${fmtMoney(Number(v))} · ${((Number(v) / value) * 100).toFixed(1)}%`, '']} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs text-ink-3">Total</span>
                  <span className="tabular text-lg font-bold">{fmtMoney(value, { compact: true })}</span>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {byType.map((d) => (
                  <li key={d.type} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(TYPE_SLOT[d.type]) }} />{d.name}</span>
                    <span className="tabular text-ink-2">{fmtMoney(d.value)} · {((d.value / value) * 100).toFixed(1)}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card className="lg:col-span-2" title="Holdings" subtitle={loading ? 'Refreshing prices…' : `${rows.length} positions`}>
          {rows.length === 0 ? (
            <Empty icon={<Briefcase className="h-8 w-8" />} title="No holdings yet">Add a stock, ETF or coin to track live value.</Empty>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="text-xs text-ink-3">
                    <tr className="border-b border-border">
                      <th className="py-2 text-left font-medium">Asset</th>
                      <th className="text-right font-medium">Qty</th>
                      <th className="text-right font-medium">Avg cost{usdTag}</th>
                      <th className="text-right font-medium">Price{usdTag}</th>
                      <th className="text-right font-medium">24h</th>
                      <th className="text-right font-medium">Value</th>
                      <th className="text-right font-medium">P/L</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-border">
                    {rows.map((r) => (
                      <tr key={r.h.id}>
                        <td className="py-2">
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(TYPE_SLOT[r.h.assetType]) }} />
                            <div><div className="font-semibold">{r.h.symbol}</div><div className="max-w-[12rem] truncate text-xs text-ink-3">{r.h.name}</div></div>
                          </div>
                        </td>
                        <td className="text-right">{fmtNum(r.h.quantity, r.h.quantity % 1 ? 4 : 0)}</td>
                        <td className="text-right">{fmtUsd(r.h.avgPrice, { cents: true })}</td>
                        <td className="text-right">{fmtUsd(r.price, { cents: true })}{!r.live && <span className="ml-1 text-[10px] text-ink-3">cost</span>}</td>
                        <td className="text-right"><Delta value={r.change} /></td>
                        <td className="text-right font-medium">{fmtMoney(r.value)}</td>
                        <td className={cx('text-right', r.pl >= 0 ? 'text-good' : 'text-bad')}>{fmtMoney(r.pl, { sign: true })}<div className="text-xs">{fmtPct(r.plPct, 1, true)}</div></td>
                        <td className="text-right"><DeleteBtn h={r.h} onDelete={() => dispatch((s) => remove(s, 'holdings', r.h.id))} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Mobile cards */}
              <ul className="space-y-2 md:hidden">
                {rows.map((r) => (
                  <li key={r.h.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: seriesColor(TYPE_SLOT[r.h.assetType]) }} />
                        <div><div className="font-semibold">{r.h.symbol}</div><div className="text-xs text-ink-3">{fmtNum(r.h.quantity, r.h.quantity % 1 ? 4 : 0)} @ {fmtUsd(r.h.avgPrice, { cents: true })}</div></div>
                      </div>
                      <div className="text-right">
                        <div className="tabular font-semibold">{fmtMoney(r.value)}</div>
                        <div className={cx('tabular text-xs', r.pl >= 0 ? 'text-good' : 'text-bad')}>{fmtMoney(r.pl, { sign: true })} ({fmtPct(r.plPct, 1, true)})</div>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="tabular text-ink-3">Price {fmtUsd(r.price, { cents: true })} · <Delta value={r.change} /></span>
                      <DeleteBtn h={r.h} onDelete={() => dispatch((s) => remove(s, 'holdings', r.h.id))} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {home !== 'USD' && <p className="mt-3 text-xs text-ink-3">Prices are in USD. Value and P/L are shown in {home} at 1 USD = {usdToHome.toFixed(4)} {home}.</p>}
          {lookup && <Citations className="mt-3" citations={lookup.citations} />}
        </Card>
      </div>
      <AddHoldingModal open={addOpen} onClose={() => setAddOpen(false)} onSave={(h, fund) => dispatch((s) => buyHolding(s, h, { fundFromBucket: fund, usdToHome }))} bucketBalance={invBucket?.balance ?? 0} usdToHome={usdToHome} />
    </div>
  );
}

function DeleteBtn({ h, onDelete }: { h: Holding; onDelete: () => void }) {
  return (
    <button type="button" className="btn btn-ghost !min-h-7 !border-0 !px-1.5" aria-label={`Remove ${h.symbol}`} onClick={() => confirm(`Remove ${h.symbol} from your portfolio?`) && onDelete()}>
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}

function AddHoldingModal({ open, onClose, onSave, bucketBalance, usdToHome }: { open: boolean; onClose: () => void; onSave: (h: Omit<Holding, 'id'>, fund: boolean) => void; bucketBalance: number; usdToHome: number }) {
  const [type, setType] = useState<AssetType>('etf');
  const [symbol, setSymbol] = useState('');
  const [coinId, setCoinId] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [fund, setFund] = useState(true);
  const resolvedCoin = coinId.trim() || COIN_IDS[symbol.trim().toUpperCase()] || symbol.trim().toLowerCase();
  const cost = (qty ?? 0) * (price ?? 0); // USD
  const costHome = cost * usdToHome;
  const showHome = getHomeCurrency() !== 'USD';
  const valid = symbol.trim() && qty && qty > 0 && price && price > 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add / buy holding"
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={!valid}
          onClick={() => {
            onSave({ symbol: symbol.trim().toUpperCase(), name: name.trim() || symbol.trim().toUpperCase(), assetType: type, quantity: qty!, avgPrice: price!, coinGeckoId: type === 'crypto' ? resolvedCoin : undefined }, fund);
            setSymbol(''); setName(''); setQty(null); setPrice(null); setCoinId('');
            onClose();
          }}
        >
          Save {cost > 0 ? `· ${fmtUsd(cost)}${showHome ? ` ≈ ${fmtMoney(costHome)}` : ''}` : ''}
        </button>
      }
    >
      <div className="space-y-3">
        <Segmented ariaLabel="Asset type" value={type} onChange={setType} options={[{ value: 'etf', label: 'ETF' }, { value: 'stock', label: 'Stock' }, { value: 'crypto', label: 'Crypto' }]} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={type === 'crypto' ? 'Symbol (e.g. BTC)' : 'Ticker (e.g. VTI)'}><input className="input uppercase" value={symbol} onChange={(e) => setSymbol(e.target.value)} autoCapitalize="characters" /></Field>
          <Field label="Name (optional)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {type === 'crypto' && (
            <Field label="CoinGecko ID" className="col-span-2" hint={`Resolved: ${resolvedCoin || '—'} · find IDs on coingecko.com coin pages`}>
              <input className="input" value={coinId} placeholder={COIN_IDS[symbol.trim().toUpperCase()] ?? 'e.g. bitcoin'} onChange={(e) => setCoinId(e.target.value)} />
            </Field>
          )}
          <Field label="Quantity"><NumberInput value={qty} onChange={setQty} /></Field>
          <Field label="Avg buy price (USD)"><NumberInput prefix="$" value={price} onChange={setPrice} /></Field>
        </div>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={fund} onChange={(e) => setFund(e.target.checked)} />
          <span className="text-sm">
            Fund from <b>Investments</b> bucket ({fmtMoney(bucketBalance)} available) — deducts cash{showHome && cost > 0 ? ` (${fmtMoney(costHome)})` : ''}
            {fund && costHome > bucketBalance && <span className="block text-xs text-warn">Cost exceeds bucket balance; bucket will go negative.</span>}
          </span>
        </label>
        <p className="text-xs text-ink-3">Leave unchecked to record an existing position you already own (no cash movement). Adding to an existing symbol averages your cost basis.</p>
      </div>
    </Modal>
  );
}
