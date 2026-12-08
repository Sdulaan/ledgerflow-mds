import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSession,
  verifySessionToken,
  type SessionPayload,
} from '@/lib/session';
import type { Role } from '@/types';

export interface CurrentUser {
  id: string;
  username: string;
  fullName: string | null;
  role: Role;
  /** Set for standard users who enter collections for one cash collector only. */
  collectorId: string | null;
}

export async function createSession(payload: SessionPayload) {
  const token = await signSession(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function deleteSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
});

/** Loaded from the database so role changes and deactivations take effect immediately. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session) return null;
  const rows = await sql`
    SELECT id, username, full_name, role, collector_id FROM users WHERE id = ${session.userId} AND is_active
  `;
  const u = rows[0];
  return u ? { id: u.id, username: u.username, fullName: u.full_name, role: u.role, collectorId: u.collector_id } : null;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== 'ADMIN') redirect('/');
  return user;
}

// ─── Permissions ────────────────────────────────────────────────────────────
// Administrators: everything. Standard users: add customers and collections, edit
// collections they entered (only for their own collector when linked to one), view reports.

export const isAdmin = (user: CurrentUser | null) => user?.role === 'ADMIN';

export function canUseCollector(user: CurrentUser, collectorId: string): boolean {
  return user.role === 'ADMIN' || !user.collectorId || user.collectorId === collectorId;
}

export function canEditCollection(user: CurrentUser, c: { collector_id: string; created_by: string | null }): boolean {
  if (user.role === 'ADMIN') return true;
  if (user.collectorId) return user.collectorId === c.collector_id;
  return c.created_by === user.id;
}
