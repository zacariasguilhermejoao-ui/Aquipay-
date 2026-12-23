const REASONS=['gambling','adult','fraud','spam','illegal_goods','harassment_hate','child_safety','other'],TYPES=['image/jpeg','image/png','image/webp'];
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const ACTIVE="u.status='active' AND u.deletion_requested_at IS NULL";
const PRODUCTS=`SELECT p.id,p.name,p.description,p.price_minor,p.currency,p.store_id,s.name store_name FROM store_products p JOIN stores s ON s.id=p.store_id JOIN users u ON u.id=s.owner_id WHERE ${ACTIVE}`;
const STORES=`SELECT s.id,s.owner_id,s.name,s.category,s.province,s.description,s.logo_key IS NOT NULL has_logo,s.cover_key IS NOT NULL has_cover,(SELECT COUNT(*) FROM store_products p WHERE p.store_id=s.id) products FROM stores s JOIN users u ON u.id=s.owner_id WHERE ${ACTIVE}`;

export async function storeImage(req,env){
 const m=new URL(req.url).pathname.match(/^\/api\/store-media\/(product|logo|cover)\/([\w-]+)$/);
 if(!m||req.method!=='GET')return null;
 const [,type,id]=m,sql=type==='product'?'SELECT image_key k FROM store_products WHERE id=?':`SELECT ${type}_key k FROM stores WHERE id=?`;
 const row=await env.DB.prepare(sql).bind(id).first(),obj=row?.k&&await env.MEDIA.get(row.k);
 if(!obj)return new Response('Imagem não encontrada.',{status:404});
 return new Response(obj.body,{headers:{'content-type':obj.httpMetadata?.contentType||'image/jpeg','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}

export async function handleStores(req,env,ctx,me,h){
 const url=new URL(req.url),p=url.pathname,m=req.method,{out,uid}=h,fail=(error,status=400)=>out({error},status);
 if(p!=='/api/stores'&&!p.startsWith('/api/stores/'))return null;
 const q='%'+clean(url.searchParams.get('q'),60)+'%',now=new Date().toISOString();
 const mine=()=>env.DB.prepare('SELECT id,name FROM stores WHERE owner_id=?').bind(me.id).first();
 if(p==='/api/stores'&&m==='GET'){const r=await env.DB.prepare(STORES+' AND s.name LIKE ? ORDER BY s.created_at DESC LIMIT 100').bind(q).all();return out({stores:r.results,mine:(await mine())?.id||null})}
 if(p==='/api/stores/products'&&m==='GET'){const r=await env.DB.prepare(PRODUCTS+' AND p.name LIKE ? ORDER BY p.created_at DESC LIMIT 100').bind(q).all();return out({products:r.results,mine:(await mine())?.id||null})}
 if(p==='/api/stores/badge'&&m==='GET'){
  const seen=(await env.DB.prepare('SELECT seen_at FROM store_seen WHERE user_id=?').bind(me.id).first())?.seen_at||new Date(Date.now()-7*86400000).toISOString();
  const r=await env.DB.prepare(`SELECT COUNT(*) n FROM store_products p JOIN stores s ON s.id=p.store_id JOIN users u ON u.id=s.owner_id WHERE ${ACTIVE} AND p.created_at>? AND s.owner_id<>?`).bind(seen,me.id).first();
  return out({count:Number(r?.n||0)});
 }
 if(p==='/api/stores/seen'&&m==='POST'){await env.DB.prepare('INSERT INTO store_seen(user_id,seen_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET seen_at=excluded.seen_at').bind(me.id,now).run();return out({ok:true})}
 const used=async()=>Number((await env.DB.prepare('SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?').bind(me.id,h.monthStart).first())?.n||0);
 if(p==='/api/stores/quota'&&m==='GET')return out({left:await h.paid(env,me.id)?null:Math.max(0,h.freePosts-await used())});
 if(p==='/api/stores/report'&&m==='POST'){
  if(await h.limited(env,me.id))return fail('Demasiados pedidos. Aguarda uns segundos.',429);
  const b=await req.json().catch(()=>({})),type=['store','store_product'].includes(b.type)?b.type:'',target=clean(b.id,80);
  if(!type||!REASONS.includes(b.reason))return fail('Denúncia inválida.');
  const found=await env.DB.prepare(type==='store'?'SELECT owner_id FROM stores WHERE id=?':'SELECT s.owner_id FROM store_products p JOIN stores s ON s.id=p.store_id WHERE p.id=?').bind(target).first();
  if(!found)return fail('Conteúdo não encontrado.',404);
  if(found.owner_id===me.id)return fail('Não podes denunciar a tua própria loja.');
  await env.DB.prepare('INSERT OR IGNORE INTO store_reports(id,reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?)').bind(uid(),me.id,type,target,b.reason,now).run();
  return out({ok:true},201);
 }
 const one=p.match(/^\/api\/stores\/([\w-]+)(\/follow)?$/);
 if(one&&one[1]!=='mine'){
  const store=await env.DB.prepare(STORES+' AND s.id=?').bind(one[1]).first();
  if(!store)return fail('Loja não encontrada.',404);
  if(one[2]&&(m==='POST'||m==='DELETE')){
   await env.DB.prepare(m==='POST'?'INSERT OR IGNORE INTO store_follows(store_id,user_id) VALUES(?,?)':'DELETE FROM store_follows WHERE store_id=? AND user_id=?').bind(store.id,me.id).run();
   return out({ok:true});
  }
  if(m==='GET'){
   const [r,f]=await Promise.all([env.DB.prepare(PRODUCTS+' AND p.store_id=? ORDER BY p.created_at DESC LIMIT 100').bind(store.id).all(),env.DB.prepare('SELECT COUNT(*) n,SUM(user_id=?) me FROM store_follows WHERE store_id=?').bind(me.id,store.id).first()]);
   return out({store,products:r.results,followers:Number(f?.n||0),following:!!f?.me,isOwner:store.owner_id===me.id});
  }
  const del=m==='DELETE'&&!one[2];
  if(!del)return fail('Rota não encontrada.',404);
 }
 const prod=p.match(/^\/api\/stores\/mine\/products\/([\w-]+)$/);
 if(prod&&m==='DELETE'){
  const row=await env.DB.prepare('SELECT p.image_key k FROM store_products p JOIN stores s ON s.id=p.store_id WHERE p.id=? AND s.owner_id=?').bind(prod[1],me.id).first();
  if(!row)return fail('Produto não encontrado.',404);
  await env.DB.prepare('DELETE FROM store_products WHERE id=?').bind(prod[1]).run();await env.MEDIA.delete(row.k);return out({ok:true});
 }
 const creating=p==='/api/stores'&&m==='POST',adding=p==='/api/stores/mine/products'&&m==='POST';
 if(!creating&&!adding)return fail('Rota não encontrada.',404);
 if(await h.limited(env,me.id))return fail('Demasiados pedidos. Aguarda uns segundos.',429);
 if(Number(req.headers.get('content-length')||0)>9e6)return fail('Imagem demasiado grande.',413);
 if(!await env.DB.prepare("SELECT 1 ok FROM terms_acceptances WHERE user_id=? AND document_key='terms' AND document_version=?").bind(me.id,h.terms).first())return out({error:'Aceita a versão atual dos Termos antes de publicar.',code:'terms_acceptance_required',termsVersion:h.terms},428);
 const form=await req.formData(),text=k=>clean(form.get(k),k==='description'?1000:80);
 const store=await mine();
 if(creating&&store)return fail('Já tens uma loja.',409);
 if(adding&&!store)return fail('Cria primeiro a tua loja.',409);
 const name=text('name'),description=text('description'),category=text('category'),province=text('province'),price=Math.round(Number(form.get('price'))*100),currency=['AOA','USD','EUR'].includes(form.get('currency'))?form.get('currency'):'AOA';
 if(name.length<2||(creating&&(!category||!province))||(adding&&!(price>0&&Number.isSafeInteger(price))))return fail('Preenche todos os campos obrigatórios.');
 const limitMsg=`O plano Free permite ${h.freePosts} publicações por mês, entre anúncios e produtos. Vê os planos Start e Plus.`;
 const paid=adding&&await h.paid(env,me.id);
 if(adding&&!paid&&await used()>=h.freePosts)return fail(limitMsg,403);
 if((await h.checkText(env,me.id,'listing',[name,description,category,province].join(' '))).decision==='block')return fail('O texto não cumpre as políticas do AquiPay.',422);
 const files=(adding?['image']:['logo','cover']).map(k=>[k,form.get(k)]).filter(([,f])=>f&&typeof f!=='string'&&f.size);
 if(adding&&!files.length)return fail('Adiciona a foto do produto.');
 const images=[];
 for(const [k,f] of files){
  if(!TYPES.includes(f.type)||f.size>4e6)return fail('Usa uma imagem JPG, PNG ou WebP até 4 MB.');
  const bytes=new Uint8Array(await f.arrayBuffer());
  const check=await h.checkImage(env,{bytes,contentType:f.type,context:'foto de anúncio de produto'});
  if(check.decision!=='publish')return fail(check.reason||'A imagem não foi aprovada. Escolhe outra.',422);
  images.push({k,bytes,type:f.type,key:`stores/${me.id}/${uid()}`});
 }
 for(const i of images)await env.MEDIA.put(i.key,i.bytes,{httpMetadata:{contentType:i.type}});
 const key=k=>images.find(i=>i.k===k)?.key||null,id=uid();
 if(creating){await env.DB.prepare('INSERT INTO stores(id,owner_id,name,category,province,description,logo_key,cover_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,me.id,name,category,province,description,key('logo'),key('cover'),now).run();return out({id},201)}
 const slot=await env.DB.prepare('INSERT INTO store_posts(id,owner_id,created_at) SELECT ?,?,? WHERE ?=1 OR (SELECT COUNT(*) FROM monthly_posts WHERE owner_id=? AND created_at>=?)<? RETURNING id').bind(id,me.id,now,paid?1:0,me.id,h.monthStart,h.freePosts).first();
 if(!slot){await env.MEDIA.delete(key('image'));return fail(limitMsg,403)}
 await env.DB.prepare('INSERT INTO store_products(id,store_id,name,description,price_minor,currency,image_key,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,store.id,name,description,price,currency,key('image'),now).run();
 const notify=async()=>{
  const r=await env.DB.prepare('SELECT user_id FROM store_follows WHERE store_id=? AND user_id<>? LIMIT 500').bind(store.id,me.id).all();
  for(const {user_id} of r.results){
   const nid=uid(),body='Publicou um novo produto: '+name,data={url:'/',storeId:store.id};
   await env.DB.prepare('INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)').bind(nid,user_id,'store_product',store.name,body,JSON.stringify(data),now).run();
   await h.push(env,user_id,'store_product',store.name,body,data,nid).catch(e=>console.error('store push',e?.message));
  }
 };
 ctx?.waitUntil?ctx.waitUntil(notify()):await notify();
 return out({id},201);
}
