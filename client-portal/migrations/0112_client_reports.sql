CREATE TABLE IF NOT EXISTS client_report_settings (
 client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
 cadence INTEGER NOT NULL CHECK(cadence IN (0,1,4)),
 anchor_date TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('seo','care')),
 theme TEXT NOT NULL CHECK(theme IN ('roofing','detailing','training','caring','pawprints','prunus')),
 format TEXT NOT NULL CHECK(format IN ('visual','detailed')),
 recipient TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS client_reports (
 id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
 due_date TEXT NOT NULL, period_start TEXT NOT NULL, period_end TEXT NOT NULL,
 kind TEXT NOT NULL, theme TEXT NOT NULL, format TEXT NOT NULL,
 payload TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', next_steps TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','approved','sent','historical')),
 revision INTEGER NOT NULL DEFAULT 1, recipient TEXT NOT NULL DEFAULT '',
 subject TEXT NOT NULL DEFAULT '', email_body TEXT NOT NULL DEFAULT '',
 approved_at TEXT, sent_at TEXT, provider_id TEXT, original_key TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 UNIQUE(client_id,due_date)
);
CREATE INDEX IF NOT EXISTS idx_client_reports_history ON client_reports(client_id,due_date DESC);
-- Named paid clients only; no new agreements or reporting schedules for family/owned sites.
INSERT OR IGNORE INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format)
 SELECT id,1,'2027-01-01','seo','detailing','detailed' FROM clients WHERE lower(replace(domain,'www.',''))='pppowerdetailing.com';
INSERT OR IGNORE INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format)
 SELECT id,1,'2027-01-01','seo','training','detailed' FROM clients WHERE lower(replace(domain,'www.',''))='response-training.com';
INSERT OR IGNORE INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format)
 SELECT id,1,'2027-01-11','seo','roofing','visual' FROM clients WHERE lower(replace(domain,'www.',''))='residential-roofing.co.uk';
INSERT OR IGNORE INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format)
 SELECT id,4,'2027-01-01','care','caring','visual' FROM clients WHERE lower(replace(domain,'www.',''))='caringcompanionspetcare.co.uk';
INSERT OR IGNORE INTO client_report_settings(client_id,cadence,anchor_date,kind,theme,format)
 SELECT id,4,'2027-02-01','care','pawprints','visual' FROM clients WHERE lower(replace(domain,'www.',''))='pawprintscotswolds.com';
