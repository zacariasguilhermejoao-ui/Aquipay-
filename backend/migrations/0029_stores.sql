CREATE TABLE IF NOT EXISTS stores (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, category TEXT NOT NULL, province TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', logo_key TEXT, cover_key TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS store_products (id TEXT PRIMARY KEY, store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_minor INTEGER NOT NULL, currency TEXT NOT NULL, image_key TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_store_products_new ON store_products(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_products_store ON store_products(store_id,created_at DESC);
CREATE TABLE IF NOT EXISTS store_follows (store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(store_id,user_id));
CREATE TABLE IF NOT EXISTS store_seen (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, seen_at TEXT NOT NULL);
