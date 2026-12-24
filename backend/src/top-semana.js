// Top da semana: segunda a domingo, hora de Luanda (UTC+1, sem horário de verão).
const WEEK=7*864e5,HOUR=36e5,TTL=3e5;
let cache=null;

export function weekStart(now=Date.now()){
  const d=new Date(now+HOUR),days=(d.getUTCDay()+6)%7;
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-days)-HOUR;
}

// Quem vende ou trabalha: no emprego é quem se candidatou; em produto/serviço é o dono do anúncio.
const HIRE="(l.kind='job' OR json_extract(l.job_details_json,'$.intent')='offering')";
const PROVIDER="CASE WHEN "+HIRE+" THEN p.sender_id ELSE p.receiver_id END";
const CLIENT="CASE WHEN "+HIRE+" THEN p.receiver_id ELSE p.sender_id END";
const ELIGIBLE="u.status='active' AND u.deletion_requested_at IS NULL AND pr.public_profile=1 AND pr.avatar_key IS NOT NULL";

function ranked(env,inner,from,to,extra=''){
  return env.DB.prepare(`SELECT u.id,u.name,pr.professions_json,t.n FROM (${inner}) t JOIN users u ON u.id=t.uid JOIN profiles pr ON pr.user_id=u.id WHERE ${ELIGIBLE}${extra} ORDER BY t.n DESC,u.name LIMIT 30`).bind(from,to).all().then(r=>r.results||[]);
}

async function week(env,start){
  const from=new Date(start).toISOString(),to=new Date(start+WEEK).toISOString();
  const [propostas,negocios,volume]=await Promise.all([
    // Propostas recebidas: cada pessoa que envia conta uma vez.
    ranked(env,"SELECT receiver_id uid,COUNT(DISTINCT sender_id) n FROM proposals WHERE created_at>=? AND created_at<? GROUP BY receiver_id",from,to),
    ranked(env,`SELECT ${PROVIDER} uid,COUNT(DISTINCT ${CLIENT}) n FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.status='completed' AND p.updated_at>=? AND p.updated_at<? GROUP BY uid`,from,to),
    // Volume: só kwanzas, um valor por cliente e identidade verificada.
    ranked(env,`SELECT uid,SUM(v) n FROM (SELECT ${PROVIDER} uid,${CLIENT} cid,MAX(p.price_minor) v FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.status='completed' AND p.currency='AOA' AND p.price_minor>0 AND p.updated_at>=? AND p.updated_at<? GROUP BY uid,cid) GROUP BY uid`,from,to,' AND u.identity_verified_at IS NOT NULL')
  ]);
  return {propostas,negocios,volume};
}

export async function topSemana(env,viewerId){
  const start=weekStart();
  if(!cache||cache.start!==start||Date.now()-cache.at>TTL){
    const [atual,anterior]=await Promise.all([week(env,start),week(env,start-WEEK)]);
    cache={start,at:Date.now(),atual,anterior};
  }
  const b=await env.DB.prepare('SELECT CASE WHEN blocker_id=? THEN blocked_id ELSE blocker_id END id FROM blocks WHERE blocker_id=? OR blocked_id=?').bind(viewerId,viewerId,viewerId).all();
  const hidden=new Set((b.results||[]).map(x=>x.id));
  const clean=(rows,kind,limit)=>rows.filter(r=>!hidden.has(r.id)).slice(0,limit).map(r=>{
    let job='';try{const x=JSON.parse(r.professions_json||'[]')[0];job=typeof x==='string'?x:x?.name||''}catch{}
    // O valor em dinheiro nunca sai do servidor.
    return {id:r.id,name:r.name,profession:job,avatarUrl:'/api/avatars/'+r.id,...(kind==='volume'?{}:{count:Number(r.n)})};
  });
  const all=(w,limit)=>Object.fromEntries(Object.entries(w).map(([k,v])=>[k,clean(v,k,limit)]));
  return {weekStart:new Date(start).toISOString(),current:all(cache.atual,10),previous:all(cache.anterior,1)};
}
