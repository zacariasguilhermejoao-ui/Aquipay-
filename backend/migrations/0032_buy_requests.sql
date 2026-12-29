CREATE TABLE IF NOT EXISTS buy_province (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, province TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_buy_province ON buy_province(province);
CREATE TABLE IF NOT EXISTS buy_requests (id TEXT PRIMARY KEY, buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, product TEXT NOT NULL, price INTEGER NOT NULL, province TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', notified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_buy_open ON buy_requests(province,status,expires_at);
CREATE TABLE IF NOT EXISTS buy_offers (request_id TEXT NOT NULL REFERENCES buy_requests(id) ON DELETE CASCADE, seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, price INTEGER NOT NULL, state TEXT NOT NULL, message TEXT NOT NULL DEFAULT '', conversation_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(request_id,seller_id));
