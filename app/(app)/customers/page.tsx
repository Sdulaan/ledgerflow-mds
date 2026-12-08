import Link from 'next/link';
import type { Metadata } from 'next';
import { Plus, Search } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getCustomers } from '@/lib/data/masters';
import { pick } from '@/lib/filters';
import { formatNumber } from '@/lib/format';
import { btnPrimary, card, cn, input, td, th } from '@/lib/ui';
import PageHeader from '@/components/PageHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Customers' };

export default async function CustomersPage({ searchParams }: PageProps<'/customers'>) {
  await requireUser();
  const q = pick(await searchParams, 'q')?.trim().slice(0, 100) || undefined;
  const customers = await getCustomers(q);

  return (
    <div>
      <PageHeader
        title="Customers"
        actions={<Link href="/customers/new" className={btnPrimary}><Plus className="h-4 w-4" /> Add Customer</Link>}
      />
      <form className={`${card} mb-5 flex flex-wrap items-center gap-3 p-4`}>
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input type="search" name="q" defaultValue={q ?? ''} placeholder="Search by name, phone or email…" className={cn(input, 'pl-10')} />
        </div>
        <p className="text-sm text-muted">{customers.length} customer{customers.length === 1 ? '' : 's'}</p>
      </form>

      {customers.length === 0 ? (
        <p className={`${card} py-16 text-center text-sm text-subtle`}>{q ? 'No matches.' : 'No customers yet.'}</p>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2">
                  <th className={th}>Name</th>
                  <th className={th}>Contact</th>
                  <th className={cn(th, 'text-right')}>Invoices</th>
                  <th className={cn(th, 'text-right')}>Collected (LKR)</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {customers.map((c) => (
                  <tr key={c.id} className={`transition-colors hover:bg-surface-2/60 ${c.is_active ? '' : 'opacity-60'}`}>
                    <td className={td}>
                      <Link href={`/customers/${c.id}`} className="font-medium text-fg hover:text-brand">{c.name}</Link>
                      {c.address && <p className="max-w-72 truncate text-xs text-subtle">{c.address}</p>}
                    </td>
                    <td className={`${td} text-muted`}>
                      {c.contact_number && <p className="whitespace-nowrap">{c.contact_number}</p>}
                      {c.email && <p className="text-xs">{c.email}</p>}
                      {!c.contact_number && !c.email && <span className="text-subtle">—</span>}
                    </td>
                    <td className={`${td} text-right tabular-nums text-muted`}>{c.invoice_count}</td>
                    <td className={`${td} whitespace-nowrap text-right font-medium tabular-nums text-fg`}>
                      {c.total_amount ? formatNumber(c.total_amount) : '—'}
                    </td>
                    <td className={td}><ActiveBadge active={c.is_active} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${active ? 'bg-cleared-soft text-cleared' : 'bg-surface-2 text-muted'}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}
