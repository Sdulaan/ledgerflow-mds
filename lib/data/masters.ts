import 'server-only';
import { query, sql } from '@/lib/db';
import type { AppUser, Collector, Customer } from '@/types';

export async function getCustomers(q?: string): Promise<(Customer & { invoice_count: number; total_amount: number })[]> {
  const like = q ? `%${q}%` : null;
  const rows = await query(
    `SELECT c.id, c.name, c.address, c.contact_number, c.email, c.remarks, c.is_active, c.created_at,
            COUNT(i.id)::int AS invoice_count, COALESCE(SUM(i.amount), 0)::float AS total_amount
       FROM customers c LEFT JOIN collection_items i ON i.customer_id = c.id
      WHERE ($1::text IS NULL OR c.name ILIKE $1 OR c.contact_number ILIKE $1 OR c.email ILIKE $1)
      GROUP BY c.id ORDER BY LOWER(c.name)`,
    [like]
  );
  return rows;
}

export async function getCustomer(id: string): Promise<Customer | null> {
  const rows = await sql`SELECT id, name, address, contact_number, email, remarks, is_active, created_at FROM customers WHERE id = ${id}`;
  return rows[0] ?? null;
}

/** Names for the customer autocomplete. */
export async function getCustomerOptions(): Promise<{ id: string; name: string; is_active: boolean }[]> {
  return sql`SELECT id, name, is_active FROM customers ORDER BY LOWER(name)`;
}

export async function getCollectors(): Promise<(Collector & { collection_count: number; total_amount: number })[]> {
  return sql`
    SELECT c.id, c.name, c.contact_number, c.area, c.remarks, c.is_active, c.created_at,
           (SELECT COUNT(*)::int FROM collections h WHERE h.collector_id = c.id) AS collection_count,
           (SELECT COALESCE(SUM(i.amount), 0)::float FROM collections h JOIN collection_items i ON i.collection_id = h.id
             WHERE h.collector_id = c.id) AS total_amount
      FROM collectors c ORDER BY LOWER(c.name)
  `;
}

export async function getCollector(id: string): Promise<Collector | null> {
  const rows = await sql`SELECT id, name, contact_number, area, remarks, is_active, created_at FROM collectors WHERE id = ${id}`;
  return rows[0] ?? null;
}

export async function getCollectorOptions(): Promise<{ id: string; name: string; is_active: boolean }[]> {
  return sql`SELECT id, name, is_active FROM collectors ORDER BY LOWER(name)`;
}

export async function getUsers(): Promise<AppUser[]> {
  return sql`SELECT id, username, full_name, role, collector_id, is_active, created_at FROM users ORDER BY LOWER(COALESCE(full_name, username))`;
}
