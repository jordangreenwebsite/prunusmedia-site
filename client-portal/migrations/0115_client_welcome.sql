-- Transactional welcome, created atomically with the invited account.
CREATE TABLE IF NOT EXISTS client_welcome (
 client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
 recipient TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','held')),
 provider_id TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 sent_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_client_welcome_status ON client_welcome(status,created_at);
