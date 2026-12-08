import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getCollectorOptions, getUsers } from '@/lib/data/masters';
import PageHeader from '@/components/PageHeader';
import UserManager from '@/components/admin/UserManager';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Users' };

export default async function UsersPage() {
  const admin = await requireAdmin();
  const [users, collectors] = await Promise.all([getUsers(), getCollectorOptions()]);
  return (
    <div>
      <PageHeader title="Users" />
      <UserManager users={users} collectors={collectors} currentUserId={admin.id} />
    </div>
  );
}
