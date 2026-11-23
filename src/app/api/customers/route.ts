import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createCustomer, listCustomers } from '@/lib/db';
import { canManageMasterData } from '@/lib/domain';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') || undefined;
  const customers = await listCustomers(q);
  return NextResponse.json({ customers });
}

export async function POST(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageMasterData(session)) {
    return NextResponse.json(
      { error: 'Administrator permission required to add customers.' },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      code?: string;
      contactPerson?: string;
      phone?: string;
      email?: string;
      address?: string;
      status?: 'Active' | 'Inactive';
    };

    if (!body.name || !body.name.trim()) {
      return NextResponse.json(
        { error: 'Customer Name is required.' },
        { status: 400 }
      );
    }

    const customer = await createCustomer({
      name: body.name,
      code: body.code,
      contactPerson: body.contactPerson,
      phone: body.phone,
      email: body.email,
      address: body.address,
      status: body.status,
    });
    return NextResponse.json({ customer }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Invalid customer payload.' },
      { status: 400 }
    );
  }
}
