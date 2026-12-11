-- Phase 4 billing hardening.
-- Historical Google Play ledger rows used the raw purchase token as an idempotency key.
-- Replace it with a non-sensitive, unique legacy marker; purchase_token_hash remains
-- the authoritative duplicate-prevention key in google_play_purchases.
UPDATE wallet_ledger
SET idempotency_key = 'googleplay-legacy:' || id
WHERE event_type = 'google_play_purchase'
  AND idempotency_key LIKE 'googleplay:%';
