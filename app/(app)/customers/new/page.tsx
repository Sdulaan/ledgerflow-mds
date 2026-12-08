import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import FormPage from '@/components/masters/FormPage';
import MasterForm from '@/components/masters/MasterForm';

export const metadata: Metadata = { title: 'Add Customer' };

export default async function Page() {
  await requireUser();
  return (
    <FormPage back="/customers" backLabel="Customers" title="Add Customer">
      <MasterForm kind="customer" />
    </FormPage>
  );
}
