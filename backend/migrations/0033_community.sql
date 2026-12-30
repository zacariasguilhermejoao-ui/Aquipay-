CREATE TABLE IF NOT EXISTS community_posts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',description TEXT NOT NULL DEFAULT '',province TEXT NOT NULL DEFAULT '',place TEXT NOT NULL DEFAULT '',slots INTEGER NOT NULL DEFAULT 0,image_key TEXT,created_at TEXT NOT NULL,active_at TEXT NOT NULL,warned INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS community_members(post_id TEXT NOT NULL,user_id TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,owner_done INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(post_id,user_id));
CREATE TABLE IF NOT EXISTS community_messages(id TEXT PRIMARY KEY,post_id TEXT NOT NULL,peer_id TEXT NOT NULL,user_id TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS community_recent ON community_posts(created_at);
CREATE INDEX IF NOT EXISTS community_chat ON community_messages(post_id,peer_id,created_at);
CREATE TABLE IF NOT EXISTS community_reports(post_id TEXT NOT NULL,user_id TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(post_id,user_id));
