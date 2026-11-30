-- Provision only our own workspace if absent; never reactivate or overwrite an existing business.
INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT 'prunus-media-own-workspace','prunus-media','Prunus Media','prunusmedia.com','contactprunusmedia@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE domain IN ('prunusmedia.com','www.prunusmedia.com'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT 'prunus-media-own-site',c.id,c.domain FROM clients c
WHERE c.active=1 AND c.domain IN ('prunusmedia.com','www.prunusmedia.com')
AND (SELECT COUNT(*) FROM clients WHERE domain IN ('prunusmedia.com','www.prunusmedia.com'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE domain IN ('prunusmedia.com','www.prunusmedia.com'));
