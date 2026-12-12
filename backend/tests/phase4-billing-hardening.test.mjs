import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const billing = await readFile(new URL('../src/google-play-billing.js', import.meta.url), 'utf8');
const migration = await readFile(new URL('../migrations/0026_phase4_billing_hardening.sql', import.meta.url), 'utf8');
const catalog = await readFile(new URL('../../docs/billing/catalogo-google-play.md', import.meta.url), 'utf8');
const purchases = await readFile(new URL('../../site/js/purchases.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../../site/app.js', import.meta.url), 'utf8');

test('new Google Play ledger idempotency keys use only the SHA-256 token hash', () => {
  assert.match(billing, /ledgerKey="googleplay:"\+tokenHash/);
  assert.doesNotMatch(billing, /ledgerKey="googleplay:"\+purchaseToken/);
});

test('legacy raw-token ledger keys are replaced without changing wallet balances or purchase history', () => {
  assert.match(migration, /UPDATE wallet_ledger[\s\S]*SET idempotency_key = 'googleplay-legacy:' \|\| id[\s\S]*WHERE event_type = 'google_play_purchase'[\s\S]*AND idempotency_key LIKE 'googleplay:%'/);
  assert.doesNotMatch(migration, /UPDATE wallets|DELETE FROM wallet_ledger|DELETE FROM google_play_purchases/i);
});

test('Google Play product, base-plan and offer identifiers remain aligned', () => {
  for (const id of ['apay_plus', 'monthly', 'plus-welcome-free', 'apay_start', 'start-monthly', 'start-welcome-2']) {
    assert.ok(catalog.includes(id), 'catalog missing ' + id);
    assert.ok(purchases.includes(id), 'Android billing client missing ' + id);
  }
});

test('Start purchase entry points pass the canonical Google Play base-plan ID', () => {
  assert.match(app, /if\(p\.includes\('start'\)\)A\.checkoutStart\(\{dataset:\{id:'start-monthly'\}/);
  assert.match(app, /\{id:'start-monthly',action:'checkoutStart',name:'@Pay Start'/);
  assert.doesNotMatch(app, /checkoutStart\(\{dataset:\{id:'start_monthly'/);
});

test('coin purchase events parse the complete package suffix without prefix collisions', () => {
  assert.match(app, /sku\.match\(\/(?:\^\|_\)\(650\|240\|110\|50\|10\|5\)\$\//);
  for (const [sku, expected] of [
    ['aquipay_coins_5', '5'],
    ['aquipay_coins_10', '10'],
    ['aquipay_coins_50', '50'],
    ['aquipay_coins_110', '110'],
    ['aquipay_coins_240', '240'],
    ['aquipay_coins_650', '650'],
  ]) {
    const amount = Number((sku.match(/(?:^|_)(650|240|110|50|10|5)$/) || [])[1]);
    assert.equal(String(amount), expected, sku);
  }
});

test('all Start purchase entry points use the canonical Google Play base-plan ID', () => {
  assert.doesNotMatch(app, /checkoutStart\(\{dataset:\{id:'start_monthly'/);
  assert.ok((app.match(/checkoutStart\(\{dataset:\{id:'start-monthly'/g) || []).length >= 3);
});
