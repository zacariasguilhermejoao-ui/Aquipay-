// Prémio por contratação: vagas de emprego e trabalhos rápidos de quem está a contratar.
import { ensureReferrals } from './referrals.js';
const PRIZE_KZ=1000,MAX_MONTH=3,FUND=0.20,WAIT=7*864e5;
const HIRING="l.kind IN ('job','service') AND json_extract(l.job_details_json,'$.intent')='offering'";
const iso=(t=Date.now())=>new Date(t).toISOString(),out=(x,s=200)=>Response.json(x,{status:s}),err=(m,s=400)=>out({error:m},s);
const db=(env,sql,...v)=>env.DB.prepare(sql).bind(...v),all=async q=>(await q.all()).results||[];
// Mês de Luanda (UTC+1).
const monthKey=(t=Date.now())=>new Date(t+36e5).toISOString().slice(0,7);
const monthStart=(t=Date.now())=>{const d=new Date(t+36e5);return iso(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)-36e5)};
const nextMonthEnd=()=>{const d=new Date(Date.now()+36e5);return iso(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+2,1)-36e5)};
let ready=false;
async function ensure(env){
  await ensureReferrals(env);
  if(ready)return;
  for(const sql of [
    "CREATE TABLE IF NOT EXISTS hire_confirmations (proposal_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, worker_id TEXT NOT NULL, listing_id TEXT NOT NULL, owner_at TEXT, worker_at TEXT, ready_at TEXT, reward TEXT, rewarded_at TEXT, expires_at TEXT, used_month TEXT)",
    'CREATE INDEX IF NOT EXISTS idx_hire_owner ON hire_confirmations(owner_id,rewarded_at)',
    'CREATE INDEX IF NOT EXISTS idx_hire_ready ON hire_confirmations(ready_at) WHERE reward IS NULL'
  ])await env.DB.prepare(sql).run();
  ready=true;
}
// Anúncios extra ganhos: soma ao limite Free. Marca como usados os que já serviram.
export async function extraSlots(env,userId,start){
  try{
    await ensure(env);
    const month=monthKey();
    const rows=await all(db(env,"SELECT proposal_id,used_month,rewarded_at FROM hire_confirmations WHERE owner_id=? AND reward='ad' AND (used_month=? OR (used_month IS NULL AND expires_at>?)) ORDER BY rewarded_at",userId,month,iso()));
    if(!rows.length)return 0;
    let used=rows.filter(r=>r.used_month).length;
    const posts=Number((await db(env,'SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?',userId,start).first())?.n||0);
    for(const r of rows.filter(r=>!r.used_month)){
      if(posts-3<=used||!await db(env,'SELECT 1 x FROM monthly_posts WHERE owner_id=? AND created_at>? LIMIT 1',userId,r.rewarded_at).first())break;
      await db(env,'UPDATE hire_confirmations SET used_month=? WHERE proposal_id=?',month,r.proposal_id).run();used++;
    }
    return rows.length;
  }catch(e){console.error('extra slots',e.message);return 0}
}
export async function hireCron(env){
  await ensure(env);
  const due=await all(db(env,'SELECT * FROM hire_confirmations WHERE reward IS NULL AND ready_at<=? ORDER BY ready_at LIMIT 20',iso(Date.now()-WAIT)));
  for(const h of due){
    const people=await db(env,"SELECT COUNT(*) n,COUNT(identity_verified_at) v FROM users WHERE id IN (?,?) AND status='active'",h.owner_id,h.worker_id).first();
    const set=reward=>db(env,'UPDATE hire_confirmations SET reward=?,rewarded_at=?,expires_at=? WHERE proposal_id=? AND reward IS NULL',reward,iso(),reward==='ad'?nextMonthEnd():null,h.proposal_id).run();
    if(people.n<2){await set('none');continue}
    if(people.v<2){if(Date.parse(h.ready_at)<Date.now()-30*864e5)await set('none');continue}
    if(await db(env,"SELECT 1 x FROM hire_confirmations WHERE owner_id=? AND worker_id=? AND reward IN ('cash','ad')",h.owner_id,h.worker_id).first()){await set('none');continue}
    const mine=await db(env,"SELECT COUNT(*) n FROM hire_confirmations WHERE owner_id=? AND reward IN ('cash','ad') AND rewarded_at>=?",h.owner_id,monthStart()).first();
    if(mine.n>=MAX_MONTH){await set('none');continue}
    const fund=Number((await db(env,"SELECT value FROM referral_meta WHERE key=?",'fund:'+monthKey()).first())?.value||0)*FUND;
    const spent=(await db(env,"SELECT COUNT(*) n FROM hire_confirmations WHERE reward='cash' AND rewarded_at>=?",monthStart()).first()).n*PRIZE_KZ;
    const rate=Number(JSON.parse((await env.DB.prepare("SELECT rates_json FROM fx_rates WHERE base='USD'").first())?.rates_json||'{}').AOA)||0;
    if(rate&&spent+PRIZE_KZ<=fund){
      const cents=Math.round(PRIZE_KZ/rate*100);
      await db(env,"INSERT OR IGNORE INTO referral_commissions(order_id,referrer_id,invitee_id,product_id,gross,amount,status,created_at) VALUES(?,?,?,'hire',0,?,'available',?)",'hire:'+h.proposal_id,h.owner_id,h.worker_id,cents,iso()).run();
      await set('cash');
    }else await set('ad');
  }
}
export async function handleHires(req,env,me,notify){
  await ensure(env);
  const url=new URL(req.url),p=url.pathname,m=req.method;
  if(p==='/api/contratacoes'&&m==='GET'){
    const rows=await all(db(env,`SELECT p.id,l.title,p.receiver_id owner_id,p.sender_id worker_id,u.name,h.owner_at,h.worker_at,h.ready_at,h.reward,u.identity_verified_at other_verified FROM proposals p JOIN listings l ON l.id=p.listing_id JOIN users u ON u.id=CASE WHEN p.receiver_id=?1 THEN p.sender_id ELSE p.receiver_id END LEFT JOIN hire_confirmations h ON h.proposal_id=p.id WHERE (p.receiver_id=?1 OR p.sender_id=?1) AND p.status IN ('accepted','completed') AND ${HIRING} ORDER BY p.updated_at DESC LIMIT 40`,me.id));
    const count=await db(env,"SELECT COUNT(*) n FROM hire_confirmations WHERE owner_id=? AND reward IN ('cash','ad') AND rewarded_at>=?",me.id,monthStart()).first();
    const self=await db(env,'SELECT identity_verified_at FROM users WHERE id=?',me.id).first();
    return out({month:count.n,max:MAX_MONTH,prizeKz:PRIZE_KZ,verified:!!self?.identity_verified_at,items:rows.map(r=>({id:r.id,title:r.title,name:r.name,owner:r.owner_id===me.id,ownerAt:r.owner_at,workerAt:r.worker_at,readyAt:r.ready_at,reward:r.reward,otherVerified:!!r.other_verified}))});
  }
  const one=p.match(/^\/api\/contratacoes\/([\w-]+)\/(confirmar|cancelar)$/);
  if(!one||m!=='POST')return err('Não encontrado.',404);
  const row=await db(env,`SELECT p.id,p.listing_id,p.receiver_id,p.sender_id,l.title FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.id=?1 AND (p.receiver_id=?2 OR p.sender_id=?2) AND p.status IN ('accepted','completed') AND ${HIRING}`,one[1],me.id).first();
  if(!row)return err('Contratação não encontrada.',404);
  const owner=row.receiver_id===me.id;
  await db(env,'INSERT OR IGNORE INTO hire_confirmations(proposal_id,owner_id,worker_id,listing_id) VALUES(?,?,?,?)',row.id,row.receiver_id,row.sender_id,row.listing_id).run();
  if(one[2]==='cancelar'){await db(env,"UPDATE hire_confirmations SET reward='cancelled' WHERE proposal_id=? AND reward IS NULL",row.id).run();return out({ok:true})}
  const col=owner?'owner_at':'worker_at';
  await db(env,`UPDATE hire_confirmations SET ${col}=COALESCE(${col},?) WHERE proposal_id=? AND reward IS NULL`,iso(),row.id).run();
  await db(env,'UPDATE hire_confirmations SET ready_at=? WHERE proposal_id=? AND ready_at IS NULL AND owner_at IS NOT NULL AND worker_at IS NOT NULL',iso(),row.id).run();
  await notify?.(owner?row.sender_id:row.receiver_id,'Confirma a contratação',`Abre Conta › Contratações para confirmar "${row.title}".`);
  return out({ok:true});
}
export async function setFund(req,env){
  await ensure(env);
  const kz=Number((await req.json().catch(()=>({}))).received);
  if(!Number.isFinite(kz)||kz<0||kz>1e10)return err('Indica o valor em kwanzas.');
  await db(env,'INSERT INTO referral_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value','fund:'+monthKey(),String(Math.round(kz))).run();
  return out({ok:true,fund:Math.round(kz*FUND)});
}
