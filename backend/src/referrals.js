// Convida e ganha: 20% do líquido das compras do convidado durante 3 meses.
import { googleRequest } from './google-play-billing.js';
const RATE=0.20,NET=0.85,TAX_BPS=650,MIN=500,MAX_PROOF=5*1024*1024;
const COINS={aquipay_coins_5:50,aquipay_coins_10:99,aquipay_coins_50:499,aquipay_coins_110:999,aquipay_coins_240:1999,aquipay_coins_650:4999};
const te=new TextEncoder(),iso=()=>new Date().toISOString(),uid=()=>crypto.randomUUID();
const b64=u=>btoa(String.fromCharCode(...u)),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const out=(x,s=200)=>Response.json(x,{status:s}),err=(m,s=400)=>out({error:m},s);
const db=(env,sql,...v)=>env.DB.prepare(sql).bind(...v),all=async q=>(await q.all()).results||[];
const addMonths=(d,n)=>{const x=new Date(d);x.setUTCMonth(x.getUTCMonth()+n);return x.toISOString()};
let ready=false;
export async function ensureReferrals(env){return ensure(env)}
async function ensure(env){
  if(ready)return;
  for(const sql of [
    'CREATE TABLE IF NOT EXISTS referral_codes (user_id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE)',
    'CREATE TABLE IF NOT EXISTS referral_links (invitee_id TEXT PRIMARY KEY, referrer_id TEXT NOT NULL, created_at TEXT NOT NULL, first_paid_at TEXT)',
    'CREATE INDEX IF NOT EXISTS idx_referral_links_referrer ON referral_links(referrer_id)',
    "CREATE TABLE IF NOT EXISTS referral_commissions (order_id TEXT PRIMARY KEY, referrer_id TEXT NOT NULL, invitee_id TEXT NOT NULL, product_id TEXT NOT NULL, gross INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL)",
    'CREATE INDEX IF NOT EXISTS idx_referral_commissions_referrer ON referral_commissions(referrer_id,status)',
    'CREATE TABLE IF NOT EXISTS referral_subs (invitee_id TEXT PRIMARY KEY, product_id TEXT NOT NULL, token_enc TEXT NOT NULL, checked_at TEXT NOT NULL)',
    "CREATE TABLE IF NOT EXISTS referral_withdrawals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, reference TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, fx REAL NOT NULL, tax_bps INTEGER NOT NULL, kz INTEGER NOT NULL, method TEXT NOT NULL, destination_enc TEXT NOT NULL, holder TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'review', created_at TEXT NOT NULL, paid_at TEXT, reason TEXT, transfer_ref TEXT, proof_key TEXT, proof_type TEXT, share_token TEXT, share_until TEXT)",
    'CREATE INDEX IF NOT EXISTS idx_referral_withdrawals_user ON referral_withdrawals(user_id,created_at)',
    'CREATE TABLE IF NOT EXISTS referral_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
  ])await env.DB.prepare(sql).run();
  ready=true;
}
const aes=env=>crypto.subtle.importKey('raw',unb64(env.TOTP_ENCRYPTION_KEY),'AES-GCM',false,['encrypt','decrypt']);
async function seal(env,text){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(env),te.encode(text))))}
async function unseal(env,value){const [iv,c]=value.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await aes(env),unb64(c)))}

