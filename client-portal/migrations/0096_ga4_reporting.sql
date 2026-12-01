-- Read-only Google Analytics Data API connection for separate website clients.
-- No other tenant is assigned a Google Analytics property automatically.
ALTER TABLE clients ADD COLUMN ga4_property TEXT NOT NULL DEFAULT '';
-- Property ID was visible in the owner-provided Prunus Media Analytics URL.
-- Restricted to the Prunus Media marketing site, not UK Trades or clients.
UPDATE clients SET ga4_property='565830517'
WHERE lower(domain) IN ('prunusmedia.com','www.prunusmedia.com')
  AND ga4_property='';
