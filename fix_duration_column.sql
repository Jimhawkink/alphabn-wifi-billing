-- Fix duration_hours to support minutes (decimal values)
ALTER TABLE wifi_packages ALTER COLUMN duration_hours TYPE double precision;
ALTER TABLE wifi_vouchers ALTER COLUMN duration_hours TYPE double precision;

-- Add mikrotik_synced flag so MikroTik knows which users to create
ALTER TABLE wifi_vouchers ADD COLUMN IF NOT EXISTS mikrotik_synced boolean DEFAULT false;
