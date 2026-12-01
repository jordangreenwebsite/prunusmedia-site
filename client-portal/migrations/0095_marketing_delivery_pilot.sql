-- Isolated marketing pilot and read-only delivery evidence, no changes to client data.
CREATE TABLE IF NOT EXISTS marketing_delivery_checks (
 provider_post_uuid TEXT PRIMARY KEY,
 provider_post_id TEXT NOT NULL,
 status TEXT NOT NULL,
 published_at TEXT,
 external_url TEXT,
 checked_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS marketing_dispatch_attempts (
 id TEXT PRIMARY KEY,
 digest TEXT NOT NULL UNIQUE,
 scheduled_at TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','uncertain','confirmed')),
 provider_post_id TEXT,
 provider_post_uuid TEXT UNIQUE,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
