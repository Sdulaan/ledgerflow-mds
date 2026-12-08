import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { CalendarDays, CalendarRange, ClipboardList, Plus, Sun } from 'lucide-react';
import { canUseCollector, isAdmin, requireUser } from '@/lib/auth';
import { getCollector } from '@/lib/data/masters';
import { isUuid } from '@/lib/filters';
import { btnPrimary, btnSecondary, card, cn } from '@/lib/ui';
import FormPage from '@/components/masters/FormPage';
import MasterForm from '@/components/masters/MasterForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Cash Collector' };

export default async function Page({ params }: PageProps<'/collectors/[id]'>) {
  const user = await requireUser();
  const { id } = await params;
  const collector = isUuid(id) ? await getCollector(id) : null;
  if (!collector) notFound();
  const report = (period: string) => `/reports/individual-collector?collector=${collector.id}&period=${period}`;

  return (
    <FormPage
      back="/collectors"
      backLabel="Cash Collectors"
      title={collector.name}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href={`/collections?collector=${collector.id}`} className={btnSecondary}><ClipboardList className="h-4 w-4" /> Collections</Link>
          {canUseCollector(user, collector.id) && collector.is_active && (
            <Link href={`/collections/new?collector=${collector.id}`} className={btnPrimary}><Plus className="h-4 w-4" /> New Collection</Link>
          )}
        </div>
      }
    >
      <div className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Link href={report('day')} className={cn(btnSecondary, 'justify-start')}><Sun className="h-4 w-4 text-brand" /> Daily report</Link>
        <Link href={report('month')} className={cn(btnSecondary, 'justify-start')}><CalendarDays className="h-4 w-4 text-brand" /> Monthly report</Link>
        <Link href={report('range')} className={cn(btnSecondary, 'justify-start')}><CalendarRange className="h-4 w-4 text-brand" /> Date-range report</Link>
      </div>
      {isAdmin(user) ? (
        <MasterForm kind="collector" record={collector} />
      ) : (
        <dl className={`${card} grid grid-cols-2 gap-4 p-4 text-sm shadow-none`}>
          <div><dt className="text-muted">Contact number</dt><dd className="text-fg">{collector.contact_number || '—'}</dd></div>
          <div><dt className="text-muted">Area / route</dt><dd className="text-fg">{collector.area || '—'}</dd></div>
        </dl>
      )}
    </FormPage>
  );
}
