-- Phase 3 follow-up: metadata needed to publish reviewed portfolio/document uploads.
ALTER TABLE media_moderation ADD COLUMN metadata_json TEXT;
