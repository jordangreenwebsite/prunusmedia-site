ALTER TABLE flower_products ADD COLUMN stock_known INTEGER NOT NULL DEFAULT 1;
ALTER TABLE flower_products ADD COLUMN legacy_image TEXT;
ALTER TABLE flower_products ADD COLUMN legacy_slug TEXT;
ALTER TABLE flower_products ADD COLUMN checkout_url TEXT;
ALTER TABLE flower_products ADD COLUMN checkout_price_pence INTEGER;
ALTER TABLE flower_products ADD COLUMN min_qty INTEGER NOT NULL DEFAULT 1;
