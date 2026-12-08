'use server';

import { revalidatePath } from 'next/cache';
import { sql } from '@/lib/db';
import { getCurrentUser, isAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/filters';
import { FORBIDDEN, UNAUTHORIZED, isUniqueViolation, optionalText, text } from '@/lib/forms';
import type { ActionResult } from '@/types';

export async function saveCustomer(_prev: ActionResult, fd: FormData): Promise<ActionResult<string>> {
  const user = await getCurrentUser();
  if (!user) return UNAUTHORIZED;
  const id = text(fd, 'id', 36);
  const name = text(fd, 'name');
  if (!name) return { success: false, message: 'Customer name is required.' };
  const values = {
    address: optionalText(fd, 'address', 500),
    contact: optionalText(fd, 'contact_number', 50),
    email: optionalText(fd, 'email'),
    remarks: optionalText(fd, 'remarks', 1000),
    active: fd.get('is_active') !== 'false',
  };

  try {
    if (id) {
      if (!isUuid(id)) return { success: false, message: 'Customer not found.' };
      const rows = await sql`
        UPDATE customers SET name = ${name}, address = ${values.address}, contact_number = ${values.contact},
               email = ${values.email}, remarks = ${values.remarks}, is_active = ${values.active},
               updated_at = NOW(), updated_by = ${user.id}
         WHERE id = ${id} RETURNING id`;
      if (!rows.length) return { success: false, message: 'Customer not found.' };
      revalidatePath('/customers');
      return { success: true, message: 'Customer saved.', data: id };
    }
    const [row] = await sql`
      INSERT INTO customers (name, address, contact_number, email, remarks, created_by)
      VALUES (${name}, ${values.address}, ${values.contact}, ${values.email}, ${values.remarks}, ${user.id})
      RETURNING id`;
    revalidatePath('/customers');
    return { success: true, message: 'Customer added.', data: row.id };
  } catch (e) {
    if (isUniqueViolation(e)) return { success: false, message: `A customer named "${name}" already exists.` };
    throw e;
  }
}

/** Adds a customer by name from the collection entry grid. Returns the existing one if the name is taken. */
export async function quickAddCustomer(name: string): Promise<ActionResult<{ id: string; name: string }>> {
  const user = await getCurrentUser();
  if (!user) return UNAUTHORIZED;
  const clean = name.trim().slice(0, 255);
  if (!clean) return { success: false, message: 'Customer name is required.' };
  const [row] = await sql`
    INSERT INTO customers (name, created_by) VALUES (${clean}, ${user.id})
    ON CONFLICT ((LOWER(name))) DO UPDATE SET name = customers.name
    RETURNING id, name`;
  revalidatePath('/customers');
  return { success: true, message: 'Customer added.', data: { id: row.id, name: row.name } };
}

export async function saveCollector(_prev: ActionResult, fd: FormData): Promise<ActionResult<string>> {
  const user = await getCurrentUser();
  if (!user) return UNAUTHORIZED;
  if (!isAdmin(user)) return FORBIDDEN;
  const id = text(fd, 'id', 36);
  const name = text(fd, 'name');
  if (!name) return { success: false, message: 'Collector name is required.' };
  const contact = optionalText(fd, 'contact_number', 50);
  const area = optionalText(fd, 'area');
  const remarks = optionalText(fd, 'remarks', 1000);
  const active = fd.get('is_active') !== 'false';

  try {
    if (id) {
      if (!isUuid(id)) return { success: false, message: 'Collector not found.' };
      const rows = await sql`
        UPDATE collectors SET name = ${name}, contact_number = ${contact}, area = ${area}, remarks = ${remarks},
               is_active = ${active}, updated_at = NOW()
         WHERE id = ${id} RETURNING id`;
      if (!rows.length) return { success: false, message: 'Collector not found.' };
      revalidatePath('/collectors');
      return { success: true, message: 'Collector saved.', data: id };
    }
    const [row] = await sql`
      INSERT INTO collectors (name, contact_number, area, remarks) VALUES (${name}, ${contact}, ${area}, ${remarks}) RETURNING id`;
    revalidatePath('/collectors');
    return { success: true, message: 'Collector added.', data: row.id };
  } catch (e) {
    if (isUniqueViolation(e)) return { success: false, message: `A collector named "${name}" already exists.` };
    throw e;
  }
}
