import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const mode = process.argv[2];
if (!['staging', 'production'].includes(mode)) {
  throw new Error('Uso: node backend/scripts/0028-accounts-jobs.mjs staging|production');
}
const token = process.env.CLOUDFLARE_D1_API_TOKEN;
if (!token) throw new Error('Define CLOUDFLARE_D1_API_TOKEN com permissão D1 Write.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configPath = resolve(root, mode === 'staging' ? 'wrangler.phase2-staging.jsonc' : 'wrangler.jsonc');
const config = JSON.parse(await readFile(configPath, 'utf8'));
const database = (config.d1_databases || []).find(x => x.binding === 'DB');
if (!config.account_id || !database?.database_id) throw new Error('Configuração D1 DB incompleta.');

const endpoint = `https://api.cloudflare.com/client/v4/accounts/${config.account_id}/d1/database/${database.database_id}/query`;
async function query(sql) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(x => x.message || x.code).join('; ');
    throw new Error(`D1 query failed (${response.status}): ${details || 'unknown error'}`);
  }
  return payload.result?.[0]?.results || [];
}

const users = await query('PRAGMA table_info(users)');
const listings = await query('PRAGMA table_info(listings)');
if (!users.length || !listings.length) throw new Error('As tabelas base users/listings não foram encontradas.');
const userColumns = new Set(users.map(x => x.name));
const listingColumns = new Set(listings.map(x => x.name));

if (!userColumns.has('account_type')) {
  await query("ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'personal' CHECK(account_type IN ('personal','business'))");
  console.log('Coluna users.account_type criada.');
}
if (!userColumns.has('active_profile_type')) {
  await query("ALTER TABLE users ADD COLUMN active_profile_type TEXT NOT NULL DEFAULT 'personal' CHECK(active_profile_type IN ('personal','business'))");
  console.log('Coluna users.active_profile_type criada.');
}
if (!listingColumns.has('job_details_json')) {
  await query('ALTER TABLE listings ADD COLUMN job_details_json TEXT');
  console.log('Coluna listings.job_details_json criada.');
}
await query(`CREATE TABLE IF NOT EXISTS business_profiles (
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
)`);
await query('CREATE INDEX IF NOT EXISTS idx_business_profiles_verification ON business_profiles(verification_status, updated_at DESC)');

const verifyUsers = new Set((await query('PRAGMA table_info(users)')).map(x => x.name));
const verifyListings = new Set((await query('PRAGMA table_info(listings)')).map(x => x.name));
const verifyBusiness = await query("SELECT name FROM sqlite_master WHERE type='table' AND name='business_profiles'");
if (!verifyUsers.has('account_type') || !verifyUsers.has('active_profile_type') ||
    !verifyListings.has('job_details_json') || !verifyBusiness.length) {
  throw new Error('A verificação final da migração 0028 falhou.');
}
console.log(`Migração 0028 verificada em ${mode}: ${config.name}.`);
