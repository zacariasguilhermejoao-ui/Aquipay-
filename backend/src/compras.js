import {provinceFromCoords} from './geo-angola.js';
export const PROVINCES=['Bengo','Benguela','Bié','Cabinda','Cuando','Cuanza Norte','Cuanza Sul','Cubango','Cunene','Huambo','Huíla','Icolo e Bengo','Luanda','Lunda Norte','Lunda Sul','Malanje','Moxico','Moxico Leste','Namibe','Uíge','Zaire'];
// Limites por dia (hora de Angola). null = sem limite.
const LIMITS={free:{ask:3,reply:3},start:{ask:10,reply:10},plus:{ask:10,reply:null}};
const dayStart=()=>new Date(Date.parse(new Date(Date.now()+36e5).toISOString().slice(0,10)+'T00:00:00+01:00')).toISOString();
export const ALL='Toda Angola';
const plain=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]/g,'');
// Província aproximada pela ligação à internet (Cloudflare). Só serve de valor inicial.
export const provinceFromCf=cf=>cf?.country==='AO'?PROVINCES.find(p=>plain(cf.region)===plain(p))||null:null;
const COST=5; // moedas por procura ou resposta acima do limite
const MINUTES=30;
const text=(v,n)=>String(v??'').trim().slice(0,n);
const money=v=>{const n=Number(v);return Number.isInteger(n)&&n>0&&n<=1e9?n:0};
const BLOCKED='NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.blocker_id=? AND k.blocked_id=u) OR (k.blocked_id=? AND k.blocker_id=u))';
export async function handleBuy(req,env,me,p,{out,err,uid,push,kick}){
  const db=env.DB,m=req.method,now=new Date().toISOString();
  const all=async(sql,...a)=>(await db.prepare(sql).bind(...a).all()).results;
  const one=(sql,...a)=>db.prepare(sql).bind(...a).first();
  const blocked=async other=>!!await one('SELECT 1 AS x FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)',me.id,other,other,me.id);
  let province=(await one('SELECT province FROM buy_province WHERE user_id=?',me.id))?.province||null;
  if(!province&&(province=provinceFromCf(req.cf)))await db.prepare('INSERT OR IGNORE INTO buy_province(user_id,province) VALUES(?,?)').bind(me.id,province).run();
  const sub=await one("SELECT product_id FROM user_subscriptions WHERE user_id=? AND status='active' AND expires_at>? LIMIT 1",me.id,now);
  const limit=LIMITS[!sub?'free':sub.product_id==='apay_start'?'start':'plus'];
  const replies=async()=>(await one('SELECT COUNT(*) AS n FROM buy_offers WHERE seller_id=? AND created_at>=?',me.id,dayStart())).n;
  // Acima do limite: mostra o ecrã de planos, ou desconta moedas na mesma transação que grava a ação.
  const charge=async(kind,key,action,args)=>{
    const balance=Number((await one('SELECT available_coins AS n FROM wallets WHERE user_id=?',me.id))?.n||0),paying=body.payWithCoins===true;
    if(!paying||balance<COST)return out({error:paying?`Não tens moedas suficientes. Esta ação custa ${COST} moedas.`:'Atingiste o limite gratuito de hoje.',code:paying?'insufficient_coins':'limit_reached',kind,costCoins:COST,balance,max:kind==='buy_ask'?limit.ask:limit.reply},paying?402:429);
    const fee=uid();
    await db.batch([
      db.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) SELECT ?,?,?,?,?,?,'posted' WHERE (SELECT available_coins FROM wallets WHERE user_id=?)>=?").bind(fee,me.id,kind+'_fee',-COST,key,'fee:'+kind+':'+key,me.id,COST),
      db.prepare('UPDATE wallets SET available_coins=available_coins-?,updated_at=? WHERE user_id=? AND EXISTS(SELECT 1 FROM wallet_ledger WHERE id=?)').bind(COST,now,me.id,fee),
      db.prepare(action+' WHERE EXISTS(SELECT 1 FROM wallet_ledger WHERE id=?)').bind(...args,fee)]);
    return null;
  };
  const body=m==='GET'?{}:await req.json().catch(()=>({}));
  if(p==='/api/buy'&&m==='GET'){
    const mine=await one("SELECT * FROM buy_requests WHERE buyer_id=? AND status='open' AND expires_at>?",me.id,now);
    if(mine)mine.offers=await all("SELECT o.price,o.state,o.message,o.conversation_id,u.name FROM buy_offers o JOIN users u ON u.id=o.seller_id WHERE o.request_id=? AND u.status='active' ORDER BY o.created_at",mine.id);
    const incoming=await all(`SELECT id,product,price,created_at FROM (SELECT r.*,r.buyer_id AS u FROM buy_requests r) WHERE (province=? OR province='Toda Angola') AND status='open' AND expires_at>? AND u<>? AND ${BLOCKED} ORDER BY created_at DESC LIMIT 30`,province,now,me.id,me.id,me.id);
    return out({province,provinces:PROVINCES,mine:mine||null,incoming});
  }
  if(p==='/api/buy/location'&&m==='PUT'){
    // As coordenadas servem só para saber a província: não são guardadas.
    const found=provinceFromCoords(Number(body.lat),Number(body.lng));
    if(found)await db.prepare('INSERT INTO buy_province(user_id,province) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET province=excluded.province').bind(me.id,found).run();
    return out({province:found});
  }
  if(p==='/api/buy/province'&&m==='PUT'){
    if(!PROVINCES.includes(body.province))return err('Escolhe uma província.');
    await db.prepare('INSERT INTO buy_province(user_id,province) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET province=excluded.province').bind(me.id,body.province).run();
    return out({ok:true});
  }
  if(p==='/api/buy'&&m==='POST'){
    const product=text(body.product,80),price=money(body.price),where=body.province,details=text(body.details,300);
    if(product.length<3)return err('Escreve o nome do produto.');
    if(!price)return err('Escreve o preço em kwanzas.');
    if(where!==ALL&&!PROVINCES.includes(where))return err('Escolhe uma província.');
    if(await one("SELECT 1 AS x FROM buy_requests WHERE buyer_id=? AND status='open' AND expires_at>?",me.id,now))return err('Já tens uma procura em curso.',409);
        const over=(await one('SELECT COUNT(*) AS n FROM buy_requests WHERE buyer_id=? AND created_at>=?',me.id,dayStart())).n>=limit.ask;
    const id=uid(),expires=new Date(Date.now()+MINUTES*6e4).toISOString();
    // Toda Angola: toda a gente. Uma província: quem é de lá e quem ainda não indicou província.
    const audience=`FROM users s LEFT JOIN profiles f ON f.user_id=s.id LEFT JOIN buy_province b ON b.user_id=s.id WHERE s.status='active' AND COALESCE(f.country,'AO')='AO' AND (?='Toda Angola' OR b.province=? OR b.province IS NULL) AND s.id<>? AND NOT EXISTS(SELECT 1 FROM blocks k WHERE (k.blocker_id=? AND k.blocked_id=s.id) OR (k.blocked_id=? AND k.blocker_id=s.id))`,who=[where,where,me.id,me.id,me.id];
    const total=(await one('SELECT COUNT(*) AS n '+audience,...who)).n;
    const cols='INSERT INTO buy_requests(id,buyer_id,product,price,province,details,notified,created_at,expires_at) ',args=[id,me.id,product,price,where,details,total,now,expires];
    if(over){const stop=await charge('buy_ask',id,cols+'SELECT ?,?,?,?,?,?,?,?,?',args);if(stop)return stop}
    else await db.prepare(cols+'VALUES(?,?,?,?,?,?,?,?,?)').bind(...args).run();
    const title=where===ALL?'Alguém em Angola quer comprar':`Alguém em ${where} quer comprar`,msg=`${product} · ${price.toLocaleString("pt-PT")} Kz`,data=JSON.stringify({buyRequestId:id,url:'/?buy='+id}),key='buy:'+id+':';
    // Um só comando grava o aviso para todos; o alerta no telemóvel segue em fila, sem limite de pessoas.
    await db.prepare('INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json,created_at) SELECT ?||s.id,s.id,?,?,?,?,? '+audience).bind(key,'buy_request',title,msg,data,now,...who).run();
    await db.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) SELECT n.id,n.user_id,n.kind,n.title,n.body,n.data_json,0,? FROM notifications n WHERE n.id>=? AND n.id<? AND (EXISTS(SELECT 1 FROM fcm_tokens t WHERE t.user_id=n.user_id) OR EXISTS(SELECT 1 FROM push_subscriptions w WHERE w.user_id=n.user_id))").bind(now,key,key+'~').run();
    await kick();
    return out({id,notified:total},201);
  }
  const match=p.match(/^\/api\/buy\/requests\/([\w-]+)(?:\/(offer|close))?$/);
  if(!match)return err('Não encontrado.',404);
  const r=await one('SELECT * FROM buy_requests WHERE id=?',match[1]);
  if(!r)return err('Este pedido já não existe.',404);
  if(match[2]==='close'&&m==='POST'){
    if(r.buyer_id!==me.id)return err('Só quem fez o pedido o pode fechar.',403);
    await db.prepare("UPDATE buy_requests SET status='closed' WHERE id=?").bind(r.id).run();
    return out({ok:true});
  }
  const open=r.status==='open'&&r.expires_at>now;
  if(r.buyer_id===me.id||(r.province!==ALL&&province&&r.province!==province)||await blocked(r.buyer_id))return err('Este pedido não está disponível para ti.',403);
  if(!match[2]&&m==='GET')return out({request:{id:r.id,product:r.product,price:r.price,province:r.province,details:r.details,open},offer:await one('SELECT price,state,message,conversation_id FROM buy_offers WHERE request_id=? AND seller_id=?',r.id,me.id),replies:{used:await replies(),max:limit.reply}});
  if(match[2]==='offer'&&m==='POST'){
    if(!open)return err('Este pedido já foi fechado.',409);
    const price=money(body.price);if(!price)return err('Escreve o teu preço.');
    if(!['Novo','Usado'].includes(body.state))return err('Indica se é novo ou usado.');
    if(await one('SELECT 1 AS x FROM buy_offers WHERE request_id=? AND seller_id=?',r.id,me.id))return err('Já respondeste a este pedido.',409);
    const over=limit.reply!==null&&await replies()>=limit.reply;
    if(over){const balance=Number((await one('SELECT available_coins AS n FROM wallets WHERE user_id=?',me.id))?.n||0);if(body.payWithCoins!==true||balance<COST)return charge('buy_reply',r.id+':'+me.id)}
    let c=await one('SELECT id FROM conversations WHERE (participant_a=? AND participant_b=?) OR (participant_a=? AND participant_b=?) ORDER BY created_at LIMIT 1',me.id,r.buyer_id,r.buyer_id,me.id);
    if(!c){c={id:uid()};await db.prepare('INSERT INTO conversations(id,proposal_id,participant_a,participant_b) VALUES(?,NULL,?,?)').bind(c.id,me.id,r.buyer_id).run()}
    const cols='INSERT INTO buy_offers(request_id,seller_id,price,state,message,conversation_id,created_at) ',args=[r.id,me.id,price,body.state,text(body.message,200),c.id,now];
    if(over){const stop=await charge('buy_reply',r.id+':'+me.id,cols+'SELECT ?,?,?,?,?,?,?',args);if(stop)return stop}
    else await db.prepare(cols+'VALUES(?,?,?,?,?,?,?)').bind(...args).run();
    await push([r.buyer_id],'buy_offer','Um vendedor respondeu',`${r.product} · ${price.toLocaleString('pt-PT')} Kz`,{buyRequestId:'mine',url:'/?buy=mine'});
    return out({conversationId:c.id},201);
  }
  return err('Não encontrado.',404);
}
