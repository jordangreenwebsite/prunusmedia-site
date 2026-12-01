-- Optional paid DataForSEO intelligence. Default budget zero: all paid lookups blocked.
-- Global per-month cap across all agency websites. Set a ceiling only after
-- owner explicitly approves external paid lookups.
CREATE TABLE IF NOT EXISTS seo_provider_budget (
  month TEXT PRIMARY KEY,
  cap_cents INTEGER NOT NULL DEFAULT 0 CHECK(cap_cents BETWEEN 0 AND 6000),
  reserved_cents INTEGER NOT NULL DEFAULT 0 CHECK(reserved_cents>=0),
  spent_cents INTEGER NOT NULL DEFAULT 0 CHECK(spent_cents>=0),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS seo_provider_calls (
  request_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  kind TEXT NOT NULL,
  lookup TEXT NOT NULL,
  location TEXT NOT NULL,
  device TEXT NOT NULL,
  reserved_cents INTEGER NOT NULL,
  actual_cents INTEGER,
  state TEXT NOT NULL CHECK(state IN ('reserved','succeeded','provider_error','uncertain')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_seo_provider_calls_month
  ON seo_provider_calls(month,created_at DESC);
CREATE TABLE IF NOT EXISTS seo_provider_reports (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  lookup TEXT NOT NULL,
  location TEXT NOT NULL,
  device TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'DataForSEO',
  result_json TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  cost_usd REAL NOT NULL DEFAULT 0 CHECK(cost_usd>=0)
);
CREATE INDEX IF NOT EXISTS idx_seo_provider_reports_client
  ON seo_provider_reports(client_id,observed_at DESC);
