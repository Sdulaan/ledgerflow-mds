import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { card } from '@/lib/ui';
import PageHeader from '@/components/PageHeader';

/** Narrow page with a back link, title and a card for a form. */
export default function FormPage({ back, backLabel, title, actions, children }: {
  back: string;
  backLabel: string;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={back} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ChevronLeft className="h-4 w-4" /> {backLabel}
      </Link>
      <PageHeader title={title} actions={actions} />
      <div className={`${card} p-6 sm:p-8`}>{children}</div>
    </div>
  );
}
