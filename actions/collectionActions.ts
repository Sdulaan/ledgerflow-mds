'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { query, transaction } from '@/lib/db';
import { canEditCollection, canUseCollector, getCurrentUser, isAdmin } from '@/lib/auth';
import { creditDays } from '@/lib/credit';
import { isDateKey, isUuid } from '@/lib/filters';
import { FORBIDDEN, UNAUTHORIZED } from '@/lib/forms';
import type { ActionResult, PaymentType } from '@/types';

export interface CollectionLineInput {
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  amount: string;
  paymentType: PaymentType;
  chequeNumber: string;
  paymentDate: string;
  remarks: string;
}

export interface CollectionInput {
  id?: string;
  collectionDate: string;
  referenceNumber: string;
  collectorId: string;
  lines: CollectionLineInput[];
}

const MAX_LINES = 500;

function validate(input: CollectionInput): string[] {
  const errors: string[] = [];
  if (!isDateKey(input.collectionDate)) errors.push('Enter the collection date.');
  if (!input.referenceNumber.trim()) errors.push('Enter the reference number.');
  if (!isUuid(input.collectorId)) errors.push('Select the cash collector.');
  if (input.lines.length === 0) errors.push('Enter at least one invoice.');
  if (input.lines.length > MAX_LINES) errors.push(`A collection can have up to ${MAX_LINES} invoices.`);
  input.lines.forEach((l, i) => {
    const row = `Row ${i + 1}`;
    const amount = Number(String(l.amount).replace(/,/g, ''));
    if (!isUuid(l.customerId)) errors.push(`${row}: select a customer from the list.`);
    if (!l.invoiceNumber.trim()) errors.push(`${row}: enter the invoice number.`);
    if (!isDateKey(l.invoiceDate)) errors.push(`${row}: enter the invoice date.`);
    if (!Number.isFinite(amount) || amount <= 0) errors.push(`${row}: enter an amount greater than zero.`);
    if (amount > 999_999_999_999.99) errors.push(`${row}: amount is too large.`);
    if (l.paymentType !== 'CASH' && l.paymentType !== 'CHEQUE') errors.push(`${row}: choose Cash or Cheque.`);
    if (l.paymentType === 'CHEQUE' && !l.chequeNumber.trim()) errors.push(`${row}: enter the cheque number.`);
    if (!isDateKey(l.paymentDate)) errors.push(`${row}: enter the payment date.`);
    else if ((creditDays(l.invoiceDate, l.paymentDate) ?? 0) < 0) errors.push(`${row}: payment date is before the invoice date.`);
  });
  return errors;
}

export async function saveCollection(input: CollectionInput): Promise<ActionResult<string>> {
  const user = await getCurrentUser();
  if (!user) return UNAUTHORIZED;

  const errors = validate(input);
  if (errors.length) return { success: false, message: errors.slice(0, 6).join('\n') + (errors.length > 6 ? `\n…and ${errors.length - 6} more` : '') };
  if (!canUseCollector(user, input.collectorId)) return FORBIDDEN;

  const [collector] = await query('SELECT is_active FROM collectors WHERE id = $1', [input.collectorId]);
  if (!collector) return { success: false, message: 'Select the cash collector.' };

  const customerIds = [...new Set(input.lines.map((l) => l.customerId))];
  const found = await query('SELECT id FROM customers WHERE id = ANY($1::uuid[])', [customerIds]);
  if (found.length !== customerIds.length) return { success: false, message: 'One or more customers no longer exist. Select them again.' };

  const ref = input.referenceNumber.trim().slice(0, 100);
  const id = input.id ?? randomUUID();
  if (input.id) {
    if (!isUuid(input.id)) return { success: false, message: 'Collection not found.' };
    const [existing] = await query('SELECT collector_id, created_by FROM collections WHERE id = $1', [input.id]);
    if (!existing) return { success: false, message: 'Collection not found. It may have been deleted.' };
    if (!canEditCollection(user, existing)) return FORBIDDEN;
  }

  const duplicate = await query(
    'SELECT 1 FROM collections WHERE collector_id = $1 AND LOWER(reference_number) = LOWER($2) AND id <> $3',
    [input.collectorId, ref, id]
  );
  if (duplicate.length) return { success: false, message: `Reference number "${ref}" is already used for this collector.` };

  const header = input.id
    ? {
        text: `UPDATE collections SET collection_date = $2, reference_number = $3, collector_id = $4, updated_at = NOW(), updated_by = $5 WHERE id = $1`,
        params: [id, input.collectionDate, ref, input.collectorId, user.id],
      }
    : {
        text: `INSERT INTO collections (id, collection_date, reference_number, collector_id, created_by) VALUES ($1, $2, $3, $4, $5)`,
        params: [id, input.collectionDate, ref, input.collectorId, user.id],
      };

  const lines = input.lines.map((l, i) => ({
    text: `INSERT INTO collection_items (collection_id, line_no, customer_id, invoice_number, invoice_date, amount, payment_type, cheque_number, payment_date, remarks)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    params: [
      id,
      i + 1,
      l.customerId,
      l.invoiceNumber.trim().slice(0, 100),
      l.invoiceDate,
      Math.round(Number(String(l.amount).replace(/,/g, '')) * 100) / 100,
      l.paymentType,
      l.paymentType === 'CHEQUE' ? l.chequeNumber.trim().slice(0, 100) : null,
      l.paymentDate,
      l.remarks.trim().slice(0, 1000) || null,
    ],
  }));

  // Header and lines are written in one transaction: either everything is saved or nothing changes.
  await transaction([
    header,
    ...(input.id ? [{ text: 'DELETE FROM collection_items WHERE collection_id = $1', params: [id] }] : []),
    ...lines,
  ]);

  revalidatePath('/collections');
  revalidatePath('/');
  return { success: true, message: `Collection saved with ${lines.length} invoice${lines.length === 1 ? '' : 's'}.`, data: id };
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return UNAUTHORIZED;
  if (!isAdmin(user)) return FORBIDDEN;
  if (!isUuid(id)) return { success: false, message: 'Collection not found.' };
  await query('DELETE FROM collections WHERE id = $1', [id]);
  revalidatePath('/collections');
  revalidatePath('/');
  return { success: true, message: 'Collection deleted.' };
}
