import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { canEditCollection, canUseCollector, isAdmin, requireUser } from '@/lib/auth';
import { getCollection } from '@/lib/data/collections';
import { getCollectorOptions, getCustomerOptions } from '@/lib/data/masters';
import { formatDate, formatDateTime, todayKey } from '@/lib/dates';
import { isUuid } from '@/lib/filters';
import PageHeader from '@/components/PageHeader';
import CollectionForm from '@/components/collections/CollectionForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Collection' };

export default async function CollectionPage({ params }: PageProps<'/collections/[id]'>) {
  const user = await requireUser();
  const { id } = await params;
  const collection = isUuid(id) ? await getCollection(id) : null;
  if (!collection) notFound();

  const [customers, allCollectors] = await Promise.all([getCustomerOptions(), getCollectorOptions()]);
  const editable = canEditCollection(user, collection);
  const collectors = allCollectors.filter(
    (c) => c.id === collection.collector_id || (c.is_active && canUseCollector(user, c.id))
  );
  const by = collection.updated_at
    ? `Edited ${formatDateTime(collection.updated_at)}${collection.updated_by_name ? ` by ${collection.updated_by_name}` : ''}`
    : collection.created_by_name ? `Entered by ${collection.created_by_name}` : undefined;

  return (
    <div>
      <Link href="/collections" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="h-4 w-4" /> Collections
      </Link>
      <PageHeader
        title={`${collection.reference_number} · ${collection.collector_name}`}
        description={[formatDate(collection.collection_date), by].filter(Boolean).join(' · ')}
      />
      <CollectionForm
        key={collection.updated_at ?? collection.id}
        collection={collection}
        customers={customers}
        collectors={collectors}
        today={todayKey()}
        readOnly={!editable}
        canDelete={isAdmin(user)}
      />
    </div>
  );
}
