-- Tipos de conta e dados estruturados de vagas.
ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'personal' CHECK(account_type IN ('personal','business'));
ALTER TABLE users ADD COLUMN active_profile_type TEXT NOT NULL DEFAULT 'personal' CHECK(active_profile_type IN ('personal','business'));
ALTER TABLE listings ADD COLUMN job_details_json TEXT;
CREATE TABLE business_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  legal_name TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  tax_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK(verification_status IN ('unverified','pending','verified','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_business_profiles_verification ON business_profiles(verification_status, updated_at DESC);
