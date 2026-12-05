-- Localização detalhada e alcance de anúncios
ALTER TABLE listings ADD COLUMN province TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN work_mode TEXT NOT NULL DEFAULT 'onsite' CHECK (work_mode IN ('onsite','remote','hybrid'));
ALTER TABLE listings ADD COLUMN reach TEXT NOT NULL DEFAULT 'local' CHECK (reach IN ('local','national','worldwide'));
CREATE INDEX IF NOT EXISTS idx_listings_location_reach ON listings(country, work_mode, reach, status, created_at);
