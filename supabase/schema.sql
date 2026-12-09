-- ============================================================
-- VaastuDesk CRM — Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================

-- ── Enable UUID extension ──────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── ENUMS ─────────────────────────────────────────────────

CREATE TYPE property_category AS ENUM (
  '1BHK',
  '2BHK',
  '3BHK',
  'Commercial',
  'Plot',
  'Rent'
);

CREATE TYPE lead_status AS ENUM (
  'NEW',
  'CONTACTED',
  'SITE_VISIT',
  'NEGOTIATION',
  'CLOSED',
  'COLD'
);

CREATE TYPE intent_type AS ENUM (
  'BUY',
  'SELL',
  'RENT',
  'INVEST',
  'INQUIRY',
  'UNKNOWN'
);

CREATE TYPE urgency_level AS ENUM (
  'HIGH',
  'MEDIUM',
  'LOW',
  'UNKNOWN'
);

-- ── TABLE: categories (lookup) ─────────────────────────────
CREATE TABLE IF NOT EXISTS categories (
  id            UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          property_category NOT NULL UNIQUE,
  display_label TEXT            NOT NULL,
  description   TEXT,
  created_at    TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- Seed categories
INSERT INTO categories (name, display_label, description) VALUES
  ('1BHK',       '1 BHK Flats',       'Single bedroom, hall, kitchen apartments'),
  ('2BHK',       '2 BHK Flats',       'Two bedroom, hall, kitchen apartments'),
  ('3BHK',       '3 BHK Flats',       'Three bedroom, hall, kitchen apartments'),
  ('Commercial', 'Commercial Spaces',  'Office, shop, showroom, warehouse'),
  ('Plot',       'Plots & Land',       'Residential and agricultural plots'),
  ('Rent',       'Rentals',            'All property types on rent/lease')
ON CONFLICT (name) DO NOTHING;

-- ── TABLE: leads ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS leads (
  id                  UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Contact info
  phone               TEXT            NOT NULL,
  name                TEXT,
  whatsapp_wa_id      TEXT,                        -- Meta WA Cloud API wa_id

  -- Message & intent (parsed by LLM)
  raw_message         TEXT            NOT NULL,
  category            property_category,
  intent_type         intent_type     NOT NULL DEFAULT 'UNKNOWN',
  preferred_locality  TEXT,
  budget_inr_min      BIGINT,
  budget_inr_max      BIGINT,
  urgency             urgency_level   NOT NULL DEFAULT 'UNKNOWN',
  parsed_json         JSONB,                       -- full LLM output stored

  -- CRM state
  status              lead_status     NOT NULL DEFAULT 'NEW',
  broker_notes        TEXT,
  broker_called_at    TIMESTAMPTZ,
  site_visit_date     DATE,

  -- Dedup / tracking
  dedup_key           TEXT            UNIQUE,      -- redis key snapshot at creation
  source              TEXT            NOT NULL DEFAULT 'WHATSAPP',
  firebase_alert_id   TEXT,                        -- Firestore doc id reference

  -- Timestamps
  created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ── TABLE: properties ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS properties (
  id               UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
  title            TEXT            NOT NULL,
  category         property_category NOT NULL,
  locality         TEXT            NOT NULL,
  price_inr        BIGINT,
  rent_inr_month   BIGINT,
  area_sqft        NUMERIC(10, 2),
  floor_number     INT,
  total_floors     INT,
  bedrooms         INT,
  bathrooms        INT,
  parking          BOOLEAN         DEFAULT FALSE,
  furnished        BOOLEAN         DEFAULT FALSE,
  description      TEXT,
  broker_remarks   TEXT,
  is_available     BOOLEAN         NOT NULL DEFAULT TRUE,
  images           TEXT[],                          -- array of public URLs
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ── TABLE: follow_ups ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS follow_ups (
  id               UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id          UUID            NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  scheduled_at     TIMESTAMPTZ     NOT NULL,
  completed_at     TIMESTAMPTZ,
  notes            TEXT,
  outcome          TEXT,
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ── TABLE: message_history ─────────────────────────────────
CREATE TABLE IF NOT EXISTS message_history (
  id               UUID            PRIMARY KEY DEFAULT uuid_generate_v4(),
  lead_id          UUID            NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  direction        TEXT            NOT NULL CHECK (direction IN ('INBOUND', 'OUTBOUND')),
  message_text     TEXT            NOT NULL,
  wa_message_id    TEXT,
  sent_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ── INDEXES ────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_leads_phone         ON leads(phone);
CREATE INDEX IF NOT EXISTS idx_leads_status        ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_category      ON leads(category);
CREATE INDEX IF NOT EXISTS idx_leads_created_at    ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_status_cat    ON leads(status, category);
CREATE INDEX IF NOT EXISTS idx_follow_ups_lead_id  ON follow_ups(lead_id);
CREATE INDEX IF NOT EXISTS idx_follow_ups_scheduled ON follow_ups(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_message_history_lead ON message_history(lead_id);
CREATE INDEX IF NOT EXISTS idx_properties_category  ON properties(category);
CREATE INDEX IF NOT EXISTS idx_properties_available ON properties(is_available);

-- ── AUTO-UPDATE updated_at TRIGGER ────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_properties_updated_at
  BEFORE UPDATE ON properties
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── ROW LEVEL SECURITY (enable once auth is configured) ────
-- ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE message_history ENABLE ROW LEVEL SECURITY;

-- ── VIEWS ──────────────────────────────────────────────────
CREATE OR REPLACE VIEW leads_summary AS
SELECT
  l.id,
  l.phone,
  l.name,
  l.category,
  l.intent_type,
  l.status,
  l.preferred_locality,
  l.budget_inr_min,
  l.budget_inr_max,
  l.urgency,
  l.broker_notes,
  l.created_at,
  l.updated_at,
  COUNT(f.id)  AS follow_up_count,
  COUNT(m.id)  AS message_count
FROM leads l
LEFT JOIN follow_ups     f ON f.lead_id = l.id
LEFT JOIN message_history m ON m.lead_id = l.id
GROUP BY l.id;
