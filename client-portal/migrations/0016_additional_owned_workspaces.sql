-- Owner-approved websites. Preserve existing client/site records, members, settings, tokens and leads.
-- Default contact is the agency administrative address only; do not change live notification recipients.
INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'jpiper-cleaning','J Piper Cleaning','jpipercleaning.com','contactprunusmedia@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('jpipercleaning.com','www.jpipercleaning.com'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('jpipercleaning.com','www.jpipercleaning.com')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('jpipercleaning.com','www.jpipercleaning.com'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('jpipercleaning.com','www.jpipercleaning.com'));

INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'window-cleaning-calculator','Window Cleaning Calculator','windowcleaningcalculator.co.uk','contactprunusmedia@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('windowcleaningcalculator.co.uk','www.windowcleaningcalculator.co.uk'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('windowcleaningcalculator.co.uk','www.windowcleaningcalculator.co.uk')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('windowcleaningcalculator.co.uk','www.windowcleaningcalculator.co.uk'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('windowcleaningcalculator.co.uk','www.windowcleaningcalculator.co.uk'));

INSERT OR IGNORE INTO clients (id,slug,name,domain,contact_email)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),'michal-rebekah-art','Michal Rebekah Art','michalrebekahart.com','contactprunusmedia@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM clients WHERE lower(domain) IN ('michalrebekahart.com','www.michalrebekahart.com'));
INSERT OR IGNORE INTO sites (id,client_id,domain)
SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),c.id,c.domain FROM clients c
WHERE c.active=1 AND lower(c.domain) IN ('michalrebekahart.com','www.michalrebekahart.com')
AND (SELECT COUNT(*) FROM clients WHERE lower(domain) IN ('michalrebekahart.com','www.michalrebekahart.com'))=1
AND NOT EXISTS (SELECT 1 FROM sites WHERE lower(domain) IN ('michalrebekahart.com','www.michalrebekahart.com'));
