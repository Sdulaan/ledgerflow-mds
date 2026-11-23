import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createBatch, listBatches, listCustomers } from '@/lib/db';
import {
  canCreateBatchForCollector,
  resolveCustomerLinks,
  validateBatchInput,
} from '@/lib/domain';
import type { PaymentType } from '@/lib/types';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const collectorId = searchParams.get('collectorId') || undefined;
  const batches = await listBatches(collectorId);
  return NextResponse.json({ batches });
}

export async function POST(request: Request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      collectionDate?: string;
      referenceNumber?: string;
      collectorId?: string;
      items?: Array<{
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
        {
          error:
            'You do not have permission to create collection entries for this cash collector.',
        },
        { status: 403 }
      );
    }

    const items = (body.items || []).map((item) => ({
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

    const batch = await createBatch({
      collectionDate: String(body.collectionDate),
      referenceNumber: String(body.referenceNumber),
      collectorId,
      actorName: session.name,
      items: linked.items,
    });

    if (!batch) {
      return NextResponse.json(
        { error: 'Selected cash collector does not exist.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ batch }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Invalid collection batch payload.' },
      { status: 400 }
    );
  }
}
