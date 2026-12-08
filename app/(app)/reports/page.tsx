import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { REPORTS } from '@/lib/reports/definitions';
import { card } from '@/lib/ui';
import PageHeader from '@/components/PageHeader';

export const metadata: Metadata = { title: 'Reports' };

export default async function ReportsPage() {
  await requireUser();
  return (
    <div>
      <PageHeader title="Reports" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {REPORTS.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className={`${card} group flex items-start gap-3 p-4 transition-colors hover:border-brand/40`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-fg group-hover:text-brand">{r.title}</p>
              <p className="mt-0.5 text-sm text-muted">{r.description}</p>
            </div>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-subtle group-hover:text-brand" />
          </Link>
        ))}
      </div>
    </div>
  );
}
