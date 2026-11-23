import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import {
  deleteBatch,
  getBatchById,
  listCustomers,
  updateBatch,
} from '@/lib/db';
import {
  canCreateBatchForCollector,
  canEditBatch,
  canManageMasterData,
  resolveCustomerLinks,
  validateBatchInput,
} from '@/lib/domain';
import type { PaymentType } from '@/lib/types';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { id } = await context.params;
  const batch = await getBatchById(id);
  if (!batch) {
    return NextResponse.json(
      { error: 'Collection batch not found.' },
      { status: 404 }
    );
  }
  return NextResponse.json({ batch, canEdit: canEditBatch(session, batch) });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await getBatchById(id);
  if (!existing) {
    return NextResponse.json(
      { error: 'Collection batch not found.' },
      { status: 404 }
    );
  }

  if (!canEditBatch(session, existing)) {
    return NextResponse.json(
      {
        error:
          'You do not have permission to reopen and edit this collection record.',
      },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      collectionDate?: string;
      referenceNumber?: string;
      collectorId?: string;
      items?: Array<{
        id?: string;
        customerId?: string | null;
        customerName?: string;
        invoiceNumber?: string;
        invoiceDate?: string;
        amount?: number;
        paymentType?: PaymentType;
        chequeNumber?: string;
        paymentDate?: string;
        remarks?: string;
      }>;
    };

    const collectorId = typeof body.collectorId === 'string' ? body.collectorId : '';
    if (!canCreateBatchForCollector(session, collectorId)) {
      return NextResponse.json(
        { error: 'Cannot reassign this batch to a different cash collector.' },
        { status: 403 }
      );
    }

    const items = (body.items || []).map((item) => ({
      id: item.id,
      customerId: item.customerId ?? null,
      customerName: String(item.customerName ?? ''),
      invoiceNumber: String(item.invoiceNumber ?? ''),
      invoiceDate: String(item.invoiceDate ?? ''),
      amount: Number(item.amount),
      paymentType: (item.paymentType === 'Cheque' ? 'Cheque' : 'Cash') as PaymentType,
      chequeNumber: String(item.chequeNumber ?? ''),
      paymentDate: String(item.paymentDate ?? ''),
      remarks: String(item.remarks ?? ''),
    }));

    const validation = validateBatchInput({
      collectionDate: String(body.collectionDate ?? ''),
      referenceNumber: String(body.referenceNumber ?? ''),
      collectorId,
      items,
    });

    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.errors[0], errors: validation.errors },
        { status: 400 }
      );
    }

    const linked = resolveCustomerLinks(items, await listCustomers());
    if (linked.errors.length > 0) {
      return NextResponse.json(
        { error: linked.errors[0], errors: linked.errors },
        { status: 400 }
      );
    }

    const updated = await updateBatch(id, {
      collectionDate: String(body.collectionDate),
      referenceNumber: String(body.referenceNumber),
      collectorId,
      actorName: session.name,
      items: linked.items,
    });

    if (!updated) {
      return NextResponse.json(
        { error: 'Unable to update collection batch.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ batch: updated });
  } catch {
    return NextResponse.json(
      { error: 'Invalid collection update payload.' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!canManageMasterData(session)) {
    return NextResponse.json(
      { error: 'Administrator permission required to delete batches.' },
      { status: 403 }
    );
  }
  const { id } = await context.params;
  const deleted = await deleteBatch(id);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Collection batch not found.' },
      { status: 404 }
    );
  }
  return NextResponse.json({ deleted: true });
}
