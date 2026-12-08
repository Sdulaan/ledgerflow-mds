import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { FileText } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getCustomer } from '@/lib/data/masters';
import { isUuid } from '@/lib/filters';
import { btnSecondary } from '@/lib/ui';
import FormPage from '@/components/masters/FormPage';
import MasterForm from '@/components/masters/MasterForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Customer' };

export default async function Page({ params }: PageProps<'/customers/[id]'>) {
  await requireUser();
  const { id } = await params;
  const customer = isUuid(id) ? await getCustomer(id) : null;
  if (!customer) notFound();
  return (
    <FormPage
      back="/customers"
      backLabel="Customers"
      title={customer.name}
      actions={
        <Link href={`/reports/customer-wise?customer=${customer.id}`} className={btnSecondary}>
          <FileText className="h-4 w-4" /> Collections
        </Link>
      }
    >
      <MasterForm kind="customer" record={customer} />
    </FormPage>
  );
}
