import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { canUseCollector, requireUser } from '@/lib/auth';
import { getCollectorOptions, getCustomerOptions } from '@/lib/data/masters';
import { todayKey } from '@/lib/dates';
import { isUuid, pick } from '@/lib/filters';
import PageHeader from '@/components/PageHeader';
import CollectionForm from '@/components/collections/CollectionForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'New Collection' };

export default async function NewCollectionPage({ searchParams }: PageProps<'/collections/new'>) {
  const user = await requireUser();
  const requested = pick(await searchParams, 'collector');
  const [customers, allCollectors] = await Promise.all([getCustomerOptions(), getCollectorOptions()]);
  const collectors = allCollectors.filter((c) => c.is_active && canUseCollector(user, c.id));

  return (
    <div>
      <Link href="/collections" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="h-4 w-4" /> Collections
      </Link>
      <PageHeader title="New Collection" />
      <CollectionForm
        customers={customers}
        collectors={collectors}
        defaultCollectorId={isUuid(requested) && collectors.some((c) => c.id === requested) ? requested : undefined}
        today={todayKey()}
      />
    </div>
  );
}
