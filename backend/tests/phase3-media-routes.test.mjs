import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../src/index.js',import.meta.url),'utf8');
const migration=await readFile(new URL('../migrations/0024_phase3_media_moderation.sql',import.meta.url),'utf8');
test('listing image upload invokes visual moderation before object storage',()=>{
 const start=source.indexOf("const listingMediaUpload=");
 const end=source.indexOf("const listingEdit=",start);
 const route=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.ok(route.indexOf('moderateImageWithAI')<route.indexOf('env.MEDIA.put'));
 assert.match(route,/moderationStatus:'approved'/);
});
test('public listing media endpoint rejects pending and removed media',()=>{
 const start=source.indexOf("const listingMediaPublic=");
 const end=source.indexOf("const sharedListing=",start);
 const route=source.slice(start,end);
 assert.match(route,/media_moderation/);
 assert.match(route,/moderation\.status!=='approved'/);
});
test('administrator has a protected image review queue and decision route',()=>{
 assert.match(source,/api\/admin\/moderation\/media/);
 assert.match(source,/if\(!isAdmin\)return err\('Acesso reservado à equipa autorizada\.'/);
 assert.ok(source.includes("'media_'+action"));
});
test('media moderation migration stores decision, layer, reason and review status',()=>{
 for(const field of ['object_key','decision','category','reason','layer','confidence','status','reviewed_by','reviewed_at'])assert.match(migration,new RegExp('\\b'+field+'\\b'));
 assert.match(migration,/CHECK\(status IN \('pending','approved','removed'\)\)/);
});

// CI also validates the API contract on every PR update.

test('listing photo moderation completes before storage and only approved media is made public',()=>{
 assert.match(source,/moderateImageWithAI/);
 const start=source.indexOf("const listingMediaUpload=");
 const end=source.indexOf("const listingEdit=",start);
 const route=source.slice(start,end);
 assert.ok(route.indexOf('moderateImageWithAI')<route.indexOf('env.MEDIA.put'));
 assert.match(route,/moderationStatus:'approved'/);
});

test('portfolio image and video uploads are moderated before private R2 storage',()=>{
 const start=source.indexOf("if(p==='/api/portfolio'&&m==='POST')");
 const end=source.indexOf("const portfolioItem=p.match",start);
 const route=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(route,/moderateVideoWithAI/);
 assert.match(route,/moderateImageWithAI/);
 assert.ok(route.indexOf('moderateVideoWithAI')<route.indexOf('env.MEDIA.put'));
 assert.match(route,/cacheControl:'private, no-store'/);
 assert.match(route,/verdict\.decision==='publish'\?'approved':'pending'/);
});
test('avatar changes only become current after moderation approval',()=>{
 const start=source.indexOf("if(p==='/api/profile/avatar'&&m==='POST')");
 const end=source.indexOf("if(p==='/api/ratings'",start);
 const route=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.ok(route.indexOf('moderateImageWithAI')<route.indexOf('env.MEDIA.put'));
 assert.match(route,/if\(status==='approved'\)/);
 assert.match(route,/pending_review/);
});
test('documents and introduction videos stay private until review',()=>{
 const start=source.indexOf("if(p==='/api/documents'&&m==='POST')");
 const end=source.indexOf("if(p==='/api/documents'&&m==='GET')",start);
 const route=source.slice(start,end);
 assert.ok(start>=0&&end>start);
 assert.match(route,/moderateVideoWithAI/);
 assert.match(route,/moderateImageWithAI/);
 assert.match(route,/document_manual_review/);
 assert.ok(route.indexOf('moderateVideoWithAI')<route.indexOf('env.MEDIA.put'));
 assert.match(route,/cacheControl:'private, no-store'/);
 assert.match(route,/if\(status==='approved'\)await env\.DB\.prepare\('INSERT INTO documents/);
});
test('public avatar, portfolio and document endpoints require approved media',()=>{
 for(const endpoint of ["const avatarPublic=","const portfolioMediaPublic=","const publicDoc="]){
  const i=source.indexOf(endpoint);
  assert.ok(i>=0,endpoint+' route missing');
  const snippet=source.slice(i, i+2600);
  assert.match(snippet,/media_moderation/);
  assert.match(snippet,/status!=='approved'/);
 }
});
test('media admin review restores approved assets to their correct tables',()=>{
 const start=source.indexOf("const mediaDecision=");
 const end=source.indexOf("if(p==='/api/admin/moderation/metrics'",start);
 const route=source.slice(start,end);
 assert.match(route,/UPDATE profiles SET avatar_key/);
 assert.match(route,/INSERT OR IGNORE INTO portfolio_items/);
 assert.match(route,/INSERT INTO documents[\s\S]*ON CONFLICT\(id\) DO UPDATE SET is_public=1/);
});

test('legacy documents become public again only after administrator approval',()=>{
 const start=source.indexOf("const mediaDecision=");
 const end=source.indexOf("if(p==='/api/admin/moderation/metrics'",start);
 const route=source.slice(start,end);
 assert.match(route,/INSERT INTO documents[\s\S]*ON CONFLICT\(id\) DO UPDATE SET is_public=1/);
});
test('admin media review supports image, video and PDF previews',async()=>{
 const page=await readFile(new URL('../../../site/admin-moderation.html',import.meta.url),'utf8').catch(async()=>readFile(new URL('../../site/admin-moderation.html',import.meta.url),'utf8'));
 assert.match(page,/item\.content_type\.startsWith\('video\/'\)/);
 assert.match(page,/item\.content_type==='application\/pdf'/);
 assert.match(page,/Ficheiros/);
});

test('admin approval of a pending avatar replaces and cleans up the previous avatar',()=>{
 const start=source.indexOf("const mediaDecision=");
 const end=source.indexOf("if(p==='/api/admin/moderation/metrics'",start);
 const route=source.slice(start,end);
 assert.match(route,/SELECT avatar_key FROM profiles WHERE user_id/);
 assert.match(route,/previousAvatarKey/);
 assert.match(route,/env\.MEDIA\.delete\(previousAvatarKey\)/);
 assert.match(route,/UPDATE profiles SET avatar_key=/);
});


test('avatar, portfolio and document uploads enforce per-user burst limits before processing',()=>{
 for(const marker of ["if(p==='/api/profile/avatar'&&m==='POST')","if(p==='/api/portfolio'&&m==='POST')","if(p==='/api/documents'&&m==='POST')"]){
  const start=source.indexOf(marker);
  assert.ok(start>=0,marker+' route missing');
  const route=source.slice(start,start+500);
  assert.match(route,/limitedUserAction\(env,me\.id\)/);
 }
});

test('avatar upload rejects files whose bytes do not match the declared image type',()=>{
 const start=source.indexOf("if(p==='/api/profile/avatar'&&m==='POST')");
 const end=source.indexOf("if(p==='/api/ratings'",start);
 const route=source.slice(start,end);
 assert.match(route,/const valid=file\.type==='image\/jpeg'/);
 assert.match(route,/hex\.startsWith\('ffd8ff'\)/);
 assert.match(route,/hex\.startsWith\('89504e470d0a1a0a'\)/);
 assert.match(route,/file\.type==='image\/webp'\?hasWebpSignature\(bytes\)/);
 assert.match(route,/conteúdo da fotografia não corresponde ao formato indicado/);
});

test('all image upload routes validate both RIFF and WEBP markers',()=>{
 assert.match(source,/function hasWebpSignature\(bytes\)/);
 assert.match(source,/String\.fromCharCode\(\.\.\.b\.slice\(0,4\)\)==='RIFF'/);
 assert.match(source,/String\.fromCharCode\(\.\.\.b\.slice\(8,12\)\)==='WEBP'/);
 assert.equal((source.match(/hasWebpSignature\(bytes\)/g)||[]).length,5);
});


test('public listing media is cached at the edge to avoid repeated D1 reads',()=>{
 const start=source.indexOf('const listingMediaPublic=');
 const end=source.indexOf('const sharedListing=',start);
 const route=source.slice(start,end);
 assert.match(route,/caches\.default/);
 assert.match(route,/cache\.match\(cacheKey\)/);
 assert.match(route,/cache\.put\(cacheKey,response\.clone\(\)\)/);
 assert.match(route,/max-age=300, s-maxage=300/);
});
