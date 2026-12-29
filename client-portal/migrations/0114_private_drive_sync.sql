-- New files only. R2 remains authoritative; no historical export or public sharing.
CREATE TABLE IF NOT EXISTS drive_sync_connection (
  id INTEGER PRIMARY KEY CHECK(id=1),
  account_email TEXT NOT NULL,
  token_ciphertext TEXT NOT NULL,
  token_iv TEXT NOT NULL,
  root_folder_id TEXT UNIQUE,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drive_sync_oauth_pending (
  state_hash TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS drive_sync_folders (
  client_id TEXT PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  drive_id TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS drive_sync_jobs (
  file_key TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK(source_type IN ('attachment','legacy','upload')),
  source_id TEXT NOT NULL,
  drive_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','syncing','synced','blocked')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  synced_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_drive_sync_due ON drive_sync_jobs(status,next_at,lease_until);
-- Queue entries and their source metadata persist atomically in the same D1 transaction.
CREATE TRIGGER IF NOT EXISTS drive_sync_request_attachment
AFTER INSERT ON request_attachments
BEGIN
 INSERT OR IGNORE INTO drive_sync_jobs(file_key,client_id,source_type,source_id)
 VALUES(NEW.file_key,NEW.client_id,'attachment',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS drive_sync_legacy_pdf
AFTER INSERT ON work_requests WHEN NEW.file_key IS NOT NULL
BEGIN
 INSERT OR IGNORE INTO drive_sync_jobs(file_key,client_id,source_type,source_id)
 VALUES(NEW.file_key,NEW.client_id,'legacy',NEW.id);
END;

CREATE TRIGGER IF NOT EXISTS drive_sync_client_upload
AFTER INSERT ON client_uploads
BEGIN
 INSERT OR IGNORE INTO drive_sync_jobs(file_key,client_id,source_type,source_id)
 VALUES(NEW.file_key,NEW.client_id,'upload',NEW.id);
END;
