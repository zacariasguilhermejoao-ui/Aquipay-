-- Leiloes de produtos: valores na moeda do vendedor e privacidade aplicada no servidor.
CREATE TABLE IF NOT EXISTS auctions (
  listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
  seller_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_price_minor INTEGER NOT NULL CHECK(start_price_minor > 0),
  currency TEXT NOT NULL CHECK(length(currency) = 3),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  created_day TEXT NOT NULL,
  free_daily_owner TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','awaiting_choice','closed')),
  selected_bid_id TEXT,
  closed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_auctions_free_daily_owner
  ON auctions(free_daily_owner, created_day) WHERE free_daily_owner IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_auctions_expiry ON auctions(status, ends_at);
CREATE INDEX IF NOT EXISTS idx_auctions_seller ON auctions(seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS auction_bids (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES auctions(listing_id) ON DELETE CASCADE,
  bidder_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  currency TEXT NOT NULL CHECK(length(currency) = 3),
  hide_name INTEGER NOT NULL DEFAULT 0 CHECK(hide_name IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_auction_bids_listing_amount
  ON auction_bids(listing_id, amount_minor DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_auction_bids_bidder
  ON auction_bids(bidder_id, created_at DESC);
