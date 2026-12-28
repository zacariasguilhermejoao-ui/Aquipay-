CREATE TABLE IF NOT EXISTS recharge_entries (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL UNIQUE,
  operator TEXT NOT NULL CHECK(operator IN ('Unitel','Africell')),
  created_at TEXT NOT NULL,
  sent_at TEXT,
  sent_by TEXT
);
