-- AquiPay Phase 3: private media moderation decisions.
CREATE TABLE IF NOT EXISTS media_moderation (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  context_type TEXT NOT NULL CHECK(context_type IN ('listing','avatar','portfolio','document')),
  context_id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('review','publish','block')),
  category TEXT NOT NULL DEFAULT 'other',
  reason TEXT NOT NULL,
  layer TEXT NOT NULL,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','removed')),
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_media_moderation_queue ON media_moderation(status,created_at ASC);
CREATE INDEX IF NOT EXISTS idx_media_moderation_owner ON media_moderation(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_moderation_context ON media_moderation(context_type,context_id,status);
