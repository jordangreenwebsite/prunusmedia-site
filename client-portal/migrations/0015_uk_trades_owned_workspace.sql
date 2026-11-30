-- Provision only if absent. Administrative contact is not a live form destination.
INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email,brand)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'uk-trade-websites','UK Trade Websites','uktradewebsites.co.uk','contactprunusmedia@gmail.com','uk-trades'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('uktradewebsites.co.uk','www.uktradewebsites.co.uk'));
INSERT OR IGNORE INTO sites(id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('uktradewebsites.co.uk','www.uktradewebsites.co.uk')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('uktradewebsites.co.uk','www.uktradewebsites.co.uk'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('uktradewebsites.co.uk','www.uktradewebsites.co.uk'));
