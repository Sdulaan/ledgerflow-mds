import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import FormPage from '@/components/masters/FormPage';
import MasterForm from '@/components/masters/MasterForm';

export const metadata: Metadata = { title: 'Add Cash Collector' };

export default async function Page() {
  await requireAdmin();
  return (
    <FormPage back="/collectors" backLabel="Cash Collectors" title="Add Cash Collector">
      <MasterForm kind="collector" />
    </FormPage>
  );
}
