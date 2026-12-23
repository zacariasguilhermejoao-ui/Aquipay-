CREATE TABLE IF NOT EXISTS store_posts (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
INSERT OR IGNORE INTO store_posts(id,owner_id,created_at) SELECT p.id,s.owner_id,p.created_at FROM store_products p JOIN stores s ON s.id=p.store_id;
CREATE INDEX IF NOT EXISTS idx_store_posts_owner ON store_posts(owner_id,created_at);
CREATE VIEW IF NOT EXISTS monthly_posts AS SELECT owner_id,created_at FROM listings UNION ALL SELECT owner_id,created_at FROM store_posts;
CREATE TABLE IF NOT EXISTS store_reports (id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_type TEXT NOT NULL CHECK(target_type IN ('store','store_product')), target_id TEXT NOT NULL, reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, UNIQUE(reporter_id,target_type,target_id));
