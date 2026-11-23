import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { updateCustomer } from '@/lib/db';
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
      { error: 'Administrator permission required to edit customers.' },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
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

    const customer = await updateCustomer(id, {
      name: body.name,
      code: body.code,
      contactPerson: body.contactPerson,
      phone: body.phone,
      email: body.email,
      address: body.address,
      status: body.status,
    });
    if (!customer) {
      return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
    }
    return NextResponse.json({ customer });
  } catch {
    return NextResponse.json(
      { error: 'Invalid customer update payload.' },
      { status: 400 }
    );
  }
}
