CREATE TABLE IF NOT EXISTS flower_products(
 id TEXT PRIMARY KEY,client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
 name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',category TEXT NOT NULL,
 price_pence INTEGER CHECK(price_pence IS NULL OR price_pence>0),
 stock INTEGER NOT NULL CHECK(stock>=0),active INTEGER NOT NULL DEFAULT 0,
 photo_key TEXT NOT NULL,has_photo INTEGER NOT NULL DEFAULT 0,
 updated_at TEXT NOT NULL DEFAULT(datetime('now'))
);
CREATE INDEX IF NOT EXISTS flower_products_active ON flower_products(active,stock,updated_at);
