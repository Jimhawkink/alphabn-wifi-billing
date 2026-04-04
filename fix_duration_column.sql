-- Change duration_hours from integer to decimal so we can store minutes (e.g. 0.1667 for 10 mins)
ALTER TABLE wifi_packages ALTER COLUMN duration_hours TYPE double precision;

-- Also fix in vouchers table if it exists
ALTER TABLE wifi_vouchers ALTER COLUMN duration_hours TYPE double precision;
