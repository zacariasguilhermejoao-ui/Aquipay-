-- Phase 3 follow-up: metadata needed to publish reviewed portfolio/document uploads.
ALTER TABLE media_moderation ADD COLUMN metadata_json TEXT;
-- Backfill already-published media so legacy content is private until reviewed.
INSERT OR IGNORE INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,status,metadata_json)
SELECT lower(hex(randomblob(16))),l.owner_id,'listing',l.id,json_extract(j.value,'$.key'),COALESCE(json_extract(j.value,'$.type'),'image/jpeg'),'review','legacy_review','Imagem publicada antes da moderação visual; requer revisão humana.','legacy_backfill','pending',NULL
FROM listings l,json_each(l.media_json) j
WHERE l.status='active' AND json_extract(j.value,'$.key') IS NOT NULL;
INSERT OR IGNORE INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,status)
SELECT lower(hex(randomblob(16))),p.user_id,'avatar',p.user_id,p.avatar_key,'image/jpeg','review','legacy_review','Fotografia de perfil anterior à moderação visual; requer revisão humana.','legacy_backfill','pending'
FROM profiles p WHERE p.avatar_key IS NOT NULL;
INSERT OR IGNORE INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,status,metadata_json)
SELECT lower(hex(randomblob(16))),i.user_id,'portfolio',i.id,i.object_key,i.content_type,'review','legacy_review','Trabalho publicado antes da moderação visual; requer revisão humana.','legacy_backfill','pending',json_object('title',i.title,'description',i.description,'original_name',i.original_name,'size_bytes',i.size_bytes)
FROM portfolio_items i;
INSERT OR IGNORE INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,status,metadata_json)
SELECT lower(hex(randomblob(16))),d.user_id,'document',d.id,d.object_key,d.content_type,'review','legacy_review','Documento publicado antes da moderação; requer revisão humana.','legacy_backfill','pending',json_object('category',d.category,'original_name',d.original_name,'size_bytes',d.size_bytes)
FROM documents d WHERE d.is_public=1;
UPDATE documents SET is_public=0 WHERE id IN (SELECT context_id FROM media_moderation WHERE context_type='document' AND layer='legacy_backfill' AND status='pending');
