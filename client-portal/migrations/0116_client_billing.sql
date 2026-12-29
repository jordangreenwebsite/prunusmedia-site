-- Billing is separately tenant-scoped; only billing owners can view.
CREATE TABLE IF NOT EXISTS client_billing_settings (
 client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
 plan_name TEXT NOT NULL DEFAULT '',
 monthly_pence INTEGER CHECK(monthly_pence IS NULL OR monthly_pence>=0),
 payment_method TEXT NOT NULL DEFAULT 'other' CHECK(payment_method IN ('other','bank','direct_debit','stripe','none')),
 subscription_id TEXT UNIQUE,
 stripe_customer_id TEXT,
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_stripe_customer ON client_billing_settings(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS client_billing_invoices (
 id TEXT PRIMARY KEY,
 client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
 invoice_number TEXT NOT NULL, issue_date TEXT NOT NULL, amount_pence INTEGER NOT NULL CHECK(amount_pence>=0),
 payment_status TEXT NOT NULL DEFAULT 'unknown' CHECK(payment_status IN ('unknown','unpaid','paid')),
 pdf_key TEXT NOT NULL UNIQUE,
 source TEXT NOT NULL DEFAULT 'sent_original',
 created_at TEXT DEFAULT (datetime('now')),
 UNIQUE(client_id, invoice_number)
);
CREATE INDEX IF NOT EXISTS client_billing_invoices_client ON client_billing_invoices(client_id,issue_date DESC);
CREATE TABLE IF NOT EXISTS client_billing_requests (
 id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('upgrade','downgrade','billing question')),
 note TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','complete')),
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 completed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_one_open_request ON client_billing_requests(client_id,kind) WHERE status='open';
