import { NextResponse } from 'next/server';
import { getSessionFromRequest, signSessionToken } from '@/lib/auth';
import { getCollectorById } from '@/lib/db';
import type { SessionUser, UserRole } from '@/lib/types';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ user: session });
}

export async function POST(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session || !session.canSwitchRole) {
    return NextResponse.json(
      { error: 'Only an authenticated administrator can switch access views.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      role?: UserRole;
      collectorId?: string | null;
    };
    const role = body.role;
    if (role !== 'admin' && role !== 'collector' && role !== 'viewer') {
      return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
    }

    let nextUser: SessionUser;
    if (role === 'admin') {
      nextUser = {
        id: 'usr-admin',
        name: 'Finance Administrator',
        email: 'admin@ledgerflow.local',
        role: 'admin',
        collectorId: null,
      };
    } else if (role === 'viewer') {
      nextUser = {
        id: 'usr-viewer',
        name: 'Audit Viewer (Read-Only)',
        email: 'audit@ledgerflow.local',
        role: 'viewer',
        collectorId: null,
      };
    } else {
      const colId = typeof body.collectorId === 'string' ? body.collectorId : '';
      const collector = await getCollectorById(colId);
      if (!collector) {
        return NextResponse.json(
          { error: 'Valid collector must be selected for Collector role.' },
          { status: 400 }
        );
      }
      nextUser = {
        id: `usr-${collector.id}`,
        name: collector.name,
        email: collector.email || 'collector@ledgerflow.local',
        role: 'collector',
        collectorId: collector.id,
      };
    }

    const token = await signSessionToken(nextUser, { canSwitchRole: true });
    return NextResponse.json({
      token,
      user: { ...nextUser, canSwitchRole: true },
    });
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400 }
    );
  }
}
