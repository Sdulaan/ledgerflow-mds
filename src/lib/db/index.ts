import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { normalizeCollectionItems } from '../domain';
import type {
  CollectionBatch,
  CollectionItem,
  Collector,
  Customer,
  EntityStatus,
  PaymentType,
} from '../types';
import {
  createSeedBatches,
  createSeedCollectors,
  createSeedCustomers,
} from './seed';

interface MockStore {
  customers: Customer[];
  collectors: Collector[];
  batches: CollectionBatch[];
}

const globalForDb = globalThis as typeof globalThis & {
  __ledgerflowMockStore?: MockStore;
};

function getMockStore(): MockStore {
  if (!globalForDb.__ledgerflowMockStore) {
    globalForDb.__ledgerflowMockStore = {
      customers: createSeedCustomers(),
      collectors: createSeedCollectors(),
      batches: createSeedBatches(),
    };
  }
  return globalForDb.__ledgerflowMockStore;
}

function getNeonSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  return neon(url);
}

export function getDatabaseMode(): 'neon-postgres' | 'mock-development' {
  return process.env.DATABASE_URL?.trim() ? 'neon-postgres' : 'mock-development';
}

// ---------------------------------------------------------------------------
// Customers Repository
// ---------------------------------------------------------------------------

export async function listCustomers(search?: string): Promise<Customer[]> {
  const sql = getNeonSql();
  const q = search?.trim().toLowerCase() || '';

  if (sql) {
    const rows = q
      ? await sql`
          SELECT id, code, name, contact_person, phone, email, address, status, created_at, updated_at
          FROM customers
          WHERE LOWER(name) LIKE ${`%${q}%`} OR LOWER(code) LIKE ${`%${q}%`}
          ORDER BY name ASC
        `
      : await sql`
          SELECT id, code, name, contact_person, phone, email, address, status, created_at, updated_at
          FROM customers
          ORDER BY name ASC
        `;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      contactPerson: String(r.contact_person ?? ''),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      address: String(r.address ?? ''),
      status: r.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  const store = getMockStore();
  const filtered = q
    ? store.customers.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.contactPerson.toLowerCase().includes(q)
      )
    : store.customers;
  return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCustomer(input: {
  name: string;
  code?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  status?: EntityStatus;
}): Promise<Customer> {
  const now = new Date().toISOString();
  const id = `cust-${crypto.randomUUID().slice(0, 8)}`;
  const store = getMockStore();
  const code =
    input.code?.trim() ||
    `CUS-${String(1001 + store.customers.length + 1).padStart(4, '0')}`;
  const customer: Customer = {
    id,
    code,
    name: input.name.trim(),
    contactPerson: (input.contactPerson || '').trim(),
    phone: (input.phone || '').trim(),
    email: (input.email || '').trim(),
    address: (input.address || '').trim(),
    status: input.status === 'Inactive' ? 'Inactive' : 'Active',
    createdAt: now,
    updatedAt: now,
  };

  const sql = getNeonSql();
  if (sql) {
    await sql`
      INSERT INTO customers (id, code, name, contact_person, phone, email, address, status, created_at, updated_at)
      VALUES (${customer.id}, ${customer.code}, ${customer.name}, ${customer.contactPerson}, ${customer.phone}, ${customer.email}, ${customer.address}, ${customer.status}, ${customer.createdAt}, ${customer.updatedAt})
    `;
    return customer;
  }

  store.customers.push(customer);
  return customer;
}

export async function updateCustomer(
  id: string,
  input: {
    name: string;
    code?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    status?: EntityStatus;
  }
): Promise<Customer | null> {
  const now = new Date().toISOString();
  const sql = getNeonSql();
  if (sql) {
    const rows = await sql`
      UPDATE customers
      SET name = ${input.name.trim()},
          code = COALESCE(${input.code?.trim() || null}, code),
          contact_person = ${(input.contactPerson || '').trim()},
          phone = ${(input.phone || '').trim()},
          email = ${(input.email || '').trim()},
          address = ${(input.address || '').trim()},
          status = ${input.status === 'Inactive' ? 'Inactive' : 'Active'},
          updated_at = ${now}
      WHERE id = ${id}
      RETURNING id, code, name, contact_person, phone, email, address, status, created_at, updated_at
    `;
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      contactPerson: String(r.contact_person ?? ''),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      address: String(r.address ?? ''),
      status: r.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const store = getMockStore();
  const idx = store.customers.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const existing = store.customers[idx];
  const updated: Customer = {
    ...existing,
    name: input.name.trim(),
    code: input.code?.trim() || existing.code,
    contactPerson: (input.contactPerson ?? existing.contactPerson).trim(),
    phone: (input.phone ?? existing.phone).trim(),
    email: (input.email ?? existing.email).trim(),
    address: (input.address ?? existing.address).trim(),
    status: input.status === 'Inactive' ? 'Inactive' : 'Active',
    updatedAt: now,
  };
  store.customers[idx] = updated;

  // Keep customer name synchronized across existing collection records
  for (const batch of store.batches) {
    for (const item of batch.items) {
      if (item.customerId === id) {
        item.customerName = updated.name;
      }
    }
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Cash Collectors Repository
// ---------------------------------------------------------------------------

export async function listCollectors(): Promise<Collector[]> {
  const sql = getNeonSql();
  if (sql) {
    const rows = await sql`
      SELECT id, code, name, phone, email, territory, status, created_at, updated_at
      FROM collectors
      ORDER BY name ASC
    `;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      territory: String(r.territory ?? ''),
      status: r.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  const store = getMockStore();
  return [...store.collectors].sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCollectorById(id: string): Promise<Collector | null> {
  const collectors = await listCollectors();
  return collectors.find((c) => c.id === id) ?? null;
}

export async function createCollector(input: {
  name: string;
  code?: string;
  phone?: string;
  email?: string;
  territory?: string;
  status?: EntityStatus;
}): Promise<Collector> {
  const now = new Date().toISOString();
  const id = `col-${crypto.randomUUID().slice(0, 8)}`;
  const store = getMockStore();
  const code =
    input.code?.trim() ||
    `CC-${String(store.collectors.length + 1).padStart(2, '0')}`;
  const collector: Collector = {
    id,
    code,
    name: input.name.trim(),
    phone: (input.phone || '').trim(),
    email: (input.email || '').trim(),
    territory: (input.territory || '').trim(),
    status: input.status === 'Inactive' ? 'Inactive' : 'Active',
    createdAt: now,
    updatedAt: now,
  };

  const sql = getNeonSql();
  if (sql) {
    await sql`
      INSERT INTO collectors (id, code, name, phone, email, territory, status, created_at, updated_at)
      VALUES (${collector.id}, ${collector.code}, ${collector.name}, ${collector.phone}, ${collector.email}, ${collector.territory}, ${collector.status}, ${collector.createdAt}, ${collector.updatedAt})
    `;
    return collector;
  }

  store.collectors.push(collector);
  return collector;
}

export async function updateCollector(
  id: string,
  input: {
    name: string;
    code?: string;
    phone?: string;
    email?: string;
    territory?: string;
    status?: EntityStatus;
  }
): Promise<Collector | null> {
  const now = new Date().toISOString();
  const sql = getNeonSql();
  if (sql) {
    const rows = await sql`
      UPDATE collectors
      SET name = ${input.name.trim()},
          code = COALESCE(${input.code?.trim() || null}, code),
          phone = ${(input.phone || '').trim()},
          email = ${(input.email || '').trim()},
          territory = ${(input.territory || '').trim()},
          status = ${input.status === 'Inactive' ? 'Inactive' : 'Active'},
          updated_at = ${now}
      WHERE id = ${id}
      RETURNING id, code, name, phone, email, territory, status, created_at, updated_at
    `;
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      territory: String(r.territory ?? ''),
      status: r.status === 'Inactive' ? 'Inactive' : 'Active',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  const store = getMockStore();
  const idx = store.collectors.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const existing = store.collectors[idx];
  const updated: Collector = {
    ...existing,
    name: input.name.trim(),
    code: input.code?.trim() || existing.code,
    phone: (input.phone ?? existing.phone).trim(),
    email: (input.email ?? existing.email).trim(),
    territory: (input.territory ?? existing.territory).trim(),
    status: input.status === 'Inactive' ? 'Inactive' : 'Active',
    updatedAt: now,
  };
  store.collectors[idx] = updated;

  for (const batch of store.batches) {
    if (batch.collectorId === id) {
      batch.collectorName = updated.name;
    }
  }
  return updated;
}

// ---------------------------------------------------------------------------
// Collection Batches Repository
// ---------------------------------------------------------------------------

export async function listBatches(collectorId?: string): Promise<CollectionBatch[]> {
  const sql = getNeonSql();
  if (sql) {
    const batchRows =
      collectorId && collectorId !== 'all'
        ? await sql`
            SELECT b.id, b.collection_date::text AS collection_date, b.reference_number,
                   b.collector_id, c.name AS collector_name, b.created_by, b.updated_by,
                   b.created_at, b.updated_at
            FROM collection_batches b
            JOIN collectors c ON c.id = b.collector_id
            WHERE b.collector_id = ${collectorId}
            ORDER BY b.collection_date DESC, b.created_at DESC
          `
        : await sql`
            SELECT b.id, b.collection_date::text AS collection_date, b.reference_number,
                   b.collector_id, c.name AS collector_name, b.created_by, b.updated_by,
                   b.created_at, b.updated_at
            FROM collection_batches b
            JOIN collectors c ON c.id = b.collector_id
            ORDER BY b.collection_date DESC, b.created_at DESC
          `;
    const itemRows = await sql`
      SELECT id, batch_id, line_no, customer_id, customer_name, invoice_number,
             invoice_date::text AS invoice_date, amount, payment_type, cheque_number,
             payment_date::text AS payment_date, credit_days, remarks
      FROM collection_items
      ORDER BY line_no ASC
    `;
    const itemsByBatch = new Map<string, CollectionItem[]>();
    for (const r of itemRows) {
      const bId = String(r.batch_id);
      const list = itemsByBatch.get(bId) || [];
      list.push({
        id: String(r.id),
        lineNo: Number(r.line_no),
        customerId: r.customer_id ? String(r.customer_id) : null,
        customerName: String(r.customer_name),
        invoiceNumber: String(r.invoice_number),
        invoiceDate: String(r.invoice_date).slice(0, 10),
        amount: Number(r.amount),
        paymentType: r.payment_type === 'Cheque' ? 'Cheque' : 'Cash',
        chequeNumber: String(r.cheque_number ?? ''),
        paymentDate: String(r.payment_date).slice(0, 10),
        creditDays: Number(r.credit_days),
        remarks: String(r.remarks ?? ''),
      });
      itemsByBatch.set(bId, list);
    }

    return batchRows.map((b) => ({
      id: String(b.id),
      collectionDate: String(b.collection_date).slice(0, 10),
      referenceNumber: String(b.reference_number),
      collectorId: String(b.collector_id),
      collectorName: String(b.collector_name),
      createdBy: String(b.created_by),
      updatedBy: String(b.updated_by),
      createdAt: String(b.created_at),
      updatedAt: String(b.updated_at),
      items: itemsByBatch.get(String(b.id)) || [],
    }));
  }

  const store = getMockStore();
  const filtered =
    collectorId && collectorId !== 'all'
      ? store.batches.filter((b) => b.collectorId === collectorId)
      : store.batches;
  return [...filtered].sort((a, b) => {
    if (a.collectionDate !== b.collectionDate) {
      return b.collectionDate.localeCompare(a.collectionDate);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export async function getBatchById(id: string): Promise<CollectionBatch | null> {
  const batches = await listBatches();
  return batches.find((b) => b.id === id) ?? null;
}

export interface SaveBatchPayload {
  collectionDate: string;
  referenceNumber: string;
  collectorId: string;
  actorName: string;
  items: Array<{
    id?: string;
    customerId: string | null;
    customerName: string;
    invoiceNumber: string;
    invoiceDate: string;
    amount: number;
    paymentType: PaymentType;
    chequeNumber: string;
    paymentDate: string;
    remarks: string;
  }>;
}

export async function createBatch(
  payload: SaveBatchPayload
): Promise<CollectionBatch | null> {
  const collector = await getCollectorById(payload.collectorId);
  if (!collector) return null;

  const now = new Date().toISOString();
  const batchId = `batch-${crypto.randomUUID().slice(0, 8)}`;
  const normalizedItems = normalizeCollectionItems(
    payload.items.map((item, idx) => ({
      ...item,
      id: `${batchId}-L${idx + 1}`,
    }))
  );

  const batch: CollectionBatch = {
    id: batchId,
    collectionDate: payload.collectionDate,
    referenceNumber: payload.referenceNumber.trim(),
    collectorId: collector.id,
    collectorName: collector.name,
    createdBy: payload.actorName,
    updatedBy: payload.actorName,
    createdAt: now,
    updatedAt: now,
    items: normalizedItems,
  };

  const sql = getNeonSql();
  if (sql) {
    await sql`
      INSERT INTO collection_batches (id, collection_date, reference_number, collector_id, created_by, updated_by, created_at, updated_at)
      VALUES (${batch.id}, ${batch.collectionDate}, ${batch.referenceNumber}, ${batch.collectorId}, ${batch.createdBy}, ${batch.updatedBy}, ${batch.createdAt}, ${batch.updatedAt})
    `;
    for (const item of batch.items) {
      await sql`
        INSERT INTO collection_items (id, batch_id, line_no, customer_id, customer_name, invoice_number, invoice_date, amount, payment_type, cheque_number, payment_date, credit_days, remarks)
        VALUES (${item.id}, ${batch.id}, ${item.lineNo}, ${item.customerId}, ${item.customerName}, ${item.invoiceNumber}, ${item.invoiceDate}, ${item.amount}, ${item.paymentType}, ${item.chequeNumber}, ${item.paymentDate}, ${item.creditDays ?? 0}, ${item.remarks})
      `;
    }
    return batch;
  }

  const store = getMockStore();
  store.batches.unshift(batch);
  return batch;
}

export async function updateBatch(
  id: string,
  payload: SaveBatchPayload
): Promise<CollectionBatch | null> {
  const collector = await getCollectorById(payload.collectorId);
  if (!collector) return null;

  const now = new Date().toISOString();
  const normalizedItems = normalizeCollectionItems(
    payload.items.map((item, idx) => ({
      ...item,
      id: item.id || `${id}-L${idx + 1}`,
    }))
  );

  const sql = getNeonSql();
  if (sql) {
    const existing = await getBatchById(id);
    if (!existing) return null;
    await sql`
      UPDATE collection_batches
      SET collection_date = ${payload.collectionDate},
          reference_number = ${payload.referenceNumber.trim()},
          collector_id = ${collector.id},
          updated_by = ${payload.actorName},
          updated_at = ${now}
      WHERE id = ${id}
    `;
    await sql`DELETE FROM collection_items WHERE batch_id = ${id}`;
    for (const item of normalizedItems) {
      await sql`
        INSERT INTO collection_items (id, batch_id, line_no, customer_id, customer_name, invoice_number, invoice_date, amount, payment_type, cheque_number, payment_date, credit_days, remarks)
        VALUES (${item.id}, ${id}, ${item.lineNo}, ${item.customerId}, ${item.customerName}, ${item.invoiceNumber}, ${item.invoiceDate}, ${item.amount}, ${item.paymentType}, ${item.chequeNumber}, ${item.paymentDate}, ${item.creditDays ?? 0}, ${item.remarks})
      `;
    }
    return {
      ...existing,
      collectionDate: payload.collectionDate,
      referenceNumber: payload.referenceNumber.trim(),
      collectorId: collector.id,
      collectorName: collector.name,
      updatedBy: payload.actorName,
      updatedAt: now,
      items: normalizedItems,
    };
  }

  const store = getMockStore();
  const idx = store.batches.findIndex((b) => b.id === id);
  if (idx === -1) return null;
  const existing = store.batches[idx];
  const updated: CollectionBatch = {
    ...existing,
    collectionDate: payload.collectionDate,
    referenceNumber: payload.referenceNumber.trim(),
    collectorId: collector.id,
    collectorName: collector.name,
    updatedBy: payload.actorName,
    updatedAt: now,
    items: normalizedItems,
  };
  store.batches[idx] = updated;
  return updated;
}

export async function deleteBatch(id: string): Promise<boolean> {
  const sql = getNeonSql();
  if (sql) {
    const rows = await sql`
      DELETE FROM collection_batches WHERE id = ${id} RETURNING id
    `;
    return rows.length > 0;
  }

  const store = getMockStore();
  const before = store.batches.length;
  store.batches = store.batches.filter((b) => b.id !== id);
  return store.batches.length < before;
}
