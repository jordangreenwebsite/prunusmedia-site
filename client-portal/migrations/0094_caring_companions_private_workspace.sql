-- Owner authorised migration of the client contact form. This does not grant a
-- sign-in membership or owner access to personal data in this private workspace.
INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'caring-companions','Caring Companions','caringcompanionspetcare.co.uk','caringcompanionspetsitting@outlook.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('caringcompanionspetcare.co.uk','www.caringcompanionspetcare.co.uk'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('caringcompanionspetcare.co.uk','www.caringcompanionspetcare.co.uk')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('caringcompanionspetcare.co.uk','www.caringcompanionspetcare.co.uk'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('caringcompanionspetcare.co.uk','www.caringcompanionspetcare.co.uk'));
