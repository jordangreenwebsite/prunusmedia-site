-- Additive owner password login; existing sessions and client OTP remain untouched.
CREATE TABLE IF NOT EXISTS owner_passwords (
  email TEXT PRIMARY KEY,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  changed_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS owner_password_limits (
  scope_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY(scope_hash, window_start)
);
