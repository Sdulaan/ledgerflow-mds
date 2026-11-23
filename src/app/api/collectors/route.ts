import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createCollector, listCollectors } from '@/lib/db';
import { canManageMasterData } from '@/lib/domain';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const collectors = await listCollectors();
  return NextResponse.json({ collectors });
}

export async function POST(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageMasterData(session)) {
    return NextResponse.json(
      { error: 'Administrator permission required to add cash collectors.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      code?: string;
      phone?: string;
      email?: string;
      territory?: string;
      status?: 'Active' | 'Inactive';
    };

    if (!body.name || !body.name.trim()) {
      return NextResponse.json(
        { error: 'Cash Collector Name is required.' },
        { status: 400 }
      );
    }

    const collector = await createCollector({
      name: body.name,
      code: body.code,
      phone: body.phone,
      email: body.email,
      territory: body.territory,
      status: body.status,
    });
    return NextResponse.json({ collector }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Invalid collector payload.' },
      { status: 400 }
    );
  }
}