async function record(env,invitee,orderId,productId,gross){
  if(!orderId||!(gross>0))return;
  const link=await db(env,'SELECT referrer_id,first_paid_at FROM referral_links WHERE invitee_id=?',invitee).first();
  if(!link||(link.first_paid_at&&iso()>addMonths(link.first_paid_at,3)))return;
  const amount=Math.round(gross*NET*RATE);
  await db(env,'INSERT OR IGNORE INTO referral_commissions(order_id,referrer_id,invitee_id,product_id,gross,amount,created_at) VALUES(?,?,?,?,?,?,?)',orderId,link.referrer_id,invitee,productId,gross,amount,iso()).run();
  if(!link.first_paid_at)await db(env,'UPDATE referral_links SET first_paid_at=? WHERE invitee_id=?',iso(),invitee).run();
}
function subPrice(productId,orderId,offerId){
  const first=!String(orderId).includes('..');
  if(first&&offerId==='plus_welcome_free')return 0;
  if(first&&offerId==='start_welcome_2')return 200;
  return productId==='apay_start'?800:2000;
}
// Chamado depois de a Google confirmar uma compra. Nunca pode estragar a compra.
export async function referralPurchase(env,userId,d){
  try{
    await ensure(env);
    if(!await db(env,'SELECT 1 x FROM referral_links WHERE invitee_id=?',userId).first())return;
    if(d.kind==='coins'){
      if(d.purchase.testPurchaseContext)return;
      await record(env,userId,d.purchase.orderId,d.productId,COINS[d.productId]);
    }else{
      if(d.sub.testPurchase)return;
      await db(env,'INSERT INTO referral_subs(invitee_id,product_id,token_enc,checked_at) VALUES(?,?,?,?) ON CONFLICT(invitee_id) DO UPDATE SET product_id=excluded.product_id,token_enc=excluded.token_enc',userId,d.productId,await seal(env,d.token),iso()).run();
      await record(env,userId,d.sub.latestOrderId,d.productId,subPrice(d.productId,d.sub.latestOrderId,d.line?.offerDetails?.offerId));
    }
  }catch(e){console.error('referral purchase',e.message)}
}
// Renovações e reembolsos, de 6 em 6 horas.
export async function referralCron(env){
  if(!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON)return;
  await ensure(env);
  const last=await db(env,"SELECT value FROM referral_meta WHERE key='cron'").first();
  if(last&&Date.now()-Date.parse(last.value)<6*36e5)return;
  await db(env,"INSERT INTO referral_meta(key,value) VALUES('cron',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",iso()).run();
  const subs=await all(db(env,'SELECT s.invitee_id,s.product_id,s.token_enc FROM referral_subs s JOIN referral_links l ON l.invitee_id=s.invitee_id WHERE l.first_paid_at IS NULL OR l.first_paid_at>? ORDER BY s.checked_at LIMIT 40',addMonths(iso(),-3)));
  for(const s of subs){
    try{
      const sub=await googleRequest(env,'/purchases/subscriptionsv2/tokens/'+encodeURIComponent(await unseal(env,s.token_enc)));
      const line=(sub.lineItems||[]).find(x=>x.productId===s.product_id);
      if(line&&!sub.testPurchase&&['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_CANCELED'].includes(sub.subscriptionState)&&Date.parse(line.expiryTime)>Date.now())await record(env,s.invitee_id,sub.latestOrderId,s.product_id,subPrice(s.product_id,sub.latestOrderId,line.offerDetails?.offerId));
    }catch(e){console.error('referral renewal',e.message)}
    await db(env,'UPDATE referral_subs SET checked_at=? WHERE invitee_id=?',iso(),s.invitee_id).run();
  }
  try{
    let page='';
    do{
      const v=await googleRequest(env,'/purchases/voidedpurchases?type=1&maxResults=1000'+(page?'&token='+encodeURIComponent(page):''));
      for(const p of v.voidedPurchases||[])await db(env,"UPDATE referral_commissions SET status='reversed' WHERE order_id=? AND status!='reversed'",p.orderId).run();
      page=v.tokenPagination?.nextPageToken||'';
    }while(page);
  }catch(e){console.error('referral refunds',e.message)}
}

