-- Collection Report Management System — base schema.
-- Applied by scripts/migrate.mjs (run: node --env-file=.env.local scripts/migrate.mjs)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Cash collectors
CREATE TABLE IF NOT EXISTS collectors (
  id             UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  name           VARCHAR(255) NOT NULL,
  contact_number VARCHAR(50),
  area           VARCHAR(255),
  remarks        TEXT,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_collectors_name ON collectors (LOWER(name));

-- Login accounts. A standard user linked to a collector can only enter and edit that collector's collections.
CREATE TABLE IF NOT EXISTS users (
  id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  username      VARCHAR(64)  NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  full_name     VARCHAR(120),
  role          VARCHAR(20)  NOT NULL DEFAULT 'STANDARD' CHECK (role IN ('ADMIN', 'STANDARD')),
  collector_id  UUID         REFERENCES collectors(id) ON DELETE SET NULL,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Customers
CREATE TABLE IF NOT EXISTS customers (
  id             UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  name           VARCHAR(255) NOT NULL,
  address        TEXT,
  contact_number VARCHAR(50),
  email          VARCHAR(255),
  remarks        TEXT,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_by     UUID         REFERENCES users(id),
  updated_at     TIMESTAMPTZ,
  updated_by     UUID         REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_name ON customers (LOWER(name));

-- Collection header: one per collection date + reference number + cash collector
CREATE TABLE IF NOT EXISTS collections (
  id               UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  collection_date  DATE         NOT NULL,
  reference_number VARCHAR(100) NOT NULL,
  collector_id     UUID         NOT NULL REFERENCES collectors(id) ON DELETE RESTRICT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  created_by       UUID         REFERENCES users(id),
  updated_at       TIMESTAMPTZ,
  updated_by       UUID         REFERENCES users(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_collections_ref ON collections (collector_id, LOWER(reference_number));
CREATE INDEX IF NOT EXISTS idx_collections_date ON collections (collection_date);

-- Invoice lines. Credit days = payment date (cash received / cheque date) − invoice date.
CREATE TABLE IF NOT EXISTS collection_items (
  id             UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
  collection_id  UUID           NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  line_no        INTEGER        NOT NULL,
  customer_id    UUID           NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  invoice_number VARCHAR(100)   NOT NULL,
  invoice_date   DATE           NOT NULL,
  amount         NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  payment_type   VARCHAR(10)    NOT NULL CHECK (payment_type IN ('CASH', 'CHEQUE')),
  cheque_number  VARCHAR(100),
  payment_date   DATE           NOT NULL,
  credit_days    INTEGER        GENERATED ALWAYS AS (payment_date - invoice_date) STORED,
  remarks        TEXT,
  CHECK (payment_type = 'CASH' OR cheque_number IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_items_collection ON collection_items (collection_id);
CREATE INDEX IF NOT EXISTS idx_items_customer   ON collection_items (customer_id);
CREATE INDEX IF NOT EXISTS idx_items_invoice    ON collection_items (LOWER(invoice_number));
