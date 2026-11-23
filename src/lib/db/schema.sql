-- LedgerFlow Collection Report Management System
-- Neon Serverless Postgres Schema (run when attaching DATABASE_URL)

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS collectors (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  territory TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS collection_batches (
  id TEXT PRIMARY KEY,
  collection_date DATE NOT NULL,
  reference_number TEXT NOT NULL,
  collector_id TEXT NOT NULL REFERENCES collectors(id) ON DELETE RESTRICT,
  created_by TEXT NOT NULL DEFAULT 'system',
  updated_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS collection_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES collection_batches(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  invoice_date DATE NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_type TEXT NOT NULL CHECK (payment_type IN ('Cash', 'Cheque')),
  cheque_number TEXT NOT NULL DEFAULT '',
  payment_date DATE NOT NULL,
  credit_days INTEGER NOT NULL,
  remarks TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_batches_date ON collection_batches (collection_date);
CREATE INDEX IF NOT EXISTS idx_batches_collector ON collection_batches (collector_id);
CREATE INDEX IF NOT EXISTS idx_items_batch ON collection_items (batch_id);
CREATE INDEX IF NOT EXISTS idx_items_customer ON collection_items (customer_id);
CREATE INDEX IF NOT EXISTS idx_items_invoice ON collection_items (invoice_number);
