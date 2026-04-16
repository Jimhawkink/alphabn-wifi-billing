-- Outage recovery / compensation schema
-- Run in Supabase SQL editor for AlphaBN WiFi Billing

CREATE TABLE IF NOT EXISTS wifi_outage_events (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  reason TEXT,
  area_scope TEXT NOT NULL DEFAULT 'global',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'cancelled')),
  created_by TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS wifi_compensation_ledger (
  id BIGSERIAL PRIMARY KEY,
  outage_id BIGINT REFERENCES wifi_outage_events(id),
  voucher_id BIGINT REFERENCES wifi_vouchers(id),
  payment_id BIGINT REFERENCES wifi_payments(id),
  phone_number TEXT,
  compensation_type TEXT NOT NULL DEFAULT 'extend' CHECK (compensation_type IN ('extend', 'free_grace')),
  requested_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  granted_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  reason TEXT,
  admin_note TEXT,
  idempotency_key TEXT UNIQUE,
  created_by TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE wifi_vouchers
  ADD COLUMN IF NOT EXISTS compensated_hours NUMERIC(10,2) NOT NULL DEFAULT 0;

ALTER TABLE wifi_vouchers
  ADD COLUMN IF NOT EXISTS last_compensated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_outage_events_status ON wifi_outage_events(status);
CREATE INDEX IF NOT EXISTS idx_outage_events_window ON wifi_outage_events(starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_compensation_voucher ON wifi_compensation_ledger(voucher_id);
CREATE INDEX IF NOT EXISTS idx_compensation_phone ON wifi_compensation_ledger(phone_number);

ALTER TABLE wifi_outage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE wifi_compensation_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all wifi_outage_events" ON wifi_outage_events FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all wifi_compensation_ledger" ON wifi_compensation_ledger FOR ALL USING (true) WITH CHECK (true);
