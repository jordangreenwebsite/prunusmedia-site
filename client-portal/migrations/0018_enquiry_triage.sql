ALTER TABLE leads ADD COLUMN triage TEXT NOT NULL DEFAULT 'active' CHECK(triage IN ('active','spam','deleted'));
ALTER TABLE leads ADD COLUMN spam_reason TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_leads_triage_date ON leads(client_id,triage,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_spam_sender ON leads(client_id,email,triage,spam_reason);
