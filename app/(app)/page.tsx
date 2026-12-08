import Link from 'next/link';
import type { Metadata } from 'next';
import { Banknote, Landmark, Plus, Wallet } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getCollectorTotals, getMonthTotals } from '@/lib/data/collections';
import { getCollectorOptions } from '@/lib/data/masters';
import { currentMonthKey, isMonthKey, monthLabel } from '@/lib/dates';
import { isUuid, pick } from '@/lib/filters';
import { formatAmount, formatNumber } from '@/lib/format';
import { btnPrimary, card, cn, td, th } from '@/lib/ui';
import AutoSubmitSelect from '@/components/AutoSubmitSelect';
import ColumnChart from '@/components/charts/ColumnChart';
import RankedBars from '@/components/charts/RankedBars';
import KPICard from '@/components/KPICard';
import PageHeader from '@/components/PageHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Dashboard' };

const pct = (now: number, before: number) => (before === 0 ? null : ((now - before) / before) * 100);

export default async function DashboardPage({ searchParams }: PageProps<'/'>) {
  await requireUser();
  const sp = await searchParams;
  const rawMonth = pick(sp, 'month');
  const month = isMonthKey(rawMonth) ? rawMonth : currentMonthKey();
  const year = Number(month.slice(0, 4));
  const rawCollector = pick(sp, 'collector');
  const collectorId = isUuid(rawCollector) ? rawCollector : undefined;

  const [collectors, overall, collectorSeries, byCollector] = await Promise.all([
    getCollectorOptions(),
    getMonthTotals(year),
    collectorId ? getMonthTotals(year, collectorId) : Promise.resolve(null),
    getCollectorTotals(month),
  ]);
  const selected = overall.find((m) => m.month === month)!;
  const series = collectorSeries ?? overall;
  const collectorName = collectors.find((c) => c.id === collectorId)?.name;
  const yearTotal = overall.reduce((s, m) => ({ cash: s.cash + m.cash, cheque: s.cheque + m.cheque, total: s.total + m.total }), { cash: 0, cheque: 0, total: 0 });

  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() + 1 - i);
  const keep = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ month, collector: collectorId, ...extra })) if (v) q.set(k, v);
    return `/?${q}`;
  };

  return (
    <div>
      <PageHeader
        title="Master Dashboard"
        description={<>Collections for <span className="font-medium text-brand">{monthLabel(month)}</span></>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <form className="flex gap-2">
              {collectorId && <input type="hidden" name="collector" value={collectorId} />}
              <AutoSubmitSelect name="month" defaultValue={month} aria-label="Month" options={months.map((m) => ({ value: m, label: monthLabel(m, 'short') }))} />
            </form>
            <form className="flex gap-2">
              {collectorId && <input type="hidden" name="collector" value={collectorId} />}
              <AutoSubmitSelect name="month" defaultValue={month} aria-label="Year" options={years.map((y) => ({ value: `${y}${month.slice(4)}`, label: String(y) }))} />
            </form>
            <Link href="/collections/new" className={btnPrimary}>
              <Plus className="h-4 w-4" /> New Collection
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KPICard title="Total Monthly Collection" value={formatAmount(selected.total)} icon={<Wallet className="h-5 w-5" />} tone="brand" />
        <KPICard title="Total Cash Collection" value={formatAmount(selected.cash)} icon={<Banknote className="h-5 w-5" />} tone="cleared" />
        <KPICard title="Total Cheque Collection" value={formatAmount(selected.cheque)} icon={<Landmark className="h-5 w-5" />} tone="credit" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className={`${card} p-5 lg:col-span-2`}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-fg">Monthly collection {year}</h3>
              <p className="text-xs text-muted">{collectorName ?? 'All cash collectors'}</p>
            </div>
            <form>
              <input type="hidden" name="month" value={month} />
              <AutoSubmitSelect
                name="collector"
                defaultValue={collectorId ?? ''}
                aria-label="Cash collector"
                options={[{ value: '', label: 'All cash collectors' }, ...collectors.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </form>
          </div>
          <ColumnChart
            data={series.map((m) => ({ key: m.month, label: monthLabel(m.month, 'short').slice(0, 3), title: monthLabel(m.month), value: m.total }))}
            barClass="bg-brand"
            ariaLabel={`Monthly collection ${year}, ${collectorName ?? 'all cash collectors'}`}
          />
        </section>

        <section className={`${card} p-5`}>
          <h3 className="text-base font-semibold text-fg">By cash collector</h3>
          <p className="mb-4 text-xs text-muted">{monthLabel(month)}</p>
          <RankedBars data={byCollector} barClass="bg-credit" />
        </section>
      </div>

      <section className={`${card} mt-4 overflow-hidden`}>
        <h3 className="border-b border-line px-5 py-3 text-base font-semibold text-fg">Month-wise collection summary {year}</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2">
                <th className={th}>Month</th>
                <th className={cn(th, 'text-right')}>Cash (LKR)</th>
                <th className={cn(th, 'text-right')}>Cheque (LKR)</th>
                <th className={cn(th, 'text-right')}>Total (LKR)</th>
                <th className={cn(th, 'text-right')}>vs previous month</th>
                <th className={cn(th, 'w-1/4')}><span className="sr-only">Share of year</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {overall.map((m, i) => {
                const change = i > 0 ? pct(m.total, overall[i - 1].total) : null;
                const max = Math.max(...overall.map((x) => x.total), 1);
                return (
                  <tr key={m.month} className={m.month === month ? 'bg-brand-soft/60' : 'hover:bg-surface-2/60'}>
                    <td className={td}>
                      <Link href={keep({ month: m.month })} scroll={false} className="font-medium text-fg hover:text-brand">{monthLabel(m.month)}</Link>
                    </td>
                    <td className={cn(td, 'text-right tabular-nums text-muted')}>{formatNumber(m.cash)}</td>
                    <td className={cn(td, 'text-right tabular-nums text-muted')}>{formatNumber(m.cheque)}</td>
                    <td className={cn(td, 'text-right font-semibold tabular-nums text-fg')}>{formatNumber(m.total)}</td>
                    <td className={cn(td, 'text-right tabular-nums', change === null ? 'text-subtle' : change >= 0 ? 'text-cleared' : 'text-bounced')}>
                      {change === null ? '—' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`}
                    </td>
                    <td className={td}>
                      <div className="h-2 rounded-full bg-surface-2">
                        <div className="h-2 rounded-full bg-brand" style={{ width: `${(m.total / max) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-surface-2 font-semibold">
                <td className={td}>Total {year}</td>
                <td className={cn(td, 'text-right tabular-nums')}>{formatNumber(yearTotal.cash)}</td>
                <td className={cn(td, 'text-right tabular-nums')}>{formatNumber(yearTotal.cheque)}</td>
                <td className={cn(td, 'text-right tabular-nums')}>{formatNumber(yearTotal.total)}</td>
                <td className={td} colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
