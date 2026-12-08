import Link from 'next/link';
import type { Metadata } from 'next';
import { Plus, Search } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { PAGE_SIZE, getCollections, type CollectionFilters } from '@/lib/data/collections';
import { getCollectorOptions } from '@/lib/data/masters';
import { formatDate } from '@/lib/dates';
import { isDateKey, isUuid, pick } from '@/lib/filters';
import { formatAmount, formatNumber } from '@/lib/format';
import { btnPrimary, btnSecondary, card, cn, input, td, th } from '@/lib/ui';
import DateInput from '@/components/DateInput';
import PageHeader from '@/components/PageHeader';
import Pagination from '@/components/Pagination';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Collections' };

export default async function CollectionsPage({ searchParams }: PageProps<'/collections'>) {
  await requireUser();
  const sp = await searchParams;
  const collector = pick(sp, 'collector');
  const from = pick(sp, 'from');
  const to = pick(sp, 'to');
  const filters: CollectionFilters = {
    collectorId: isUuid(collector) ? collector : undefined,
    from: isDateKey(from) ? from : undefined,
    to: isDateKey(to) ? to : undefined,
    q: pick(sp, 'q')?.trim().slice(0, 100) || undefined,
  };
  const page = Math.max(1, Number(pick(sp, 'page')) || 1);
  const [{ rows, count, total }, collectors] = await Promise.all([getCollections(filters, page), getCollectorOptions()]);
  const query = new URLSearchParams(
    Object.entries({ collector: filters.collectorId, from: filters.from, to: filters.to, q: filters.q }).filter((e): e is [string, string] => !!e[1])
  ).toString();
  const field = 'mb-1 block text-xs font-medium text-muted';

  return (
    <div>
      <PageHeader
        title="Collections"
        actions={
          <Link href={`/collections/new${filters.collectorId ? `?collector=${filters.collectorId}` : ''}`} className={btnPrimary}>
            <Plus className="h-4 w-4" /> New Collection
          </Link>
        }
      />

      <form className={`${card} mb-5 flex flex-wrap items-end gap-3 p-4`}>
        <div>
          <label htmlFor="f-collector" className={field}>Cash collector</label>
          <select id="f-collector" name="collector" defaultValue={filters.collectorId ?? ''} className={cn(input, 'w-auto py-2')}>
            <option value="">All collectors</option>
            {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="w-40">
          <label htmlFor="f-from" className={field}>From</label>
          <DateInput id="f-from" name="from" defaultValue={filters.from} className="py-2" />
        </div>
        <div className="w-40">
          <label htmlFor="f-to" className={field}>To</label>
          <DateInput id="f-to" name="to" defaultValue={filters.to} className="py-2" />
        </div>
        <div className="relative min-w-56 flex-1">
          <label htmlFor="f-q" className={field}>Reference or invoice number</label>
          <Search className="pointer-events-none absolute bottom-2.5 left-3.5 h-4 w-4 text-subtle" />
          <input id="f-q" type="search" name="q" defaultValue={filters.q ?? ''} className={cn(input, 'py-2 pl-10')} />
        </div>
        <button type="submit" className={cn(btnPrimary, 'py-2')}>Filter</button>
        {query && <Link href="/collections" className={cn(btnSecondary, 'py-2')}>Clear</Link>}
      </form>

      <p className="mb-3 text-sm text-muted">
        {count.toLocaleString()} collection{count === 1 ? '' : 's'} · <span className="font-semibold text-fg">{formatAmount(total)}</span>
      </p>

      {rows.length === 0 ? (
        <p className={`${card} py-16 text-center text-sm text-subtle`}>No collections found.</p>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2">
                  <th className={th}>Date</th>
                  <th className={th}>Reference</th>
                  <th className={th}>Cash collector</th>
                  <th className={cn(th, 'text-right')}>Invoices</th>
                  <th className={cn(th, 'text-right')}>Cash (LKR)</th>
                  <th className={cn(th, 'text-right')}>Cheque (LKR)</th>
                  <th className={cn(th, 'text-right')}>Total (LKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-surface-2/60">
                    <td className={cn(td, 'whitespace-nowrap text-muted')}>{formatDate(c.collection_date)}</td>
                    <td className={td}>
                      <Link href={`/collections/${c.id}`} className="font-medium text-fg hover:text-brand">{c.reference_number}</Link>
                    </td>
                    <td className={cn(td, 'text-muted')}>{c.collector_name}</td>
                    <td className={cn(td, 'text-right tabular-nums text-muted')}>{c.lines}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right tabular-nums text-muted')}>{formatNumber(c.cash)}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right tabular-nums text-muted')}>{formatNumber(c.cheque)}</td>
                    <td className={cn(td, 'whitespace-nowrap text-right font-semibold tabular-nums text-fg')}>{formatNumber(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Pagination page={page} pageCount={Math.ceil(count / PAGE_SIZE)} baseQuery={query} pathname="/collections" />
    </div>
  );
}
