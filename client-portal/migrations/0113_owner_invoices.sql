-- Owner-only invoicing records. No customer-facing data or payment mutations.
CREATE TABLE IF NOT EXISTS owner_invoice_settings (
 id INTEGER PRIMARY KEY CHECK(id=1),
 payment_cipher TEXT NOT NULL,
 changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS owner_invoices (
 id TEXT PRIMARY KEY,
 client_key TEXT NOT NULL CHECK(client_key IN ('response-training','residential-roofing')),
 invoice_number TEXT COLLATE NOCASE NOT NULL UNIQUE,
 recipient TEXT NOT NULL,
 description TEXT NOT NULL,
 amount_pence INTEGER NOT NULL CHECK(amount_pence>0),
 issue_date TEXT NOT NULL,
 due_date TEXT NOT NULL,
 period_start TEXT NOT NULL,
 period_end TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','approved')),
 payment_cipher TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 approved_at TEXT,
 approved_by TEXT,
 UNIQUE(client_key,period_start)
);
CREATE INDEX IF NOT EXISTS owner_invoices_created ON owner_invoices(issue_date DESC);
