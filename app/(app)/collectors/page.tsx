import Link from 'next/link';
import type { Metadata } from 'next';
import { Plus } from 'lucide-react';
import { isAdmin, requireUser } from '@/lib/auth';
import { getCollectors } from '@/lib/data/masters';
import { formatNumber } from '@/lib/format';
import { btnPrimary, card, cn, td, th } from '@/lib/ui';
import PageHeader from '@/components/PageHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Cash Collectors' };

export default async function CollectorsPage() {
  const user = await requireUser();
  const collectors = await getCollectors();

  return (
    <div>
      <PageHeader
        title="Cash Collectors"
        actions={isAdmin(user) && <Link href="/collectors/new" className={btnPrimary}><Plus className="h-4 w-4" /> Add Collector</Link>}
      />
      {collectors.length === 0 ? (
        <p className={`${card} py-16 text-center text-sm text-subtle`}>No cash collectors yet.</p>
      ) : (
        <div className={`${card} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2">
                  <th className={th}>Name</th>
                  <th className={th}>Contact</th>
                  <th className={th}>Area</th>
                  <th className={cn(th, 'text-right')}>Collections</th>
                  <th className={cn(th, 'text-right')}>Collected (LKR)</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {collectors.map((c) => (
                  <tr key={c.id} className={`transition-colors hover:bg-surface-2/60 ${c.is_active ? '' : 'opacity-60'}`}>
                    <td className={td}>
                      <Link href={`/collectors/${c.id}`} className="font-medium text-fg hover:text-brand">{c.name}</Link>
                    </td>
                    <td className={`${td} whitespace-nowrap text-muted`}>{c.contact_number || '—'}</td>
                    <td className={`${td} text-muted`}>{c.area || '—'}</td>
                    <td className={`${td} text-right tabular-nums text-muted`}>{c.collection_count}</td>
                    <td className={`${td} whitespace-nowrap text-right font-medium tabular-nums text-fg`}>
                      {c.total_amount ? formatNumber(c.total_amount) : '—'}
                    </td>
                    <td className={td}>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.is_active ? 'bg-cleared-soft text-cleared' : 'bg-surface-2 text-muted'}`}>
                        {c.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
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
