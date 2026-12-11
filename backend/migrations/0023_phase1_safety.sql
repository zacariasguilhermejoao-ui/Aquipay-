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

-- Initial editable rule set. Administrators can change these rows without a Worker deploy.
INSERT OR IGNORE INTO moderation_rule_entries(id,category,rule_type,pattern,decision) VALUES
('seed-gam-001','gambling','phrase','casa de apostas','block'),
('seed-gam-002','gambling','phrase','apostas esportivas','block'),
('seed-gam-003','gambling','phrase','palpites esportivos pagos','block'),
('seed-gam-004','gambling','phrase','cassino','block'),
('seed-gam-005','gambling','phrase','casino','block'),
('seed-gam-006','gambling','domain','betano.com','block'),
('seed-gam-007','gambling','domain','bet365.com','block'),
('seed-gam-008','gambling','domain','1xbet.com','block'),
('seed-adult-001','adult','phrase','pornografia','block'),
('seed-adult-002','adult','phrase','conteúdo adulto','block'),
('seed-adult-003','adult','phrase','onlyfans','block'),
('seed-adult-004','adult','phrase','prostituição','block'),
('seed-adult-005','adult','domain','pornhub.com','block'),
('seed-adult-006','adult','domain','xvideos.com','block'),
('seed-adult-007','adult','domain','xnxx.com','block'),
('seed-fraud-001','fraud','phrase','lucro garantido','block'),
('seed-fraud-002','fraud','phrase','renda garantida','block'),
('seed-fraud-003','fraud','phrase','taxa de inscrição para emprego','block'),
('seed-fraud-004','fraud','phrase','pirâmide financeira','block'),
('seed-drug-001','drugs','phrase','venda de cocaína','block'),
('seed-drug-002','drugs','phrase','venda de heroína','block'),
('seed-weapon-001','weapons','phrase','venda ilegal de armas','block'),
('seed-weapon-002','weapons','phrase','munições ilegais','block'),
('seed-substance-001','alcohol_tobacco','phrase','venda de cigarros','block'),
('seed-substance-002','alcohol_tobacco','phrase','venda de vapes','block'),
('seed-substance-003','alcohol_tobacco','phrase','venda de álcool','block');