const BALANCE="(COALESCE((SELECT SUM(amount) FROM referral_commissions WHERE referrer_id=?1 AND status='available'),0)-COALESCE((SELECT SUM(amount) FROM referral_withdrawals WHERE user_id=?1 AND status IN ('review','paid')),0))";
async function fx(env){const r=await env.DB.prepare("SELECT rates_json FROM fx_rates WHERE base='USD'").first();return Number(JSON.parse(r?.rates_json||'{}').AOA)||0}
async function codeFor(env,userId){
  for(let i=0;i<4;i++){
    const r=await db(env,'SELECT code FROM referral_codes WHERE user_id=?',userId).first();if(r)return r.code;
    const code=Array.from(crypto.getRandomValues(new Uint8Array(7)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('');
    await db(env,'INSERT OR IGNORE INTO referral_codes(user_id,code) VALUES(?,?)',userId,code).run();
  }
  throw new Error('referral_code');
}
const mask=(method,d)=>method==='mcx'?d.slice(0,3)+' ••• '+d.slice(-3):d.slice(0,4)+' •••• '+d.slice(-4);
const view=async(env,w,full)=>{const d=await unseal(env,w.destination_enc);return {id:w.id,reference:w.reference,amount:w.amount,fx:w.fx,taxBps:w.tax_bps,kz:w.kz,method:w.method,destination:full?d:mask(w.method,d),holder:w.holder,status:w.status,createdAt:w.created_at,paidAt:w.paid_at,reason:w.reason,transferRef:w.transfer_ref,hasProof:!!w.proof_key}};
async function proofResponse(env,w,download){const o=w.proof_key&&await env.MEDIA.get(w.proof_key);if(!o)return err('Comprovativo não disponível.',404);return new Response(o.body,{headers:{'content-type':w.proof_type,'content-disposition':download?'attachment; filename="comprovativo-'+w.reference+'.'+String(w.proof_type).split('/')[1]+'"':'inline','cache-control':'private, no-store','x-content-type-options':'nosniff'}})}
const h=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// Ligações temporárias (10 min) para abrir no browser, sem sessão.
export async function referralPublic(req,env){
  await ensure(env);
  const u=new URL(req.url),token=u.searchParams.get('t')||'';
  const w=token.length>30&&await db(env,'SELECT * FROM referral_withdrawals WHERE share_token=? AND share_until>?',token,iso()).first();
  if(!w)return err('A ligação expirou. Volta ao AquiPay e tenta outra vez.',404);
  if(u.searchParams.get('tipo')!=='aquipay')return proofResponse(env,w,u.searchParams.get('baixar')==='1');
  const v=await view(env,w,false);
  const row=(k,x)=>`<tr><td>${k}</td><th>${h(x)}</th></tr>`;
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovativo ${h(v.reference)}</title><style>body{font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:28px;text-align:center}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:9px 0;border-bottom:1px solid #eef1f5}td{color:#6b7280}th{text-align:right}h1{font-size:2.2rem;margin:.6rem 0}</style><h2 style="color:#0160fc">AquiPay</h2><p>Comprovativo de pagamento</p><h1>${v.kz.toLocaleString('pt-PT')} Kz</h1><p style="color:#15803d"><b>✓ Pago</b></p><table>${row('Para',v.holder)}${row('Método',v.method==='mcx'?'Multicaixa Express':'IBAN')}${row('Destino',v.destination)}${row('Data',new Date(v.paidAt).toLocaleString('pt-PT',{timeZone:'Africa/Luanda'}))}${row('Referência',v.reference)}</table><p style="color:#6b7280;font-size:.75rem">ZACARIAS GUILHERME - COMÉRCIO E PRESTAÇÃO DE SERVIÇOS (SU), LDA · NIF 5003968626</p>`,{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'",'cache-control':'private, no-store'}});
}

export async function handleReferrals(req,env,me){
  await ensure(env);
  const u=new URL(req.url),p=u.pathname,m=req.method,body=()=>req.json().catch(()=>({}));
  if(p==='/api/convites'&&m==='GET'){
    const code=await codeFor(env,me.id);
    const sums=await db(env,`SELECT ${BALANCE} balance,COALESCE((SELECT SUM(amount) FROM referral_commissions WHERE referrer_id=?1 AND status='pending'),0) pending`,me.id).first();
    const friends=await all(db(env,"SELECT u.name,l.first_paid_at,COALESCE(SUM(CASE WHEN c.status!='reversed' THEN c.amount END),0) earned FROM referral_links l JOIN users u ON u.id=l.invitee_id LEFT JOIN referral_commissions c ON c.invitee_id=l.invitee_id AND c.referrer_id=l.referrer_id AND c.product_id!='hire' WHERE l.referrer_id=? GROUP BY l.invitee_id ORDER BY l.created_at DESC LIMIT 100",me.id));
    const list=await all(db(env,'SELECT * FROM referral_withdrawals WHERE user_id=? ORDER BY created_at DESC LIMIT 20',me.id));
    const invited=await db(env,'SELECT 1 x FROM referral_links WHERE invitee_id=?',me.id).first();
    const rewards=await all(db(env,"SELECT product_id,amount,status,created_at FROM referral_commissions WHERE referrer_id=? AND status!='reversed' ORDER BY created_at DESC LIMIT 20",me.id));
    return out({rewards:rewards.map(r=>({hire:r.product_id==='hire',amount:r.amount,status:r.status,createdAt:r.created_at})),code,balance:sums.balance,pending:sums.pending,min:MIN,taxBps:TAX_BPS,fx:await fx(env),invited:!!invited,
      friends:friends.map(f=>{const [a,...r]=String(f.name||'').trim().split(/\s+/);return {name:a+(r.length?' '+r.at(-1)[0]+'.':''),until:f.first_paid_at?addMonths(f.first_paid_at,3):null,earned:f.earned}}),
      withdrawals:await Promise.all(list.map(w=>view(env,w,false)))});
  }
  if(p==='/api/convites/historico'&&m==='GET'){
    const before=u.searchParams.get('antes')||iso();
    const rows=await all(db(env,'SELECT * FROM referral_withdrawals WHERE user_id=? AND created_at<? ORDER BY created_at DESC LIMIT 20',me.id,before));
    return out({withdrawals:await Promise.all(rows.map(w=>view(env,w,false)))});
  }
  if(p==='/api/convites/aplicar'&&m==='POST'){
    const code=String((await body()).code||'').trim().toUpperCase();
    const owner=await db(env,'SELECT user_id FROM referral_codes WHERE code=?',code).first();
    if(!owner)return err('Código de convite não encontrado.',404);
    if(owner.user_id===me.id)return err('Não podes usar o teu próprio código.');
    const fresh=await db(env,'SELECT 1 x FROM users WHERE id=? AND created_at>?',me.id,new Date(Date.now()-7*864e5).toISOString()).first();
    if(!fresh||await db(env,'SELECT 1 x FROM google_play_purchases WHERE user_id=? LIMIT 1',me.id).first())return err('O convite só se aplica a contas novas, antes da primeira compra.',409);
    await db(env,'INSERT OR IGNORE INTO referral_links(invitee_id,referrer_id,created_at) VALUES(?,?,?)',me.id,owner.user_id,iso()).run();
    return out({ok:true});
  }
  if(p==='/api/convites/levantar'&&m==='POST'){
    if(!env.TOTP_ENCRYPTION_KEY)return err('Levantamentos indisponíveis.',503);
    const b=await body(),amount=Number(b.amount),method=b.method==='iban'?'iban':'mcx';
    const dest=String(b.destination||'').replace(/\s+/g,'').toUpperCase(),holder=String(b.holder||'').trim().slice(0,80),rate=await fx(env);
    if(!Number.isInteger(amount)||amount<MIN)return err('O mínimo para levantar é US$ 5.');
    if(method==='mcx'?!/^9\d{8}$/.test(dest):!/^AO06\d{21}$/.test(dest))return err(method==='mcx'?'Número de telefone inválido.':'IBAN inválido.');
    if(holder.length<3)return err('Indica o nome do titular.');
    if(!rate)return err('Câmbio indisponível. Tenta mais tarde.',503);
    const gross=Math.round(amount/100*rate),kz=gross-Math.round(gross*TAX_BPS/10000),id=uid();
    const r=await db(env,`INSERT INTO referral_withdrawals(id,user_id,reference,amount,fx,tax_bps,kz,method,destination_enc,holder,created_at) SELECT ?2,?1,?3,?4,?5,?6,?7,?8,?9,?10,?11 WHERE ${BALANCE}>=?4 AND NOT EXISTS(SELECT 1 FROM referral_withdrawals WHERE user_id=?1 AND status='review')`,me.id,id,'AQ-LV-'+id.slice(0,8).toUpperCase(),amount,rate,TAX_BPS,kz,method,await seal(env,dest),holder,iso()).run();
    if(!r.meta?.changes&&!r.changes)return err('Saldo insuficiente ou já tens um pedido em análise.',409);
    return out({ok:true,id},201);
  }
  const one=p.match(/^\/api\/convites\/levantamento\/([\w-]+)(?:\/(cancelar|ligacao))?$/);
  if(one){
    const w=await db(env,'SELECT * FROM referral_withdrawals WHERE id=? AND user_id=?',one[1],me.id).first();
    if(!w)return err('Pedido não encontrado.',404);
    if(!one[2]&&m==='GET')return out(await view(env,w,false));
    if(one[2]==='cancelar'&&m==='POST'){await db(env,"UPDATE referral_withdrawals SET status='cancelled' WHERE id=? AND status='review'",w.id).run();return out({ok:true})}
    if(one[2]==='ligacao'&&m==='POST'){
      if(w.status!=='paid')return err('O pedido ainda não foi pago.',409);
      const t=uid()+uid().slice(0,8);
      await db(env,'UPDATE referral_withdrawals SET share_token=?,share_until=? WHERE id=?',t,new Date(Date.now()+6e5).toISOString(),w.id).run();
      return out({url:u.origin+'/api/convites/recibo?t='+t});
    }
  }
  return err('Não encontrado.',404);
}

// Só chamado depois de confirmar que é administrador.
export async function referralAdmin(req,env,notify){
  await ensure(env);
  const u=new URL(req.url),p=u.pathname,m=req.method;
  if(p==='/api/admin/convites'&&m==='GET'){
    const rows=await all(env.DB.prepare("SELECT w.*,u.name,u.email,u.identity_verified_at,(SELECT COUNT(DISTINCT invitee_id) FROM referral_commissions c WHERE c.referrer_id=w.user_id AND c.product_id!='hire') payers,(SELECT COUNT(*) FROM referral_commissions c WHERE c.referrer_id=w.user_id AND c.status='reversed') refunds FROM referral_withdrawals w JOIN users u ON u.id=w.user_id ORDER BY (w.status='review') DESC,w.created_at DESC LIMIT 100"));
    const pending=await env.DB.prepare("SELECT COUNT(*) n,COALESCE(SUM(amount),0) total FROM referral_commissions WHERE status='pending'").first();
    return out({pending,items:await Promise.all(rows.map(async w=>({...await view(env,w,true),name:w.name,email:w.email,verified:!!w.identity_verified_at,payers:w.payers,refunds:w.refunds})))});
  }
  if(p==='/api/admin/convites/libertar'&&m==='POST'){
    const month=String((await req.json().catch(()=>({}))).month||'');
    if(!/^\d{4}-\d{2}$/.test(month))return err('Indica o mês (AAAA-MM).');
    await db(env,"UPDATE referral_commissions SET status='available' WHERE status='pending' AND created_at<?",addMonths(month+'-01T00:00:00.000Z',1)).run();
    return out({ok:true});
  }
  const one=p.match(/^\/api\/admin\/convites\/([\w-]+)\/(comprovativo|pagar|recusar)$/);
  if(!one)return err('Não encontrado.',404);
  const w=await db(env,'SELECT * FROM referral_withdrawals WHERE id=?',one[1]).first();
  if(!w)return err('Pedido não encontrado.',404);
  if(one[2]==='comprovativo'&&m==='GET')return proofResponse(env,w);
  if(w.status!=='review')return err('Este pedido já foi tratado.',409);
  if(one[2]==='comprovativo'&&m==='POST'){
    const file=(await req.formData()).get('file');
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[file?.type];
    if(!ext||!file.size||file.size>MAX_PROOF)return err('Envia uma foto ou PDF até 5 MB.');
    const key=`private/referral-proofs/${w.id}.${ext}`;
    await env.MEDIA.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:file.type}});
    await db(env,'UPDATE referral_withdrawals SET proof_key=?,proof_type=? WHERE id=?',key,file.type,w.id).run();
    return out({ok:true});
  }
  const b=await req.json().catch(()=>({})),text=String(b.text||'').trim().slice(0,200);
  if(text.length<3)return err(one[2]==='pagar'?'Escreve a referência da transferência.':'Escreve o motivo.');
  if(one[2]==='pagar'){
    if(!w.proof_key)return err('Anexa primeiro o comprovativo.',409);
    await db(env,"UPDATE referral_withdrawals SET status='paid',paid_at=?,transfer_ref=? WHERE id=? AND status='review'",iso(),text,w.id).run();
    await notify?.(w.user_id,'Levantamento pago',`O teu pedido ${w.reference} foi pago.`);
  }else{
    await db(env,"UPDATE referral_withdrawals SET status='rejected',reason=? WHERE id=? AND status='review'",text,w.id).run();
    await notify?.(w.user_id,'Levantamento recusado',text);
  }
  return out({ok:true});
}
