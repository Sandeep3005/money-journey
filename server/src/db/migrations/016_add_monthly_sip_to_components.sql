ALTER TABLE components ADD COLUMN monthly_sip REAL NOT NULL DEFAULT 0 CHECK(monthly_sip >= 0);
