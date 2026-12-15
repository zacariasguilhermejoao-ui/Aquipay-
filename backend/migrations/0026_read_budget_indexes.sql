-- Read-budget indexes for the busiest feed, moderation and account lookups.
-- These indexes reduce scanned rows; they do not change or delete user data.
CREATE INDEX IF NOT EXISTS idx_ap_listings_owner_created
  ON listings(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ap_listings_status_created
  ON listings(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ap_proposals_listing_status
  ON proposals(listing_id, status);
CREATE INDEX IF NOT EXISTS idx_ap_auction_bids_listing_amount
  ON auction_bids(listing_id, amount_minor DESC);
CREATE INDEX IF NOT EXISTS idx_ap_profile_ratings_target_stars
  ON profile_ratings(target_user_id, stars);
CREATE INDEX IF NOT EXISTS idx_ap_blocks_blocker_blocked
  ON blocks(blocker_id, blocked_id);
CREATE INDEX IF NOT EXISTS idx_ap_blocks_blocked_blocker
  ON blocks(blocked_id, blocker_id);
CREATE INDEX IF NOT EXISTS idx_ap_subscriptions_user_status_expiry
  ON user_subscriptions(user_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_ap_notifications_user_kind
  ON notifications(user_id, kind);
