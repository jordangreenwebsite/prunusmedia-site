-- Notification destination is independent of sign-in, business contact, and site tokens.
CREATE TABLE IF NOT EXISTS owned_enquiry_recipients (
  domain TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO owned_enquiry_recipients(domain,email) VALUES
('prunusmedia.com','contactprunusmedia@gmail.com'),
('uktradewebsites.co.uk','uktradewebsites@gmail.com'),
('jpipercleaning.com','jordanjpiper@aol.com'),
('windowcleaningcalculator.co.uk','uktradewebsites@gmail.com'),
('michalrebekahart.com','michalrebekahart@hotmail.com');
