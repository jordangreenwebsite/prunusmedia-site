-- Separate client workspace; no agency access to personal lead details.
INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'my-sweet-pea-flowers','My Sweet Pea Flowers','mysweetpeaflowers.com','mysweetpeaflowers@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('mysweetpeaflowers.com','www.mysweetpeaflowers.com'));
-- OTP access only for the published business mailbox; existing memberships are preserved.
INSERT OR IGNORE INTO client_members(id,client_id,email,role)
SELECT lower(hex(randomblob(16))),id,'mysweetpeaflowers@gmail.com','owner' FROM clients
WHERE slug='my-sweet-pea-flowers' AND lower(domain)='mysweetpeaflowers.com' AND active=1;
CREATE TABLE IF NOT EXISTS flower_activity (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
 external_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('whatsapp_click','phone_click','email_click','checkout_click')),
 source_page TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 PRIMARY KEY(site_id,external_id,event_type)
);
CREATE INDEX IF NOT EXISTS idx_flower_activity_client_date ON flower_activity(client_id,created_at);
