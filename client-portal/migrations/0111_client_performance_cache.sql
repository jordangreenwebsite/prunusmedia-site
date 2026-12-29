-- Bounded private aggregate cache, never a new database or external provider.
CREATE TABLE IF NOT EXISTS client_performance_cache (
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  period_days INTEGER NOT NULL CHECK(period_days IN (7,28,90)),
  property_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY(client_id,period_days)
);
