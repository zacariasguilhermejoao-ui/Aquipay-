CREATE INDEX IF NOT EXISTS idx_notifications_user_kind ON notifications(user_id,kind);
CREATE INDEX IF NOT EXISTS idx_conversations_a ON conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_conversations_b ON conversations(participant_b);
