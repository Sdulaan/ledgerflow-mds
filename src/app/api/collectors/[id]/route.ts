import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { updateCollector } from '@/lib/db';
import { canManageMasterData } from '@/lib/domain';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageMasterData(session)) {
    return NextResponse.json(
      { error: 'Administrator permission required to edit cash collectors.' },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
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

    const collector = await updateCollector(id, {
      name: body.name,
      code: body.code,
      phone: body.phone,
      email: body.email,
      territory: body.territory,
      status: body.status,
    });
    if (!collector) {
      return NextResponse.json(
        { error: 'Cash collector not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json({ collector });
  } catch {
    return NextResponse.json(
      { error: 'Invalid collector update payload.' },
      { status: 400 }
    );
  }
}
