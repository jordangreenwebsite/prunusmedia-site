-- Explicit order-to-workspace link, no matching existing tenants by guessed email.
CREATE TABLE IF NOT EXISTS website_order_workspaces (
 order_id TEXT PRIMARY KEY REFERENCES website_sales_orders(id),
 client_id TEXT NOT NULL UNIQUE REFERENCES clients(id),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
