import 'server-only';
import { query } from '@/lib/db';
import type { Collection, CollectionItem, CollectionRecord } from '@/types';

export interface CollectionFilters {
  collectorId?: string;
  from?: string;
  to?: string;
  /** Reference or invoice number. */
  q?: string;
}

export interface CollectionSummary {
  id: string;
  collection_date: string;
  reference_number: string;
  collector_id: string;
  collector_name: string;
  created_by: string | null;
  lines: number;
  cash: number;
  cheque: number;
  total: number;
}

export const PAGE_SIZE = 50;

function where(f: CollectionFilters, params: unknown[]): string {
  const c: string[] = ['TRUE'];
  const add = (v: unknown) => (params.push(v), `$${params.length}`);
  if (f.collectorId) c.push(`h.collector_id = ${add(f.collectorId)}::uuid`);
  if (f.from) c.push(`h.collection_date >= ${add(f.from)}::date`);
  if (f.to) c.push(`h.collection_date <= ${add(f.to)}::date`);
  if (f.q) {
    const p = add(`%${f.q}%`);
    c.push(`(h.reference_number ILIKE ${p} OR EXISTS (SELECT 1 FROM collection_items x WHERE x.collection_id = h.id AND x.invoice_number ILIKE ${p}))`);
  }
  return c.join(' AND ');
}

export async function getCollections(f: CollectionFilters, page = 1): Promise<{ rows: CollectionSummary[]; count: number; total: number }> {
  const params: unknown[] = [];
  const w = where(f, params);
  const [rows, [agg]] = await Promise.all([
    query(
      `SELECT h.id, h.collection_date::text, h.reference_number, h.collector_id, c.name AS collector_name, h.created_by,
              COUNT(i.id)::int AS lines,
              COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CASH'), 0)::float AS cash,
              COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CHEQUE'), 0)::float AS cheque,
              COALESCE(SUM(i.amount), 0)::float AS total
         FROM collections h
         JOIN collectors c ON c.id = h.collector_id
         LEFT JOIN collection_items i ON i.collection_id = h.id
        WHERE ${w}
        GROUP BY h.id, c.name
        ORDER BY h.collection_date DESC, h.created_at DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(Math.max(1, page) - 1) * PAGE_SIZE}`,
      params
    ),
    query(
      `SELECT COUNT(DISTINCT h.id)::int AS count, COALESCE(SUM(i.amount), 0)::float AS total
         FROM collections h LEFT JOIN collection_items i ON i.collection_id = h.id WHERE ${w}`,
      params
    ),
  ]);
  return { rows, count: agg.count, total: agg.total };
}

const ITEM_COLUMNS = `i.id, i.line_no, i.customer_id, cu.name AS customer_name, i.invoice_number, i.invoice_date::text,
  i.amount::float, i.payment_type, i.cheque_number, i.payment_date::text, i.credit_days, i.remarks`;

export async function getCollection(id: string): Promise<Collection | null> {
  const [header] = await query(
    `SELECT h.id, h.collection_date::text, h.reference_number, h.collector_id, c.name AS collector_name,
            h.created_by, cb.full_name AS created_by_name, h.updated_at, ub.full_name AS updated_by_name
       FROM collections h
       JOIN collectors c ON c.id = h.collector_id
       LEFT JOIN users cb ON cb.id = h.created_by
       LEFT JOIN users ub ON ub.id = h.updated_by
      WHERE h.id = $1`,
    [id]
  );
  if (!header) return null;
  const items = (await query(
    `SELECT ${ITEM_COLUMNS} FROM collection_items i JOIN customers cu ON cu.id = i.customer_id
      WHERE i.collection_id = $1 ORDER BY i.line_no`,
    [id]
  )) as CollectionItem[];
  return { ...header, items };
}

export interface RecordFilters {
  collectorId?: string;
  customerId?: string;
  paymentType?: 'CASH' | 'CHEQUE';
  invoice?: string;
  from?: string;
  to?: string;
}

/** Invoice lines with their collection header, filtered by collection date. */
export async function getRecords(f: RecordFilters): Promise<CollectionRecord[]> {
  const params: unknown[] = [];
  const add = (v: unknown) => (params.push(v), `$${params.length}`);
  const c: string[] = ['TRUE'];
  if (f.collectorId) c.push(`h.collector_id = ${add(f.collectorId)}::uuid`);
  if (f.customerId) c.push(`i.customer_id = ${add(f.customerId)}::uuid`);
  if (f.paymentType) c.push(`i.payment_type = ${add(f.paymentType)}`);
  if (f.invoice) c.push(`i.invoice_number ILIKE ${add(`%${f.invoice}%`)}`);
  if (f.from) c.push(`h.collection_date >= ${add(f.from)}::date`);
  if (f.to) c.push(`h.collection_date <= ${add(f.to)}::date`);
  return query(
    `SELECT ${ITEM_COLUMNS}, h.id AS collection_id, h.collection_date::text, h.reference_number, h.collector_id, co.name AS collector_name
       FROM collection_items i
       JOIN collections h ON h.id = i.collection_id
       JOIN collectors co ON co.id = h.collector_id
       JOIN customers cu ON cu.id = i.customer_id
      WHERE ${c.join(' AND ')}
      ORDER BY h.collection_date, LOWER(h.reference_number), i.line_no`,
    params
  );
}

export interface MonthTotal {
  month: string;
  cash: number;
  cheque: number;
  total: number;
}

/** Cash / cheque totals per month of the year (all 12 months, zero-filled), by collection date. */
export async function getMonthTotals(year: number, collectorId?: string): Promise<MonthTotal[]> {
  const rows = await query(
    `SELECT to_char(h.collection_date, 'YYYY-MM') AS month,
            COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CASH'), 0)::float AS cash,
            COALESCE(SUM(i.amount) FILTER (WHERE i.payment_type = 'CHEQUE'), 0)::float AS cheque
       FROM collections h JOIN collection_items i ON i.collection_id = h.id
      WHERE EXTRACT(YEAR FROM h.collection_date) = $1 AND ($2::uuid IS NULL OR h.collector_id = $2::uuid)
      GROUP BY 1`,
    [year, collectorId ?? null]
  );
  const byMonth = new Map(rows.map((r) => [r.month as string, r]));
  return Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, '0')}`;
    const r = byMonth.get(month);
    const cash = r?.cash ?? 0;
    const cheque = r?.cheque ?? 0;
    return { month, cash, cheque, total: Math.round((cash + cheque) * 100) / 100 };
  });
}

/** Years that have collections, plus the current one, newest first. */
export async function getYears(current: number): Promise<number[]> {
  const rows = await query(`SELECT DISTINCT EXTRACT(YEAR FROM collection_date)::int AS y FROM collections`);
  return [...new Set([current, ...rows.map((r) => r.y as number)])].sort((a, b) => b - a);
}

/** Totals per cash collector for one month (collectors with no collections are left out). */
export async function getCollectorTotals(month: string): Promise<{ name: string; amount: number; count: number }[]> {
  return query(
    `SELECT c.name, COALESCE(SUM(i.amount), 0)::float AS amount, COUNT(i.id)::int AS count
       FROM collections h JOIN collectors c ON c.id = h.collector_id JOIN collection_items i ON i.collection_id = h.id
      WHERE to_char(h.collection_date, 'YYYY-MM') = $1
      GROUP BY c.id, c.name ORDER BY amount DESC`,
    [month]
  );
}
