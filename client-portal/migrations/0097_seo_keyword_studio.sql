-- Prunus Media SEO Keyword Studio. Each record belongs to one portal website.
-- Search Console metrics are measured, not inferred SERP positions or search volumes.
CREATE TABLE IF NOT EXISTS seo_target_keywords (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  keyword_norm TEXT NOT NULL,
  intent TEXT NOT NULL DEFAULT 'commercial' CHECK(intent IN ('commercial','informational','navigational','transactional','local')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('high','medium','low')),
  target_path TEXT NOT NULL DEFAULT '',
  market TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(client_id,keyword_norm)
);
CREATE INDEX IF NOT EXISTS idx_seo_targets_client ON seo_target_keywords(client_id,status,updated_at DESC);

CREATE TABLE IF NOT EXISTS seo_keyword_cache (
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  period_days INTEGER NOT NULL CHECK(period_days IN (28,90)),
  property TEXT NOT NULL,
  payload TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY(client_id,period_days)
);

-- Daily snapshot of the rolling 28-day GSC window; not a measured single-day rank.
CREATE TABLE IF NOT EXISTS seo_keyword_snapshots (
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  keyword_norm TEXT NOT NULL,
  snapshot_date TEXT NOT NULL,
  period_days INTEGER NOT NULL DEFAULT 28,
  clicks INTEGER NOT NULL DEFAULT 0,
  impressions INTEGER NOT NULL DEFAULT 0,
  ctr REAL NOT NULL DEFAULT 0,
  avg_position REAL NOT NULL DEFAULT 0,
  PRIMARY KEY(client_id,keyword_norm,snapshot_date,period_days)
);
CREATE INDEX IF NOT EXISTS idx_seo_snapshots_client_date
  ON seo_keyword_snapshots(client_id,snapshot_date DESC);
