const KINDS=['perdidos','trocas','doacoes','compras','faz'];
const clean=(v,n)=>String(v??'').trim().slice(0,n),now=()=>new Date().toISOString();
const drop=async(env,p)=>{await env.DB.batch(['community_messages','community_members','community_reports'].map(t=>env.DB.prepare(`DELETE FROM ${t} WHERE post_id=?`).bind(p.id)).concat(env.DB.prepare('DELETE FROM community_posts WHERE id=?').bind(p.id)));if(p.image_key)await env.MEDIA.delete(p.image_key)};
const blocked=async(env,a,b)=>env.DB.prepare('SELECT 1 x FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').bind(a,b,b,a).first();
export async function communityImage(req,env){
 const m=new URL(req.url).pathname.match(/^\/api\/community-media\/([\w-]+)$/);if(!m||req.method!=='GET')return null;
 const r=await env.DB.prepare('SELECT image_key k FROM community_posts WHERE id=?').bind(m[1]).first(),o=r?.k&&await env.MEDIA.get(r.k);
 return o?new Response(o.body,{headers:{'content-type':o.httpMetadata?.contentType||'image/jpeg','x-content-type-options':'nosniff'}}):new Response('',{status:404});
}
export async function communityCron(env,push){
 const ago=d=>new Date(Date.now()-d*864e5).toISOString();
 const {results}=await env.DB.prepare('SELECT * FROM community_posts p WHERE active_at<? AND EXISTS(SELECT 1 FROM community_members m WHERE m.post_id=p.id) LIMIT 50').bind(ago(6)).all();
 for(const p of results){if(p.active_at<ago(7)&&p.warned)await drop(env,p);else if(!p.warned){await env.DB.prepare('UPDATE community_posts SET warned=1 WHERE id=?').bind(p.id).run();await push(p.user_id,'Grupo quase a ser eliminado',p.title)}}
}
export async function handleCommunity(req,env,me,h){
 const url=new URL(req.url),m=req.method,{out,uid}=h,fail=(error,s=400)=>out({error},s);
 const [,,,id,action]=url.pathname.split('/');
 if(!id&&m==='GET'){
  const {results}=await env.DB.prepare('SELECT p.*,pr.name name,(SELECT COUNT(*) FROM community_members x WHERE x.post_id=p.id) filled,EXISTS(SELECT 1 FROM community_members x WHERE x.post_id=p.id AND x.user_id=?) joined FROM community_posts p LEFT JOIN users pr ON pr.id=p.user_id WHERE (SELECT COUNT(*) FROM community_reports r WHERE r.post_id=p.id)<3 AND NOT EXISTS(SELECT 1 FROM community_reports r WHERE r.post_id=p.id AND r.user_id=?) AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.blocker_id=? AND k.blocked_id=p.user_id) OR (k.blocked_id=? AND k.blocker_id=p.user_id)) ORDER BY p.created_at DESC LIMIT 100').bind(me.id,me.id,me.id,me.id).all();
  return out({posts:results.map(({image_key,user_id,...p})=>({...p,image:!!image_key,mine:user_id===me.id}))});
 }
 if(m!=='GET'&&await h.limited(env,me.id))return fail('Muitas acções seguidas. Aguarde um pouco.',429);
 if(!id&&m==='POST'){
  const f=await req.formData(),kind=f.get('kind'),title=clean(f.get('title'),90),detail=clean(f.get('detail'),90),description=clean(f.get('description'),500),province=clean(f.get('province'),30),place=clean(f.get('place'),80);
  if(!KINDS.includes(kind)||title.length<3)return fail('Preencha o título.');
  const slots=kind==='compras'?Math.min(20,Math.max(1,Number(f.get('slots'))||1)):0;
  if((await h.checkText(env,me.id,'listing',[title,detail,description,place].join(' '))).decision==='block')return fail('O texto não cumpre as políticas do AquiPay.',422);
  const pid=uid(),photo=f.get('photo');let key=null;
  if(kind!=='faz'&&photo?.size){
   if(!['image/jpeg','image/png','image/webp'].includes(photo.type)||photo.size>5e6)return fail('Use uma foto JPG, PNG ou WEBP até 5 MB.');
   const bytes=new Uint8Array(await photo.arrayBuffer());
   if((await h.checkImage(env,{bytes,contentType:photo.type,context:'foto da comunidade'})).decision==='block')return fail('A foto não cumpre as políticas do AquiPay.',422);
   key='community/'+pid;await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:photo.type}});
  }
  await env.DB.prepare('INSERT INTO community_posts(id,user_id,kind,title,detail,description,province,place,slots,image_key,created_at,active_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(pid,me.id,kind,title,detail,description,province,place,slots,key,now(),now()).run();
  return out({id:pid},201);
 }
 const p=id&&await env.DB.prepare('SELECT * FROM community_posts WHERE id=?').bind(id).first();
 if(p&&p.user_id!==me.id&&m==='POST'&&(action==='report'||action==='block')){
  if(action==='report')await env.DB.prepare('INSERT OR IGNORE INTO community_reports(post_id,user_id,reason,created_at) VALUES(?,?,?,?)').bind(id,me.id,clean((await req.json()).reason,60),now()).run();
  else await env.DB.prepare('INSERT OR IGNORE INTO blocks(blocker_id,blocked_id) VALUES(?,?)').bind(me.id,p.user_id).run();
  return out({ok:true});
 }
 if(!p||await blocked(env,me.id,p.user_id))return fail('Publicação indisponível.',404);
 const mine=p.user_id===me.id,group=p.kind==='compras';
 if(m==='DELETE'&&mine){await drop(env,p);return out({ok:true})}
 if(action==='join'&&m==='POST'&&!mine){
  const r=await env.DB.prepare('INSERT OR IGNORE INTO community_members(post_id,user_id) SELECT ?,? WHERE ?=0 OR (SELECT COUNT(*) FROM community_members WHERE post_id=?)<?').bind(id,me.id,p.slots,id,p.slots).run();
  if(!r.meta.changes&&!await env.DB.prepare('SELECT 1 x FROM community_members WHERE post_id=? AND user_id=?').bind(id,me.id).first())return fail('Já não há vagas.',409);
  if(r.meta.changes)await h.push(p.user_id,'Novo interessado',p.title);
  return out({ok:true});
 }
 const {results:members}=await env.DB.prepare('SELECT m.*,pr.name name FROM community_members m LEFT JOIN users pr ON pr.id=m.user_id WHERE post_id=?').bind(id).all();
 const peer=group?'':mine?clean(url.searchParams.get('peer'),60):me.id;
 if(!mine&&!members.some(x=>x.user_id===me.id))return fail('Entre primeiro na publicação.',403);
 if(mine&&!group&&!peer)return out({peers:members.map(x=>({id:x.user_id,name:x.name}))});
 if(!group&&!members.some(x=>x.user_id===peer))return fail('Conversa indisponível.',404);
 if(action==='messages'&&m==='GET'){
  const {results}=await env.DB.prepare('SELECT x.body,x.user_id=? me,pr.name name FROM community_messages x LEFT JOIN users pr ON pr.id=x.user_id WHERE post_id=? AND peer_id=? ORDER BY x.created_at DESC LIMIT 100').bind(me.id,id,peer).all();
  return out({messages:results.reverse()});
 }
 if(action==='messages'&&m==='POST'){
  const body=clean((await req.json()).body,500);if(!body)return fail('Escreva a mensagem.');
  if((await h.checkText(env,me.id,'message',body)).decision==='block')return fail('A mensagem não cumpre as políticas do AquiPay.',422);
  await env.DB.batch([env.DB.prepare('INSERT INTO community_messages VALUES(?,?,?,?,?,?)').bind(uid(),id,peer,me.id,body,now()),env.DB.prepare('UPDATE community_posts SET active_at=?,warned=0 WHERE id=?').bind(now(),id)]);
  const to=group?[p.user_id,...members.map(x=>x.user_id)]:[mine?peer:p.user_id];
  for(const u of to)if(u!==me.id)await h.push(u,'Nova mensagem',p.title);
  return out({ok:true},201);
 }
 if(action==='done'&&m==='POST'){
  if(mine)await env.DB.prepare('UPDATE community_members SET owner_done=1 WHERE post_id=? AND (?=1 OR user_id=?)').bind(id,group?1:0,peer).run();
  else await env.DB.prepare('UPDATE community_members SET done=1 WHERE post_id=? AND user_id=?').bind(id,me.id).run();
  const {results}=await env.DB.prepare('SELECT * FROM community_members WHERE post_id=?').bind(id).all();
  const closed=group?results.every(x=>x.done&&x.owner_done):results.some(x=>x.done&&x.owner_done);
  if(closed)await drop(env,p);
  return out({closed});
 }
 return fail('Não encontrado.',404);
}
