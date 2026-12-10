-- AquiPay Phase 1 safety foundation.
-- Additive migration: preserves existing reports, blocks, users, listings and proposals.
CREATE TABLE IF NOT EXISTS terms_acceptances (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_key TEXT NOT NULL,
  document_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'app',
  UNIQUE(user_id, document_key, document_version)
);
CREATE INDEX IF NOT EXISTS idx_terms_acceptances_user ON terms_acceptances(user_id, document_key, accepted_at DESC);

CREATE TABLE IF NOT EXISTS user_content_reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK(target_type IN ('user','listing','proposal','message')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('gambling','adult','fraud','spam','illegal_goods','harassment_hate','child_safety','other')),
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','closed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_user_content_reports_status ON user_content_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_content_reports_target ON user_content_reports(target_type, target_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_content_reports_once ON user_content_reports(reporter_id,target_type,target_id);

CREATE TABLE IF NOT EXISTS moderation_rule_entries (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK(category IN ('gambling','adult','fraud','drugs','weapons','alcohol_tobacco','external_link','other')),
  rule_type TEXT NOT NULL CHECK(rule_type IN ('word','phrase','domain','regex')),
  pattern TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('review','block')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(category, rule_type, pattern)
);
CREATE INDEX IF NOT EXISTS idx_moderation_rules_active ON moderation_rule_entries(active, category);

CREATE TABLE IF NOT EXISTS moderation_content_hashes (
  content_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK(content_type IN ('listing','proposal','message')),
  content_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_moderation_hash_owner_date ON moderation_content_hashes(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS pending_moderation_items (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK(content_type IN ('listing','proposal','message')),
  content_json TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('review','block')),
  reason TEXT NOT NULL,
  layer TEXT NOT NULL DEFAULT 'deterministic',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','removed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_pending_moderation_queue ON pending_moderation_items(status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_pending_moderation_owner ON pending_moderation_items(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_decisions (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  content_id TEXT NOT NULL,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK(decision IN ('publish','review','block','remove')),
  category TEXT NOT NULL DEFAULT 'other',
  reason TEXT NOT NULL,
  layer TEXT NOT NULL,
  confidence REAL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_moderation_decisions_content ON moderation_decisions(content_type, content_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_sanctions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sanction_type TEXT NOT NULL CHECK(sanction_type IN ('warning','temporary_suspension','permanent_ban','restriction')),
  reason TEXT NOT NULL,
  related_content_type TEXT,
  related_content_id TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  created_by TEXT NOT NULL DEFAULT 'system',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_user_sanctions_history ON user_sanctions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_appeals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  decision_id TEXT REFERENCES moderation_decisions(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewing','accepted','rejected')),
  resolution TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_moderation_appeals_queue ON moderation_appeals(status, created_at ASC);

CREATE TABLE IF NOT EXISTS moderation_admin_audit (
  id TEXT PRIMARY KEY,
  admin_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_moderation_admin_audit_date ON moderation_admin_audit(created_at DESC);

CREATE TABLE IF NOT EXISTS daily_action_counters (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, action, day)
);
