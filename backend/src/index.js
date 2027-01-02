import {handleRecharge} from './recarga.js';
import {handleBuy,PROVINCES,provinceFromCf} from './compras.js';
import {handleCommunity,communityImage,communityCron} from './comunidade.js';
import { handleHires, hireCron, extraSlots, setFund } from './hires.js';
import { handleReferrals, referralAdmin, referralCron, referralPublic, referralPurchase } from './referrals.js';
import { facebookAuth, facebookLink } from './facebook.js';
import { topSemana } from './top-semana.js';
import { handleOAuthRequest } from "./oauth.js";
import { handleAquiPayMcp } from "./mcp.js";
import { handleGooglePlayBilling } from "./google-play-billing.js";
import { deterministicTextCheck, saveModerationDecision, isAllowedTurnstileHostname, requiresTurnstile } from './moderation.mjs';
import { consumeUserActionLimit } from './security-limits.mjs';
import { FREE_LIMITS } from './free-limits.mjs';
import { moderateTextWithAI as analyseText } from './moderation-ai.mjs';
import { moderateImageWithAI as analyseImage, moderateVideoWithAI as analyseVideo } from './moderation-media.mjs';
import { createAuctionForListing, handleAuctionRequest, closeExpiredAuctions } from './auctions.js';
import { handleStores, storeImage } from './stores.js';
export { CallRoom } from "./call-room.js";
// Sem revisão humana no dia a dia: o que a análise enviaria para revisão é publicado.
// Continuam iguais os bloqueios automáticos e a revisão de suspeitas de segurança infantil.
const releaseReview=v=>v?.decision==='review'&&!['child_safety','safety_priority'].includes(v.category)?{...v,decision:'publish'}:v;
const moderateTextWithAI=async(...args)=>releaseReview(await analyseText(...args));
const moderateImageWithAI=async(...args)=>releaseReview(await analyseImage(...args));
const moderateVideoWithAI=async(...args)=>releaseReview(await analyseVideo(...args));
const H={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"strict-origin-when-cross-origin","strict-transport-security":"max-age=63072000; includeSubDomains; preload"};
const enc=new TextEncoder();
function hasWebpSignature(bytes){const b=new Uint8Array(bytes);return b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';}
const out=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...H,...extra}});
const err=(message,status=400)=>out({error:message},status);
const COIN_COST={proposal:5,listing:10};
const TERMS_VERSION='1.1-2026-12-24';
async function walletBalance(env,userId){const r=await env.DB.prepare('SELECT available_coins n FROM wallets WHERE user_id=?').bind(userId).first();return Number(r?.n||0)}
async function limitHit(env,userId,kind,status=429){const cost=COIN_COST[kind],balance=await walletBalance(env,userId),insufficient=status===402,label=kind==='proposal'?'candidaturas gratuitas de hoje':'anúncios gratuitos deste mês',free=kind==='proposal'?FREE_LIMITS.proposalsPerDay:FREE_LIMITS.listingsPerMonth;return out({error:insufficient?`Não tens moedas suficientes. Esta ação custa ${cost} moedas.`:`Atingiste as ${free} ${label}. Volta mais tarde, usa ${cost} moedas ou ativa um plano.`,code:insufficient?'insufficient_coins':'limit_reached',kind,costCoins:cost,balance},status)}
const uid=()=>crypto.randomUUID();
const b64=b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'')};
const digest=async s=>b64(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function passHash(p,s){const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);return b64(await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(s),iterations:100000,hash:'SHA-256'},k,256))}
async function json(req,max=30000){const s=await req.text();if(s.length>max)throw Error('too_large');return JSON.parse(s||'{}')}
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const emailOk=s=>{if(typeof s!=='string'||s.length>254||/\s/.test(s))return false;const parts=s.split('@');if(parts.length!==2)return false;const [local,domain]=parts;if(!local||local.length>64||!domain||domain.length>253||local.startsWith('.')||local.endsWith('.')||local.includes('..')||! /^[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+$/.test(local))return false;const labels=domain.split('.');return labels.length>=2&&labels.every(x=>x.length>0&&x.length<=63&&!x.startsWith('-')&&!x.endsWith('-')&&/^[A-Za-z0-9-]+$/.test(x))&&/^[A-Za-z]{2,63}$/.test(labels[labels.length-1])};
const DISPOSABLE_EMAIL_DOMAINS=new Set(['10minutemail.com','10minutemail.net','20minutemail.com','33mail.com','guerrillamail.com','guerrillamail.net','mailinator.com','mailinator.net','maildrop.cc','tempmail.com','temp-mail.org','tempmail.net','throwawaymail.com','yopmail.com','yopmail.fr','getnada.com','dispostable.com','fakeinbox.com','sharklasers.com','grr.la','spamgourmet.com','trashmail.com','trashmail.me','mohmal.com','emailondeck.com','mintemail.com','burnermail.io','inboxkitten.com','discard.email','mailsac.com','tmpmail.org','tempail.com','crazymailing.com','mailnesia.com','mytemp.email']);
async function emailDomainCanReceive(email){
 const domain=email.split('@')[1].toLowerCase();
 if(DISPOSABLE_EMAIL_DOMAINS.has(domain))return false;
 const lookup=async type=>{const url='https://cloudflare-dns.com/dns-query?name='+encodeURIComponent(domain)+'&type='+type;const response=await fetch(url,{headers:{accept:'application/dns-json'},signal:AbortSignal.timeout(3500)});if(!response.ok)throw Error('dns_http');return response.json()};
 try{
  const mx=await lookup('MX');
  if(mx.Status===2)return null;
  if(mx.Status===3)return false;
  if(mx.Status!==0)return null;
  const records=(mx.Answer||[]).filter(x=>x.type===15);
  if(records.length)return records.some(x=>{const target=String(x.data||'').trim().split(/\s+/).slice(1).join('').replace(/\.$/,'');return target&&target!=='.'});
  const [a,aaaa]=await Promise.all([lookup('A'),lookup('AAAA')]);
  if(a.Status===2||aaaa.Status===2)return null;
  return [a,aaaa].some(x=>x.Status===0&&(x.Answer||[]).some(y=>y.type===1||y.type===28));
 }catch(e){console.warn('Aquipay email domain check unavailable',e.message);return null}
}
async function session(userId,env){const token=b64(crypto.getRandomValues(new Uint8Array(32))),expires=new Date(Date.now()+30*86400000).toISOString();await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await digest(token),userId,expires).run();try{await ensureProfileInsights(env);const now=new Date().toISOString();await env.DB.prepare('INSERT INTO user_activity(user_id,last_active_at,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_active_at=excluded.last_active_at,updated_at=excluded.updated_at').bind(userId,now,now).run();await env.DB.prepare('INSERT INTO security_events(id,user_id,event_type,details,created_at) VALUES(?,?,?,?,?)').bind(uid(),userId,'session_created','Nova sessão iniciada',now).run()}catch(e){console.error('security event log',e)}return{token,expiresAt:expires}}

const TOTP_ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(bytes){let bits=0,value=0,out='';for(const byte of bytes){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=TOTP_ALPHABET[(value>>>(bits-5))&31];bits-=5}}if(bits)out+=TOTP_ALPHABET[(value<<(5-bits))&31];return out}
function base32Decode(value){const s=String(value||'').toUpperCase().replace(/=+$/,'').replace(/[^A-Z2-7]/g,'');let bits=0,v=0,out=[];for(const ch of s){const n=TOTP_ALPHABET.indexOf(ch);if(n<0)continue;v=(v<<5)|n;bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8}}return new Uint8Array(out)}
async function totpEncryptionKey(env){if(!env.TOTP_ENCRYPTION_KEY)throw Error('totp_key_missing');const raw=b64d(env.TOTP_ENCRYPTION_KEY);if(raw.length!==32)throw Error('totp_key_invalid');return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])}
async function encryptTotpSecret(secret,env){const key=await totpEncryptionKey(env),iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(secret));return b64(cat(iv,new Uint8Array(cipher)))}
async function decryptTotpSecret(value,env){const raw=b64d(value||'');if(raw.length<29)throw Error('totp_cipher_invalid');const key=await totpEncryptionKey(env),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12)},key,raw.slice(12));return new TextDecoder().decode(plain)}
async function totpAt(secret,step){const key=await crypto.subtle.importKey('raw',base32Decode(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']),counter=new Uint8Array(8);new DataView(counter.buffer).setBigUint64(0,BigInt(step),false);const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter)),offset=mac[mac.length-1]&15,binary=((mac[offset]&127)<<24)|((mac[offset+1]&255)<<16)|((mac[offset+2]&255)<<8)|(mac[offset+3]&255);return String(binary%1000000).padStart(6,'0')}
async function verifyTotp(secret,code){const c=String(code||'').replace(/\s/g,'');if(!/^\d{6}$/.test(c))return false;const step=Math.floor(Date.now()/30000);for(let d=-1;d<=1;d++)if(await totpAt(secret,step+d)===c)return true;return false}
async function verifyAccountCode(user,code,env){if(user.totp_enabled&&user.totp_secret){const secret=await decryptTotpSecret(user.totp_secret,env);if(await verifyTotp(secret,code))return {ok:true,recovery:false}}let hashes=[];try{hashes=JSON.parse(user.totp_recovery_hashes||'[]')}catch{}const normalized=String(code||'').toUpperCase().replace(/[^A-Z2-7]/g,''),h=normalized?await digest(normalized):'';const i=hashes.indexOf(h);if(i>=0){hashes.splice(i,1);await env.DB.prepare('UPDATE users SET totp_recovery_hashes=? WHERE id=?').bind(JSON.stringify(hashes),user.id).run();return {ok:true,recovery:true}}return {ok:false,recovery:false}}
function makeRecoveryCodes(){return Array.from({length:10},()=>{const s=base32Encode(crypto.getRandomValues(new Uint8Array(10)));return s.slice(0,5)+'-'+s.slice(5,10)+'-'+s.slice(10,16)})}
async function issueLoginChallenge(userId,env){const id=b64(crypto.getRandomValues(new Uint8Array(24)));await env.DB.prepare('INSERT INTO auth_challenges(id,user_id,expires_at) VALUES(?,?,?)').bind(id,userId,new Date(Date.now()+5*60000).toISOString()).run();return out({requiresTwoFactor:true,challengeId:id,expiresIn:300})}
function angolaDayKey(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function angolaPeriodStart(period){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));const date=period==='month'?`${parts.year}-${parts.month}-01`:`${parts.year}-${parts.month}-${parts.day}`;return new Date(`${date}T00:00:00+01:00`).toISOString()}
function angolaNextPeriod(period){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));if(period==='month'){let y=Number(parts.year),mo=Number(parts.month)+1;if(mo>12){mo=1;y+=1}return new Date(`${y}-${String(mo).padStart(2,'0')}-01T00:00:00+01:00`).toISOString()}return new Date(Date.parse(`${parts.year}-${parts.month}-${parts.day}T00:00:00+01:00`)+864e5).toISOString()}
async function plusIsActive(env,userId){const r=await env.DB.prepare("SELECT 1 active FROM user_subscriptions WHERE user_id=? AND status='active' AND expires_at>? LIMIT 1").bind(userId,new Date().toISOString()).first();return !!r}
async function current(req,env){const h=req.headers.get('authorization')||'',t=h.startsWith('Bearer ')?h.slice(7):'';if(!t)return null;const now=new Date(),nowIso=now.toISOString(),me=await env.DB.prepare("SELECT s.expires_at AS session_expires,u.id,u.name,u.email,u.created_at,u.deletion_requested_at,u.deletion_due_at,u.onboarding_completed_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'").bind(await digest(t),nowIso).first();if(me){if(me.session_expires<new Date(now.getTime()+23*86400000).toISOString())await env.DB.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=?').bind(new Date(now.getTime()+30*86400000).toISOString(),await digest(t)).run();delete me.session_expires;await ensureProfileInsights(env);const staleBefore=new Date(now.getTime()-5*60000).toISOString();await env.DB.prepare('INSERT INTO user_activity(user_id,last_active_at,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_active_at=excluded.last_active_at,updated_at=excluded.updated_at WHERE user_activity.last_active_at<?').bind(me.id,nowIso,nowIso,staleBefore).run();await env.DB.prepare("DELETE FROM pending_pushes WHERE user_id=? AND kind='reactivation'").bind(me.id).run();await env.DB.prepare("UPDATE reactivation_campaigns SET completed_at=COALESCE(completed_at,?) WHERE user_id=? AND completed_at IS NULL").bind(nowIso,me.id).run()}return me}
let profileInsightsReady=false;
async function ensureProfileInsights(env){
 if(profileInsightsReady)return;
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_preferences (user_id TEXT PRIMARY KEY,minimum_payment_minor INTEGER,minimum_payment_currency TEXT NOT NULL DEFAULT 'AOA',show_phone INTEGER NOT NULL DEFAULT 0,show_earnings INTEGER NOT NULL DEFAULT 1,show_activity_stats INTEGER NOT NULL DEFAULT 0,quiet_enabled INTEGER NOT NULL DEFAULT 0,quiet_start TEXT NOT NULL DEFAULT '22:00',quiet_end TEXT NOT NULL DEFAULT '07:00',updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 for(const col of ["hourly_rate_minor INTEGER","hourly_rate_currency TEXT NOT NULL DEFAULT 'AOA'"])await env.DB.prepare("ALTER TABLE user_preferences ADD COLUMN "+col).run().catch(()=>{});
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS profile_views (id TEXT PRIMARY KEY,profile_user_id TEXT NOT NULL,viewer_user_id TEXT,view_date TEXT NOT NULL,created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS profile_views_member_daily ON profile_views(profile_user_id,viewer_user_id,view_date)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS profile_views_owner_date ON profile_views(profile_user_id,view_date)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS security_events (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,event_type TEXT NOT NULL,details TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS security_events_user_date ON security_events(user_id,created_at)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS growth_preferences (user_id TEXT PRIMARY KEY,weekly_reports INTEGER NOT NULL DEFAULT 1,daily_tips INTEGER NOT NULL DEFAULT 1,business_followups INTEGER NOT NULL DEFAULT 1,plan_offers INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS user_activity (user_id TEXT PRIMARY KEY,last_active_at TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS reactivation_campaigns (user_id TEXT PRIMARY KEY,started_at TEXT NOT NULL,last_sent_at TEXT,day_index INTEGER NOT NULL DEFAULT 0,completed_at TEXT)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS reactivation_campaigns_started ON reactivation_campaigns(started_at,completed_at)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS growth_dispatches (dispatch_key TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS growth_dispatches_user_date ON growth_dispatches(user_id,created_at)").run();
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS pending_pushes (notification_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,data_json TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,attempts INTEGER NOT NULL DEFAULT 0)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS pending_pushes_user_date ON pending_pushes(user_id,created_at)").run();
 profileInsightsReady=true;
}
function quietNow(pref){
 if(!pref?.quiet_enabled)return false;
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Luanda',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
 const now=Number(parts.find(x=>x.type==='hour')?.value||0)*60+Number(parts.find(x=>x.type==='minute')?.value||0);
 const toMin=v=>{const m=/^(?:[01]\d|2[0-3]):[0-5]\d$/.exec(String(v||''));return m?Number(v.slice(0,2))*60+Number(v.slice(3)):0};
 const start=toMin(pref.quiet_start),end=toMin(pref.quiet_end);
 return start===end?true:start<end?now>=start&&now<end:now>=start||now<end;
}
async function ensureNotificationPreferences(env){await env.DB.prepare("CREATE TABLE IF NOT EXISTS notification_preferences (user_id TEXT PRIMARY KEY, preferences_json TEXT NOT NULL DEFAULT '{\"mensagens\":true,\"propostas\":true,\"oportunidades\":true,\"leiloes\":true,\"pagamentos\":true,\"atividade\":true,\"novidades\":true}', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run()}
async function getNotificationPreferences(env,userId){await ensureNotificationPreferences(env);const row=await env.DB.prepare('SELECT preferences_json FROM notification_preferences WHERE user_id=?').bind(userId).first();let saved={};try{saved=JSON.parse(row?.preferences_json||'{}')}catch{}return Object.fromEntries(Object.keys(NOTIFICATION_DEFAULTS).map(key=>[key,saved[key]!==false]))}
async function notice(env,userId,kind,title,body,data={},notificationId=null){const active=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(userId).first();if(!active)return;const id=notificationId||uid(),inserted=await env.DB.prepare('INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json) VALUES(?,?,?,?,?,?)').bind(id,userId,kind,title.slice(0,100),body.slice(0,500),JSON.stringify(data)).run();if(Number(inserted?.meta?.changes||0)===0)return;await pushTo(env,userId,kind,title,body,data,id)}
async function verifyTurnstile(req,env,token){
 if(!env.TURNSTILE_SECRET||typeof token!=='string'||!token.trim())return {ok:false,reason:'missing'};
 const form=new FormData();form.set('secret',env.TURNSTILE_SECRET);form.set('response',token.trim());
 const ip=req.headers.get('CF-Connecting-IP');if(ip)form.set('remoteip',ip);
 let response;try{response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:form,signal:AbortSignal.timeout(5000)})}catch{return {ok:false,reason:'unavailable'}}
 if(!response.ok)return {ok:false,reason:'unavailable'};
 let result;try{result=await response.json()}catch{return {ok:false,reason:'invalid'}}
 return {ok:result.success===true&&isAllowedTurnstileHostname(result.hostname),reason:result.success===true?'hostname':'invalid'};
}
async function verifyTurnstileForRequest(req,env,token){
 if(!requiresTurnstile(req))return {ok:true,reason:'native-app-origin'};
 return verifyTurnstile(req,env,token);
}
async function limited(req,env,name,max,sec){
  const ip=req.headers.get('cf-connecting-ip')||'unknown',now=Date.now(),k=name+':'+ip+':'+Math.floor(now/(sec*1000));
  const r=await env.DB.prepare('INSERT INTO rate_limits(k,n,exp) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n').bind(k,now+sec*2000).first();
  if(Math.random()<0.02)await env.DB.prepare('DELETE FROM rate_limits WHERE exp<?').bind(now).run();
  return r&&r.n>max?err('Demasiadas tentativas. Tenta novamente mais tarde.',429):null;
}
async function chatFileSign(env,value){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('chat-files:'+env.TOTP_ENCRYPTION_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function limitedUserAction(env,userId){
 const limited=await consumeUserActionLimit(env,userId);
 return limited?err('Estás a enviar ações demasiado depressa. Aguarda alguns segundos e tenta novamente.',429):null;
}
async function limitedAccountAction(env,userId,name,max,sec){
 const id=String(userId||'').trim();if(!id)return err('Sessão inválida.',401);
 const now=Date.now(),bucket=Math.floor(now/(sec*1000)),key='account:'+name+':'+id+':'+bucket;
 const row=await env.DB.prepare('INSERT INTO rate_limits(k,n,exp) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n').bind(key,now+sec*2000).first();
 return Number(row?.n||0)>max?err('Atingiste o limite temporário desta ação. Aguarda e tenta novamente.',429):null;
}
async function newAccountDailyLimit(env,userId,action,max){
 const user=await env.DB.prepare('SELECT created_at FROM users WHERE id=?').bind(userId).first();
 if(!user?.created_at||Date.now()-Date.parse(user.created_at)>7*86400000)return null;
 const day=angolaDayKey();
 const row=await env.DB.prepare('SELECT count FROM daily_action_counters WHERE user_id=? AND action=? AND day=?').bind(userId,action,day).first();
 return Number(row?.count||0)>=max?err('A tua conta é recente e atingiu o limite diário de segurança. Tenta novamente amanhã.',429):null;
}
async function incrementDailyAction(env,userId,action){
 const day=angolaDayKey();
 await env.DB.prepare('INSERT INTO daily_action_counters(user_id,action,day,count) VALUES(?,?,?,1) ON CONFLICT(user_id,action,day) DO UPDATE SET count=count+1').bind(userId,action,day).run();
}
const b64d=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
// Aceita o cliente do site (GOOGLE_EXTRA_CLIENT_IDS) e o da app Android (segredo GOOGLE_CLIENT_ID).
const googleAudiences=env=>[env.GOOGLE_CLIENT_ID,env.GOOGLE_EXTRA_CLIENT_IDS].filter(Boolean).join(',');
async function googleClaims(cred,clientId){
  const parts=String(cred).split('.');if(parts.length!==3)throw Error('jwt');
  const header=JSON.parse(new TextDecoder().decode(b64d(parts[0]))),c=JSON.parse(new TextDecoder().decode(b64d(parts[1])));
  if(header.alg!=='RS256'||!header.kid)throw Error('alg');
  const jwks=await (await fetch('https://www.googleapis.com/oauth2/v3/certs',{cf:{cacheTtl:3600,cacheEverything:true}})).json();
  const jwk=(jwks.keys||[]).find(k=>k.kid===header.kid);if(!jwk)throw Error('kid');
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64d(parts[2]),enc.encode(parts[0]+'.'+parts[1])))throw Error('sig');
  if(!['accounts.google.com','https://accounts.google.com'].includes(c.iss)||!String(clientId).split(',').map(x=>x.trim()).filter(Boolean).includes(c.aud)||!(c.exp>Date.now()/1000)||!c.sub)throw Error('claims');
  return c;
}
async function googleAuth(req,env){
  if(!env.GOOGLE_CLIENT_ID)return err('O início de sessão com Google ainda não está configurado.',503);
  const rl=await limited(req,env,'google',20,900);if(rl)return rl;
  const b=await json(req,8000);let c;
  try{c=await googleClaims(typeof b.credential==='string'?b.credential:'',googleAudiences(env))}catch{return err('Credencial Google inválida.',401)}
  const email=String(c.email||'').toLowerCase();
  if(c.email_verified!==true&&c.email_verified!=='true'||!emailOk(email))return err('O email da conta Google não está verificado.',403);
  const accountType=b.accountType==='business'?'business':'personal';let u=await env.DB.prepare('SELECT id,name,email,status,deletion_requested_at,deletion_due_at,account_type,active_profile_type FROM users WHERE google_sub=?').bind(c.sub).first(),created=false;
  if(!u){
    u=await env.DB.prepare('SELECT id,name,email,status,deletion_requested_at,deletion_due_at,account_type,active_profile_type FROM users WHERE email=?').bind(email).first();
    if(u&&u.status==='active')await env.DB.prepare('UPDATE users SET google_sub=? WHERE id=? AND google_sub IS NULL').bind(c.sub,u.id).run();
  }
  if(!u){
    if(b.ageConfirmed!==true||b.termsAccepted!==true||b.termsVersion!==TERMS_VERSION)return err('Confirma que tens 18 anos ou mais e aceita a versão atual dos documentos.',400);
    const human=await verifyTurnstileForRequest(req,env,b.turnstileToken);if(!human.ok)return err('A verificação de segurança expirou ou não foi concluída. Confirma novamente.',403);
    const id=uid(),name=clean(c.name,80)||email.split('@')[0],salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=b64(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.batch([env.DB.prepare('INSERT INTO users(id,name,email,password_hash,password_salt,google_sub,account_type,active_profile_type) VALUES(?,?,?,?,?,?,?,?)').bind(id,name.length>=2?name:email,email,hash,salt,c.sub,accountType,accountType),env.DB.prepare('INSERT INTO profiles(user_id) VALUES(?)').bind(id),env.DB.prepare("INSERT INTO business_profiles(user_id,display_name) SELECT ?,? WHERE ?='business'").bind(id,name,accountType),env.DB.prepare('INSERT INTO wallets(user_id,available_coins) VALUES(?,10)').bind(id),env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) VALUES(?,?,'welcome_bonus',10,'signup',?,'posted')").bind(uid(),id,'welcome:'+id),env.DB.prepare("INSERT INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'terms',?,?,'signup'),(?,?,'privacy',?,?,'signup'),(?,?,'content_policy',?,?,'signup')").bind(uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString())]);
    u={id,name,email,status:'active',account_type:accountType,active_profile_type:accountType};created=true;
  }
  if(u.status!=='active')return err('Conta indisponível.',403);
  const security=await env.DB.prepare('SELECT totp_enabled FROM users WHERE id=?').bind(u.id).first();
  if(security?.totp_enabled)return issueLoginChallenge(u.id,env);
  return out({user:{id:u.id,name:u.name,email:u.email,accountType:u.account_type||'personal',activeProfileType:u.active_profile_type||'personal',deletionRequestedAt:u.deletion_requested_at||null,deletionDueAt:u.deletion_due_at||null},...await session(u.id,env)},created?201:200);
}
async function createFacebookUser(env,fbName,email,accountType){
    const id=uid(),name=clean(fbName,80)||email.split('@')[0],salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=b64(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.batch([env.DB.prepare('INSERT INTO users(id,name,email,password_hash,password_salt,account_type,active_profile_type) VALUES(?,?,?,?,?,?,?)').bind(id,name.length>=2?name:email,email,hash,salt,accountType,accountType),env.DB.prepare('INSERT INTO profiles(user_id) VALUES(?)').bind(id),env.DB.prepare("INSERT INTO business_profiles(user_id,display_name) SELECT ?,? WHERE ?='business'").bind(id,name,accountType),env.DB.prepare('INSERT INTO wallets(user_id,available_coins) VALUES(?,10)').bind(id),env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) VALUES(?,?,'welcome_bonus',10,'signup',?,'posted')").bind(uid(),id,'welcome:'+id),env.DB.prepare("INSERT INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'terms',?,?,'signup'),(?,?,'privacy',?,?,'signup'),(?,?,'content_policy',?,?,'signup')").bind(uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString())]);
  return {id,name:name.length>=2?name:email,email,status:'active',account_type:accountType,active_profile_type:accountType};
}
const facebookDeps=()=>({json,out,err,limited,session,challenge:issueLoginChallenge,verifyHuman:verifyTurnstileForRequest,termsVersion:TERMS_VERSION,createUser:createFacebookUser});
const PUSH_HOSTS=['googleapis.com','mozilla.com','push.apple.com','windows.com','samsung.com'];
const ESSENTIAL_PUSH=new Set(['moderation','moderation_media','identity']);
const NOTIFICATION_DEFAULTS={mensagens:true,propostas:true,oportunidades:true,leiloes:true,pagamentos:true,atividade:true,novidades:true};
const PUSH_PREF={buy_request:'oportunidades',buy_offer:'propostas',message:'mensagens',call:'mensagens',proposal:'propostas',proposal_status:'propostas',listing_closed:'propostas',rating:'propostas',auction:'leiloes',payment:'pagamentos',payment_confirmed:'pagamentos',work_payment:'pagamentos',plan:'pagamentos',post:'oportunidades',weekly_report:'novidades',daily_tip:'novidades',business_followup:'novidades',plan_offer:'novidades',reactivation:'novidades',security:'atividade',identity:'atividade',account:'atividade',follow:'atividade'};
const Z=new Uint8Array([0]);
const cat=(...a)=>{const o=new Uint8Array(a.reduce((t,x)=>t+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o};
async function hkdf(salt,ikm,info,len){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,len*8))}
async function vapidAuth(env,endpoint){
  const h=b64(enc.encode(JSON.stringify({typ:'JWT',alg:'ES256'}))),p=b64(enc.encode(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+43200,sub:env.APP_ORIGIN})));
  const key=await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE_KEY),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const sig=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(h+'.'+p)));
  return 'vapid t='+h+'.'+p+'.'+sig+', k='+env.VAPID_PUBLIC_KEY;
}
async function encryptPush(sub,payload){
  const ua=b64d(sub.p256dh),auth=b64d(sub.auth);
  const eph=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const asPub=new Uint8Array(await crypto.subtle.exportKey('raw',eph.publicKey));
  const uaKey=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:uaKey},eph.privateKey,256));
  const ikm=await hkdf(auth,secret,cat(enc.encode('WebPush: info'),Z,ua,asPub),32);
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const cek=await hkdf(salt,ikm,cat(enc.encode('Content-Encoding: aes128gcm'),Z),16),nonce=await hkdf(salt,ikm,cat(enc.encode('Content-Encoding: nonce'),Z),12);
  const ck=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},ck,cat(enc.encode(payload),new Uint8Array([2]))));
  return cat(salt,new Uint8Array([0,0,16,0,65]),asPub,ct);
}
async function sendPush(env,sub,payload){
  return fetch(sub.endpoint,{method:'POST',headers:{'content-encoding':'aes128gcm','content-type':'application/octet-stream','ttl':(()=>{try{return JSON.parse(payload).kind==='call'?'60':'86400'}catch{return'86400'}})(),'urgency':(()=>{try{return ['call','message'].includes(JSON.parse(payload).kind)?'high':'normal'}catch{return'normal'}})(),'authorization':await vapidAuth(env,sub.endpoint)},body:await encryptPush(sub,payload),signal:AbortSignal.timeout(5000)});
}
let fcmAccessToken='',fcmAccessTokenExp=0;
function decodeB64(value){
  const s=String(value||'').replace(/\s/g,'').replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(s+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
}
async function firebaseCredentials(env){
  const configured=String(env.FIREBASE_SERVICE_ACCOUNT_B64||'').trim();
  if(!configured)throw Error('firebase_secret_missing');
  let jsonText=configured;
  if(!configured.startsWith('{')){
    const encoded=configured.replace(/^data:application\/json;base64,/i,'').replace(/^base64:/i,'').replace(/\s/g,'').replace(/-/g,'+').replace(/_/g,'/');
    try{
      const raw=atob(encoded+'='.repeat((4-encoded.length%4)%4));
      jsonText=new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0)));
    }catch{throw Error('firebase_secret_encoding_invalid')}
  }
  let account;
  try{account=JSON.parse(jsonText)}catch{throw Error('firebase_credentials_invalid')}
  if(account.type!=='service_account'||!account.project_id||!account.client_email||!account.private_key)throw Error('firebase_credentials_invalid');
  account.private_key=String(account.private_key).replace(/\\n/g,'\n');
  return account;
}
async function firebaseAccessToken(account){
  if(fcmAccessToken&&fcmAccessTokenExp>Date.now()+60000)return fcmAccessToken;
  const now=Math.floor(Date.now()/1000);
  const head=b64(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})));
  const claim=b64(enc.encode(JSON.stringify({iss:account.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600})));
  const unsigned=head+'.'+claim;
  const pem=account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',decodeB64(pem),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const signature=b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(unsigned)));
  const assertion=unsigned+'.'+signature;
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(8000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.access_token)throw Error('firebase_oauth_failed');
  fcmAccessToken=data.access_token;fcmAccessTokenExp=Date.now()+Number(data.expires_in||3600)*1000;
  return fcmAccessToken;
}
const JOB_CONTRACTS=['permanent','fixed_term','temporary','freelance','internship'],JOB_MODES=['onsite','remote','hybrid'];
const JOB_SEEK_SQL="(lower(l.title) LIKE 'procuro emprego%' OR lower(l.title) LIKE 'procuro trabalho%' OR lower(l.title) LIKE 'procuro vaga%' OR lower(l.title) LIKE 'procuro oportunidade%' OR lower(l.title) LIKE 'procuro uma %oportunidade%' OR lower(l.title) LIKE 'preciso de trabalho%' OR lower(l.title) LIKE 'preciso de emprego%' OR lower(l.title) LIKE 'preciso de uma vaga%' OR lower(l.title) LIKE '%a procura de uma vaga%' OR lower(l.title) LIKE '%à procura de uma vaga%' OR lower(l.title) LIKE '%a procura de emprego%' OR lower(l.title) LIKE '%à procura de emprego%' OR lower(l.title) LIKE '%a procura de trabalho%' OR lower(l.title) LIKE '%à procura de trabalho%')";
const JOB_INTENT_SQL="COALESCE(json_extract(l.job_details_json,'$.intent'),CASE WHEN "+JOB_SEEK_SQL+" THEN 'seeking' END)";
const JOB_SELECT="SELECT l.id,l.owner_id,l.title,SUBSTR(l.description,1,?) description,l.price_minor,l.currency,l.city,l.province,l.country,l.work_mode,l.reach,l.job_details_json,l.created_at,"+JOB_INTENT_SQL+" intent,u.name owner_name,u.created_at owner_created_at,CASE WHEN (pr.avatar_key IS NOT NULL OR pr.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END owner_avatar_url,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END owner_plus_active,(SELECT COUNT(*) FROM proposals x WHERE x.listing_id=l.id) application_count,EXISTS(SELECT 1 FROM proposals y WHERE y.listing_id=l.id AND y.sender_id=?) applied FROM listings l JOIN users u ON u.id=l.owner_id JOIN profiles pr ON pr.user_id=u.id WHERE ";
let jobsIndexReady=false;
async function ensureJobsIndex(env){if(jobsIndexReady)return;try{await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_listings_job_feed ON listings(kind,status,created_at DESC)').run()}catch{}jobsIndexReady=true}
async function sendFcm(env,account,token,payload,quick=false){
  const access=await firebaseAccessToken(account);
  const baseData={url:String(payload.url||'/'),kind:String(payload.kind||'novidades'),callId:String(payload.callId||''),callType:String(payload.callType||''),conversationId:String(payload.conversationId||''),buyRequestId:String(payload.buyRequestId||'')};
  const message=quick
   ?{token,data:{...baseData,quick:'1',title:String(payload.title||''),body:String(payload.body||''),badge:String(Number(payload.badge)||0)},android:{priority:'HIGH',ttl:'86400s'}}
   :{token,notification:{title:payload.title,body:payload.body},data:baseData,android:{priority:'HIGH',ttl:payload.kind==='call'?'60s':'86400s',notification:{channel_id:'default',sound:'default',icon:'ic_stat_notification',visibility:'PUBLIC',notification_priority:'PRIORITY_HIGH',default_vibrate_timings:true,...(Number(payload.badge)>0?{notification_count:Math.min(99,Number(payload.badge))}:{}),...(payload.callId?{tag:'call-'+payload.callId}:payload.conversationId?{tag:'chat-'+payload.conversationId}:{})}}};
  return fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(account.project_id)+'/messages:send',{
   method:'POST',headers:{authorization:'Bearer '+access,'content-type':'application/json'},
   body:JSON.stringify({message}),
   signal:AbortSignal.timeout(8000)
  });
}
let fcmQuickReady=false;
async function ensureFcmQuick(env){if(fcmQuickReady)return;try{await env.DB.prepare('ALTER TABLE fcm_tokens ADD COLUMN quick_actions INTEGER NOT NULL DEFAULT 0').run()}catch{}fcmQuickReady=true}
async function registerFcmToken(req,env,me){
  await ensureFcmQuick(env);const b=await json(req,5000),token=clean(b.token,4096),platform=clean(b.platform,20)||'android',pr=b.prefs||{},quickActions=b.quickActions===true?1:0;
  if(token.length<40||platform!=='android')return err('Token FCM inválido.');
  const prefs=JSON.stringify(await getNotificationPreferences(env,me.id));
  await env.DB.prepare("INSERT INTO fcm_tokens(token,user_id,platform,prefs,quick_actions) VALUES(?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id,platform=excluded.platform,prefs=excluded.prefs,quick_actions=excluded.quick_actions,created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(token,me.id,platform,prefs,quickActions).run();
  await env.DB.prepare('DELETE FROM fcm_tokens WHERE user_id=? AND token NOT IN (SELECT token FROM fcm_tokens WHERE user_id=? ORDER BY created_at DESC LIMIT 5)').bind(me.id,me.id).run();
  return out({ok:true},201);
}
async function deliverPush(env,userId,kind,title,body,data={}){
 const pref=PUSH_PREF[kind]||'novidades';
 if(!ESSENTIAL_PUSH.has(kind)){const preferences=await getNotificationPreferences(env,userId);if(preferences[pref]===false)return true;}
 const payload={title:title.slice(0,80),body:body.slice(0,200),url:String(data.url||'/'),kind,callId:String(data.callId||''),callType:String(data.callType||''),conversationId:String(data.conversationId||''),buyRequestId:String(data.buyRequestId||'')};
 const outcomes=[];
 if(env.VAPID_PRIVATE_KEY&&env.VAPID_PUBLIC_KEY){
  try{
   const subs=await env.DB.prepare('SELECT endpoint,p256dh,auth,prefs FROM push_subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT 5').bind(userId).all();
   const rows=subs.results||[];
   if(rows.length){
    const active=rows;
    if(!active.length)outcomes.push(true);
    else{
     const results=await Promise.allSettled(active.map(async row=>{const response=await sendPush(env,row,JSON.stringify(payload));if(response.status===404||response.status===410)await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(row.endpoint).run();if(!response.ok&&response.status!==404&&response.status!==410)throw Error('web_push_'+response.status);return response.ok}));
     for(const result of results)if(result.status==='rejected')console.error('Web Push delivery failed',String(result.reason?.message||result.reason).slice(0,120));
     outcomes.push(results.some(x=>x.status==='fulfilled'&&x.value===true));
    }
   }
  }catch(e){console.error('Web Push channel failed',String(e?.message||e).slice(0,120));outcomes.push(false)}
 }
 if(env.FIREBASE_SERVICE_ACCOUNT_B64){
  try{
   await ensureFcmQuick(env);const [account,tokens]=await Promise.all([firebaseCredentials(env),env.DB.prepare('SELECT token,prefs,quick_actions FROM fcm_tokens WHERE user_id=? ORDER BY created_at DESC LIMIT 5').bind(userId).all()]);
   const rows=tokens.results||[];
   if(rows.length){
    const active=rows;const unreadRow=await env.DB.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read_at IS NULL').bind(userId).first().catch(()=>null);const fcmPayload={...payload,badge:Number(unreadRow?.n||0)};
    if(!active.length)outcomes.push(true);
    else{
     const results=await Promise.allSettled(active.map(async row=>{const response=await sendFcm(env,account,row.token,fcmPayload,Number(row.quick_actions)===1&&kind==='message'&&!!fcmPayload.conversationId);if(!response.ok){const detail=await response.json().catch(()=>({}));const code=String(detail?.error?.status||'UNKNOWN').slice(0,50);if(code==='UNREGISTERED'||JSON.stringify(detail).includes('UNREGISTERED'))await env.DB.prepare('DELETE FROM fcm_tokens WHERE token=?').bind(row.token).run();throw Error('fcm_'+response.status+'_'+code)}return true}));
     for(const result of results)if(result.status==='rejected')console.error('FCM delivery failed',String(result.reason?.message||result.reason).slice(0,120));
     outcomes.push(results.some(x=>x.status==='fulfilled'&&x.value===true));
    }
   }else outcomes.push(false);
  }catch(e){console.error('FCM channel failed',String(e?.message||e).slice(0,120));outcomes.push(false)}
 }else{console.error('FCM channel unavailable: FIREBASE_SERVICE_ACCOUNT_B64 is not configured');outcomes.push(false)}
 return outcomes.some(Boolean);
}
async function pushTo(env,userId,kind,title,body,data={},notificationId=null,fromQueue=false){
 await ensureProfileInsights(env);
 let quietPref,growthPref;
 try{
  quietPref=await env.DB.prepare('SELECT quiet_enabled,quiet_start,quiet_end FROM user_preferences WHERE user_id=?').bind(userId).first();
  const growthKey=({weekly_report:'weekly_reports',daily_tip:'daily_tips',business_followup:'business_followups',plan_offer:'plan_offers'})[kind];
  if(growthKey){
   growthPref=await env.DB.prepare('SELECT weekly_reports,daily_tips,business_followups,plan_offers FROM growth_preferences WHERE user_id=?').bind(userId).first();
   if(growthPref&&growthPref[growthKey]===0){if(fromQueue&&notificationId)await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(notificationId).run();return true;}
  }
 }catch(e){console.error('notification preferences lookup failed; push withheld',e);return false}
 if(kind!=='call'&&quietNow(quietPref)){
  if(notificationId)await env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json) VALUES(?,?,?,?,?,?)").bind(notificationId,userId,kind,title.slice(0,100),body.slice(0,500),JSON.stringify(data)).run();
  return true;
 }
 const sent=await deliverPush(env,userId,kind,title,body,data);
 if(sent&&fromQueue&&notificationId)await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(notificationId).run();
 if(!sent&&notificationId)await env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json) VALUES(?,?,?,?,?,?)").bind(notificationId,userId,kind,title.slice(0,100),body.slice(0,500),JSON.stringify(data)).run();
 return sent;
}
async function drainPendingPushes(env,limit=30){
 let sent=0;
 const rows=await env.DB.prepare("SELECT q.notification_id,q.user_id,q.kind,q.title,q.body,q.data_json,q.attempts,q.created_at,p.quiet_enabled,p.quiet_start,p.quiet_end FROM pending_pushes q LEFT JOIN user_preferences p ON p.user_id=q.user_id ORDER BY q.attempts,q.created_at LIMIT ?").bind(limit).all();
 for(const row of rows.results||[]){
  if(row.kind==='post'){
   const newer=await env.DB.prepare("SELECT 1 FROM pending_pushes WHERE user_id=? AND kind='post' AND (created_at>? OR (created_at=? AND notification_id>?)) LIMIT 1").bind(row.user_id,row.created_at,row.created_at,row.notification_id).first();
   if(newer){await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(row.notification_id).run();continue;}
  }
  if(Number(row.attempts||0)>=10){await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(row.notification_id).run();continue;}
  if(quietNow(row))continue;
  if(sent>=4)break;
  sent++;
  const active=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(row.user_id).first();
  if(!active){await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(row.notification_id).run();continue;}
  if(Date.now()-Date.parse(row.created_at)>7*86400000){await env.DB.prepare('DELETE FROM pending_pushes WHERE notification_id=?').bind(row.notification_id).run();continue;}
  let data={};try{data=JSON.parse(row.data_json||'{}')}catch{}
  try{
   const sent=await pushTo(env,row.user_id,row.kind,row.title,row.body,data,row.notification_id,true);
   if(!sent)await env.DB.prepare('UPDATE pending_pushes SET attempts=attempts+1 WHERE notification_id=?').bind(row.notification_id).run();
  }catch(e){console.error('pending push delivery failed',row.notification_id,e);await env.DB.prepare('UPDATE pending_pushes SET attempts=attempts+1 WHERE notification_id=?').bind(row.notification_id).run()}
 }
 return sent;
}
async function pushSubscribe(req,env,me){
  const b=await json(req,4000),s=b.subscription||{},ep=clean(s.endpoint,600),k=s.keys||{},p256=clean(k.p256dh,200),au=clean(k.auth,60),pr=b.prefs||{};
  let host='';try{const x=new URL(ep);if(x.protocol==='https:')host=x.hostname}catch{}
  if(!host||!PUSH_HOSTS.some(h=>host===h||host.endsWith('.'+h))||!p256||!au)return err('Subscrição inválida.');
  const prefs=JSON.stringify(await getNotificationPreferences(env,me.id));
  await env.DB.prepare("INSERT INTO push_subscriptions(endpoint,user_id,p256dh,auth,prefs) VALUES(?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,prefs=excluded.prefs,created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(ep,me.id,p256,au,prefs).run();
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint NOT IN (SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT 5)').bind(me.id,me.id).run();
  return out({ok:true},201);
}
function emailCodeKey(env){const secret=env.EMAIL_CODE_PEPPER||env.TOTP_ENCRYPTION_KEY||env.DIDIT_WEBHOOK_SECRET;if(!secret)throw Error('email_code_secret_missing');return crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])}
async function emailCodeHash(code,salt,env){const key=await emailCodeKey(env),mac=await crypto.subtle.sign('HMAC',key,enc.encode(salt+':'+code));return b64(mac)}
function emailEscape(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
const EMAIL_CODE_COPY={
 pt:{password_reset:['Código para recuperar a tua palavra-passe','Usa este código para redefinir a palavra-passe da tua conta AquiPay:','Se não pediste esta alteração, ignora esta mensagem. A tua conta continua segura.'],
 password_change:['Confirma a alteração da tua palavra-passe','Usa este código para confirmar a alteração da palavra-passe da tua conta AquiPay:','Se não pediste esta alteração, termina as sessões desconhecidas e protege a tua conta.'],
 email_change:['Confirma o teu novo endereço de e-mail','Usa este código para confirmar o novo endereço de e-mail da tua conta AquiPay:','Se não pediste esta alteração, ignora esta mensagem e protege a tua conta.'],
 account_delete:['Confirma o pedido de eliminação da conta','Usa este código para confirmar o pedido de eliminação da tua conta AquiPay:','Se não pediste a eliminação, não partilhes este código e contacta o suporte.']},
 en:{password_reset:['Your password reset code','Use this code to reset your AquiPay password:','If you did not request this, ignore this email. Your account remains secure.'],
 password_change:['Confirm your password change','Use this code to confirm the password change on your AquiPay account:','If you did not request this, secure your account.'],
 email_change:['Confirm your new email address','Use this code to confirm the new email address for your AquiPay account:','If you did not request this, ignore this email and secure your account.'],
 account_delete:['Confirm your account deletion request','Use this code to confirm the deletion request for your AquiPay account:','If you did not request deletion, do not share this code and contact support.']},
 fr:{password_reset:['Code de réinitialisation du mot de passe','Utilisez ce code pour réinitialiser votre mot de passe AquiPay :','Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.'],
 password_change:['Confirmez le changement de mot de passe','Utilisez ce code pour confirmer le changement de mot de passe de votre compte AquiPay :','Si vous n’êtes pas à l’origine de cette demande, sécurisez votre compte.'],
 email_change:['Confirmez votre nouvelle adresse e-mail','Utilisez ce code pour confirmer la nouvelle adresse e-mail de votre compte AquiPay :','Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.'],
 account_delete:['Confirmez la suppression du compte','Utilisez ce code pour confirmer la demande de suppression de votre compte AquiPay :','Si vous n’êtes pas à l’origine de cette demande, ne partagez pas ce code.']},
 zh:{password_reset:['你的密码重置验证码','使用此验证码重置你的 AquiPay 密码：','如果这不是你本人操作，请忽略此邮件。'],
 password_change:['确认更改密码','使用此验证码确认更改 AquiPay 账户密码：','如果这不是你本人操作，请保护你的账户。'],
 email_change:['确认新的电子邮件地址','使用此验证码确认 AquiPay 账户的新电子邮件地址：','如果这不是你本人操作，请忽略此邮件。'],
 account_delete:['确认删除账户请求','使用此验证码确认删除 AquiPay 账户的请求：','如果这不是你本人操作，请勿分享此验证码。']}
};
async function sendEmailActionCode(env,email,name,code,purpose,lang='pt'){
 if(!env.EMAIL)throw Error('email_service_unavailable');
 const copy=(EMAIL_CODE_COPY[lang]||EMAIL_CODE_COPY.pt)[purpose]||EMAIL_CODE_COPY.pt[purpose],subject=copy[0],greeting=(lang==='pt'?'Olá':lang==='fr'?'Bonjour':lang==='zh'?'你好':'Hello')+' '+(name||'')+',';
 const text=greeting+'\n\n'+copy[1]+'\n\n'+code+'\n\n'+(lang==='pt'?'Este código expira em 5 minutos e só pode ser utilizado uma vez. Nunca o partilhes com ninguém.':lang==='fr'?'Ce code expire dans 5 minutes et ne peut être utilisé qu’une seule fois. Ne le partagez jamais.':lang==='zh'?'此验证码将在5分钟后过期，只能使用一次。请勿与任何人分享。':'This code expires in 5 minutes and can only be used once. Never share it.')+'\n\n'+copy[2]+'\n\nEquipa AquiPay';
 const html='<div style="background:#09090b;padding:32px 16px;font-family:Arial,sans-serif;color:#f4f4f5"><div style="max-width:480px;margin:auto;background:#18181b;border:1px solid #303036;border-radius:18px;padding:28px"><div style="font-size:25px;font-weight:800;letter-spacing:.5px">AquiPay</div><p style="color:#d4d4d8;line-height:1.6">'+emailEscape(greeting)+'</p><p style="color:#d4d4d8;line-height:1.6">'+emailEscape(copy[1])+'</p><div style="margin:24px 0;padding:18px;text-align:center;background:#09090b;border:1px solid #3f3f46;border-radius:12px;font-size:34px;font-weight:800;letter-spacing:9px;color:#c4b5fd">'+code+'</div><p style="color:#a1a1aa;font-size:13px;line-height:1.6">'+emailEscape(lang==='pt'?'O código expira em 5 minutos, só pode ser utilizado uma vez e nunca deve ser partilhado.':lang==='fr'?'Le code expire dans 5 minutes, ne peut être utilisé qu’une fois et ne doit jamais être partagé.':lang==='zh'?'验证码将在5分钟后过期，只能使用一次，切勿分享。':'The code expires in 5 minutes, can only be used once, and must never be shared.')+'</p><p style="color:#a1a1aa;font-size:13px;line-height:1.6">'+emailEscape(copy[2])+'</p><p style="color:#71717a;font-size:12px;margin-top:24px">Equipa AquiPay · ISAB GROUP</p></div></div>';
 await env.EMAIL.send({to:email,from:{email:env.MAIL_FROM||'no-reply@isabstudio.dev',name:'AquiPay'},subject,text,html});
}
async function createEmailActionCode(env,userId,email,purpose,lang='pt'){
 const recent=await env.DB.prepare('SELECT created_at FROM email_action_codes WHERE user_id=? AND purpose=? ORDER BY created_at DESC LIMIT 1').bind(userId,purpose).first();
 if(recent&&Date.now()-Date.parse(recent.created_at)<60000)throw Error('email_code_cooldown');
 const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'),salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=await emailCodeHash(code,salt,env),id=uid(),now=new Date().toISOString(),expires=new Date(Date.now()+5*60000).toISOString();
 await env.DB.batch([env.DB.prepare('DELETE FROM email_action_codes WHERE user_id=? AND purpose=?').bind(userId,purpose),env.DB.prepare('INSERT INTO email_action_codes(id,user_id,purpose,email,code_hash,salt,expires_at,attempts,created_at) VALUES(?,?,?,?,?,?,?,0,?)').bind(id,userId,purpose,email,hash,salt,expires,now)]);
 const owner=await env.DB.prepare('SELECT name FROM users WHERE id=?').bind(userId).first();try{await sendEmailActionCode(env,email,owner?.name||'',code,purpose,lang)}catch(e){await env.DB.prepare('DELETE FROM email_action_codes WHERE id=?').bind(id).run();throw e}
 return {expiresIn:300,resendAfter:60};
}
async function verifyEmailActionCode(env,userId,purpose,email,code){
 const value=String(code||'').trim();if(!/^\d{6}$/.test(value))return false;
 const row=await env.DB.prepare('SELECT id,code_hash,salt,expires_at,attempts FROM email_action_codes WHERE user_id=? AND purpose=? AND email=? ORDER BY created_at DESC LIMIT 1').bind(userId,purpose,email).first();
 if(!row||row.attempts>=5||row.expires_at<new Date().toISOString()){if(row)await env.DB.prepare('DELETE FROM email_action_codes WHERE id=?').bind(row.id).run();return false}
 const hash=await emailCodeHash(value,row.salt,env);
 if(hash!==row.code_hash){const next=Number(row.attempts||0)+1;if(next>=5)await env.DB.prepare('DELETE FROM email_action_codes WHERE id=?').bind(row.id).run();else await env.DB.prepare('UPDATE email_action_codes SET attempts=? WHERE id=?').bind(next,row.id).run();return false}
 await env.DB.prepare('DELETE FROM email_action_codes WHERE id=?').bind(row.id).run();return true;
}
async function sendEmailSecurityNotice(env,email,subject,text){
 if(!env.EMAIL||!email)return;
 try{await env.EMAIL.send({to:email,from:{email:env.MAIL_FROM||'no-reply@isabstudio.dev',name:'AquiPay'},subject,text,html:'<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>AquiPay</h2><p>'+emailEscape(text)+'</p></div>'})}catch(e){console.error('Aquipay security notice delivery failed',e.code||'',e.message)}
}
const FX_TTL_MS=6*3600*1000;
async function ensureFxTable(env){await env.DB.prepare("CREATE TABLE IF NOT EXISTS fx_rates (base TEXT PRIMARY KEY, rates_json TEXT NOT NULL, provider_updated_at TEXT, fetched_at TEXT NOT NULL)").run()}
async function loadFxRates(env,force=false){await ensureFxTable(env);const row=await env.DB.prepare("SELECT rates_json,provider_updated_at,fetched_at FROM fx_rates WHERE base='USD'").first();const stale=row?{rates:JSON.parse(row.rates_json),providerUpdatedAt:row.provider_updated_at,fetchedAt:row.fetched_at}:null;if(stale&&!force&&Date.now()-Date.parse(row.fetched_at)<FX_TTL_MS)return stale;try{const r=await fetch('https://open.er-api.com/v6/latest/USD',{headers:{accept:'application/json'}});if(!r.ok)throw new Error('fx_http_'+r.status);const d=await r.json();if(d.result!=='success'||!d.rates||!(Number(d.rates.USD)>0))throw new Error('fx_invalid');const fetchedAt=new Date().toISOString(),ts=d.time_last_update_utc?Date.parse(d.time_last_update_utc):NaN,providerUpdatedAt=Number.isNaN(ts)?null:new Date(ts).toISOString();await env.DB.prepare("INSERT INTO fx_rates(base,rates_json,provider_updated_at,fetched_at) VALUES('USD',?,?,?) ON CONFLICT(base) DO UPDATE SET rates_json=excluded.rates_json,provider_updated_at=excluded.provider_updated_at,fetched_at=excluded.fetched_at").bind(JSON.stringify(d.rates),providerUpdatedAt,fetchedAt).run();return{rates:d.rates,providerUpdatedAt,fetchedAt}}catch(e){console.error('AquiPay FX refresh failed',e.message);return stale}}
async function api(req,env,ctx){const u=new URL(req.url),p=u.pathname,m=req.method;
 if(p==='/api/fx'&&m==='GET'){const fx=await loadFxRates(env);if(!fx)return err('Taxas de câmbio indisponíveis neste momento.',503);return out({base:'USD',rates:fx.rates,updatedAt:fx.providerUpdatedAt||fx.fetchedAt,fetchedAt:fx.fetchedAt},200,{'cache-control':'public, max-age=900'})}
 if(p==='/api/public/sitemap'&&m==='GET'){const items=await env.DB.prepare("SELECT 'profile' type,u.id id,COALESCE(p.updated_at,u.created_at) lastmod FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.status='active' AND u.deletion_requested_at IS NULL AND p.public_profile=1 AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated') UNION ALL SELECT 'post' type,l.id id,l.updated_at lastmod FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated') ORDER BY lastmod DESC LIMIT 49990").all();return out({items:items.results||[],generatedAt:new Date().toISOString()})}
 if(p==='/api/security/turnstile/verify'&&m==='POST'){
  const rl=await limited(req,env,'turnstile-web',30,3600);if(rl)return rl;
  if(!env.TURNSTILE_SECRET)return err('A verificação de segurança ainda não está configurada no servidor.',503);
  const body=await json(req,5000),token=clean(body.token,2048);
  if(!token)return err('Conclui a verificação de segurança.',400);
  const form=new FormData();form.set('secret',env.TURNSTILE_SECRET);form.set('response',token);
  const ip=req.headers.get('CF-Connecting-IP');if(ip)form.set('remoteip',ip);
  const checked=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:form});
  if(!checked.ok)return err('Não foi possível confirmar a verificação. Tenta novamente.',502);
  const result=await checked.json();
  if(result.success!==true||!isAllowedTurnstileHostname(result.hostname))return err('A verificação não foi concluída. Tenta novamente.',403);
  return out({ok:true,hostname:result.hostname});
 }
 if(p==='/api/geo'&&m==='GET')return out({country:req.cf?.country||null,province:provinceFromCf(req.cf)});
 if(p==='/api/health'&&m==='GET')return out({ok:true,service:'aquipay-api'});
 const storeMedia=await storeImage(req,env);if(storeMedia)return storeMedia;
 const chatFile=p.match(/^\/api\/chat-files\/([\w-]+)\/([\w-]+)$/);if(chatFile&&m==='GET'){const q=u.searchParams,exp=Number(q.get('e'));if(!(exp>Date.now())||q.get('s')!==await chatFileSign(env,chatFile[1]+'/'+chatFile[2]+'/'+exp))return err('Ligação expirada.',403);const ranged=req.headers.has('range'),o=await env.MEDIA.get('chat/'+chatFile[1]+'/'+chatFile[2],ranged?{range:req.headers}:undefined);if(!o)return err('Ficheiro não encontrado.',404);const h=new Headers({'accept-ranges':'bytes','x-content-type-options':'nosniff','cache-control':'private, max-age=3600'});o.writeHttpMetadata(h);if(ranged&&o.range){const start=o.range.suffix!==undefined?o.size-o.range.suffix:(o.range.offset||0),len=o.range.suffix??o.range.length??o.size-start;h.set('content-range','bytes '+start+'-'+(start+len-1)+'/'+o.size);return new Response(o.body,{status:206,headers:h})}return new Response(o.body,{headers:h})}
 const listingMediaPublic=p.match(/^\/api\/listing-media\/([\w-]+)\/([\w-]+)$/);if(listingMediaPublic&&m==='GET'){const cache=caches.default;const cacheKey=new Request(req.url,{method:'GET'});const cached=await cache.match(cacheKey);if(cached)return cached;const row=await env.DB.prepare("SELECT media_json FROM listings WHERE id=? AND status='active'").bind(listingMediaPublic[1]).first();if(!row)return err('Imagem não encontrada.',404);let media=[];try{media=JSON.parse(row.media_json||'[]')}catch{}const item=media.find(x=>x.id===listingMediaPublic[2]);if(!item)return err('Imagem não encontrada.',404);const moderation=await env.DB.prepare('SELECT status FROM media_moderation WHERE object_key=?').bind(item.key).first();if(!moderation||moderation.status!=='approved')return err('Imagem indisponível até à conclusão da revisão.',404);const obj=await env.MEDIA.get(item.key);if(!obj)return err('Imagem não encontrada.',404);const response=new Response(obj.body,{headers:{'content-type':item.type||'image/jpeg','cache-control':'public, max-age=300, s-maxage=300','x-content-type-options':'nosniff'}});await cache.put(cacheKey,response.clone());return response}
 const sharedListing=p.match(/^\/api\/public\/listings\/([\w-]+)$/);if(sharedListing&&m==='GET'){const row=await env.DB.prepare("SELECT l.id,l.owner_id,l.kind,l.title,l.description,l.price_minor,l.currency,l.city,l.province,l.country,l.work_mode,l.reach,l.job_details_json,l.media_json,l.created_at,u.name owner_name,p.city owner_city,p.bio owner_bio,p.professions_json owner_professions_json,p.skills_json owner_skills_json,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END owner_avatar_url,(SELECT COUNT(*) FROM proposals pr WHERE pr.listing_id=l.id) proposal_count,(SELECT status FROM auctions au WHERE au.listing_id=l.id) auction_status FROM listings l JOIN users u ON u.id=l.owner_id JOIN profiles p ON p.user_id=u.id WHERE l.id=? AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated')").bind(sharedListing[1]).first();if(!row)return err('Esta publicação já não está disponível.',404);let media=[];try{media=JSON.parse(row.media_json||'[]')}catch{}return out({listing:{...row,media:media.map(x=>({id:x.id,url:'/api/listing-media/'+row.id+'/'+x.id,type:x.type||'image/jpeg'}))}})}
const avatarPublic=p.match(/^\/api\/avatars\/([\w-]+)$/);if(avatarPublic&&m==='GET'){const g=await env.DB.prepare('SELECT gender,avatar_key FROM profiles WHERE user_id=?').bind(avatarPublic[1]).first();if(g&&!g.avatar_key&&g.gender)return new Response(null,{status:302,headers:{location:`${env.APP_ORIGIN}/avatar-${g.gender==='f'?'f':'m'}.png`}});const row=await env.DB.prepare("SELECT p.avatar_key FROM profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=? AND p.public_profile=1 AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated')").bind(avatarPublic[1]).first();if(!row?.avatar_key)return err('Foto não encontrada.',404);const avatarModeration=await env.DB.prepare("SELECT status FROM media_moderation WHERE object_key=?").bind(row.avatar_key).first();if(!avatarModeration||avatarModeration.status!=='approved')return err('Foto indisponível até à conclusão da revisão.',404);const obj=await env.MEDIA.get(row.avatar_key);if(!obj)return err('Foto não encontrada.',404);return new Response(obj.body,{headers:{'content-type':obj.httpMetadata?.contentType||'image/jpeg','cache-control':'public, max-age=3600, stale-while-revalidate=604800','x-content-type-options':'nosniff'}})}
 if(p==='/api/account-deletion/request'&&m==='POST'){
  const rl=await limited(req,env,'external-del',5,3600);if(rl)return rl;
  const b=await json(req,9000);let x=null;
  if(typeof b.credential==='string'&&b.credential){
    if(!env.GOOGLE_CLIENT_ID)return err('O início de sessão com Google não está configurado.',503);
    let c;try{c=await googleClaims(b.credential,googleAudiences(env))}catch{return err('Credencial Google inválida.',401)}
    const email=String(c.email||'').toLowerCase();if(c.email_verified!==true&&c.email_verified!=='true'||!emailOk(email))return err('Email Google não verificado.',403);
    x=await env.DB.prepare('SELECT id,name,email,status,deletion_requested_at,deletion_due_at,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE google_sub=? OR email=?').bind(c.sub,email).first();
    if(x&&x.status==='active')await env.DB.prepare('UPDATE users SET google_sub=COALESCE(google_sub,?) WHERE id=?').bind(c.sub,x.id).run();
  }else{
    const email=clean(b.email,254).toLowerCase(),password=typeof b.password==='string'?b.password:'';
    if(!emailOk(email)||!password)return err('Indica o email e a palavra-passe da conta.');
    x=await env.DB.prepare('SELECT id,name,email,status,password_hash,password_salt,deletion_requested_at,deletion_due_at,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE email=?').bind(email).first();
    if(!x||x.status!=='active'||await passHash(password,x.password_salt)!==x.password_hash)return err('Email ou palavra-passe incorretos.',401);
  }
  if(!x||x.status!=='active')return err('Não foi encontrada uma conta ativa para esses dados.',404);if(x.totp_enabled){const checked=await verifyAccountCode(x,b.code,env);if(!checked.ok)return err('Código do autenticador obrigatório ou incorreto.',403)}if(!b.emailCode){try{const result=await createEmailActionCode(env,x.id,x.email,'account_delete');return out({ok:true,requiresEmailCode:true,...result})}catch(e){return err(e.message==='email_code_cooldown'?'Aguarda 60 segundos antes de pedir outro código.':'Não foi possível enviar o código. Tenta novamente mais tarde.',e.message==='email_code_cooldown'?429:503)}}if(!await verifyEmailActionCode(env,x.id,'account_delete',x.email,b.emailCode))return err('Código enviado ao e-mail inválido ou expirado.',403)
  if(x.deletion_requested_at)return out({ok:true,alreadyRequested:true,deletionRequestedAt:x.deletion_requested_at,deletionDueAt:x.deletion_due_at});
  const now=new Date(),due=new Date(now.getTime()+30*86400000).toISOString(),requested=now.toISOString();
  await env.DB.prepare('UPDATE users SET deletion_requested_at=?,deletion_due_at=? WHERE id=? AND status=\'active\'').bind(requested,due,x.id).run();
  return out({ok:true,deletionRequestedAt:requested,deletionDueAt:due});
 }
 // Pesquisa e perfil público: apenas dados profissionais publicados pelo próprio titular.
 if(p==='/api/users'&&m==='GET'){await ensureProfileInsights(env);const q0=clean(u.searchParams.get('q'),80),browse=q0.length<2,q=browse?'':q0;const viewer=await current(req,env).catch(()=>null);const find=(term,viewerId,recent)=>env.DB.prepare("SELECT u.id,u.name,p.city,p.bio,p.professions_json,p.skills_json,p.portfolio_json,p.experience_json,p.education_json,p.updated_at,up.hourly_rate_minor,COALESCE(up.hourly_rate_currency,'AOA') hourly_rate_currency,'/api/avatars/'||u.id avatar_url,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END plus_active FROM users u JOIN profiles p ON p.user_id=u.id LEFT JOIN user_preferences up ON up.user_id=u.id WHERE u.status='active' AND u.deletion_requested_at IS NULL AND p.public_profile=1 AND EXISTS (SELECT 1 FROM media_moderation mm WHERE mm.object_key=p.avatar_key AND mm.status='approved') AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated') AND (u.name LIKE '%'||?||'%' OR p.city LIKE '%'||?||'%' OR p.bio LIKE '%'||?||'%' OR p.professions_json LIKE '%'||?||'%') AND (? IS NULL OR (u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?) AND u.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?))) ORDER BY CASE WHEN ?=1 THEN p.updated_at END DESC, u.name LIMIT 30").bind(term,term,term,term,viewerId,viewerId,viewerId,recent).all();
 if(!browse){const r=await find(q,viewer?viewer.id:null,0);return out({users:r.results})}
 // A lista sem pesquisa é igual para todos: fica guardada 10 minutos para não voltar a ler a base de dados.
 if(Date.now()-peopleCache.at>6e5)peopleCache={at:Date.now(),rows:(await find('',null,1)).results};
 let people=peopleCache.rows;
 if(viewer){const k=await env.DB.prepare('SELECT blocked_id AS id FROM blocks WHERE blocker_id=? UNION SELECT blocker_id FROM blocks WHERE blocked_id=?').bind(viewer.id,viewer.id).all(),hide=new Set(k.results.map(x=>x.id));people=people.filter(x=>!hide.has(x.id))}
 return out({users:people})}
 const publicDoc=p.match(/^\/api\/public-documents\/([\w-]+)$/);if(publicDoc&&m==='GET'){const d=await env.DB.prepare('SELECT d.original_name,d.content_type,d.object_key,d.size_bytes FROM documents d JOIN profiles p ON p.user_id=d.user_id JOIN users u ON u.id=d.user_id AND u.status=\'active\' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind=\'account_deactivated\') AND p.public_profile=1 AND d.is_public=1 WHERE d.id=?').bind(publicDoc[1]).first();if(!d)return err('Documento público não encontrado.',404);const docModeration=await env.DB.prepare("SELECT status FROM media_moderation WHERE object_key=?").bind(d.object_key).first();if(!docModeration||docModeration.status!=='approved')return err('Documento indisponível até à conclusão da revisão.',404);const obj=await env.MEDIA.get(d.object_key);if(!obj)return err('Ficheiro não encontrado.',404);return new Response(obj.body,{headers:{'content-type':d.content_type,'content-length':String(d.size_bytes),'content-disposition':`attachment; filename*=UTF-8''${encodeURIComponent(d.original_name)}`,'cache-control':'public, max-age=300','x-content-type-options':'nosniff'}})}
 const portfolioMediaPublic=p.match(/^\/api\/portfolio-media\/([\w-]+)$/);if(portfolioMediaPublic&&m==='GET'){const d=await env.DB.prepare("SELECT i.original_name,i.content_type,i.object_key,i.size_bytes FROM portfolio_items i JOIN profiles p ON p.user_id=i.user_id JOIN users u ON u.id=i.user_id WHERE i.id=? AND p.public_profile=1 AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated')").bind(portfolioMediaPublic[1]).first();if(!d)return err('Trabalho não encontrado ou perfil indisponível.',404);const portfolioModeration=await env.DB.prepare("SELECT status FROM media_moderation WHERE object_key=?").bind(d.object_key).first();if(!portfolioModeration||portfolioModeration.status!=='approved')return err('Trabalho indisponível até à conclusão da revisão.',404);const obj=await env.MEDIA.get(d.object_key);if(!obj)return err('Ficheiro não encontrado.',404);return new Response(obj.body,{headers:{'content-type':d.content_type,'content-length':String(d.size_bytes),'content-disposition':`inline; filename*=UTF-8''${encodeURIComponent(d.original_name)}`,'cache-control':'public, max-age=3600','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}})}
 await ensureProfileInsights(env);
 const pub=p.match(/^\/api\/users\/([\w-]+)$/);if(pub&&m==='GET'){const r=await env.DB.prepare("SELECT u.id,u.name,u.created_at,p.city,p.phone,p.bio,p.professions_json,p.skills_json,p.portfolio_json,p.experience_json,p.education_json,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END plus_active,up.minimum_payment_minor,COALESCE(up.minimum_payment_currency,'AOA') minimum_payment_currency,up.hourly_rate_minor,COALESCE(up.hourly_rate_currency,'AOA') hourly_rate_currency,COALESCE(up.show_phone,0) show_phone,COALESCE(up.show_earnings,1) show_earnings,COALESCE(up.show_activity_stats,0) show_activity_stats,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END avatar_url FROM users u JOIN profiles p ON p.user_id=u.id LEFT JOIN user_preferences up ON up.user_id=u.id WHERE u.id=? AND u.status='active' AND u.deletion_requested_at IS NULL AND p.public_profile=1 AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated')").bind(pub[1]).first();if(!r)return err('Perfil não encontrado ou privado.',404);const viewer=await current(req,env).catch(()=>null);if(!r.show_phone)r.phone=null;if(viewer?.id!==pub[1]){const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());await env.DB.prepare('INSERT OR IGNORE INTO profile_views(id,profile_user_id,viewer_user_id,view_date,created_at) VALUES(?,?,?,?,?)').bind(uid(),pub[1],viewer?.id||null,day,new Date().toISOString()).run()}const [followers,following,isFollowing]=await Promise.all([env.DB.prepare('SELECT COUNT(*) n FROM user_follows WHERE followed_id=?').bind(pub[1]).first(),env.DB.prepare('SELECT COUNT(*) n FROM user_follows WHERE follower_id=?').bind(pub[1]).first(),viewer&&viewer.id!==pub[1]?env.DB.prepare('SELECT 1 ok FROM user_follows WHERE follower_id=? AND followed_id=?').bind(viewer.id,pub[1]).first():Promise.resolve(null)]);const [rating,reviews,docs,portfolioMedia,earnings]=await Promise.all([env.DB.prepare('SELECT COUNT(*) count,ROUND(AVG(stars),1) average FROM profile_ratings WHERE target_user_id=?').bind(pub[1]).first(),env.DB.prepare('SELECT r.stars,r.comment,r.created_at,u.name reviewer_name FROM profile_ratings r JOIN users u ON u.id=r.reviewer_user_id WHERE r.target_user_id=? ORDER BY r.created_at DESC LIMIT 20').bind(pub[1]).all(),env.DB.prepare('SELECT id,category,original_name,content_type,size_bytes,created_at FROM documents WHERE user_id=? AND is_public=1 ORDER BY created_at DESC').bind(pub[1]).all(),env.DB.prepare('SELECT id,title,description,original_name,content_type,size_bytes,created_at FROM portfolio_items WHERE user_id=? ORDER BY created_at DESC LIMIT 40').bind(pub[1]).all(),env.DB.prepare("SELECT CASE WHEN p.price_minor IS NOT NULL THEN p.currency ELSE l.currency END currency,COALESCE(SUM(COALESCE(p.price_minor,l.price_minor,0)),0) total_minor,COUNT(*) completed_count FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.status='completed' AND COALESCE(p.price_minor,l.price_minor,0)>0 AND ((l.kind='job' AND p.sender_id=?) OR (l.kind IN ('service','product') AND p.receiver_id=?)) GROUP BY CASE WHEN p.price_minor IS NOT NULL THEN p.currency ELSE l.currency END").bind(pub[1],pub[1]).all()]);const deals=await env.DB.prepare("SELECT COUNT(*) n,COUNT(DISTINCT CASE WHEN p.sender_id=? THEN p.receiver_id ELSE p.sender_id END) clients FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.status='completed' AND ((l.kind='job' AND p.sender_id=?) OR (l.kind IN ('service','product') AND p.receiver_id=?))").bind(pub[1],pub[1],pub[1]).first();return out({profile:r,deals:{completed:Number(deals?.n||0),clients:Number(deals?.clients||0)},viewerFollowing:!!isFollowing,network:r.show_activity_stats?{followersCount:Number(followers?.n||0),followingCount:Number(following?.n||0),isFollowing:!!isFollowing}:null,ratings:{count:rating.count,average:rating.average||0,reviews:reviews.results},documents:docs.results,portfolioMedia:(portfolioMedia.results||[]).map(x=>({...x,url:'/api/portfolio-media/'+x.id,media_type:x.content_type.startsWith('video/')?'video':'image'})),earnings:r.show_earnings?{totals:earnings.results||[],completedCount:(earnings.results||[]).reduce((n,x)=>n+Number(x.completed_count||0),0)}:null})}
 if(p==='/api/convites/recibo'&&m==='GET')return referralPublic(req,env);
 if(p==='/api/auth/google'&&m==='POST')return googleAuth(req,env);
 if(p.startsWith('/api/auth/facebook/')&&p!=='/api/auth/facebook/link')return facebookAuth(req,env,facebookDeps());
 if(p==='/api/auth/2fa/verify'&&m==='POST'){
  const rl=await limited(req,env,'2fa_verify',12,900);if(rl)return rl;
  const b=await json(req,3000),id=clean(b.challengeId,100),code=clean(b.code,40),ch=await env.DB.prepare('SELECT id,user_id,expires_at,attempts FROM auth_challenges WHERE id=?').bind(id).first();
  if(!ch||ch.expires_at<new Date().toISOString()||ch.attempts>=5)return err('Pedido de verificação expirado. Inicia sessão novamente.',401);
  const user=await env.DB.prepare("SELECT id,name,email,status,deletion_requested_at,deletion_due_at,totp_enabled,totp_secret,totp_recovery_hashes,account_type,active_profile_type FROM users WHERE id=?").bind(ch.user_id).first();
  if(!user||user.status!=='active'||!user.totp_enabled){await env.DB.prepare('DELETE FROM auth_challenges WHERE id=?').bind(id).run();return err('Não foi possível validar a conta.',401)}
  const checked=await verifyAccountCode(user,code,env);
  if(!checked.ok){const next=ch.attempts+1;await env.DB.prepare('UPDATE auth_challenges SET attempts=? WHERE id=?').bind(next,id).run();if(next>=5)await env.DB.prepare('DELETE FROM auth_challenges WHERE id=?').bind(id).run();return err('Código incorreto. Verifica o autenticador e tenta novamente.',401)}
  await env.DB.prepare('DELETE FROM auth_challenges WHERE id=?').bind(id).run();
  return out({user:{id:user.id,name:user.name,email:user.email,accountType:user.account_type||'personal',activeProfileType:user.active_profile_type||'personal',deletionRequestedAt:user.deletion_requested_at||null,deletionDueAt:user.deletion_due_at||null},...await session(user.id,env)});
 }
 if(p==='/api/auth/register'&&m==='POST'){const rl=await limited(req,env,'reg',8,3600);if(rl)return rl;const b=await json(req),name=clean(b.name,80),email=clean(b.email,254).toLowerCase(),password=typeof b.password==='string'?b.password:'',phone=clean(b.phone,20),accountType=b.accountType==='business'?'business':'personal';if(b.ageConfirmed!==true||b.termsAccepted!==true||b.termsVersion!==TERMS_VERSION)return err('Confirma que tens 18 anos ou mais e aceita a versão atual dos documentos.',400);const human=await verifyTurnstileForRequest(req,env,b.turnstileToken);if(!human.ok)return err('A verificação de segurança expirou ou não foi concluída. Confirma novamente.',403);if(name.length<2||!emailOk(email)||password.length<10)return err('Nome, email válido e palavra-passe com pelo menos 10 caracteres são obrigatórios.');if(phone&&!/^\+\d{7,15}$/.test(phone))return err('Número de telefone inválido.');const exists=await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();if(exists)return err('Email já registado.',409);const domainCheck=await emailDomainCanReceive(email);if(domainCheck===null)return err('Não foi possível verificar o domínio do email neste momento. Tenta novamente.',503);if(!domainCheck)return err('Este email não parece receber mensagens ou pertence a um serviço de email temporário. Usa um endereço real.',422);const id=uid(),salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=await passHash(password,salt);try{await env.DB.batch([env.DB.prepare('INSERT INTO users(id,name,email,password_hash,password_salt,account_type,active_profile_type) VALUES(?,?,?,?,?,?,?)').bind(id,name,email,hash,salt,accountType,accountType),env.DB.prepare('INSERT INTO profiles(user_id,phone,gender) VALUES(?,?,?)').bind(id,phone||null,['m','f'].includes(b.gender)?b.gender:null),...(PROVINCES.includes(b.province)?[env.DB.prepare('INSERT INTO buy_province(user_id,province) VALUES(?,?)').bind(id,b.province)]:[]),env.DB.prepare("INSERT INTO business_profiles(user_id,display_name) SELECT ?,? WHERE ?='business'").bind(id,name,accountType),env.DB.prepare('INSERT INTO wallets(user_id,available_coins) VALUES(?,10)').bind(id),env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) VALUES(?,?,'welcome_bonus',10,'signup',?,'posted')").bind(uid(),id,'welcome:'+id),env.DB.prepare("INSERT INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'terms',?,?,'signup'),(?,?,'privacy',?,?,'signup'),(?,?,'content_policy',?,?,'signup')").bind(uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString(),uid(),id,TERMS_VERSION,new Date().toISOString())])}catch{return err('Não foi possível criar a conta.',409)}return out({user:{id,name,email,accountType,activeProfileType:accountType},...await session(id,env)},201)}
 if(p==='/api/auth/login'&&m==='POST'){const rl=await limited(req,env,'login',10,900);if(rl)return rl;const b=await json(req),email=clean(b.email,254).toLowerCase(),password=typeof b.password==='string'?b.password:'';const ar=await limited(req,env,'login_email_'+(await digest(email)).slice(0,18),8,900);if(ar)return ar;const x=await env.DB.prepare("SELECT id,name,email,password_hash,password_salt,status,deletion_requested_at,deletion_due_at,totp_enabled,account_type,active_profile_type FROM users WHERE email=?").bind(email).first();if(!x||x.status!=='active'||!password||await passHash(password,x.password_salt)!==x.password_hash)return err('Email ou palavra-passe incorretos.',401);if(x.totp_enabled)return issueLoginChallenge(x.id,env);return out({user:{id:x.id,name:x.name,email:x.email,accountType:x.account_type||'personal',activeProfileType:x.active_profile_type||'personal',deletionRequestedAt:x.deletion_requested_at||null,deletionDueAt:x.deletion_due_at||null},...await session(x.id,env)})}
 if(p==='/api/auth/forgot'&&m==='POST'){const rl=await limited(req,env,'forgot',5,3600);if(rl)return rl;const b=await json(req,2000),email=clean(b.email,254).toLowerCase(),lang=['pt','en','fr','zh'].includes(b.lang)?b.lang:'pt';if(emailOk(email)){const x=await env.DB.prepare('SELECT id,name,status FROM users WHERE email=?').bind(email).first();if(x&&x.status==='active'){try{await createEmailActionCode(env,x.id,email,'password_reset',lang)}catch(e){if(e.message!=='email_code_cooldown'){console.error('Aquipay password reset email failed',e.message);return err('Não foi possível enviar o código agora. Tenta novamente mais tarde.',503)}}}}return out({ok:true})}
 if(p==='/api/auth/reset'&&m==='POST'){const rl=await limited(req,env,'reset',10,3600);if(rl)return rl;const b=await json(req,3000),email=clean(b.email,254).toLowerCase(),code=clean(b.code,6),pw=typeof b.password==='string'?b.password:'';if(!emailOk(email)||pw.length<10||pw.length>200)return err('Indica o email, o código e uma palavra-passe com pelo menos 10 caracteres.');const user=await env.DB.prepare("SELECT id,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE email=? AND status='active'").bind(email).first();if(!user)return err('Código inválido ou expirado. Solicita um novo código.',403);if(user.totp_enabled){const checked=await verifyAccountCode(user,b.totpCode,env);if(!checked.ok)return err('Código do autenticador obrigatório ou incorreto.',403)}if(!await verifyEmailActionCode(env,user.id,'password_reset',email,code))return err('Código inválido ou expirado. Solicita um novo código.',403);const salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=await passHash(pw,salt);await env.DB.batch([env.DB.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=? AND status=\'active\'').bind(hash,salt,user.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(user.id),env.DB.prepare('DELETE FROM password_resets WHERE user_id=?').bind(user.id)]);await sendEmailSecurityNotice(env,email,'A palavra-passe da tua conta AquiPay foi redefinida','A palavra-passe da tua conta AquiPay foi redefinida. Todas as sessões anteriores foram terminadas. Se não foste tu, contacta imediatamente o suporte.');return out({ok:true})}
 if(p==='/api/webhooks/didit'&&m==='POST'){
  if(!env.DIDIT_WEBHOOK_SECRET)return err('Webhook Didit não configurado.',503);
  const ts=Number(req.headers.get('x-timestamp')||0),sig=String(req.headers.get('x-signature-v2')||'').toLowerCase();
  if(!Number.isFinite(ts)||!ts||Math.abs(Date.now()/1000-ts)>300||!/^[a-f0-9]{64}$/.test(sig))return err('Assinatura ou data do webhook inválida.',401);
  let payload;try{payload=await req.json()}catch{return err('JSON inválido.',400)}
  const sortKeys=v=>Array.isArray(v)?v.map(sortKeys):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sortKeys(v[k])])):typeof v==='number'&&Number.isFinite(v)&&Number.isInteger(v)?Math.trunc(v):v;
  const canonical=JSON.stringify(sortKeys(payload));
  const key=await crypto.subtle.importKey('raw',enc.encode(env.DIDIT_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(canonical)));
  const expected=Array.from(mac,x=>x.toString(16).padStart(2,'0')).join('');
  let diff=expected.length^sig.length;for(let i=0;i<Math.max(expected.length,sig.length);i++)diff|=(expected.charCodeAt(i)||0)^(sig.charCodeAt(i)||0);
  if(diff!==0)return err('Assinatura do webhook inválida.',401);
  const sessionId=clean(payload.session_id||payload.sessionId||payload.session?.id,120);
  const status=clean(payload.status||payload.decision?.status,40);
  const event=clean(payload.webhook_type||payload.event||payload.type,80);
  if(!sessionId||!['Not Started','In Progress','Awaiting User','In Review','Approved','Declined','Resubmitted','Abandoned','Expired','Kyc Expired','Not Finished'].includes(status))return err('Evento Didit incompleto ou com estado inválido.',400);
  const row=await env.DB.prepare('SELECT user_id FROM identity_verifications WHERE session_id=?').bind(sessionId).first();
  if(!row)return out({ok:true,ignored:true});
  const eventKey=await digest(sessionId+':'+event+':'+status);
  const inserted=await env.DB.prepare('INSERT OR IGNORE INTO identity_webhook_events(event_key,session_id,event_type) VALUES(?,?,?)').bind(eventKey,sessionId,event||'status').run();
  if(!inserted.meta?.changes)return out({ok:true,duplicate:true});
  const now=new Date().toISOString();
  await env.DB.prepare('UPDATE identity_verifications SET status=?,updated_at=? WHERE session_id=?').bind(status,now,sessionId).run();
  if(status==='Approved')await env.DB.prepare('UPDATE users SET identity_verified_at=COALESCE(identity_verified_at,?) WHERE id=?').bind(now,row.user_id).run();
  return out({ok:true});
 }
 const wsPath=p==='/api/calls/ws'&&m==='GET';
 if(wsPath){
  if(req.headers.get('Upgrade')!=='websocket')return err('WebSocket necessário.',426);
  const ticket=clean(u.searchParams.get('ticket'),160);
  if(!ticket)return err('Bilhete inválido.',401);
  const hash=await digest(ticket),now=new Date().toISOString();
  // Atomic consume: only one concurrent WebSocket upgrade can claim a ticket.
  const row=await env.DB.prepare('DELETE FROM call_tickets WHERE token_hash=? AND expires_at>? RETURNING user_id,call_id').bind(hash,now).first();
  if(!row)return err('Bilhete expirado ou já utilizado.',401);
  if(row.call_id){
   const call=await env.DB.prepare('SELECT caller_id,callee_id,status FROM calls WHERE id=?').bind(row.call_id).first();
   if(!call||![call.caller_id,call.callee_id].includes(row.user_id)||!['ringing','active'].includes(call.status))return err('Chamada indisponível.',403);
  }
  const room=env.CALL_ROOMS.getByName(row.call_id||'user:'+row.user_id);
  const target=new URL('https://call-room/websocket');
  target.searchParams.set('userId',row.user_id);
  target.searchParams.set('roomType',row.call_id?'call':'user');
  return room.fetch(new Request(target,req));
 }
 const communityMedia=await communityImage(req,env);if(communityMedia)return communityMedia;
 const me=await current(req,env);if(!me)return err('Sessão inválida ou expirada.',401);
 if(p==='/api/community'||p.startsWith('/api/community/'))return handleCommunity(req,env,me,{out,uid,limited:consumeUserActionLimit,checkText:moderateTextWithAI,checkImage:analyseImage,push:(id,title,text)=>pushTo(env,id,'community',title,text).catch(e=>console.error('community push',e.message))});
if(p==='/api/auth/facebook/link'&&m==='POST')return facebookLink(req,env,me,facebookDeps());
{const rm=m==='GET'&&p.match(/^\/api\/perfil-resumo\/([\w-]+)$/);if(rm){const u=await env.DB.prepare("SELECT u.created_at,u.identity_verified_at,pr.city,pr.professions_json,pr.public_profile FROM users u LEFT JOIN profiles pr ON pr.user_id=u.id WHERE u.id=? AND u.status='active'").bind(rm[1]).first();
if(!u||await env.DB.prepare('SELECT 1 x FROM blocks WHERE (blocker_id=?1 AND blocked_id=?2) OR (blocker_id=?2 AND blocked_id=?1)').bind(me.id,rm[1]).first())return err('Perfil indisponível.',404);
if(!u.public_profile)return out({memberSince:u.created_at});
const r=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM profile_ratings WHERE target_user_id=?1) n,(SELECT ROUND(AVG(stars),1) FROM profile_ratings WHERE target_user_id=?1) a,(SELECT COUNT(*) FROM proposals WHERE status='completed' AND (sender_id=?1 OR receiver_id=?1)) c").bind(rm[1]).first();
let job='';try{const x=JSON.parse(u.professions_json||'[]')[0];job=typeof x==='string'?x:x?.name||''}catch{}
return out({memberSince:u.created_at,city:u.city||'',profession:job,verified:!!u.identity_verified_at,ratingCount:r.n,ratingAvg:r.a||0,completed:r.c});}}
if(p==='/api/convites'||p.startsWith('/api/convites/'))return handleReferrals(req,env,me);
if(p==='/api/admin/convites'||p.startsWith('/api/admin/convites/')){if(!isAdmin)return err('Acesso reservado à administração.',403);return referralAdmin(req,env,async(userId,title,text)=>{try{await env.DB.prepare('INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)').bind(uid(),userId,'referral',title,text,'{}',new Date().toISOString()).run()}catch(e){console.error('referral notify',e.message)}})}
if(p==='/api/contratacoes'||p.startsWith('/api/contratacoes/'))return handleHires(req,env,me,async(userId,title,text)=>{try{await env.DB.prepare('INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)').bind(uid(),userId,'hire',title,text,'{}',new Date().toISOString()).run();await pushTo(env,userId,'hire',title,text)}catch(e){console.error('hire notify',e.message)}});
if(p==='/api/admin/premios/fundo'&&m==='POST'){if(!isAdmin)return err('Acesso reservado à administração.',403);return setFund(req,env)}
if(p==='/api/top-semana'&&m==='GET')return out(await topSemana(env,me.id));
const auctionResponse=await handleAuctionRequest(req,env,me);if(auctionResponse)return auctionResponse;
const storeResponse=await handleStores(req,env,ctx,me,{out,uid,terms:TERMS_VERSION,limited:consumeUserActionLimit,paid:plusIsActive,checkText:moderateTextWithAI,checkImage:analyseImage,push:pushTo,monthStart:angolaPeriodStart('month'),freePosts:FREE_LIMITS.listingsPerMonth+(p.startsWith('/api/stores')?await extraSlots(env,me.id,angolaPeriodStart('month')):0)});if(storeResponse)return storeResponse;
if(p==='/api/terms/status'&&m==='GET'){
 const row=await env.DB.prepare("SELECT 1 accepted FROM terms_acceptances WHERE user_id=? AND document_key='terms' AND document_version=? LIMIT 1").bind(me.id,TERMS_VERSION).first();
 return out({accepted:!!row,version:TERMS_VERSION});
}
if(p==='/api/business-profile'&&m==='GET'){const profile=await env.DB.prepare('SELECT legal_name,display_name,tax_id,description,website,contact_email,contact_phone,verification_status,updated_at FROM business_profiles WHERE user_id=?').bind(me.id).first();return out({profile:profile?{legalName:profile.legal_name,displayName:profile.display_name,taxId:profile.tax_id,description:profile.description,website:profile.website,contactEmail:profile.contact_email,contactPhone:profile.contact_phone,verificationStatus:profile.verification_status,updatedAt:profile.updated_at}:null})}
if(p==='/api/profile/active'&&m==='PATCH'){const b=await json(req,1000),active=b.activeProfileType==='business'?'business':'personal';if(active==='business'){const company=await env.DB.prepare('SELECT 1 ok FROM business_profiles WHERE user_id=?').bind(me.id).first();if(!company)return err('Cria primeiro o teu perfil empresarial.',409)}await env.DB.prepare('UPDATE users SET active_profile_type=? WHERE id=?').bind(active,me.id).run();return out({ok:true,activeProfileType:active})}
if(p==='/api/business-profile'&&m==='POST'){const b=await json(req,6000),displayName=clean(b.displayName,100),legalName=clean(b.legalName,120),taxId=clean(b.taxId,40),description=clean(b.description,1500),website=clean(b.website,200),contactEmail=clean(b.contactEmail,254).toLowerCase(),contactPhone=clean(b.contactPhone,40);if(displayName.length<2)return err('Indica o nome público da empresa.');if(website&&!/^https:\/\//i.test(website))return err('O website deve começar por https://.');if(contactEmail&&!emailOk(contactEmail))return err('Indica um email de contacto válido.');const now=new Date().toISOString();await env.DB.prepare("INSERT INTO business_profiles(user_id,legal_name,display_name,tax_id,description,website,contact_email,contact_phone,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET legal_name=excluded.legal_name,display_name=excluded.display_name,tax_id=excluded.tax_id,description=excluded.description,website=excluded.website,contact_email=excluded.contact_email,contact_phone=excluded.contact_phone,updated_at=excluded.updated_at").bind(me.id,legalName,displayName,taxId,description,website,contactEmail,contactPhone,now).run();await env.DB.prepare("UPDATE users SET account_type='business',active_profile_type='business' WHERE id=?").bind(me.id).run();return out({ok:true,accountType:'business',verificationStatus:'unverified'})}
if(p==='/api/terms/accept'&&m==='POST'){
 const b=await json(req,1000);if(b.termsAccepted!==true||b.ageConfirmed!==true||b.termsVersion!==TERMS_VERSION)return err('Confirma a idade e a versão atual dos documentos.',400);
 const now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare("INSERT OR IGNORE INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'terms',?,?,'app')").bind(uid(),me.id,TERMS_VERSION,now),
  env.DB.prepare("INSERT OR IGNORE INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'privacy',?,?,'app')").bind(uid(),me.id,TERMS_VERSION,now),
  env.DB.prepare("INSERT OR IGNORE INTO terms_acceptances(id,user_id,document_key,document_version,accepted_at,source) VALUES(?,?,'content_policy',?,?,'app')").bind(uid(),me.id,TERMS_VERSION,now)
 ]);
 return out({ok:true,accepted:true,version:TERMS_VERSION,acceptedAt:now});
}
const adminEmails=String(env.ADMIN_EMAILS||env.ADMIN_EMAIL||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);const isAdmin=adminEmails.includes(String(me.email||'').trim().toLowerCase());
if(p==='/api/recharge'||p==='/api/recharge/join'||p==='/api/admin/recharge/send')return handleRecharge(req,env,me,isAdmin,p,{out,err,push:async(userId,title,text)=>{try{await env.DB.prepare('INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)').bind(uid(),userId,'recharge',title,text,'{}',new Date().toISOString()).run();await pushTo(env,userId,'recharge',title,text)}catch(e){console.error('recharge notify',e.message)}}});
 if(p==='/api/buy'||p.startsWith('/api/buy/'))return handleBuy(req,env,me,p,{out,err,uid,kick:()=>kickPush(env).catch(e=>console.error('buy queue',e?.message)),push:async(ids,kind,title,text,data)=>{const at=new Date().toISOString();for(let i=0;i<ids.length;i+=20){const part=ids.slice(i,i+20);try{await env.DB.batch(part.map(id=>env.DB.prepare('INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)').bind(uid(),id,kind,title,text,JSON.stringify(data),at)));await Promise.allSettled(part.map(id=>pushTo(env,id,kind,title,text,data)))}catch(e){console.error('buy notify',e.message)}}}});
 if(p==='/api/admin/listings'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare("SELECT l.id,l.owner_id,l.kind,l.title,l.description,l.price_minor,l.currency,l.city,l.province,l.country,l.status,l.created_at,l.updated_at,u.name owner_name,u.email owner_email FROM listings l JOIN users u ON u.id=l.owner_id ORDER BY l.created_at DESC LIMIT 200").all();
 return out({listings:rows.results||[]});
}
const adminListing=p.match(/^\/api\/admin\/listings\/([\w-]+)$/);
if(adminListing&&m==='DELETE'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const item=await env.DB.prepare('SELECT id,owner_id,title FROM listings WHERE id=?').bind(adminListing[1]).first();
 if(!item)return err('Publicação não encontrada.',404);
 const now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare("UPDATE listings SET status='removed',updated_at=? WHERE id=?").bind(now,item.id),
  env.DB.prepare("INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)").bind(uid(),me.id,'listing_remove','listing',item.id,'Removido pela administração',JSON.stringify({ownerId:item.owner_id,title:item.title}))
 ]);
 return out({ok:true,id:item.id,status:'removed'});
}

if(p==='/api/admin/moderation/rules'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare('SELECT id,category,rule_type,pattern,decision,active,created_at,updated_at FROM moderation_rule_entries ORDER BY category,rule_type,pattern').all();
 return out({rules:rows.results||[]});
}
if(p==='/api/admin/moderation/rules'&&m==='POST'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const b=await json(req,2000),categories=['gambling','adult','fraud','drugs','weapons','alcohol_tobacco','external_link','other'],types=['word','phrase','domain'],decisions=['review','block'],category=String(b.category||''),ruleType=String(b.ruleType||''),pattern=clean(b.pattern,120).toLowerCase(),decision=String(b.decision||'review'),reason=clean(b.reason,500);
 if(!categories.includes(category)||!types.includes(ruleType)||!decisions.includes(decision)||pattern.length<2||!reason)return err('Regra inválida. Indica categoria, tipo, padrão, decisão e motivo.',400);
 if(ruleType==='domain'&&!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(pattern))return err('Indica um domínio válido, sem protocolo ou caminho.',400);
 const id=uid(),now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare('INSERT INTO moderation_rule_entries(id,category,rule_type,pattern,decision,active,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?)').bind(id,category,ruleType,pattern,decision,now,now),
  env.DB.prepare('INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(uid(),me.id,'rule_create','moderation_rule',id,reason,JSON.stringify({category,ruleType,pattern,decision}))
 ]);
 return out({ok:true,id},201);
}
if(p==='/api/admin/moderation/media'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare("SELECT mm.id,mm.owner_id,mm.context_type,mm.context_id,mm.content_type,mm.decision,mm.category,mm.reason,mm.layer,mm.confidence,mm.created_at,u.name owner_name,u.email owner_email FROM media_moderation mm JOIN users u ON u.id=mm.owner_id WHERE mm.status='pending' ORDER BY CASE WHEN mm.category IN ('child_safety','safety_priority') THEN 0 ELSE 1 END,mm.created_at ASC LIMIT 100").all();
 return out({items:rows.results||[]});
}
const mediaContent=p.match(/^\/api\/admin\/moderation\/media\/([\w-]+)\/content$/);
if(mediaContent&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const item=await env.DB.prepare("SELECT object_key,content_type FROM media_moderation WHERE id=? AND status='pending'").bind(mediaContent[1]).first();
 if(!item)return err('Ficheiro não encontrado ou já decidido.',404);
 const object=await env.MEDIA.get(item.object_key);if(!object)return err('Ficheiro indisponível.',404);
 return new Response(object.body,{headers:{'content-type':item.content_type,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}
const mediaDecision=p.match(/^\/api\/admin\/moderation\/media\/([\w-]+)$/);
if(mediaDecision&&m==='PATCH'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const b=await json(req,1200),action=String(b.action||''),reason=clean(b.reason,500);
 if(!['approve','remove'].includes(action)||reason.length<8)return err('Decisão inválida.');
 const item=await env.DB.prepare("SELECT * FROM media_moderation WHERE id=? AND status='pending'").bind(mediaDecision[1]).first();
 if(!item)return err('Imagem não encontrada ou já decidida.',404);
 const status=action==='approve'?'approved':'removed',now=new Date().toISOString();
 let previousAvatarKey=null;
 if(action==='approve'&&item.context_type==='avatar'){
  const previous=await env.DB.prepare('SELECT avatar_key FROM profiles WHERE user_id=?').bind(item.owner_id).first();
  previousAvatarKey=previous?.avatar_key||null;
 }
 const statements=[
  env.DB.prepare("UPDATE media_moderation SET status=?,reviewed_by=?,reviewed_at=?,reason=? WHERE id=? AND status='pending'").bind(status,me.id,now,reason,item.id),
  env.DB.prepare('INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(uid(),me.id,'media_'+action,'media',item.id,reason,JSON.stringify({contextType:item.context_type,contextId:item.context_id}))
 ];
 if(action==='approve'){
  if(item.context_type==='avatar')statements.push(env.DB.prepare('UPDATE profiles SET avatar_key=?,updated_at=? WHERE user_id=?').bind(item.object_key,now,item.owner_id));
  if(item.context_type==='portfolio'){const meta=JSON.parse(item.metadata_json||'{}');statements.push(env.DB.prepare('INSERT OR IGNORE INTO portfolio_items(id,user_id,title,description,original_name,content_type,object_key,size_bytes) VALUES(?,?,?,?,?,?,?,?)').bind(item.context_id,item.owner_id,meta.title||'Trabalho',meta.description||'',meta.original_name||'trabalho',item.content_type,item.object_key,Number(meta.size_bytes||0)));}
  if(item.context_type==='document'){const meta=JSON.parse(item.metadata_json||'{}');statements.push(env.DB.prepare('INSERT INTO documents(id,user_id,category,original_name,content_type,object_key,size_bytes,is_public) VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(id) DO UPDATE SET is_public=1,category=excluded.category,original_name=excluded.original_name,content_type=excluded.content_type,object_key=excluded.object_key,size_bytes=excluded.size_bytes').bind(item.context_id,item.owner_id,meta.category||'portfolio',meta.original_name||'documento',item.content_type,item.object_key,Number(meta.size_bytes||0)));}
 }
 await env.DB.batch(statements);
 if(action==='remove')await env.MEDIA.delete(item.object_key).catch(e=>console.error('media removal',e?.message));
 if(action==='approve'&&item.context_type==='avatar'&&previousAvatarKey&&previousAvatarKey!==item.object_key)await env.MEDIA.delete(previousAvatarKey).catch(e=>console.error('old avatar cleanup',e?.message));
 await notice(env,item.owner_id,'moderation_media',action==='approve'?'Ficheiro aprovado':'Ficheiro removido',reason,{url:'/'});
 return out({ok:true,status});
}
if(p==='/api/admin/moderation/metrics'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const [pending,decisions,appeals,actions]=await Promise.all([
  env.DB.prepare("SELECT COUNT(*) count FROM pending_moderation_items WHERE status='pending'").first(),
  env.DB.prepare("SELECT layer,decision,category,COUNT(*) count FROM moderation_decisions WHERE created_at>=datetime('now','-30 days') GROUP BY layer,decision,category ORDER BY count DESC LIMIT 50").all(),
  env.DB.prepare("SELECT status,COUNT(*) count FROM moderation_appeals WHERE created_at>=datetime('now','-30 days') GROUP BY status").all(),
  env.DB.prepare("SELECT COUNT(*) count FROM moderation_admin_audit WHERE created_at>=datetime('now','-30 days')").first()
 ]);
 return out({pendingCount:Number(pending?.count||0),decisions:decisions.results||[],appeals:appeals.results||[],adminActions30d:Number(actions?.count||0)});
}
if(p==='/api/admin/moderation/reports'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare("SELECT r.id,r.reporter_id,r.target_type,r.target_id,r.reason,r.details,r.status,r.created_at,u.name reporter_name,u.email reporter_email FROM (SELECT id,reporter_id,target_type,target_id,reason,details,status,created_at FROM user_content_reports UNION ALL SELECT id,reporter_id,target_type,target_id,reason,details,status,created_at FROM store_reports) r JOIN users u ON u.id=r.reporter_id WHERE r.status IN ('open','reviewing') ORDER BY CASE WHEN r.reason='child_safety' THEN 0 ELSE 1 END,r.created_at ASC LIMIT 100").all();
 return out({reports:rows.results||[]});
}
const moderationReport=p.match(/^\/api\/admin\/moderation\/reports\/([\w-]+)$/);
if(moderationReport&&m==='PATCH'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const b=await json(req,2000),status=String(b.status||''),reason=clean(b.reason,500),id=moderationReport[1];
 if(!['reviewing','closed'].includes(status)||reason.length<8)return err('Atualização inválida.');
 const shop=await env.DB.prepare('SELECT target_type,target_id FROM store_reports WHERE id=?').bind(id).first(),table=shop?'store_reports':'user_content_reports';
 const old=shop||await env.DB.prepare('SELECT id FROM user_content_reports WHERE id=?').bind(id).first();if(!old)return err('Denúncia não encontrada.',404);
 if(shop&&b.removeContent===true){if(shop.target_type==='store')await env.DB.prepare('DELETE FROM stores WHERE id=?').bind(shop.target_id).run();else await env.DB.prepare('DELETE FROM store_products WHERE id=?').bind(shop.target_id).run()}
 await env.DB.batch([env.DB.prepare('UPDATE '+table+' SET status=? WHERE id=?').bind(status,id),env.DB.prepare('INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason) VALUES(?,?,?,?,?,?)').bind(uid(),me.id,'report_'+status,'report',id,reason)]);
 return out({ok:true,status});
}
if(p==='/api/admin/moderation/queue'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare("SELECT p.id,p.owner_id,p.content_type,p.content_json,p.decision,p.reason,p.layer,p.created_at,u.name owner_name,u.email owner_email FROM pending_moderation_items p JOIN users u ON u.id=p.owner_id WHERE p.status='pending' ORDER BY p.created_at ASC LIMIT 100").all();
 return out({items:rows.results||[]});
}
if(p==='/api/admin/moderation/appeals'&&m==='GET'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const rows=await env.DB.prepare("SELECT a.id,a.user_id,a.decision_id,a.reason,a.status,a.resolution,a.created_at,u.name user_name,u.email user_email FROM moderation_appeals a JOIN users u ON u.id=a.user_id WHERE a.status IN ('open','reviewing') ORDER BY a.created_at ASC LIMIT 100").all();
 return out({appeals:rows.results||[]});
}
if(p==='/api/admin/moderation/decide'&&m==='POST'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const b=await json(req,4000),itemId=clean(b.itemId,80),action=String(b.action||''),reason=clean(b.reason,500);
 if(!itemId||!['approve','remove','warn','suspend','ban'].includes(action)||reason.length<8)return err('Decisão inválida. Indica ação e motivo detalhado.');
 const item=await env.DB.prepare("SELECT * FROM pending_moderation_items WHERE id=? AND status='pending'").bind(itemId).first();
 if(!item)return err('Item pendente não encontrado.',404);
 const now=new Date().toISOString(),decisionId=uid(),sanctionId=uid();
 const statements=[
  env.DB.prepare("UPDATE pending_moderation_items SET status=? WHERE id=? AND status='pending'").bind(action==='approve'?'approved':'removed',itemId),
  env.DB.prepare("INSERT INTO moderation_decisions(id,content_type,content_id,owner_id,decision,category,reason,layer,confidence) VALUES(?,?,?,?,?,?,?,?,?)").bind(decisionId,item.content_type,item.id,item.owner_id,action==='approve'?'publish':'remove','other',reason,'human_review',1),
  env.DB.prepare("INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)").bind(uid(),me.id,'moderation_'+action,'pending_item',itemId,reason,JSON.stringify({ownerId:item.owner_id,contentType:item.content_type}))
 ];
 if(action==='approve'||action==='remove'){const title=action==='approve'?'Conteúdo aprovado':'Conteúdo removido';statements.push(env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(uid(),item.owner_id,'moderation',title,reason,JSON.stringify({itemId,decisionId,appealAvailable:action==='remove',url:action==='remove'?'/moderation-appeals':'/'}),now));}
 if(action==='warn'||action==='suspend'||action==='ban'){
  const sanctionType=action==='warn'?'warning':action==='suspend'?'temporary_suspension':'permanent_ban';
  const ends=action==='suspend'?new Date(Date.now()+7*86400000).toISOString():null;
  statements.push(env.DB.prepare('INSERT INTO user_sanctions(id,user_id,sanction_type,reason,related_content_type,related_content_id,starts_at,ends_at,created_by) VALUES(?,?,?,?,?,?,?,?,?)').bind(sanctionId,item.owner_id,sanctionType,reason,item.content_type,item.id,now,ends,me.id));
  statements.push(env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(uid(),item.owner_id,'moderation','Decisão de moderação',reason,JSON.stringify({itemId,decisionId,appealAvailable:true,url:'/moderation-appeals'}),now));
 }
 if(action==='approve'&&item.content_type==='listing'){
  let content;try{content=JSON.parse(item.content_json||'{}')}catch{return err('Anúncio pendente inválido.',409)}
  statements.push(env.DB.prepare("INSERT OR IGNORE INTO listings(id,owner_id,kind,title,description,price_minor,currency,city,province,country,work_mode,reach) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(item.id,item.owner_id,content.kind,content.title,content.description,content.priceMinor??null,content.currency||'AOA',content.city||'',content.province||'',content.country||'AO',content.workMode||'onsite',content.reach||'local'));
 }
 if(action==='approve'&&item.content_type==='message'){
  let content;try{content=JSON.parse(item.content_json||'{}')}catch{return err('Mensagem pendente inválida.',409)}
  const conversation=await env.DB.prepare('SELECT id,participant_a,participant_b FROM conversations WHERE id=? AND (participant_a=? OR participant_b=?)').bind(content.conversationId,item.owner_id,item.owner_id).first();
  if(!conversation||![conversation.participant_a,conversation.participant_b].includes(content.recipientId))return err('A conversa associada já não existe.',409);
  statements.push(env.DB.prepare('INSERT OR IGNORE INTO messages(id,conversation_id,sender_id,body) VALUES(?,?,?,?)').bind(item.id,content.conversationId,item.owner_id,content.body));
  statements.push(env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(uid(),content.recipientId,'message','Nova mensagem','Recebeste uma mensagem que aguardava revisão.',JSON.stringify({conversationId:content.conversationId}),now));
 }
 if(action==='approve'&&item.content_type==='proposal'){
  let content;try{content=JSON.parse(item.content_json||'{}')}catch{return err('Proposta pendente inválida.',409)}
  const listing=await env.DB.prepare('SELECT owner_id,currency FROM listings WHERE id=?').bind(content.listingId).first();
  if(!listing)return err('O anúncio associado já não existe; não foi possível aprovar.',409);
  const conversationId=uid();statements.push(env.DB.prepare("INSERT OR IGNORE INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) VALUES(?,?,?,?,?,?,?,?)").bind(item.id,content.listingId,item.owner_id,listing.owner_id,content.message,content.priceMinor??null,content.currency||listing.currency||'AOA',content.deliveryDays??null));statements.push(env.DB.prepare('INSERT OR IGNORE INTO conversations(id,proposal_id,participant_a,participant_b) VALUES(?,?,?,?)').bind(conversationId,item.id,item.owner_id,listing.owner_id));statements.push(env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(uid(),listing.owner_id,'proposal','Nova proposta', 'Uma proposta que aguardava revisão foi aprovada.',JSON.stringify({proposalId:item.id,conversationId}),now));
 }
 await env.DB.batch(statements);
 return out({ok:true,action,itemId,decisionId});
}
if(p==='/api/admin/moderation/appeals/resolve'&&m==='POST'){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const b=await json(req,3000),appealId=clean(b.appealId,80),status=String(b.status||''),resolution=clean(b.resolution,500);
 if(!appealId||!['accepted','rejected'].includes(status)||resolution.length<8)return err('Resolução inválida.');
 const appeal=await env.DB.prepare("SELECT * FROM moderation_appeals WHERE id=? AND status IN ('open','reviewing')").bind(appealId).first();
 if(!appeal)return err('Recurso não encontrado.',404);
 const appealedDecision=appeal.decision_id?await env.DB.prepare('SELECT content_id FROM moderation_decisions WHERE id=? AND owner_id=?').bind(appeal.decision_id,appeal.user_id).first():null;
 const now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare('UPDATE moderation_appeals SET status=?,resolution=?,resolved_at=? WHERE id=?').bind(status,resolution,now,appealId),
  ...(status==='accepted'&&appealedDecision?[env.DB.prepare("UPDATE user_sanctions SET ends_at=? WHERE user_id=? AND related_content_id=? AND sanction_type IN ('temporary_suspension','permanent_ban') AND (ends_at IS NULL OR ends_at>?)").bind(now,appeal.user_id,appealedDecision.content_id,now),env.DB.prepare("UPDATE moderation_decisions SET decision='review',reason='Recurso aceite; encaminhado novamente para revisão humana.' WHERE id=?").bind(appeal.decision_id),env.DB.prepare("UPDATE pending_moderation_items SET status='pending',decision='review',layer='appeal',reason='Recurso aceite; requer nova revisão humana.' WHERE id=? AND status='removed'").bind(appealedDecision.content_id)]:[]),
  env.DB.prepare("INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason) VALUES(?,?,?,?,?,?)").bind(uid(),me.id,'appeal_'+status,'appeal',appealId,resolution),
  env.DB.prepare("INSERT INTO notifications(id,user_id,kind,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(uid(),appeal.user_id,'moderation_appeal','Recurso analisado',resolution,JSON.stringify({appealId,status}),now)
 ]);
 return out({ok:true,status});
}
if(p==='/api/moderation/appeals'&&m==='GET'){
 const rows=await env.DB.prepare("SELECT id,decision_id,reason,status,resolution,created_at,resolved_at FROM moderation_appeals WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(me.id).all();
 const sanctions=await env.DB.prepare("SELECT id,sanction_type,reason,starts_at,ends_at,created_at FROM user_sanctions WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(me.id).all();
 const decisions=await env.DB.prepare("SELECT id,content_type,content_id,decision,category,reason,layer,created_at FROM moderation_decisions WHERE owner_id=? AND decision IN ('block','remove') ORDER BY created_at DESC LIMIT 50").bind(me.id).all();
 return out({appeals:rows.results||[],sanctions:sanctions.results||[],decisions:decisions.results||[]});
}
if(p==='/api/moderation/appeals'&&m==='POST'){
 const b=await json(req,2000),decisionId=clean(b.decisionId,80),reason=clean(b.reason,1000);
 if(!decisionId||reason.length<15)return err('Explica o motivo do recurso (mínimo de 15 caracteres).');
 const decision=await env.DB.prepare("SELECT id FROM moderation_decisions WHERE id=? AND owner_id=? AND decision IN ('block','remove')").bind(decisionId,me.id).first();
 if(!decision)return err('Decisão não encontrada ou não elegível para recurso.',404);
 const existing=await env.DB.prepare('SELECT id FROM moderation_appeals WHERE decision_id=? AND user_id=?').bind(decisionId,me.id).first();
 if(existing)return err('Já existe um recurso para esta decisão.',409);
 const appealId=uid(),now=new Date().toISOString();
 await env.DB.prepare("INSERT INTO moderation_appeals(id,user_id,decision_id,reason,status,created_at) VALUES(?,?,?,?,'open',?)").bind(appealId,me.id,decisionId,reason,now).run();
 return out({ok:true,appealId,status:'open'},201);
}
const moderationRule=p.match(/^\/api\/admin\/moderation\/rules\/([\w-]+)$/);
if(moderationRule&&(m==='PATCH'||m==='DELETE')){
 if(!isAdmin)return err('Acesso reservado à equipa autorizada.',403);
 const id=moderationRule[1],old=await env.DB.prepare('SELECT * FROM moderation_rule_entries WHERE id=?').bind(id).first();
 if(!old)return err('Regra não encontrada.',404);
 const b=m==='PATCH'?await json(req,2000):{},reason=clean(b.reason,500)|| (m==='DELETE'?'Regra desativada pela equipa.':'Regra atualizada pela equipa.');
 if(m==='DELETE'){
  await env.DB.batch([
   env.DB.prepare("UPDATE moderation_rule_entries SET active=0,updated_at=? WHERE id=?").bind(new Date().toISOString(),id),
   env.DB.prepare('INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(uid(),me.id,'rule_disable','moderation_rule',id,reason,'{}')
  ]);
  return out({ok:true,active:false});
 }
 const decision=b.decision===undefined?old.decision:String(b.decision),active=b.active===undefined?old.active:(b.active?1:0),pattern=b.pattern===undefined?old.pattern:clean(b.pattern,120).toLowerCase();
 if(!['review','block'].includes(decision)||pattern.length<2)return err('Alteração de regra inválida.',400);if(old.rule_type==='domain'&&!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(pattern))return err('Indica um domínio válido, sem protocolo ou caminho.',400);
 await env.DB.batch([
  env.DB.prepare('UPDATE moderation_rule_entries SET pattern=?,decision=?,active=?,updated_at=? WHERE id=?').bind(pattern,decision,active,new Date().toISOString(),id),
  env.DB.prepare('INSERT INTO moderation_admin_audit(id,admin_user_id,action,target_type,target_id,reason,metadata_json) VALUES(?,?,?,?,?,?,?)').bind(uid(),me.id,'rule_update','moderation_rule',id,reason,JSON.stringify({before:{pattern:old.pattern,decision:old.decision,active:old.active},after:{pattern,decision,active}}))
 ]);
 return out({ok:true,id,pattern,decision,active});
}

const ensureSubscriptionPlans=async()=>{await env.DB.prepare("CREATE TABLE IF NOT EXISTS subscription_plan_settings (plan_id TEXT PRIMARY KEY,active INTEGER NOT NULL DEFAULT 1,promo_text TEXT NOT NULL DEFAULT '',updated_at TEXT NOT NULL)").run();const now=new Date().toISOString();await env.DB.prepare("INSERT OR IGNORE INTO subscription_plan_settings(plan_id,active,promo_text,updated_at) VALUES('start_monthly',1,?,?)").bind('Primeiro mês por US$ 2; depois US$ 8/mês. Renovação automática; cancela no Google Play.',now).run();await env.DB.prepare("UPDATE subscription_plan_settings SET promo_text=?,updated_at=? WHERE plan_id='start_monthly' AND promo_text=''").bind('Primeiro mês por US$ 2; depois US$ 8/mês. Renovação automática; cancela no Google Play.',now).run()};
if(p==='/api/plans'&&m==='GET'){await ensureSubscriptionPlans();const rows=await env.DB.prepare("SELECT plan_id,active,promo_text FROM subscription_plan_settings WHERE active=1 AND plan_id='start_monthly'").all();return out({plans:rows.results||[]})}
if(p==='/api/admin/plans'||p.startsWith('/api/admin/plans/')){if(!isAdmin)return err('Acesso reservado à administração.',403);await ensureSubscriptionPlans();if(p==='/api/admin/plans'&&m==='GET'){const rows=await env.DB.prepare("SELECT plan_id,active,promo_text FROM subscription_plan_settings WHERE plan_id='start_monthly'").all();return out({plans:rows.results||[]})}const planId=p.startsWith('/api/admin/plans/')?p.slice('/api/admin/plans/'.length):'';if(planId&&m==='PATCH'){if(!['start_monthly'].includes(planId))return err('Plano inválido.');const b=await json(req,1000);if(typeof b.active!=='boolean'||typeof b.promoText!=='string'||b.promoText.length>120)return err('Dados do plano inválidos.');await env.DB.prepare("UPDATE subscription_plan_settings SET active=?,promo_text=?,updated_at=? WHERE plan_id=?").bind(b.active?1:0,clean(b.promoText,120),new Date().toISOString(),planId).run();return out({ok:true})}return err('Operação de administração inválida.',405)}
if(p==='/api/gifts'&&m==='GET'){await env.DB.prepare("CREATE TABLE IF NOT EXISTS gift_offers (id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL,tag TEXT NOT NULL DEFAULT 'Oferta AquiPay',package_coins INTEGER NOT NULL DEFAULT 0,starts_at TEXT,ends_at TEXT,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)").run();const now=new Date().toISOString(),rows=await env.DB.prepare("SELECT id,title,description,tag,package_coins,starts_at,ends_at,active FROM gift_offers WHERE active=1 AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?) ORDER BY created_at DESC").bind(now,now).all();return out({gifts:rows.results||[],admin:isAdmin})}
if(p==='/api/admin/gifts'||p.startsWith('/api/admin/gifts/')){if(!isAdmin)return err('Acesso reservado à administração.',403);await env.DB.prepare("CREATE TABLE IF NOT EXISTS gift_offers (id TEXT PRIMARY KEY,title TEXT NOT NULL,description TEXT NOT NULL,tag TEXT NOT NULL DEFAULT 'Oferta AquiPay',package_coins INTEGER NOT NULL DEFAULT 0,starts_at TEXT,ends_at TEXT,active INTEGER NOT NULL DEFAULT 1,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)").run();if(p==='/api/admin/gifts'&&m==='GET'){const rows=await env.DB.prepare('SELECT * FROM gift_offers ORDER BY created_at DESC').all();return out({gifts:rows.results||[]})}if(p==='/api/admin/gifts'&&m==='POST'){const b=await json(req,4000),title=clean(b.title,80),description=clean(b.description,500),tag=clean(b.tag,30)||'Oferta AquiPay',coins=Number(b.packageCoins||0),allowed=[0,5,10,50,110,240,650];if(!title||!description||!allowed.includes(coins))return err('Dados da oferta inválidos.');const parseDate=v=>{if(!v)return null;const d=new Date(v);return Number.isNaN(d.getTime())?null:d.toISOString()};const starts=parseDate(b.startsAt),ends=parseDate(b.endsAt);if((b.startsAt&&!starts)||(b.endsAt&&!ends)||(starts&&ends&&ends<=starts))return err('Período da oferta inválido.');const id=uid(),now=new Date().toISOString();await env.DB.prepare('INSERT INTO gift_offers(id,title,description,tag,package_coins,starts_at,ends_at,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,1,?,?)').bind(id,title,description,tag,coins,starts,ends,now,now).run();return out({ok:true,id},201)}const giftId=p.startsWith('/api/admin/gifts/')?p.slice('/api/admin/gifts/'.length):'';if(giftId&&m==='PATCH'){const b=await json(req,2000),active=b.active===true?1:b.active===false?0:null;if(active===null)return err('Estado inválido.');const r=await env.DB.prepare('UPDATE gift_offers SET active=?,updated_at=? WHERE id=?').bind(active,new Date().toISOString(),giftId).run();return r.meta?.changes?out({ok:true}):err('Oferta não encontrada.',404)}if(giftId&&m==='DELETE'){const r=await env.DB.prepare('DELETE FROM gift_offers WHERE id=?').bind(giftId).run();return r.meta?.changes?out({ok:true}):err('Oferta não encontrada.',404)}return err('Operação de administração inválida.',405)}

if(p==='/api/oauth/connections'&&m==='GET'){
 const rows=await env.DB.prepare("SELECT c.client_id,c.client_name,t.scopes,MIN(t.created_at) connected_at,MAX(t.last_used_at) last_used_at FROM oauth_tokens t JOIN oauth_clients c ON c.client_id=t.client_id WHERE t.user_id=? AND t.revoked_at IS NULL AND t.refresh_expires_at>? GROUP BY c.client_id,c.client_name,t.scopes ORDER BY connected_at DESC").bind(me.id,new Date().toISOString()).all();
 return out({connections:rows.results||[]});
}
const oauthConnection=p.match(new RegExp("^/api/oauth/connections/([a-f0-9-]+)$","i"));
if(oauthConnection&&m==='DELETE'){
 const clientId=oauthConnection[1],now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare("UPDATE oauth_tokens SET revoked_at=? WHERE user_id=? AND client_id=? AND revoked_at IS NULL").bind(now,me.id,clientId),
  env.DB.prepare("DELETE FROM oauth_consents WHERE user_id=? AND client_id=?").bind(me.id,clientId)
 ]);
 return out({ok:true});
}

 if(p==='/api/me/deactivate'&&m==='POST'){const now=new Date().toISOString(),profile=await env.DB.prepare('SELECT public_profile FROM profiles WHERE user_id=?').bind(me.id).first(),active=await env.DB.prepare("SELECT id FROM listings WHERE owner_id=? AND status='active'").bind(me.id).all(),pausedListingIds=(active.results||[]).map(x=>x.id),data=JSON.stringify({publicProfile:profile?.public_profile!==0,pausedListingIds});await env.DB.batch([env.DB.prepare('UPDATE profiles SET public_profile=0,updated_at=? WHERE user_id=?').bind(now,me.id),env.DB.prepare("UPDATE listings SET status='paused',updated_at=? WHERE owner_id=? AND status='active'").bind(now,me.id),env.DB.prepare("INSERT OR REPLACE INTO notifications(id,user_id,kind,title,body,data_json,read_at) VALUES(?,?,?,?,?,?,?)").bind('deactivated-'+me.id,me.id,'account_deactivated','Conta desativada','A tua conta está temporariamente desativada.',data,now)]);return out({ok:true,deactivated:true})}
 if(p==='/api/me/reactivate'&&m==='POST'){const marker=await env.DB.prepare("SELECT data_json FROM notifications WHERE user_id=? AND kind='account_deactivated' LIMIT 1").bind(me.id).first();let saved={publicProfile:true,pausedListingIds:[]};try{saved={...saved,...JSON.parse(marker?.data_json||'{}')}}catch{}const publicProfile=typeof saved.publicProfile==='boolean'?saved.publicProfile:true,ids=Array.isArray(saved.pausedListingIds)?saved.pausedListingIds.filter(x=>typeof x==='string'&&x.length<=80).slice(0,500):[],now=new Date().toISOString(),statements=[env.DB.prepare('UPDATE profiles SET public_profile=?,updated_at=? WHERE user_id=?').bind(publicProfile?1:0,now,me.id),...ids.map(id=>env.DB.prepare("UPDATE listings SET status='active',updated_at=? WHERE id=? AND owner_id=? AND status='paused'").bind(now,id,me.id)),env.DB.prepare("DELETE FROM notifications WHERE user_id=? AND kind='account_deactivated'").bind(me.id)];await env.DB.batch(statements);return out({ok:true,deactivated:false,publicProfile,reactivatedListings:ids.length})}
const activeSanction=await env.DB.prepare("SELECT sanction_type,ends_at FROM user_sanctions WHERE user_id=? AND sanction_type IN ('temporary_suspension','permanent_ban') AND (ends_at IS NULL OR ends_at>?) ORDER BY created_at DESC LIMIT 1").bind(me.id,new Date().toISOString()).first();
if(activeSanction&&m!=='GET'&&p!=='/api/moderation/appeals'&&!(p==='/api/auth/logout'&&m==='POST'))return err('A tua conta está temporariamente limitada por uma decisão de moderação. Podes consultar a decisão e apresentar recurso.',423);
const accountDeactivated=await env.DB.prepare("SELECT 1 active FROM notifications WHERE user_id=? AND kind='account_deactivated' LIMIT 1").bind(me.id).first();if(accountDeactivated&&m!=='GET'&&!(p==='/api/me/reactivate'&&m==='POST')&&!(p==='/api/auth/logout'&&m==='POST'))return err('A tua conta está desativada. Reativa-a para voltar a utilizar o AquiPay.',423);
if(me.deletion_requested_at&&!(p==='/api/me/deletion'&&m==='GET')&&!(p==='/api/me/deletion/cancel'&&m==='POST')&&!(p==='/api/auth/logout'&&m==='POST'))return err('Esta conta está marcada para eliminação. Cancela o pedido para voltar a utilizá-la.',423);
if(p==='/api/calls/ice'&&m==='GET'){
 if(!env.CALL_TURN_KEY_ID||!env.CALL_TURN_KEY_SECRET)return out({iceServers:[{urls:['stun:stun.cloudflare.com:3478']}]});
 const response=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(env.CALL_TURN_KEY_ID)+'/credentials/generate-ice-servers',{method:'POST',headers:{authorization:'Bearer '+env.CALL_TURN_KEY_SECRET,'content-type':'application/json'},body:JSON.stringify({ttl:3600}),signal:AbortSignal.timeout(8000)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!Array.isArray(data.iceServers))return err('Não foi possível preparar a ligação de voz/vídeo.',503);
 return out({iceServers:data.iceServers});
}
if(p==='/api/billing/google/verify'&&m==='POST'){
 const input=await req.clone().json().catch(()=>({}));
 const previous=['plus','start'].includes(input.type)?await env.DB.prepare('SELECT product_id,expires_at FROM user_subscriptions WHERE user_id=?').bind(me.id).first():null;
 const billingResponse=await handleGooglePlayBilling(req,env,me,d=>referralPurchase(env,me.id,d));
 if(billingResponse.ok){
  try{
   const result=await billingResponse.clone().json().catch(()=>({}));
   if(input.type==='coins'&&result.credited===true){
    await notice(env,me.id,'payment','Compra confirmada','A tua compra foi confirmada e as moedas foram adicionadas à tua carteira.',{url:'/'});
   }else if(['plus','start'].includes(input.type)&&result.plusActive===true&&(!previous||previous.product_id!==input.productId||previous.expires_at!==result.expiresAt)){
    const planName=input.type==='start'?'Start':'Plus',expiry=new Date(result.expiresAt).toLocaleDateString('pt-AO',{timeZone:'Africa/Luanda'});
    await notice(env,me.id,'plan',`Plano ${planName} ativado`,`A tua subscrição foi confirmada e está ativa até ${expiry}.`,{url:'/'});
   }
  }catch(e){console.error('billing notification failed',e)}
 }
 return billingResponse;
}

 if(p==='/api/calls/realtime-ticket'&&m==='POST'){
  const rate=await limitedAccountAction(env,me.id,'call-realtime-ticket',5,60);if(rate)return rate;
  const ticket=b64(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare('INSERT INTO call_tickets(token_hash,user_id,call_id,expires_at) VALUES(?,?,NULL,?)').bind(await digest(ticket),me.id,new Date(Date.now()+60000).toISOString()).run();
  return out({ticket,expiresIn:60},201);
 }
 if(p==='/api/calls'&&m==='POST'){
  const rate=await limitedAccountAction(env,me.id,'call-create',5,60);if(rate)return rate;
  const b=await json(req,3000),conversationId=clean(b.conversationId,80),type=b.type==='video'?'video':'voice';
  const c=await env.DB.prepare('SELECT id,participant_a,participant_b FROM conversations WHERE id=? AND (participant_a=? OR participant_b=?)').bind(conversationId,me.id,me.id).first();
  if(!c)return err('Conversa não encontrada.',404);
  const calleeId=c.participant_a===me.id?c.participant_b:c.participant_a;
  const callee=await env.DB.prepare("SELECT id,name FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(calleeId).first();
  if(!callee)return err('Este utilizador não está disponível.',404);
  const id=uid(),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO calls(id,conversation_id,caller_id,callee_id,call_type,status,created_at) VALUES(?,?,?,?,?,'ringing',?)").bind(id,conversationId,me.id,calleeId,type,now).run();
  const data={callId:id,callType:type,conversationId,url:'/?call='+encodeURIComponent(id)};
  await notice(env,calleeId,'call',type==='video'?'Chamada de vídeo recebida':'Chamada de voz recebida',me.name+' está a ligar-te.',data);
  try{const room=env.CALL_ROOMS.getByName('user:'+calleeId);await room.fetch(new Request('https://call-room/broadcast',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'incoming-call',callId:id,callType:type,conversationId,callerId:me.id,callerName:me.name})}))}catch(e){console.error('call notify',e)}
  return out({ok:true,callId:id,callType:type,calleeName:callee.name},201);
 }
 const callMatch=p.match(/^\/api\/calls\/([\w-]+)(?:\/(answer|decline|end|ticket))?$/);
 if(callMatch){
  const id=callMatch[1],action=callMatch[2]||'';
  const call=await env.DB.prepare('SELECT id,conversation_id,caller_id,callee_id,call_type,status FROM calls WHERE id=? AND (caller_id=? OR callee_id=?)').bind(id,me.id,me.id).first();
  if(!call)return err('Chamada não encontrada.',404);
  if(m==='GET'&&!action){const other=await env.DB.prepare('SELECT name FROM users WHERE id=?').bind(call.caller_id===me.id?call.callee_id:call.caller_id).first();return out({call:{...call,otherName:other?.name||'Utilizador'}})}
  if(m==='POST'&&action==='ticket'){
   const rate=await limitedAccountAction(env,me.id,'call-ticket',10,60);if(rate)return rate;
   if(!['ringing','active'].includes(call.status))return err('Esta chamada já terminou.',409);
   const ticket=b64(crypto.getRandomValues(new Uint8Array(32)));
   await env.DB.prepare('INSERT INTO call_tickets(token_hash,user_id,call_id,expires_at) VALUES(?,?,?,?)').bind(await digest(ticket),me.id,id,new Date(Date.now()+60000).toISOString()).run();
   return out({ticket,expiresIn:60},201);
  }
  if(m==='POST'&&action==='answer'){
   if(me.id!==call.callee_id||call.status!=='ringing')return err('Esta chamada já não pode ser atendida.',409);
   const changed=await env.DB.prepare("UPDATE calls SET status='active',answered_at=? WHERE id=? AND callee_id=? AND status='ringing' RETURNING id").bind(new Date().toISOString(),id,me.id).first();
   if(!changed)return err('Esta chamada já foi atendida ou terminou.',409);
   await notice(env,call.caller_id,'call','Chamada atendida','A tua chamada foi atendida.',{callId:id,callType:call.call_type,url:'/?call='+id});
   return out({ok:true,status:'active'});
  }
  if(m==='POST'&&(action==='decline'||action==='end')){
   if(!['ringing','active'].includes(call.status))return out({ok:true,status:call.status});
   const nextStatus=action==='decline'?'declined':'ended';
   const changed=await env.DB.prepare("UPDATE calls SET status=?,ended_at=? WHERE id=? AND status IN ('ringing','active') AND (caller_id=? OR callee_id=?) RETURNING id").bind(nextStatus,new Date().toISOString(),id,me.id,me.id).first();
   if(!changed){const latest=await env.DB.prepare('SELECT status FROM calls WHERE id=?').bind(id).first();return out({ok:true,status:latest?.status||call.status});}
   const other=call.caller_id===me.id?call.callee_id:call.caller_id;
   await notice(env,other,'call',action==='decline'?'Chamada recusada':'Chamada terminada',action==='decline'?'A tua chamada foi recusada.':'A chamada terminou.',{callId:id,callType:call.call_type,url:'/'});
   try{const room=env.CALL_ROOMS.getByName(id);await room.fetch(new Request('https://call-room/broadcast',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'call-ended',by:me.id})}))}catch{}
   return out({ok:true,status:action==='decline'?'declined':'ended'});
  }
 }

// Correspondência de contactos: os números recebidos são usados apenas em memória e nunca são guardados.
if(p==='/api/contacts/match'&&m==='POST'){
 const rl=await limited(req,env,'contacts_match',8,3600);if(rl)return rl;
 const b=await json(req,120000),contacts=Array.isArray(b.contacts)?b.contacts.slice(0,500):[];
 if(!contacts.length)return out({users:[]});
 const normalizePhone=value=>{let n=String(value||'').replace(/[^0-9]/g,'');if(n.startsWith('00'))n=n.slice(2);if(n.length===9)n='244'+n;else if(n.length===10&&n.startsWith('0'))n='244'+n.slice(1);return n.length>=9&&n.length<=15?n:''};
 const wanted=new Map();for(const c of contacts){const phone=normalizePhone(c?.phone);if(phone&&!wanted.has(phone))wanted.set(phone,clean(c?.name,100))}
 const rows=await env.DB.prepare("SELECT u.id,u.name,p.phone,p.city,p.professions_json,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END avatar_url,(SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers_count,EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=? AND f.followed_id=u.id) is_following FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated') AND p.phone IS NOT NULL AND u.id<>? AND u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?) AND u.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?)").bind(me.id,me.id,me.id,me.id).all();
 const matched=[];const seen=new Set();for(const row of rows.results||[]){const phone=normalizePhone(row.phone);if(phone&&wanted.has(phone)&&!seen.has(row.id)){seen.add(row.id);matched.push({...row,matched_contact_name:wanted.get(phone)})}}
 matched.sort((a,b)=>Number(b.is_following)-Number(a.is_following)||a.name.localeCompare(b.name));return out({users:matched.slice(0,100),checked:contacts.length});
}
// Rede profissional: diretório público, seguidores e perfis seguidos.
if(p==='/api/network'&&m==='GET'){
 await ensureProfileInsights(env);
 const q=clean(u.searchParams.get('q'),80),profession=clean(u.searchParams.get('profession'),80);
 const rows=await env.DB.prepare("SELECT u.id,u.name,p.city,p.bio,p.professions_json,p.skills_json,up.hourly_rate_minor,COALESCE(up.hourly_rate_currency,'AOA') hourly_rate_currency,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END avatar_url,(SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers_count,(SELECT COUNT(*) FROM user_follows f WHERE f.follower_id=u.id) following_count,(SELECT a.last_active_at FROM user_activity a WHERE a.user_id=u.id) last_active_at,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END plus_active,EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=? AND f.followed_id=u.id) is_following FROM users u JOIN profiles p ON p.user_id=u.id LEFT JOIN user_preferences up ON up.user_id=u.id WHERE u.id<>? AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated') AND (?='' OR u.name LIKE '%'||?||'%' OR p.city LIKE '%'||?||'%' OR p.bio LIKE '%'||?||'%' OR p.professions_json LIKE '%'||?||'%' OR p.skills_json LIKE '%'||?||'%') AND (?='' OR p.professions_json LIKE '%'||?||'%') AND u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?) AND u.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?) ORDER BY is_following DESC,followers_count DESC,u.name LIMIT 60").bind(me.id,me.id,q,q,q,q,q,q,profession,profession,me.id,me.id).all();
 return out({users:rows.results});
}
if(p==='/api/follows'&&m==='GET'){
 const rows=await env.DB.prepare("SELECT u.id,u.name,p.city,p.professions_json,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END avatar_url,(SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers_count FROM user_follows mine JOIN users u ON u.id=mine.followed_id JOIN profiles p ON p.user_id=u.id WHERE mine.follower_id=? AND u.status='active' AND u.deletion_requested_at IS NULL ORDER BY mine.created_at DESC").bind(me.id).all();
 return out({users:rows.results});
}
if(p.startsWith('/api/follows/')&&(m==='POST'||m==='DELETE')){
 const target=decodeURIComponent(p.slice('/api/follows/'.length));if(!/^[\w-]{1,80}$/.test(target)||target===me.id)return err('Perfil inválido para seguir.',400);
 const person=await env.DB.prepare("SELECT u.id,u.name FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=? AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=u.id AND n.kind='account_deactivated')").bind(target).first();
 if(!person)return err('Este perfil não está disponível para seguir.',404);
 if(await env.DB.prepare('SELECT 1 ok FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').bind(me.id,target,target,me.id).first())return err('Não é possível criar esta ligação entre perfis.',403);
 if(m==='POST'){await env.DB.prepare('INSERT OR IGNORE INTO user_follows(follower_id,followed_id) VALUES(?,?)').bind(me.id,target).run();await notice(env,target,'follow','Novo seguidor',me.name+' começou a seguir o teu perfil.',{followerId:me.id});}
 else await env.DB.prepare('DELETE FROM user_follows WHERE follower_id=? AND followed_id=?').bind(me.id,target).run();
 const count=await env.DB.prepare('SELECT COUNT(*) n FROM user_follows WHERE followed_id=?').bind(target).first();
 return out({ok:true,following:m==='POST',followersCount:Number(count?.n||0)},m==='POST'?201:200);
}
if(p==='/api/onboarding/complete'&&m==='POST'){const now=new Date().toISOString();await env.DB.prepare('UPDATE users SET onboarding_completed_at=COALESCE(onboarding_completed_at,?) WHERE id=?').bind(now,me.id).run();return out({ok:true,completedAt:now})}
if(p==='/api/usage'&&m==='GET'){const [subscription,dayStart,monthStart]=await Promise.all([env.DB.prepare("SELECT product_id FROM user_subscriptions WHERE user_id=? AND status='active' AND expires_at>? LIMIT 1").bind(me.id,new Date().toISOString()).first(),Promise.resolve(angolaPeriodStart('day')),Promise.resolve(angolaPeriodStart('month'))]);const plusActive=!!subscription,plan=subscription?.product_id==='apay_start'?'start':subscription?'plus':'free';const [a,l]=await Promise.all([env.DB.prepare("SELECT (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?) n").bind(me.id,dayStart,me.id,dayStart).first(),env.DB.prepare('SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?').bind(me.id,monthStart).first()]);return out({plusActive,plan,applicationsToday:Number(a?.n||0),postsThisMonth:Number(l?.n||0),freeApplicationsPerDay:FREE_LIMITS.proposalsPerDay,freePostsPerMonth:FREE_LIMITS.listingsPerMonth+await extraSlots(env,me.id,monthStart),proposalCostCoins:COIN_COST.proposal,listingCostCoins:COIN_COST.listing,coins:await walletBalance(env,me.id),dayResetsAt:angolaNextPeriod('day'),monthResetsAt:angolaNextPeriod('month')})}
 // Verificação manual: fotos privadas no R2, apagadas depois da decisão.
 const admins=String(env.ADMIN_EMAILS||env.ADMIN_EMAIL||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean),sides=['front','back','selfie'];
 if(p==='/api/identity/manual'&&m==='POST'){
  const rl=await limited(req,env,'identity_manual',3,3600);if(rl)return rl;
  const f=await req.formData();if(f.get('consent')!=='true')return err('É necessário aceitar o consentimento.',403);
  const files=sides.map(x=>f.get(x));
  if(files.some(x=>!x||typeof x==='string'||!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>6e6))return err('Envia as três fotografias (JPG, PNG ou WebP, até 6 MB cada).',400);
  const open=await env.DB.prepare("SELECT 1 ok FROM users u WHERE u.id=?1 AND (u.identity_verified_at IS NOT NULL OR EXISTS(SELECT 1 FROM identity_verifications v WHERE v.user_id=?1 AND v.session_id LIKE 'manual-%' AND v.status='In Review'))").bind(me.id).first();
  if(open)return err('Já tens um pedido em análise ou a identidade confirmada.',409);
  if(!(await env.DB.prepare('SELECT avatar_key FROM profiles WHERE user_id=?').bind(me.id).first())?.avatar_key)return err('Adiciona primeiro a tua foto de perfil. Sem ela a identidade não é aprovada.',400);
  const id=uid(),session='manual-'+id;
  for(let i=0;i<3;i++)await env.MEDIA.put(`identity/${session}/${sides[i]}`,files[i].stream(),{httpMetadata:{contentType:files[i].type}});
  await env.DB.prepare("INSERT INTO identity_verifications(id,user_id,session_id,status,consent_at,consent_version) VALUES(?,?,?,'In Review',?,'manual-1')").bind(id,me.id,session,new Date().toISOString()).run();
  for(const email of admins){const a=await env.DB.prepare('SELECT id FROM users WHERE lower(email)=?').bind(email).first();if(a)await notice(env,a.id,'identity','Novo pedido de verificação','Há uma identidade por analisar.',{url:'/'})}
  return out({ok:true,status:'In Review'});
 }
 const review=p.match(/^\/api\/admin\/identity(?:\/([\w-]+)(?:\/(front|back|selfie))?)?$/);
 if(review){
  if(!admins.includes(String(me.email||'').trim().toLowerCase()))return err('Acesso reservado à administração.',403);
  const[,id,side]=review;
  if(!id&&m==='GET'){const r=await env.DB.prepare("SELECT v.id,v.created_at,v.user_id,u.email,u.name,p.avatar_key IS NOT NULL has_photo FROM identity_verifications v JOIN users u ON u.id=v.user_id LEFT JOIN profiles p ON p.user_id=u.id WHERE v.session_id LIKE 'manual-%' AND v.status='In Review' ORDER BY v.created_at LIMIT 100").all();return out({requests:r.results||[]})}
  const row=await env.DB.prepare("SELECT user_id,session_id FROM identity_verifications WHERE id=? AND session_id LIKE 'manual-%' AND status='In Review'").bind(id).first();
  if(!row)return err('Pedido não encontrado ou já decidido.',404);
  if(side&&m==='GET'){const o=await env.MEDIA.get(`identity/${row.session_id}/${side}`);if(!o)return err('Imagem não encontrada.',404);return new Response(o.body,{headers:{'content-type':o.httpMetadata?.contentType||'image/jpeg','cache-control':'private, no-store','access-control-allow-origin':req.headers.get('origin')||'*','x-content-type-options':'nosniff'}})}
  if(!side&&m==='POST'){
   const ok=(await json(req,500)).approve===true,now=new Date().toISOString();
   if(ok&&!(await env.DB.prepare('SELECT avatar_key FROM profiles WHERE user_id=?').bind(row.user_id).first())?.avatar_key)return err('Esta conta não tem foto de perfil. Não pode ser aprovada.',409);
   await env.DB.prepare('UPDATE identity_verifications SET status=?,updated_at=? WHERE id=?').bind(ok?'Approved':'Declined',now,id).run();
   if(ok)await env.DB.prepare('UPDATE users SET identity_verified_at=COALESCE(identity_verified_at,?) WHERE id=?').bind(now,row.user_id).run();
   await env.MEDIA.delete(sides.map(x=>`identity/${row.session_id}/${x}`));
   await notice(env,row.user_id,'identity',ok?'Identidade confirmada':'Verificação recusada',ok?'O selo de identidade já está na tua conta.':'Envia novas fotografias, nítidas e completas.',{url:'/'});
   return out({ok:true});
  }
 }
 if(p==='/api/identity/status'&&m==='GET'){
  const [v,user]=await Promise.all([
   env.DB.prepare('SELECT session_id,status,session_url,created_at,updated_at FROM identity_verifications WHERE user_id=? ORDER BY created_at DESC LIMIT 1').bind(me.id).first(),
   env.DB.prepare('SELECT identity_verified_at FROM users WHERE id=?').bind(me.id).first()
  ]);
  const active=v&&['Not Started','In Progress','Awaiting User','In Review','Resubmitted'].includes(v.status);
  return out({admin:String(env.ADMIN_EMAILS||env.ADMIN_EMAIL||'').toLowerCase().split(',').map(x=>x.trim()).includes(String(me.email||'').trim().toLowerCase()),verified:!!user?.identity_verified_at,verifiedAt:user?.identity_verified_at||null,status:v?.status||'Not Started',createdAt:v?.created_at||null,updatedAt:v?.updated_at||null,sessionUrl:active?v.session_url||null:null,canStart:!user?.identity_verified_at&&!active});
 }
 if(p==='/api/identity/start'&&m==='POST'){
  const rl=await limited(req,env,'identity_start',3,3600);if(rl)return rl;
  const b=await json(req,3000);
  if(b.consent!==true)return err('É necessário aceitar o consentimento antes de continuar.',403);
  if(!env.DIDIT_API_KEY||!env.DIDIT_WORKFLOW_ID)return err('A integração de identidade ainda não está configurada no servidor.',503);
  const existing=await env.DB.prepare('SELECT session_id,status,session_url FROM identity_verifications WHERE user_id=? ORDER BY created_at DESC LIMIT 1').bind(me.id).first();
  if(existing&&['Not Started','In Progress','Awaiting User','In Review','Resubmitted'].includes(existing.status))return out({sessionId:existing.session_id,url:existing.session_url,status:existing.status});
  const response=await fetch('https://verification.didit.me/v3/session/',{method:'POST',headers:{'x-api-key':env.DIDIT_API_KEY,'content-type':'application/json'},body:JSON.stringify({workflow_id:env.DIDIT_WORKFLOW_ID,vendor_data:me.id,callback:'https://aquipay.isabstudio.dev/?identity=return'})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){console.error('Didit session creation failed',response.status);return err('Não foi possível iniciar a verificação. Tenta novamente mais tarde.',502)}
  const sessionId=clean(data.session_id||data.id,120),url=clean(data.url||data.session_url,2000);
  let host='';try{const parsed=new URL(url);if(parsed.protocol==='https:')host=parsed.hostname}catch{}
  if(!sessionId||!host||(host!=='verify.didit.me'&&!host.endsWith('.didit.me')))return err('A Didit devolveu uma sessão inválida.',502);
  const now=new Date().toISOString();
  await env.DB.prepare('INSERT INTO identity_verifications(id,user_id,session_id,status,session_url,created_at,updated_at,consent_at,consent_version) VALUES(?,?,?,?,?,?,?,?,?)').bind(uid(),me.id,sessionId,'In Progress',url,now,now,now,'2026-11-23-v1').run();
  return out({sessionId,url,status:'In Progress'},201);
 }

 if(p==='/api/me/deletion'&&m==='GET')return out({deletionRequestedAt:me.deletion_requested_at||null,deletionDueAt:me.deletion_due_at||null});
 if(p==='/api/me/deletion/cancel'&&m==='POST'){await env.DB.prepare('UPDATE users SET deletion_requested_at=NULL,deletion_due_at=NULL WHERE id=? AND status=\'active\'').bind(me.id).run();return out({ok:true})}
 if(p==='/api/security/history'&&m==='GET'){await ensureProfileInsights(env);const rows=await env.DB.prepare('SELECT event_type,details,created_at FROM security_events WHERE user_id=? ORDER BY created_at DESC LIMIT 30').bind(me.id).all();return out({events:rows.results||[]})}
 if(p==='/api/security/status'&&m==='GET'){
  const [u,sessions]=await Promise.all([env.DB.prepare('SELECT totp_enabled,totp_recovery_hashes FROM users WHERE id=?').bind(me.id).first(),env.DB.prepare('SELECT token_hash,created_at,expires_at FROM sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC').bind(me.id,new Date().toISOString()).all()]);
  let recovery=[];try{recovery=JSON.parse(u?.totp_recovery_hashes||'[]')}catch{}
  const currentHash=await digest((req.headers.get('authorization')||'').slice(7));
  return out({twoFactorEnabled:!!u?.totp_enabled,recoveryCodesRemaining:recovery.length,sessions:sessions.results.map(x=>({id:x.token_hash.slice(0,32),current:x.token_hash===currentHash,createdAt:x.created_at,expiresAt:x.expires_at}))});
 }
 if(p==='/api/security/totp/setup'&&m==='POST'){
  const rl=await limited(req,env,'totp_setup',5,3600);if(rl)return rl;
  try{const b=await json(req,10000),u=await env.DB.prepare('SELECT email,password_hash,password_salt,google_sub,totp_enabled FROM users WHERE id=?').bind(me.id).first();if(!env.TOTP_ENCRYPTION_KEY)return err('A proteção criptográfica do autenticador ainda não está configurada no servidor.',503);if(u?.totp_enabled)return err('A verificação em dois passos já está ativa.',409);if(u?.google_sub){let claims;try{claims=await googleClaims(clean(b.googleCredential,8000),googleAudiences(env))}catch{return err('Confirma novamente a tua conta Google.',403)}if(claims.sub!==u.google_sub||String(claims.email||'').toLowerCase()!==u.email)return err('A confirmação Google não corresponde a esta conta.',403)}else{const currentPassword=typeof b.currentPassword==='string'?b.currentPassword:'';if(!currentPassword||await passHash(currentPassword,u.password_salt)!==u.password_hash)return err('Palavra-passe atual incorreta.',403)}const secret=base32Encode(crypto.getRandomValues(new Uint8Array(20))),encrypted=await encryptTotpSecret(secret,env);await env.DB.prepare('UPDATE users SET totp_pending_secret=?,totp_pending_expires=? WHERE id=?').bind(encrypted,new Date(Date.now()+10*60000).toISOString(),me.id).run();const label=encodeURIComponent('AquiPay:'+u.email),issuer=encodeURIComponent('AquiPay');return out({secret,otpauthUri:'otpauth://totp/'+label+'?secret='+secret+'&issuer='+issuer+'&algorithm=SHA1&digits=6&period=30',expiresIn:600})}catch(e){console.error('TOTP setup',e);return err('Não foi possível preparar o autenticador.',503)}
 }
 if(p==='/api/security/totp/enable'&&m==='POST'){
  const rl=await limited(req,env,'totp_enable',8,900);if(rl)return rl;
  const b=await json(req,2000),u=await env.DB.prepare('SELECT totp_pending_secret,totp_pending_expires,totp_enabled FROM users WHERE id=?').bind(me.id).first();
  if(!u?.totp_pending_secret||u.totp_pending_expires<new Date().toISOString())return err('A configuração expirou. Começa novamente.',410);
  if(u.totp_enabled)return err('A verificação em dois passos já está ativa.',409);
  let secret;try{secret=await decryptTotpSecret(u.totp_pending_secret,env)}catch{return err('Não foi possível validar a configuração.',503)}
  if(!await verifyTotp(secret,b.code))return err('Código incorreto. Confere o relógio e tenta novamente.',401);
  const codes=makeRecoveryCodes(),hashes=await Promise.all(codes.map(x=>digest(x.replace(/-/g,''))));
  await env.DB.prepare('UPDATE users SET totp_secret=totp_pending_secret,totp_pending_secret=NULL,totp_pending_expires=NULL,totp_enabled=1,totp_recovery_hashes=? WHERE id=?').bind(JSON.stringify(hashes),me.id).run();
  await ensureProfileInsights(env);await env.DB.prepare('INSERT INTO security_events(id,user_id,event_type,details,created_at) VALUES(?,?,?,?,?)').bind(uid(),me.id,'two_factor_enabled','Verificação em dois passos ativada',new Date().toISOString()).run();
  return out({ok:true,recoveryCodes:codes});
 }
 if(p==='/api/security/totp/disable'&&m==='POST'){
  const rl=await limited(req,env,'totp_disable',5,900);if(rl)return rl;
  const b=await json(req,2000),u=await env.DB.prepare('SELECT id,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE id=?').bind(me.id).first();
  if(!u?.totp_enabled)return err('A verificação em dois passos não está ativa.',409);
  const checked=await verifyAccountCode(u,b.code,env);if(!checked.ok)return err('Código de segurança incorreto.',403);
  const token=(req.headers.get('authorization')||'').slice(7),hash=await digest(token);
  await env.DB.batch([env.DB.prepare('UPDATE users SET totp_secret=NULL,totp_pending_secret=NULL,totp_pending_expires=NULL,totp_enabled=0,totp_recovery_hashes=? WHERE id=?').bind('[]',me.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(me.id,hash)]);
  await ensureProfileInsights(env);await env.DB.prepare('INSERT INTO security_events(id,user_id,event_type,details,created_at) VALUES(?,?,?,?,?)').bind(uid(),me.id,'two_factor_disabled','Verificação em dois passos desativada; outras sessões terminadas',new Date().toISOString()).run();
  return out({ok:true});
 }
 if(p==='/api/security/totp/recovery/regenerate'&&m==='POST'){
  const rl=await limited(req,env,'totp_recovery',5,900);if(rl)return rl;
  const b=await json(req,2000),u=await env.DB.prepare('SELECT id,totp_enabled,totp_secret FROM users WHERE id=?').bind(me.id).first();
  if(!u?.totp_enabled)return err('Ativa primeiro a verificação em dois passos.',409);
  if(!await verifyTotp(await decryptTotpSecret(u.totp_secret,env),b.code))return err('Código incorreto.',403);
  const codes=makeRecoveryCodes(),hashes=await Promise.all(codes.map(x=>digest(x.replace(/-/g,''))));
  await env.DB.prepare('UPDATE users SET totp_recovery_hashes=? WHERE id=?').bind(JSON.stringify(hashes),me.id).run();
  return out({ok:true,recoveryCodes:codes});
 }
 if(p==='/api/security/sessions'&&m==='GET'){
  const currentHash=await digest((req.headers.get('authorization')||'').slice(7)),r=await env.DB.prepare('SELECT token_hash,created_at,expires_at FROM sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC').bind(me.id,new Date().toISOString()).all();
  return out({sessions:r.results.map(x=>({id:x.token_hash.slice(0,32),current:x.token_hash===currentHash,createdAt:x.created_at,expiresAt:x.expires_at}))});
 }
 if(p==='/api/security/sessions/revoke-others'&&m==='POST'){
  const hash=await digest((req.headers.get('authorization')||'').slice(7)),removed=await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(me.id,hash).run();await ensureProfileInsights(env);await env.DB.prepare('INSERT INTO security_events(id,user_id,event_type,details,created_at) VALUES(?,?,?,?,?)').bind(uid(),me.id,'sessions_revoked',Number(removed?.meta?.changes||0)+' sessões terminadas',new Date().toISOString()).run();return out({ok:true});
 }
 const sessionMatch=p.match(/^\/api\/security\/sessions\/([A-Za-z0-9_-]{32})$/);
 if(sessionMatch&&m==='DELETE'){
  const target=await env.DB.prepare('SELECT token_hash FROM sessions WHERE user_id=? AND substr(token_hash,1,32)=?').bind(me.id,sessionMatch[1]).first();
  if(!target)return err('Sessão não encontrada.',404);
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash=? AND user_id=?').bind(target.token_hash,me.id).run();await ensureProfileInsights(env);await env.DB.prepare('INSERT INTO security_events(id,user_id,event_type,details,created_at) VALUES(?,?,?,?,?)').bind(uid(),me.id,'session_revoked','Uma sessão foi terminada manualmente',new Date().toISOString()).run();return out({ok:true});
 }
 if(p==='/api/notifications/preferences'&&m==='GET')return out({preferences:await getNotificationPreferences(env,me.id)});
 if(p==='/api/notifications/preferences'&&m==='PATCH'){
  const b=await json(req,3000),currentPrefs=await getNotificationPreferences(env,me.id),next={...currentPrefs};
  for(const key of Object.keys(NOTIFICATION_DEFAULTS)){if(Object.prototype.hasOwnProperty.call(b,key)){if(typeof b[key]!=='boolean')return err('Preferência de notificação inválida.');next[key]=b[key]}}
  await env.DB.prepare('INSERT INTO notification_preferences(user_id,preferences_json,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET preferences_json=excluded.preferences_json,updated_at=excluded.updated_at').bind(me.id,JSON.stringify(next),new Date().toISOString()).run();
  const stored=JSON.stringify(next);await env.DB.batch([env.DB.prepare('UPDATE fcm_tokens SET prefs=? WHERE user_id=?').bind(stored,me.id),env.DB.prepare('UPDATE push_subscriptions SET prefs=? WHERE user_id=?').bind(stored,me.id)]);
  return out({ok:true,preferences:next});
 }
 if(p==='/api/push/subscribe'&&m==='POST')return pushSubscribe(req,env,me);
 if(p==='/api/push/fcm/register'&&m==='POST')return registerFcmToken(req,env,me);
 if(p==='/api/push/fcm/unregister'&&m==='POST'){const b=await json(req,3000),token=clean(b.token,4096);await env.DB.prepare('DELETE FROM fcm_tokens WHERE token=? AND user_id=?').bind(token,me.id).run();return out({ok:true})}
 if(p==='/api/push/unsubscribe'&&m==='POST'){const b=await json(req,2000);await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?').bind(clean(b.endpoint,600),me.id).run();return out({ok:true})}
 if(p==='/api/account/email/request'&&m==='POST'){const rl=await limited(req,env,'emailchange',5,3600);if(rl)return rl;const b=await json(req,2000),newEmail=clean(b.newEmail,254).toLowerCase(),password=typeof b.currentPassword==='string'?b.currentPassword:'';if(!emailOk(newEmail))return err('Indica um endereço de e-mail válido.');const x=await env.DB.prepare('SELECT id,name,email,password_hash,password_salt,google_sub,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE id=?').bind(me.id).first();if(!x)return err('Conta indisponível.',404);if(x.google_sub)return err('Esta conta utiliza o Google. Altera o endereço diretamente na tua conta Google.');if(newEmail===x.email)return err('Este já é o endereço associado à tua conta.');const exists=await env.DB.prepare('SELECT id FROM users WHERE email=? AND id<>?').bind(newEmail,me.id).first();if(exists)return err('Este endereço já está associado a outra conta.',409);if(!password||await passHash(password,x.password_salt)!==x.password_hash)return err('Palavra-passe atual incorreta.',403);if(x.totp_enabled){const checked=await verifyAccountCode(x,b.totpCode,env);if(!checked.ok)return err('Código do autenticador obrigatório ou incorreto.',403)}const domain=await emailDomainCanReceive(newEmail);if(domain===null)return err('Não foi possível verificar o domínio do e-mail neste momento.',503);if(!domain)return err('Este e-mail não parece receber mensagens ou pertence a um serviço temporário.',422);try{const result=await createEmailActionCode(env,me.id,newEmail,'email_change');return out({ok:true,...result})}catch(e){return err(e.message==='email_code_cooldown'?'Aguarda 60 segundos antes de pedir outro código.':'Não foi possível enviar o código. Tenta novamente mais tarde.',e.message==='email_code_cooldown'?429:503)}}
  if(p==='/api/account/email/confirm'&&m==='POST'){const b=await json(req,1200),newEmail=clean(b.newEmail,254).toLowerCase(),code=clean(b.code,6);if(!emailOk(newEmail))return err('Endereço de e-mail inválido.');const exists=await env.DB.prepare('SELECT id FROM users WHERE email=? AND id<>?').bind(newEmail,me.id).first();if(exists)return err('Este endereço já está associado a outra conta.',409);if(!await verifyEmailActionCode(env,me.id,'email_change',newEmail,code))return err('Código inválido ou expirado. Solicita um novo código.',403);const old=await env.DB.prepare('SELECT email FROM users WHERE id=?').bind(me.id).first();await env.DB.prepare('UPDATE users SET email=? WHERE id=?').bind(newEmail,me.id).run();await sendEmailSecurityNotice(env,old?.email,'O endereço de e-mail da tua conta AquiPay foi alterado','O endereço de e-mail associado à tua conta AquiPay foi alterado. Se não foste tu, contacta imediatamente o suporte.');return out({ok:true,email:newEmail})}
  if(p==='/api/auth/logout'&&m==='POST'){const t=(req.headers.get('authorization')||'').slice(7);await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(t)).run();return out({ok:true})}
 if(p==='/api/auth/password/request-code'&&m==='POST'){const rl=await limited(req,env,'pwchange_code',5,3600);if(rl)return rl;const b=await json(req,1500),cur=typeof b.currentPassword==='string'?b.currentPassword:'';const x=await env.DB.prepare('SELECT id,email,name,password_hash,password_salt,google_sub FROM users WHERE id=?').bind(me.id).first();if(!x)return err('Conta indisponível.',404);if(x.google_sub)return err('Esta conta usa o Google para entrar.');if(!cur||await passHash(cur,x.password_salt)!==x.password_hash)return err('Palavra-passe atual incorreta.',403);try{const result=await createEmailActionCode(env,me.id,x.email,'password_change');return out({ok:true,...result})}catch(e){return err(e.message==='email_code_cooldown'?'Aguarda 60 segundos antes de pedir outro código.':'Não foi possível enviar o código. Tenta novamente mais tarde.',e.message==='email_code_cooldown'?429:503)}}
  if(p==='/api/auth/password'&&m==='POST'){const rl=await limited(req,env,'pwchange',6,900);if(rl)return rl;const b=await json(req,2000),cur=typeof b.currentPassword==='string'?b.currentPassword:'',nw=typeof b.newPassword==='string'?b.newPassword:'',emailCode=clean(b.emailCode,6);const x=await env.DB.prepare('SELECT password_hash,password_salt,google_sub,email,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE id=?').bind(me.id).first();if(!x)return err('Conta indisponível.',404);if(x.google_sub)return err('Esta conta usa o Google para entrar.');if(nw.length<10||nw.length>200)return err('A palavra-passe deve ter pelo menos 10 caracteres.');if(await passHash(cur,x.password_salt)!==x.password_hash)return err('Palavra-passe atual incorreta.',403);if(nw===cur)return err('A nova palavra-passe tem de ser diferente da atual.');if(x.totp_enabled){const checked=await verifyAccountCode(x,b.totpCode,env);if(!checked.ok)return err('Código do autenticador obrigatório ou incorreto.',403)}if(!await verifyEmailActionCode(env,me.id,'password_change',x.email,emailCode))return err('Código de e-mail inválido ou expirado. Solicita um novo código.',403);const salt=b64(crypto.getRandomValues(new Uint8Array(16))),hash=await passHash(nw,salt),t=(req.headers.get('authorization')||'').slice(7);await env.DB.batch([env.DB.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=?').bind(hash,salt,me.id),env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(me.id,await digest(t))]);await sendEmailSecurityNotice(env,x.email,'A palavra-passe da tua conta AquiPay foi alterada','A palavra-passe da tua conta AquiPay foi alterada. Se não foste tu, recupera imediatamente o acesso e contacta o suporte.');return out({ok:true})}
 if(p==='/api/account/deletion/code'&&m==='POST'){const rl=await limited(req,env,'deletion_code',3,3600);if(rl)return rl;const x=await env.DB.prepare('SELECT id,email,name FROM users WHERE id=? AND status=\'active\'').bind(me.id).first();if(!x)return err('Conta indisponível.',404);try{const result=await createEmailActionCode(env,me.id,x.email,'account_delete');return out({ok:true,...result})}catch(e){return err(e.message==='email_code_cooldown'?'Aguarda 60 segundos antes de pedir outro código.':'Não foi possível enviar o código. Tenta novamente mais tarde.',e.message==='email_code_cooldown'?429:503)}}
  if(p==='/api/me'&&m==='DELETE'){const rl=await limited(req,env,'delacct',5,3600);if(rl)return rl;const b=await json(req,2000),x=await env.DB.prepare('SELECT password_hash,password_salt,google_sub,email,deletion_requested_at,deletion_due_at,totp_enabled,totp_secret,totp_recovery_hashes FROM users WHERE id=?').bind(me.id).first();if(!x)return err('Conta indisponível.',404);if(x.google_sub){if(String(b.confirmEmail||'').trim().toLowerCase()!==String(x.email).toLowerCase())return err('Confirmação incorreta.',403)}else if(typeof b.password!=='string'||await passHash(b.password,x.password_salt)!==x.password_hash)return err('Palavra-passe atual incorreta.',403);if(!await verifyEmailActionCode(env,me.id,'account_delete',x.email,b.emailCode))return err('Código enviado ao teu e-mail inválido ou expirado.',403);if(x.totp_enabled){const checked=await verifyAccountCode(x,b.code,env);if(!checked.ok)return err('Código do autenticador obrigatório ou incorreto.',403)}if(x.deletion_requested_at)return out({ok:true,deletionRequestedAt:x.deletion_requested_at,deletionDueAt:x.deletion_due_at});const now=new Date(),requested=now.toISOString(),due=new Date(now.getTime()+30*86400000).toISOString();await env.DB.prepare('UPDATE users SET deletion_requested_at=?,deletion_due_at=? WHERE id=?').bind(requested,due,me.id).run();return out({ok:true,deletionRequestedAt:requested,deletionDueAt:due})}
 if(p==='/api/reports'&&m==='POST'){
 const burst=await limitedUserAction(env,me.id);if(burst)return burst;
 const rl=await limited(req,env,'report',20,3600);if(rl)return rl;
 const b=await json(req,4000),type=['user','listing','proposal','message'].includes(b.targetType)?b.targetType:'',tid=clean(b.targetId,100),reason=['gambling','adult','fraud','spam','illegal_goods','harassment_hate','child_safety','other'].includes(b.reason)?b.reason:'',details=clean(b.details,1000);
 if(!type||!tid||!reason||(type==='user'&&tid===me.id))return err('Denúncia inválida.');
 let ok=null;
 if(type==='user')ok=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(tid).first();
 else if(type==='listing')ok=await env.DB.prepare('SELECT id FROM listings WHERE id=?').bind(tid).first();
 else if(type==='proposal')ok=await env.DB.prepare('SELECT id FROM proposals WHERE id=? AND (sender_id=? OR receiver_id=?)').bind(tid,me.id,me.id).first();
 else ok=await env.DB.prepare('SELECT m.id FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE m.id=? AND (c.participant_a=? OR c.participant_b=?)').bind(tid,me.id,me.id).first();
 if(!ok)return err('O conteúdo que tentaste denunciar não está disponível.',404);
 const reportId=uid(),now=new Date().toISOString();
 const result=await env.DB.prepare('INSERT OR IGNORE INTO user_content_reports(id,reporter_id,target_type,target_id,reason,details,status,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(reportId,me.id,type,tid,reason,details,'open',now).run();
 const legacyReason={gambling:'illegal',adult:'abuse',fraud:'fraud',spam:'spam',illegal_goods:'illegal',harassment_hate:'abuse',child_safety:'illegal',other:'other'}[reason];
 if(type==='user'||type==='listing')await env.DB.prepare('INSERT OR IGNORE INTO reports(id,reporter_id,target_type,target_id,reason,details) VALUES(?,?,?,?,?,?)').bind(uid(),me.id,type,tid,legacyReason,details).run();
 return out({ok:true,duplicate:!(result.meta&&result.meta.changes>0)},201);
}
 if(p==='/api/blocks'&&m==='GET'){const r=await env.DB.prepare('SELECT u.id,u.name FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC').bind(me.id).all();return out({blocks:r.results})}
 if(p==='/api/blocks'&&m==='POST'){const burst=await limitedUserAction(env,me.id);if(burst)return burst;const b=await json(req,1000),tid=clean(b.userId,80);if(!tid||tid===me.id)return err('Utilizador não encontrado.',404);const t=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(tid).first();if(!t)return err('Utilizador não encontrado.',404);await env.DB.prepare('INSERT OR IGNORE INTO blocks(blocker_id,blocked_id) VALUES(?,?)').bind(me.id,tid).run();return out({ok:true},201)}
 const blk=p.match(/^\/api\/blocks\/([\w-]+)$/);if(blk&&m==='DELETE'){await env.DB.prepare('DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?').bind(me.id,blk[1]).run();return out({ok:true})}
 if(p==='/api/me'&&m==='GET'){const [profile,wallet,earnings,deactivated]=await Promise.all([env.DB.prepare('SELECT * FROM profiles WHERE user_id=?').bind(me.id).first(),env.DB.prepare('SELECT available_coins,pending_coins FROM wallets WHERE user_id=?').bind(me.id).first(),env.DB.prepare("SELECT CASE WHEN p.price_minor IS NOT NULL THEN p.currency ELSE l.currency END currency,COALESCE(SUM(COALESCE(p.price_minor,l.price_minor,0)),0) total_minor,COUNT(*) completed_count FROM proposals p JOIN listings l ON l.id=p.listing_id WHERE p.status='completed' AND COALESCE(p.price_minor,l.price_minor,0)>0 AND ((l.kind='job' AND p.sender_id=?) OR (l.kind IN ('service','product') AND p.receiver_id=?)) GROUP BY CASE WHEN p.price_minor IS NOT NULL THEN p.currency ELSE l.currency END").bind(me.id,me.id).all(),env.DB.prepare("SELECT 1 active FROM notifications WHERE user_id=? AND kind='account_deactivated' LIMIT 1").bind(me.id).first()]);return out({user:me,profile,wallet,accountDeactivated:!!deactivated,earnings:{totals:earnings.results||[],completedCount:(earnings.results||[]).reduce((n,x)=>n+Number(x.completed_count||0),0)}})}
 if(p==='/api/profile/preferences'&&(m==='GET'||m==='PATCH')){
  await ensureProfileInsights(env);
  if(m==='GET'){const row=await env.DB.prepare('SELECT minimum_payment_minor,minimum_payment_currency,hourly_rate_minor,hourly_rate_currency,show_phone,show_earnings,show_activity_stats,quiet_enabled,quiet_start,quiet_end FROM user_preferences WHERE user_id=?').bind(me.id).first();const profile=await env.DB.prepare('SELECT public_profile FROM profiles WHERE user_id=?').bind(me.id).first();return out({preferences:{minimumPaymentMinor:row?.minimum_payment_minor??null,minimumPaymentCurrency:row?.minimum_payment_currency||'AOA',hourlyRateMinor:row?.hourly_rate_minor??null,hourlyRateCurrency:row?.hourly_rate_currency||'AOA',showPhone:!!row?.show_phone,showEarnings:row?.show_earnings!==0,showActivityStats:!!row?.show_activity_stats,quietEnabled:!!row?.quiet_enabled,quietStart:row?.quiet_start||'22:00',quietEnd:row?.quiet_end||'07:00',publicProfile:profile?.public_profile!==0}})}
  const b=await json(req,3000),old=await env.DB.prepare('SELECT * FROM user_preferences WHERE user_id=?').bind(me.id).first(),hasMinor=Object.prototype.hasOwnProperty.call(b,'minimumPaymentMinor'),minor=hasMinor?(b.minimumPaymentMinor===null||b.minimumPaymentMinor===''?null:Number(b.minimumPaymentMinor)):(old?.minimum_payment_minor??null),currency=Object.prototype.hasOwnProperty.call(b,'minimumPaymentCurrency')?clean(b.minimumPaymentCurrency,3).toUpperCase():(old?.minimum_payment_currency||'AOA'),hasHourly=Object.prototype.hasOwnProperty.call(b,'hourlyRateMinor'),hourly=hasHourly?(b.hourlyRateMinor===null||b.hourlyRateMinor===''?null:Number(b.hourlyRateMinor)):(old?.hourly_rate_minor??null),hourlyCurrency=Object.prototype.hasOwnProperty.call(b,'hourlyRateCurrency')?clean(b.hourlyRateCurrency,3).toUpperCase():(old?.hourly_rate_currency||'AOA'),time=v=>typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
  if(hasHourly&&hourly!==null&&(!Number.isSafeInteger(hourly)||hourly<0||hourly>100000000000))return err('O valor por hora é inválido.');
  if(!/^[A-Z]{3}$/.test(hourlyCurrency))return err('Moeda inválida.');
  if(hasMinor&&minor!==null&&(!Number.isSafeInteger(minor)||minor<0||minor>100000000000))return err('O valor mínimo de pagamento é inválido.');
  if(!/^[A-Z]{3}$/.test(currency))return err('Moeda inválida.');
  if(b.quietStart!=null&&!time(b.quietStart)||b.quietEnd!=null&&!time(b.quietEnd))return err('Indica horas válidas para o período silencioso.');
  const v=(key,def)=>typeof b[key]==='boolean'?(b[key]?1:0):(old?.[key]??def),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO user_preferences(user_id,minimum_payment_minor,minimum_payment_currency,hourly_rate_minor,hourly_rate_currency,show_phone,show_earnings,show_activity_stats,quiet_enabled,quiet_start,quiet_end,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET minimum_payment_minor=excluded.minimum_payment_minor,minimum_payment_currency=excluded.minimum_payment_currency,hourly_rate_minor=excluded.hourly_rate_minor,hourly_rate_currency=excluded.hourly_rate_currency,show_phone=excluded.show_phone,show_earnings=excluded.show_earnings,show_activity_stats=excluded.show_activity_stats,quiet_enabled=excluded.quiet_enabled,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,updated_at=excluded.updated_at")
   .bind(me.id,minor,currency,hourly,hourlyCurrency,v('show_phone',0),v('show_earnings',1),v('show_activity_stats',0),v('quiet_enabled',0),time(b.quietStart)?b.quietStart:(old?.quiet_start||'22:00'),time(b.quietEnd)?b.quietEnd:(old?.quiet_end||'07:00'),now).run();
  if(typeof b.publicProfile==='boolean')await env.DB.prepare('UPDATE profiles SET public_profile=?,updated_at=? WHERE user_id=?').bind(b.publicProfile?1:0,now,me.id).run();
  return out({ok:true});
 }
 if(p==='/api/growth/preferences'&&(m==='GET'||m==='PATCH')){
  await ensureProfileInsights(env);
  const old=await env.DB.prepare('SELECT weekly_reports,daily_tips,business_followups,plan_offers FROM growth_preferences WHERE user_id=?').bind(me.id).first();
  if(m==='GET')return out({preferences:{weeklyReports:old?.weekly_reports!==0,dailyTips:old?.daily_tips!==0,businessFollowups:old?.business_followups!==0,planOffers:old?.plan_offers!==0}});
  const b=await json(req,2000),v=(key,col)=>typeof b[key]==='boolean'?(b[key]?1:0):(old?.[col]??1),now=new Date().toISOString();
  await env.DB.prepare("INSERT INTO growth_preferences(user_id,weekly_reports,daily_tips,business_followups,plan_offers,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET weekly_reports=excluded.weekly_reports,daily_tips=excluded.daily_tips,business_followups=excluded.business_followups,plan_offers=excluded.plan_offers,updated_at=excluded.updated_at").bind(me.id,v('weeklyReports','weekly_reports'),v('dailyTips','daily_tips'),v('businessFollowups','business_followups'),v('planOffers','plan_offers'),now).run();
  return out({ok:true});
 }
 if(p==='/api/profile/analytics'&&m==='GET'){
  await ensureProfileInsights(env);
  const requestedDays=Number(u.searchParams.get('days')||30),days=Number.isFinite(requestedDays)?Math.max(7,Math.min(90,Math.floor(requestedDays))):30,since=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()-days*86400000));
  const [totals,daily,network,activity]=await Promise.all([
   env.DB.prepare('SELECT COUNT(*) views,COUNT(DISTINCT viewer_user_id) visitors FROM profile_views WHERE profile_user_id=? AND view_date>=?').bind(me.id,since).first(),
   env.DB.prepare('SELECT view_date,COUNT(*) views,COUNT(DISTINCT viewer_user_id) visitors FROM profile_views WHERE profile_user_id=? AND view_date>=? GROUP BY view_date ORDER BY view_date ASC').bind(me.id,since).all(),
   env.DB.prepare('SELECT COUNT(*) followers FROM user_follows WHERE followed_id=?').bind(me.id).first(),
   env.DB.prepare("SELECT COUNT(DISTINCT CASE WHEN l.status='active' THEN l.id END) activeListings,COUNT(p.id) proposalsReceived,SUM(CASE WHEN p.status IN ('accepted','completed') THEN 1 ELSE 0 END) progressedProposals FROM listings l LEFT JOIN proposals p ON p.listing_id=l.id AND p.created_at>=? WHERE l.owner_id=?").bind(since,me.id).first()
  ]);
  return out({days,views:Number(totals?.views||0),visitors:Number(totals?.visitors||0),followers:Number(network?.followers||0),activity:{activeListings:Number(activity?.activeListings||0),proposalsReceived:Number(activity?.proposalsReceived||0),progressedProposals:Number(activity?.progressedProposals||0)},daily:daily.results||[]});
 }
 if(p==='/api/profile'&&m==='PATCH'){const b=await json(req);if(['m','f'].includes(b.gender))await env.DB.prepare('UPDATE profiles SET gender=? WHERE user_id=?').bind(b.gender,me.id).run();if(/(https?:\/\/|\bwww\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|ao|co|io|me|ly|app|dev|info|biz|link|site|online|shop|store|xyz|pt|br|gg)\b/i.test(String(b.bio||'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'')))return err('Não são permitidos links na biografia.',422);const arr=(v,n)=>JSON.stringify(Array.isArray(v)?v.slice(0,n):[]),country=clean(b.country,2).toUpperCase(),currency=clean(b.currency,3).toUpperCase();if((b.country!=null&&!/^[A-Z]{2}$/.test(country))||(b.currency!=null&&!/^[A-Z]{3}$/.test(currency)))return err('País ou moeda inválidos.');await env.DB.batch([env.DB.prepare('UPDATE users SET name=? WHERE id=?').bind(clean(b.name,80)||me.name,me.id),env.DB.prepare('UPDATE profiles SET city=?,phone=?,bio=?,professions_json=?,skills_json=?,portfolio_json=?,experience_json=?,education_json=?,public_profile=COALESCE(?,public_profile),country=COALESCE(?,country),currency=COALESCE(?,currency),updated_at=? WHERE user_id=?').bind(clean(b.city,100),clean(b.phone,40),clean(b.bio,2000),arr(b.professions,20),arr(b.skills,40),arr(b.portfolio,30),arr(b.experience,30),arr(b.education,30),typeof b.publicProfile==='boolean'?(b.publicProfile?1:0):null,b.country==null?null:country,b.currency==null?null:currency,new Date().toISOString(),me.id)]);return out({ok:true})}
 // Gestão do portefólio profissional: apenas o proprietário pode carregar, consultar ou eliminar os seus ficheiros.
 if(p==='/api/portfolio'&&m==='GET'){const rows=await env.DB.prepare('SELECT id,title,description,original_name,content_type,size_bytes,created_at FROM portfolio_items WHERE user_id=? ORDER BY created_at DESC LIMIT 40').bind(me.id).all();return out({items:(rows.results||[]).map(x=>({...x,url:'/api/portfolio-media/'+x.id,mediaType:x.content_type.startsWith('video/')?'video':'image'}))})}
 if(p==='/api/portfolio'&&m==='POST'){
  const burst=await limitedUserAction(env,me.id);if(burst)return burst;
  if(!env.MEDIA)return err('Armazenamento de trabalhos indisponível.',503);
  if(!(req.headers.get('content-type')||'').includes('multipart/form-data'))return err('Envia os dados do trabalho em multipart/form-data.');
  const form=await req.formData(),file=form.get('file'),title=clean(form.get('title'),100),description=clean(form.get('description'),1200);
  if(!(file instanceof File)||!title)return err('Indica um título e seleciona uma fotografia ou vídeo.');
  const isVideo=file.type.startsWith('video/'),isImage=['image/jpeg','image/png','image/webp'].includes(file.type);
  if((isVideo&&!['video/mp4','video/webm'].includes(file.type))||(!isVideo&&!isImage))return err('Formato não permitido. Usa JPG, PNG, WEBP, MP4 ou WEBM.');
  const limit=isVideo?16*1024*1024:15*1024*1024;if(file.size<1||file.size>limit)return err(isVideo?'O vídeo deve ter até 16 MB para análise automática segura.':'A fotografia deve ter até 15 MB.');
  const count=await env.DB.prepare('SELECT COUNT(*) n FROM portfolio_items WHERE user_id=?').bind(me.id).first();if(Number(count?.n||0)>=40)return err('Atingiste o limite de 40 trabalhos no portefólio.');
  const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes.slice(0,16)),hex=[...head].map(x=>x.toString(16).padStart(2,'0')).join('');
  const valid=file.type==='image/jpeg'?hex.startsWith('ffd8ff'):file.type==='image/png'?hex.startsWith('89504e470d0a1a0a'):file.type==='image/webp'?hasWebpSignature(bytes):file.type==='video/mp4'?String.fromCharCode(...head.slice(4,8))==='ftyp':file.type==='video/webm'?hex.startsWith('1a45dfa3'):false;
  if(!valid)return err('O conteúdo do ficheiro não corresponde ao formato indicado.');
  const id=uid(),key='portfolio/'+me.id+'/'+id,name=clean(file.name.replace(/[\\\\/]/g,'_'),180)||'trabalho';
  const verdict=isVideo?await moderateVideoWithAI(env,{bytes,contentType:file.type,context:'Vídeo de portefólio profissional'}):await moderateImageWithAI(env,{bytes,contentType:file.type,context:'Imagem de portefólio profissional'});
  const metadata={title,description,original_name:name,content_type:file.type,size_bytes:file.size};
  if(verdict.decision==='block'){
   await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status,metadata_json) VALUES(?,?,'portfolio',?,?,?,?,?,?,?,?, 'removed',?)").bind(uid(),me.id,id,key,file.type,'block',verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,JSON.stringify(metadata)).run();
   return err('O ficheiro não pode ser publicado porque viola as regras de conteúdo.',422);
  }
  await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'private, no-store'},customMetadata:{ownerId:me.id,portfolioItemId:id,moderationStatus:verdict.decision}});
  const status=verdict.decision==='publish'?'approved':'pending';
  await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status,metadata_json) VALUES(?,?,'portfolio',?,?,?,?,?,?,?,?,?,?)").bind(uid(),me.id,id,key,file.type,verdict.decision,verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,status,JSON.stringify(metadata)).run();
  if(status==='approved')await env.DB.prepare('INSERT INTO portfolio_items(id,user_id,title,description,original_name,content_type,object_key,size_bytes) VALUES(?,?,?,?,?,?,?,?)').bind(id,me.id,title,description,name,file.type,key,file.size).run();
  await env.DB.prepare('UPDATE profiles SET updated_at=? WHERE user_id=?').bind(new Date().toISOString(),me.id).run();
  return out({ok:true,id,status:status==='approved'?'published':'pending_review',message:status==='approved'?'Trabalho publicado.':'O trabalho ficará privado até à revisão.'},status==='approved'?201:202);
 }
 const portfolioItem=p.match(/^\/api\/portfolio\/([\w-]+)$/);if(portfolioItem){const item=await env.DB.prepare('SELECT id,object_key FROM portfolio_items WHERE id=? AND user_id=?').bind(portfolioItem[1],me.id).first();if(!item)return err('Trabalho não encontrado.',404);if(m==='DELETE'){await env.MEDIA.delete(item.object_key);await env.DB.prepare('DELETE FROM portfolio_items WHERE id=? AND user_id=?').bind(item.id,me.id).run();await env.DB.prepare('UPDATE profiles SET updated_at=? WHERE user_id=?').bind(new Date().toISOString(),me.id).run();return out({ok:true})}return err('Método não permitido.',405)}
 if(p==='/api/profile/avatar'&&m==='POST'){
  const burst=await limitedUserAction(env,me.id);if(burst)return burst;
  if(!env.MEDIA)return err('Armazenamento de imagens indisponível.',503);
  const form=await req.formData(),file=form.get('file');
  if(!(file instanceof File)||file.size<1||file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))return err('Escolhe uma imagem JPG, PNG ou WEBP até 5 MB.');
  const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes.slice(0,16)),hex=[...head].map(x=>x.toString(16).padStart(2,'0')).join('');
  const valid=file.type==='image/jpeg'?hex.startsWith('ffd8ff'):file.type==='image/png'?hex.startsWith('89504e470d0a1a0a'):file.type==='image/webp'?hasWebpSignature(bytes):false;
  if(!valid)return err('O conteúdo da fotografia não corresponde ao formato indicado.');
  const id=uid(),key=`avatars/${me.id}/${id}`;
  const verdict=await moderateImageWithAI(env,{bytes,contentType:file.type,context:'Fotografia de perfil profissional'});
  if(verdict.decision==='block'){await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status) VALUES(?,?,'avatar',?,?,?,?,?,?,?,?,'removed')").bind(uid(),me.id,me.id,key,file.type,'block',verdict.category,verdict.reason,verdict.layer,verdict.confidence??null).run();return err('A fotografia não pode ser utilizada porque viola as regras de conteúdo.',422);}
  await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'private, no-store'},customMetadata:{ownerId:me.id,moderationStatus:verdict.decision}});
  const status=verdict.decision==='publish'?'approved':'pending';
  await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status) VALUES(?,?,'avatar',?,?,?,?,?,?,?,?,?)").bind(uid(),me.id,me.id,key,file.type,verdict.decision,verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,status).run();
  if(status==='approved'){const old=await env.DB.prepare('SELECT avatar_key FROM profiles WHERE user_id=?').bind(me.id).first();await env.DB.prepare('UPDATE profiles SET avatar_key=?,updated_at=? WHERE user_id=?').bind(key,new Date().toISOString(),me.id).run();if(old?.avatar_key)await env.MEDIA.delete(old.avatar_key).catch(()=>{});}
  return out({ok:true,status:status==='approved'?'published':'pending_review',url:status==='approved'?'/api/avatars/'+me.id:null,message:status==='approved'?'Fotografia atualizada.':'A fotografia ficará privada até à revisão.'},status==='approved'?201:202);
 }
 if(p==='/api/ratings'&&m==='POST'){const b=await json(req),target=clean(b.targetUserId,80),stars=Number(b.stars),comment=clean(b.comment,800);if(!target||target===me.id||!Number.isInteger(stars)||stars<1||stars>5)return err('Classificação inválida.');const targetExists=await env.DB.prepare("SELECT id FROM users WHERE id=? AND status='active' AND deletion_requested_at IS NULL").bind(target).first();if(!targetExists)return err('Utilizador não encontrado.',404);const interaction=await env.DB.prepare("SELECT 1 ok FROM proposals p WHERE p.status IN ('accepted','completed') AND ((p.sender_id=? AND p.receiver_id=?) OR (p.sender_id=? AND p.receiver_id=?)) LIMIT 1").bind(me.id,target,target,me.id).first();if(!interaction)return err('Só podes classificar alguém com quem tiveste uma proposta aceite ou concluída.',403);try{await env.DB.prepare('INSERT INTO profile_ratings(id,target_user_id,reviewer_user_id,stars,comment) VALUES(?,?,?,?,?)').bind(uid(),target,me.id,stars,comment).run()}catch{return err('Já classificaste este perfil ou a avaliação não pôde ser guardada.',409)}await notice(env,target,'rating','Nova classificação',`${me.name} avaliou o teu perfil com ${stars} estrela(s).`,{reviewerId:me.id});return out({ok:true},201)}
 // Upload privado de CV, certificados, portfólio e vídeo de apresentação.
 if(p==='/api/sync'&&m==='GET'){const r=await env.DB.prepare("SELECT (SELECT COUNT(*)||':'||COALESCE(MAX(updated_at),'') FROM listings WHERE status='active') l,(SELECT COUNT(*)||':'||COALESCE(SUM(read_at IS NULL),0) FROM notifications WHERE user_id=?1) n,(SELECT COUNT(*)||':'||COALESCE(MAX(updated_at),'') FROM proposals WHERE sender_id=?1 OR receiver_id=?1) p,(SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.participant_a=?1 OR c.participant_b=?1) m").bind(me.id).first();return out(r)}
 if(p==='/api/documents'&&m==='POST'){
  const burst=await limitedUserAction(env,me.id);if(burst)return burst;
  if(!env.MEDIA)return err('Armazenamento de ficheiros indisponível.',503);
  const ct=req.headers.get('content-type')||'';if(!ct.includes('multipart/form-data'))return err('Envia o ficheiro em multipart/form-data.');
  const form=await req.formData(),file=form.get('file'),category=clean(form.get('category'),30),allowed=['cv','certificate','portfolio','experience','education','intro_video'];
  if(!(file instanceof File)||!allowed.includes(category))return err('Ficheiro ou categoria inválidos.');
  const video=category==='intro_video',limit=video?16*1024*1024:10*1024*1024;if(file.size<1||file.size>limit)return err(video?'O vídeo deve ter no máximo 16 MB para análise automática segura.':'O documento deve ter no máximo 10 MB.');
  const types=video?['video/mp4','video/webm']:['application/pdf','image/jpeg','image/png','image/webp'];if(!types.includes(file.type))return err('Formato não permitido. Usa PDF, JPG, PNG, WEBP ou MP4/WEBM para vídeo.');
  const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes.slice(0,16)),hex=[...head].map(x=>x.toString(16).padStart(2,'0')).join('');
  const valid=file.type==='application/pdf'?hex.startsWith('25504446'):file.type==='image/jpeg'?hex.startsWith('ffd8ff'):file.type==='image/png'?hex.startsWith('89504e470d0a1a0a'):file.type==='image/webp'?hasWebpSignature(bytes):file.type==='video/mp4'?String.fromCharCode(...head.slice(4,8))==='ftyp':file.type==='video/webm'?hex.startsWith('1a45dfa3'):false;
  if(!valid)return err('O conteúdo do ficheiro não corresponde ao formato indicado.');
  const id=uid(),key='private/'+me.id+'/'+id,name=clean(file.name.replace(/[\\\\/]/g,'_'),180)||'documento';
  let verdict={decision:'publish',category:'document_review',reason:'Documento publicado sem revisão humana.',layer:'document_manual_review'};
  if(video)verdict=await moderateVideoWithAI(env,{bytes,contentType:file.type,context:'Vídeo de apresentação profissional'});
  else if(file.type.startsWith('image/'))verdict=await moderateImageWithAI(env,{bytes,contentType:file.type,context:'Imagem de documento profissional'});
  const metadata={category,original_name:name,size_bytes:file.size,is_public:1};
  if(verdict.decision==='block'){
   await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status,metadata_json) VALUES(?,?,'document',?,?,?,?,?,?,?,?, 'removed',?)").bind(uid(),me.id,id,key,file.type,'block',verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,JSON.stringify(metadata)).run();
   return err('O ficheiro não pode ser publicado porque viola as regras de conteúdo.',422);
  }
  await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'private, no-store'},customMetadata:{ownerId:me.id,documentId:id,moderationStatus:verdict.decision}});
  const status=verdict.decision==='publish'?'approved':'pending';
  await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status,metadata_json) VALUES(?,?,'document',?,?,?,?,?,?,?,?,?,?)").bind(uid(),me.id,id,key,file.type,verdict.decision,verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,status,JSON.stringify(metadata)).run();
  if(status==='approved')await env.DB.prepare('INSERT INTO documents(id,user_id,category,original_name,content_type,object_key,size_bytes,is_public) VALUES(?,?,?,?,?,?,?,1)').bind(id,me.id,category,name,file.type,key,file.size).run();
  return out({ok:true,id,status:status==='approved'?'published':'pending_review',message:status==='approved'?'Documento publicado.':'O ficheiro ficará privado até à revisão.'},status==='approved'?201:202);
 }
 if(p==='/api/documents'&&m==='GET'){const r=await env.DB.prepare('SELECT id,category,original_name,content_type,size_bytes,is_public,created_at FROM documents WHERE user_id=? ORDER BY created_at DESC').bind(me.id).all();return out({documents:r.results})}
 const doc=p.match(/^\/api\/documents\/([\w-]+)$/);if(doc){const d=await env.DB.prepare('SELECT id,user_id,original_name,content_type,object_key,size_bytes FROM documents WHERE id=? AND user_id=?').bind(doc[1],me.id).first();if(!d)return err('Documento não encontrado.',404);if(m==='DELETE'){await env.MEDIA.delete(d.object_key);await env.DB.prepare('DELETE FROM documents WHERE id=? AND user_id=?').bind(d.id,me.id).run();return out({ok:true})}if(m==='GET'){const obj=await env.MEDIA.get(d.object_key);if(!obj)return err('Ficheiro não encontrado.',404);return new Response(obj.body,{headers:{'content-type':d.content_type,'content-length':String(d.size_bytes),'content-disposition':`attachment; filename*=UTF-8''${encodeURIComponent(d.original_name)}`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}})}}
 if(p==='/api/favorites'&&m==='GET'){const r=await env.DB.prepare("SELECT l.id,l.owner_id,l.kind,l.title,l.description,l.price_minor,l.currency,l.city,l.province,l.country,l.work_mode,l.reach,l.media_json,l.created_at,f.created_at favorited_at,u.name owner_name,u.created_at owner_created_at,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END owner_plus_active,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END owner_avatar_url,(SELECT ROUND(AVG(stars),1) FROM profile_ratings pr WHERE pr.target_user_id=u.id) owner_rating_avg,(SELECT COUNT(*) FROM profile_ratings pr WHERE pr.target_user_id=u.id) owner_rating_count,(SELECT COUNT(*) FROM proposals ap WHERE ap.listing_id=l.id AND ap.status='accepted') accepted_proposals_count FROM listing_favorites f JOIN listings l ON l.id=f.listing_id JOIN users u ON u.id=l.owner_id JOIN profiles p ON p.user_id=u.id WHERE f.user_id=? AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL ORDER BY f.created_at DESC LIMIT 100").bind(me.id).all();return out({listings:r.results||[]})}
 if(p==='/api/favorites'&&m==='POST'){const b=await json(req,1000),id=clean(b.listingId,80);if(!id)return err('Anúncio inválido.');const listing=await env.DB.prepare("SELECT id FROM listings WHERE id=? AND status='active'").bind(id).first();if(!listing)return err('Anúncio não encontrado ou indisponível.',404);await env.DB.prepare('INSERT OR IGNORE INTO listing_favorites(user_id,listing_id) VALUES(?,?)').bind(me.id,id).run();return out({ok:true,favorited:true},201)}
 const favoriteMatch=p.match(/^\/api\/favorites\/([\w-]+)$/);if(favoriteMatch&&m==='DELETE'){await env.DB.prepare('DELETE FROM listing_favorites WHERE user_id=? AND listing_id=?').bind(me.id,favoriteMatch[1]).run();return out({ok:true,favorited:false})}
 if(p==='/api/jobs'&&m==='GET'){await ensureJobsIndex(env);const sp=u.searchParams,q0=clean(sp.get('q'),80).replace(/[\\%_]/g,'\\$&'),intent=sp.get('intent')==='seeking'?'seeking':'offering',contract=JOB_CONTRACTS.includes(sp.get('contract'))?sp.get('contract'):null,mode0=JOB_MODES.includes(sp.get('mode'))?sp.get('mode'):null,province=clean(sp.get('province'),80),ce=clean(sp.get('country'),2).toUpperCase(),country=/^[A-Z]{2}$/.test(ce)?ce:null,cursor=clean(sp.get('cursor'),40),where=["l.kind='job'","l.status='active'","u.status='active'","u.deletion_requested_at IS NULL","l.owner_id<>?","NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=? AND b.blocked_id=l.owner_id) OR (b.blocker_id=l.owner_id AND b.blocked_id=?))",JOB_INTENT_SQL+'=?'],args=[me.id,me.id,me.id,intent];if(country){where.push('l.country=?');args.push(country)}if(province){where.push('l.province=?');args.push(province)}if(mode0){where.push('l.work_mode=?');args.push(mode0)}if(contract&&intent==='offering'){where.push("json_extract(l.job_details_json,'$.contractType')=?");args.push(contract)}if(q0){where.push("(l.title LIKE ? ESCAPE '\\' OR l.description LIKE ? ESCAPE '\\' OR l.job_details_json LIKE ? ESCAPE '\\')");const like='%'+q0+'%';args.push(like,like,like)}if(cursor){where.push('l.created_at<?');args.push(cursor)}const r=await env.DB.prepare(JOB_SELECT+where.join(' AND ')+' ORDER BY l.created_at DESC LIMIT 21').bind(600,me.id,...args).all(),rows=r.results||[],more=rows.length>20;return out({jobs:rows.slice(0,20),nextCursor:more?rows[19].created_at:null})}
 if(p==='/api/jobs/available'&&m==='GET'){await ensureJobsIndex(env);const since=new URL(req.url).searchParams.get('since');const row=await env.DB.prepare("SELECT COUNT(*) n FROM (SELECT l.id FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.kind='job' AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL AND l.owner_id<>? AND (? IS NULL OR datetime(l.created_at)>datetime(?)) AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=? AND b.blocked_id=l.owner_id) OR (b.blocker_id=l.owner_id AND b.blocked_id=?)) AND NOT EXISTS (SELECT 1 FROM proposals pr WHERE pr.listing_id=l.id AND pr.sender_id=?) AND "+JOB_INTENT_SQL+"=? LIMIT 100)").bind(me.id,since,since,me.id,me.id,me.id,'offering').first();return out({available:Number(row?.n||0)})} const jobOne=p.match(/^\/api\/jobs\/([\w-]+)$/);if(jobOne&&m==='GET'){const row=await env.DB.prepare(JOB_SELECT+"l.id=? AND l.kind='job' AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL").bind(5000,me.id,jobOne[1]).first();if(!row)return err('Vaga indisponível.',404);return out({job:row})}
 const jobApply=p.match(/^\/api\/jobs\/([\w-]+)\/apply$/);if(jobApply&&m==='POST'){const burst=await limitedUserAction(env,me.id);if(burst)return burst;const dailyJobs=await newAccountDailyLimit(env,me.id,'job_application',15);if(dailyJobs)return dailyJobs;const termsOk=await env.DB.prepare("SELECT 1 ok FROM terms_acceptances WHERE user_id=? AND document_key='terms' AND document_version=? LIMIT 1").bind(me.id,TERMS_VERSION).first();if(!termsOk)return out({error:'Aceita a versão atual dos Termos antes de te candidatares.',code:'terms_acceptance_required',termsVersion:TERMS_VERSION},428);const b=await json(req,8000),message=clean(b.message,2000),job=await env.DB.prepare("SELECT l.id,l.owner_id,l.title,l.currency,"+JOB_INTENT_SQL+" intent FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.id=? AND l.kind='job' AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL").bind(jobApply[1]).first();if(!job||job.owner_id===me.id)return err('Vaga indisponível.',404);if(job.intent!=='offering')return err('Este anúncio não é uma vaga. Abre o perfil da pessoa e envia-lhe uma mensagem.',409);if(message.length<10)return err('Escreve uma mensagem de apresentação com pelo menos 10 letras.');if(await env.DB.prepare('SELECT 1 x FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').bind(me.id,job.owner_id,job.owner_id,me.id).first())return err('Não é possível candidatar-te a esta vaga.',403);const already=await env.DB.prepare('SELECT id FROM proposals WHERE sender_id=? AND listing_id=? LIMIT 1').bind(me.id,job.id).first();if(already)return out({ok:true,proposalId:already.id,replayed:true},200);const gatePlus=await plusIsActive(env,me.id),dayStart=angolaPeriodStart('day'),gateCount=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?) n").bind(me.id,dayStart,me.id,dayStart).first();if(!gatePlus&&Number(gateCount?.n||0)>=FREE_LIMITS.proposalsPerDay&&b.payWithCoins!==true)return limitHit(env,me.id,'proposal');const moderation=await moderateTextWithAI(env,me.id,'proposal',message),proposalId=uid();if(moderation.decision==='block'){await saveModerationDecision(env,me.id,'proposal',proposalId,moderation);return err(moderation.reason||'A mensagem não cumpre as regras da comunidade.',422,'content_blocked')}const conversationId=uid();let inserted;if(gatePlus){inserted=await env.DB.prepare('INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) VALUES(?,?,?,?,?,NULL,?,NULL) RETURNING id').bind(proposalId,job.id,me.id,job.owner_id,message,job.currency||'AOA').first()}else{inserted=await env.DB.prepare("INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) SELECT ?,?,?,?,?,NULL,?,NULL WHERE (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?)<"+FREE_LIMITS.proposalsPerDay+" RETURNING id").bind(proposalId,job.id,me.id,job.owner_id,message,job.currency||'AOA',me.id,dayStart,me.id,dayStart).first()}let paidWithCoins=false;if(!inserted){if(b.payWithCoins!==true)return limitHit(env,me.id,'proposal');const feeId=uid(),cost=COIN_COST.proposal,paidAt=new Date().toISOString();await env.DB.batch([env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) SELECT ?,?,'proposal_fee',?,?,?,'posted' WHERE (SELECT available_coins FROM wallets WHERE user_id=?)>=? AND ((SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?))>="+FREE_LIMITS.proposalsPerDay).bind(feeId,me.id,-cost,proposalId,'fee:proposal:'+proposalId,me.id,cost,me.id,dayStart,me.id,dayStart),env.DB.prepare("UPDATE wallets SET available_coins=available_coins-?,updated_at=? WHERE user_id=? AND EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(cost,paidAt,me.id,feeId),env.DB.prepare("INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) SELECT ?,?,?,?,?,NULL,?,NULL WHERE EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(proposalId,job.id,me.id,job.owner_id,message,job.currency||'AOA',feeId)]);inserted=await env.DB.prepare('SELECT id FROM proposals WHERE id=?').bind(proposalId).first();if(!inserted)return limitHit(env,me.id,'proposal',402);paidWithCoins=true}await saveModerationDecision(env,me.id,'proposal',proposalId,{...moderation,decision:'publish'});await incrementDailyAction(env,me.id,'job_application');await env.DB.prepare('INSERT INTO conversations(id,proposal_id,participant_a,participant_b) VALUES(?,?,?,?)').bind(conversationId,proposalId,me.id,job.owner_id).run();await notice(env,job.owner_id,'proposal','Nova candidatura',`${me.name} candidatou-se à vaga «${job.title}».`,{proposalId,conversationId,url:'/?conversation='+encodeURIComponent(conversationId)});const usage=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?) n").bind(me.id,dayStart,me.id,dayStart).first();return out({ok:true,proposalId,conversationId,plusActive:gatePlus,applicationsToday:Number(usage?.n||0),paidWithCoins,costCoins:paidWithCoins?COIN_COST.proposal:0,coins:await walletBalance(env,me.id)},201)}
 if(p==='/api/listings'&&m==='GET'){const k=u.searchParams.get('kind'),q=clean(u.searchParams.get('q'),100),kind=['job','product','service'].includes(k)?k:null,c=clean(u.searchParams.get('country'),2).toUpperCase(),country=/^[A-Z]{2}$/.test(c)?c:null;const r=await env.DB.prepare("SELECT l.id,l.owner_id,l.kind,l.status listing_status,l.title,l.description,l.price_minor,l.currency,l.city,l.province,l.country,l.work_mode,l.reach,l.job_details_json,l.media_json,l.created_at,a.start_price_minor auction_start_price_minor,a.currency auction_currency,a.ends_at auction_ends_at,a.status auction_status,(SELECT MAX(ab.amount_minor) FROM auction_bids ab WHERE ab.listing_id=l.id) auction_highest_minor,(SELECT COUNT(*) FROM auction_bids ab WHERE ab.listing_id=l.id) auction_bid_count,u.name owner_name,u.created_at owner_created_at,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=u.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END owner_plus_active,CASE WHEN (p.avatar_key IS NOT NULL OR p.gender IS NOT NULL) THEN '/api/avatars/'||u.id ELSE NULL END owner_avatar_url,(SELECT ROUND(AVG(stars),1) FROM profile_ratings pr WHERE pr.target_user_id=u.id) owner_rating_avg,(SELECT COUNT(*) FROM profile_ratings pr WHERE pr.target_user_id=u.id) owner_rating_count,(SELECT COUNT(*) FROM proposals ap WHERE ap.listing_id=l.id AND ap.status='accepted') accepted_proposals_count,(SELECT COUNT(*) FROM proposals pp WHERE pp.listing_id=l.id) proposal_count FROM listings l JOIN users u ON u.id=l.owner_id JOIN profiles p ON p.user_id=u.id LEFT JOIN auctions a ON a.listing_id=l.id WHERE (l.status='active' OR (l.status='closed' AND l.owner_id=?)) AND u.status='active' AND u.deletion_requested_at IS NULL AND NOT EXISTS(SELECT 1 FROM blocks bl WHERE (bl.blocker_id=? AND bl.blocked_id=u.id) OR (bl.blocker_id=u.id AND bl.blocked_id=?)) AND (? IS NULL OR l.kind=?) AND ((l.status='closed' AND l.owner_id=?) OR (? IS NULL OR l.country=? OR (l.work_mode='remote' AND l.reach='worldwide') OR (l.work_mode='remote' AND l.reach='national' AND l.country=?))) AND ((l.status='closed' AND l.owner_id=?) OR (?='' OR l.title LIKE '%'||?||'%' OR l.description LIKE '%'||?||'%' OR l.city LIKE '%'||?||'%' OR l.province LIKE '%'||?||'%')) ORDER BY l.created_at DESC LIMIT 100").bind(me.id,me.id,me.id,kind,kind,me.id,country,country,country,me.id,q,q,q,q,q).all();return out({listings:r.results})}
 if(p==='/api/listings'&&m==='POST'){const b=await json(req,20000),clientId=clean(b.clientListingId,80);{let existing=clientId?await env.DB.prepare('SELECT id,owner_id,title,description,country,currency,media_json FROM listings WHERE id=?').bind(clientId).first():null;/* Mesmo anúncio enviado duas vezes (toque duplo, repetição por rede lenta ou app antiga sem identificador): devolve o que já existe em vez de criar outro. */if(!existing)existing=await env.DB.prepare('SELECT id,owner_id,title,description,country,currency,media_json FROM listings WHERE owner_id=? AND title=? AND description=? AND created_at>=? ORDER BY created_at DESC LIMIT 1').bind(me.id,clean(b.title,120),clean(b.description,5000),new Date(Date.now()-120000).toISOString()).first();if(existing){if(existing.owner_id!==me.id||existing.title!==clean(b.title,120)||existing.description!==clean(b.description,5000))return err('Este identificador de publicação já foi utilizado com outros dados.',409);const usage=await env.DB.prepare('SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?').bind(me.id,angolaPeriodStart('month')).first();let mediaCount=0;try{mediaCount=JSON.parse(existing.media_json||'[]').length}catch{}const existingAuction=await env.DB.prepare('SELECT start_price_minor,currency,ends_at FROM auctions WHERE listing_id=?').bind(existing.id).first(),fee=await env.DB.prepare("SELECT 1 ok FROM wallet_ledger WHERE user_id=? AND idempotency_key=? AND event_type='listing_fee' AND status='posted'").bind(me.id,'fee:listing:'+existing.id).first();return out({id:existing.id,ok:true,country:existing.country,currency:existing.currency,plusActive:await plusIsActive(env,me.id),postsThisMonth:Number(usage?.n||0),paidWithCoins:!!fee,costCoins:fee?COIN_COST.listing:0,coins:await walletBalance(env,me.id),mediaCount,auction:existingAuction?{enabled:true,endsAt:existingAuction.ends_at,currency:existingAuction.currency,startPriceMinor:existingAuction.start_price_minor}:null,replayed:true},200)}}const burst=await limitedUserAction(env,me.id);if(burst)return burst;const dailyLimit=await newAccountDailyLimit(env,me.id,'listing',3);if(dailyLimit)return dailyLimit;const accepted=await env.DB.prepare("SELECT 1 ok FROM terms_acceptances WHERE user_id=? AND document_key='terms' AND document_version=? LIMIT 1").bind(me.id,TERMS_VERSION).first();if(!accepted)return out({error:'Aceita a versão atual dos Termos antes de publicar.',code:'terms_acceptance_required',termsVersion:TERMS_VERSION},428);const kind=b.kind,title=clean(b.title,120),desc=clean(b.description,5000),jobDetails=kind!=='job'&&(b.jobDetails?.requirements||b.jobDetails?.skills||(kind==='service'&&b.jobDetails?.intent==='offering'))?JSON.stringify({...(kind==='service'&&b.jobDetails?.intent==='offering'?{intent:'offering'}:{}),skills:clean(b.jobDetails.skills,2000),requirements:clean(b.jobDetails.requirements,3000)}):kind==='job'&&b.jobDetails&&typeof b.jobDetails==='object'?JSON.stringify({skills:clean(b.jobDetails.skills,2000),requirements:clean(b.jobDetails.requirements,3000),responsibilities:clean(b.jobDetails.responsibilities,3000),salaryType:['undisclosed','fixed','range','negotiable','to_agree'].includes(b.jobDetails.salaryType)?b.jobDetails.salaryType:'undisclosed',salaryMin:b.jobDetails.salaryMin==null?null:Number(b.jobDetails.salaryMin),salaryMax:b.jobDetails.salaryMax==null?null:Number(b.jobDetails.salaryMax),salaryPeriod:['monthly','weekly','daily','project'].includes(b.jobDetails.salaryPeriod)?b.jobDetails.salaryPeriod:'monthly',contractType:['unspecified','permanent','fixed_term','temporary','freelance','internship'].includes(b.jobDetails.contractType)?b.jobDetails.contractType:'unspecified',intent:['offering','seeking'].includes(b.jobDetails.intent)?b.jobDetails.intent:null,schedule:clean(b.jobDetails.schedule,120),applicationDeadline:/^\d{4}-\d{2}-\d{2}$/.test(String(b.jobDetails.applicationDeadline||''))?b.jobDetails.applicationDeadline:null}):null,auctionEnabled=b.auction?.enabled===true,price=auctionEnabled?Number(b.auction.startPriceMinor):(b.priceMinor==null?null:Number(b.priceMinor));if(!['job','product','service'].includes(kind)||title.length<3||desc.length<5||(price!==null&&(!Number.isSafeInteger(price)||price<0))||(b.jobDetails&&kind==='job'&&(b.jobDetails.salaryType==='fixed'&&b.jobDetails.salaryMin==null||b.jobDetails.salaryType==='range'&&(b.jobDetails.salaryMin==null||b.jobDetails.salaryMax==null)||(b.jobDetails.salaryMin!=null&&(!Number.isFinite(Number(b.jobDetails.salaryMin))||Number(b.jobDetails.salaryMin)<0))||(b.jobDetails.salaryMax!=null&&(!Number.isFinite(Number(b.jobDetails.salaryMax))||Number(b.jobDetails.salaryMax)<0))||(b.jobDetails.salaryType==='range'&&b.jobDetails.salaryMin!=null&&b.jobDetails.salaryMax!=null&&Number(b.jobDetails.salaryMin)>Number(b.jobDetails.salaryMax))))||(auctionEnabled&&kind!=='product'))return err('Dados do anúncio inválidos. Para criar um leilão, seleciona uma venda de produto e um valor inicial válido.');const gatePlus=await plusIsActive(env,me.id),gateMonth=angolaPeriodStart('month'),gateCount=await env.DB.prepare('SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?').bind(me.id,gateMonth).first();const freeMax=FREE_LIMITS.listingsPerMonth+(gatePlus?0:await extraSlots(env,me.id,gateMonth));if(!gatePlus&&Number(gateCount?.n||0)>=freeMax&&b.payWithCoins!==true)return limitHit(env,me.id,'listing');const human=await verifyTurnstileForRequest(req,env,b.turnstileToken);if(!human.ok)return err('Conclui novamente a verificação de segurança antes de publicar.',403);const moderation=await moderateTextWithAI(env,me.id,'listing',title+' '+desc),id=clientId||uid();if(auctionEnabled&&['gambling','adult'].includes(moderation.category)){moderation.decision='block';moderation.reason='Conteúdo relacionado com apostas ou conteúdo adulto não é permitido em leilões.'}if(moderation.decision==='block'){const decisionId=await saveModerationDecision(env,me.id,'listing',id,{...moderation,decision:'block'});await notice(env,me.id,'moderation','Anúncio não publicado',moderation.reason,{decisionId,appealAvailable:true,url:'/moderation-appeals'});return out({error:moderation.reason,decisionId,appealAvailable:true,appealUrl:'/moderation-appeals'},422)}/* Publicações não aguardam revisão humana. Bloqueios explícitos continuam a ser aplicados; decisões de revisão seguem para publicação normal. */const requestedCountry=clean(b.country,2).toUpperCase(),country=/^[A-Z]{2}$/.test(requestedCountry)?requestedCountry:(clean(req.cf?.country,2).toUpperCase()||'AO'),requestedCurrency=clean(auctionEnabled?b.auction.currency:b.currency,3).toUpperCase(),currency=/^[A-Z]{3}$/.test(requestedCurrency)?requestedCurrency:'AOA',province=clean(b.province,100),workMode=['onsite','remote','hybrid'].includes(b.workMode)?b.workMode:'onsite',reach=workMode==='remote'&&['local','national','worldwide'].includes(b.reach)?b.reach:'local';if(reach==='worldwide'&&workMode!=='remote')return err('O alcance mundial só está disponível para anúncios remotos.');const plusActive=await plusIsActive(env,me.id),monthStart=angolaPeriodStart('month');let inserted;if(plusActive){inserted=await env.DB.prepare('INSERT INTO listings(id,owner_id,kind,title,description,price_minor,currency,city,province,country,work_mode,reach,job_details_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id').bind(id,me.id,kind,title,desc,price,currency,clean(b.city,100),province,country,workMode,reach,jobDetails).first()}else{inserted=await env.DB.prepare('INSERT INTO listings(id,owner_id,kind,title,description,price_minor,currency,city,province,country,work_mode,reach,job_details_json) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM monthly_posts WHERE owner_id=? AND created_at>=?)<'+freeMax+' RETURNING id').bind(id,me.id,kind,title,desc,price,currency,clean(b.city,100),province,country,workMode,reach,jobDetails,me.id,monthStart).first()}let paidWithCoins=false;if(!inserted){if(b.payWithCoins!==true)return limitHit(env,me.id,'listing');const feeId=uid(),cost=COIN_COST.listing,paidAt=new Date().toISOString();await env.DB.batch([env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) SELECT ?,?,'listing_fee',?,?,?,'posted' WHERE (SELECT available_coins FROM wallets WHERE user_id=?)>=? AND (SELECT COUNT(*) FROM monthly_posts WHERE owner_id=? AND created_at>=?)>="+freeMax).bind(feeId,me.id,-cost,id,'fee:listing:'+id,me.id,cost,me.id,monthStart),env.DB.prepare("UPDATE wallets SET available_coins=available_coins-?,updated_at=? WHERE user_id=? AND EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(cost,paidAt,me.id,feeId),env.DB.prepare("INSERT INTO listings(id,owner_id,kind,title,description,price_minor,currency,city,province,country,work_mode,reach,job_details_json) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(id,me.id,kind,title,desc,price,currency,clean(b.city,100),province,country,workMode,reach,jobDetails,feeId)]);inserted=await env.DB.prepare('SELECT id FROM listings WHERE id=?').bind(id).first();if(!inserted)return limitHit(env,me.id,'listing',402);paidWithCoins=true}let auctionResult={ok:true,enabled:false};if(auctionEnabled){auctionResult=await createAuctionForListing(env,me.id,id,b.auction);if(!auctionResult.ok){await env.DB.prepare('DELETE FROM listings WHERE id=? AND owner_id=?').bind(id,me.id).run();if(paidWithCoins){const refundId=uid(),refundAt=new Date().toISOString();await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) VALUES(?,?,'listing_fee_refund',?,?,?,'posted')").bind(refundId,me.id,COIN_COST.listing,id,'fee:listing-refund:'+id),env.DB.prepare('UPDATE wallets SET available_coins=available_coins+?,updated_at=? WHERE user_id=? AND EXISTS(SELECT 1 FROM wallet_ledger WHERE id=?)').bind(COIN_COST.listing,refundAt,me.id,refundId)]);}return auctionResult.response}}await saveModerationDecision(env,me.id,'listing',id,{...moderation,decision:'publish'});await incrementDailyAction(env,me.id,'listing');if(ctx&&typeof ctx.waitUntil==='function')ctx.waitUntil(broadcastPost(env,me.id,id,title,kind,country,workMode));const usage=await env.DB.prepare('SELECT COUNT(*) n FROM monthly_posts WHERE owner_id=? AND created_at>=?').bind(me.id,monthStart).first();return out({id,ok:true,country,currency,plusActive,postsThisMonth:Number(usage?.n||0),paidWithCoins,costCoins:paidWithCoins?COIN_COST.listing:0,coins:await walletBalance(env,me.id),auction:auctionResult.enabled?{enabled:true,endsAt:auctionResult.endsAt,currency:auctionResult.currency,startPriceMinor:auctionResult.startPriceMinor,durationDays:auctionResult.durationDays}:null},201)}
 const listingMediaUpload=p.match(/^\/api\/listings\/([\w-]+)\/media$/);if(listingMediaUpload&&m==='POST'){
  if(!env.MEDIA)return err('Armazenamento de imagens indisponível.',503);
  const burst=await limitedUserAction(env,me.id);if(burst)return burst;
  const listing=await env.DB.prepare("SELECT id,media_json FROM listings WHERE id=? AND owner_id=? AND status='active'").bind(listingMediaUpload[1],me.id).first();
  if(!listing)return err('Anúncio não encontrado.',404);
  const form=await req.formData(),files=form.getAll('files').filter(x=>x instanceof File);
  if(!files.length||files.length>4)return err('Envia entre 1 e 4 fotografias.');
  let media=[];try{media=JSON.parse(listing.media_json||'[]')}catch{}
  if(media.length+files.length>4)return err('O anúncio permite até 4 fotografias.');
  let blocked=0;
  for(const file of files){
   if(file.size<1||file.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))return err('Cada fotografia deve ser JPG, PNG ou WEBP até 5 MB.');
   const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes.slice(0,16)),hex=[...head].map(x=>x.toString(16).padStart(2,'0')).join('');
   const valid=file.type==='image/jpeg'?hex.startsWith('ffd8ff'):file.type==='image/png'?hex.startsWith('89504e470d0a1a0a'):hasWebpSignature(bytes);
   if(!valid)return err('O conteúdo do ficheiro não corresponde ao formato indicado.');
   const id=uid(),key='listings/'+listing.id+'/'+id;
   const verdict=await moderateImageWithAI(env,{bytes,contentType:file.type,context:'Fotografia de anúncio '+listing.id});
   if(verdict.decision==='block'){
    blocked++;
    await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status) VALUES(?,?,'listing',?,?,?,?,?,?,?,?, 'removed')").bind(uid(),me.id,listing.id,key,file.type,'block',verdict.category,verdict.reason,verdict.layer,verdict.confidence??null).run();
    continue;
   }
   // Anúncios e respetivas fotografias ficam disponíveis imediatamente; não existe fila de revisão humana.
   await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:file.type,cacheControl:'private, no-store'},customMetadata:{ownerId:me.id,listingId:listing.id,moderationStatus:'approved'}});
   await env.DB.prepare("INSERT INTO media_moderation(id,owner_id,context_type,context_id,object_key,content_type,decision,category,reason,layer,confidence,status) VALUES(?,?,'listing',?,?,?,?,?,?,?,?,?)").bind(uid(),me.id,listing.id,key,file.type,'publish',verdict.category,verdict.reason,verdict.layer,verdict.confidence??null,'approved').run();
   media.push({id,key,type:file.type,moderationStatus:'approved'});
  }
  await env.DB.prepare('UPDATE listings SET media_json=?,updated_at=? WHERE id=? AND owner_id=?').bind(JSON.stringify(media),new Date().toISOString(),listing.id,me.id).run();
  return out({ok:true,count:media.length,pending:0,blocked,status:'published'},201);
 }
 const listingEdit=p.match(/^\/api\/listings\/([\w-]+)$/);if(listingEdit&&m==='PATCH'){
  const b=await json(req,7000),listing=await env.DB.prepare("SELECT id,title,kind FROM listings WHERE id=? AND owner_id=? AND status='active'").bind(listingEdit[1],me.id).first();
  if(!listing)return err('Anúncio não encontrado ou indisponível.',404);
  if(b.status==='closed'){
   const selectedId=clean(b.proposalId,80);
   const selected=await env.DB.prepare("SELECT id,sender_id FROM proposals WHERE id=? AND listing_id=? AND receiver_id=? AND status='accepted'").bind(selectedId,listing.id,me.id).first();
   if(!selected)return err('Para encerrar a publicação, escolhe primeiro uma proposta e inicia a negociação com essa pessoa.',409);
   const others=await env.DB.prepare("SELECT DISTINCT sender_id FROM proposals WHERE listing_id=? AND id<>? AND sender_id<>? AND status IN ('sent','accepted')").bind(listing.id,selected.id,selected.sender_id).all();
   const now=new Date().toISOString();
   const changes=await env.DB.batch([
    env.DB.prepare("UPDATE listings SET status='closed',updated_at=? WHERE id=? AND owner_id=? AND status='active'").bind(now,listing.id,me.id),
    env.DB.prepare("UPDATE proposals SET status='cancelled',updated_at=? WHERE listing_id=? AND id<>? AND status IN ('sent','accepted')").bind(now,listing.id,selected.id)
   ]);
   if(!Number(changes?.[0]?.meta?.changes||0))return err('Esta publicação já foi encerrada. Atualiza a página.',409);
   const notified=new Set();
   for(const row of others.results||[]){if(!row.sender_id||notified.has(row.sender_id))continue;notified.add(row.sender_id);await notice(env,row.sender_id,'listing_closed','Publicação encerrada',`A publicação «${listing.title}» foi encerrada pelo proprietário e já não aceita novas propostas.`,{listingId:listing.id,proposalId:selected.id,url:'/'})}
   await notice(env,selected.sender_id,'proposal_status','Foste selecionado',`O proprietário selecionou-te para «${listing.title}» e encerrou a publicação.`,{listingId:listing.id,proposalId:selected.id,status:'selected',url:'/'});
   return out({ok:true,id:listing.id,status:'closed',selectedProposalId:selected.id});
  }
  const title=clean(b.title,120),description=clean(b.description,5000);
  if(title.length<3||description.length<5)return err('O título deve ter pelo menos 3 caracteres e a descrição 5.');
  if(/(https?:\/\/|\bwww\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|ao|co|io|me|ly|app|dev|info|biz|link|site|online|shop|store|xyz|pt|br|gg)\b/i.test(String(title+' '+description||'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'')))return err('Não são permitidos links nos anúncios.',422);
  const proposals=await env.DB.prepare('SELECT COUNT(*) n FROM proposals WHERE listing_id=?').bind(listing.id).first();
  if(Number(proposals?.n||0)>0)return err('Este anúncio já recebeu propostas e não pode ser editado.',409);
  await env.DB.prepare("UPDATE listings SET title=?,description=?,updated_at=? WHERE id=? AND owner_id=? AND status='active'").bind(title,description,new Date().toISOString(),listing.id,me.id).run();
  return out({ok:true,id:listing.id,title,description});
 }
const listingDelete=p.match(/^\/api\/listings\/([\w-]+)$/);if(listingDelete&&m==='DELETE'){const item=await env.DB.prepare('SELECT id,media_json FROM listings WHERE id=? AND owner_id=?').bind(listingDelete[1],me.id).first();if(!item)return err('Anúncio não encontrado.',404);const now=new Date().toISOString(),used=await env.DB.prepare('SELECT 1 ok FROM proposals WHERE listing_id=? LIMIT 1').bind(item.id).first();
  // Sem propostas: apaga a linha. Com propostas: limpa o conteúdo e mantém as conversas dos outros.
  if(used)await env.DB.batch([env.DB.prepare("UPDATE listings SET status='removed',title='Anúncio apagado',description='',price_minor=NULL,media_json='[]',updated_at=? WHERE id=?").bind(now,item.id),env.DB.prepare("UPDATE proposals SET status='cancelled',updated_at=? WHERE listing_id=? AND status IN ('sent','accepted')").bind(now,item.id)]);
  else await env.DB.prepare('DELETE FROM listings WHERE id=?').bind(item.id).run();
  try{const keys=JSON.parse(item.media_json||'[]').map(x=>x.key).filter(Boolean);if(keys.length)await env.MEDIA.delete(keys)}catch(e){console.error('listing media delete',e)}
  return out({ok:true})}
 if(p==='/api/proposals'&&m==='GET'){
  const r=await env.DB.prepare("SELECT p.id,p.listing_id,p.sender_id,p.receiver_id,p.message,p.price_minor,p.currency,p.delivery_days,p.status,p.created_at,p.updated_at,l.kind listing_kind,l.status listing_status,l.title listing_title,l.description listing_description,l.price_minor listing_price_minor,l.currency listing_currency,l.city listing_city,l.province listing_province,l.work_mode listing_work_mode,l.reach listing_reach,l.country listing_country,l.job_details_json listing_job_details_json,l.media_json listing_media_json,l.owner_id listing_owner_id,su.name sender_name,sp.city sender_city,CASE WHEN (sp.avatar_key IS NOT NULL OR sp.gender IS NOT NULL) THEN '/api/avatars/'||su.id ELSE NULL END sender_avatar_url,ru.name receiver_name,rp.city receiver_city,CASE WHEN (rp.avatar_key IS NOT NULL OR rp.gender IS NOT NULL) THEN '/api/avatars/'||ru.id ELSE NULL END receiver_avatar_url,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=su.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END sender_plus_active,CASE WHEN EXISTS(SELECT 1 FROM user_subscriptions us WHERE us.user_id=ru.id AND us.status='active' AND us.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')) THEN 1 ELSE 0 END receiver_plus_active FROM proposals p JOIN listings l ON l.id=p.listing_id JOIN users su ON su.id=p.sender_id JOIN profiles sp ON sp.user_id=su.id JOIN users ru ON ru.id=p.receiver_id JOIN profiles rp ON rp.user_id=ru.id WHERE p.sender_id=? OR p.receiver_id=? ORDER BY p.updated_at DESC LIMIT 100").bind(me.id,me.id).all();
  return out({proposals:r.results});
 }
 if(p==='/api/proposals'&&m==='POST'){const burst=await limitedUserAction(env,me.id);if(burst)return burst;const dailyLimit=await newAccountDailyLimit(env,me.id,'proposal',15);if(dailyLimit)return dailyLimit;const accepted=await env.DB.prepare("SELECT 1 ok FROM terms_acceptances WHERE user_id=? AND document_key='terms' AND document_version=? LIMIT 1").bind(me.id,TERMS_VERSION).first();if(!accepted)return out({error:'Aceita a versão atual dos Termos antes de enviar propostas.',code:'terms_acceptance_required',termsVersion:TERMS_VERSION},428);const b=await json(req,12000),listingId=clean(b.listingId,80),message=clean(b.message,4000),listing=await env.DB.prepare("SELECT l.id,l.owner_id,l.title,l.currency FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.id=? AND l.status='active' AND u.status='active' AND u.deletion_requested_at IS NULL").bind(listingId).first(),price=b.priceMinor==null?null:Number(b.priceMinor);if(!listing||listing.owner_id===me.id||message.length<10||(price!==null&&(!Number.isSafeInteger(price)||price<0)))return err('Proposta inválida.');const gatePlus=await plusIsActive(env,me.id),gateDay=angolaPeriodStart('day'),gateCount=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?) n").bind(me.id,gateDay,me.id,gateDay).first();if(!gatePlus&&Number(gateCount?.n||0)>=FREE_LIMITS.proposalsPerDay&&b.payWithCoins!==true)return limitHit(env,me.id,'proposal');
// Esta rota envia uma única proposta; o Turnstile fica reservado para um futuro endpoint de envio em massa. O limite por utilizador continua ativo.
if(await env.DB.prepare('SELECT 1 x FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').bind(me.id,listing.owner_id,listing.owner_id,me.id).first())return err('Não é possível enviar propostas a este utilizador.',403);if(await env.DB.prepare('SELECT 1 x FROM auctions WHERE listing_id=?').bind(listingId).first())return err('Este anúncio é um leilão. Dá um lance em vez de enviar uma proposta.',409,'auction_use_bids');const recentProposal=await env.DB.prepare('SELECT id FROM proposals WHERE sender_id=? AND listing_id=? AND created_at>=? ORDER BY created_at DESC LIMIT 1').bind(me.id,listingId,new Date(Date.now()-120000).toISOString()).first();if(recentProposal)return out({proposalId:recentProposal.id,ok:true,replayed:true},200);const moderation=await moderateTextWithAI(env,me.id,'proposal',message),proposalId=uid();if(moderation.decision==='block'){const decisionId=await saveModerationDecision(env,me.id,'proposal',proposalId,{...moderation,decision:'block'});await notice(env,me.id,'moderation','Proposta não enviada',moderation.reason,{decisionId,appealAvailable:true,url:'/moderation-appeals'});return out({error:moderation.reason,decisionId,appealAvailable:true,appealUrl:'/moderation-appeals'},422)}if(moderation.decision==='review'){
 const decisionId=uid(),pendingPayload=JSON.stringify({listingId,message,priceMinor:price,deliveryDays:b.deliveryDays,currency:listing.currency||'AOA'});
 let pending,paidWithCoins=false;
 if(gatePlus){
  pending=await env.DB.prepare("INSERT INTO pending_moderation_items(id,owner_id,content_type,content_json,content_hash,decision,reason,layer) VALUES(?,?,'proposal',?,?,'review',?,?) RETURNING id").bind(proposalId,me.id,pendingPayload,moderation.hash,moderation.reason,moderation.layer||'deterministic').first();
 }else{
  pending=await env.DB.prepare("INSERT INTO pending_moderation_items(id,owner_id,content_type,content_json,content_hash,decision,reason,layer) SELECT ?,?,'proposal',?,?,'review',?,? WHERE (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?)<"+FREE_LIMITS.proposalsPerDay+" RETURNING id").bind(proposalId,me.id,pendingPayload,moderation.hash,moderation.reason,moderation.layer||'deterministic',me.id,gateDay,me.id,gateDay).first();
  if(!pending&&b.payWithCoins===true){
   const feeId=uid(),cost=COIN_COST.proposal,paidAt=new Date().toISOString();
   await env.DB.batch([
    env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) SELECT ?,?,'proposal_fee',?,?,?,'posted' WHERE (SELECT available_coins FROM wallets WHERE user_id=?)>=? AND ((SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?))>="+FREE_LIMITS.proposalsPerDay).bind(feeId,me.id,-cost,proposalId,'fee:proposal:'+proposalId,me.id,cost,me.id,gateDay,me.id,gateDay),
    env.DB.prepare("UPDATE wallets SET available_coins=available_coins-?,updated_at=? WHERE user_id=? AND EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(cost,paidAt,me.id,feeId),
    env.DB.prepare("INSERT INTO pending_moderation_items(id,owner_id,content_type,content_json,content_hash,decision,reason,layer) SELECT ?,?,'proposal',?,?,'review',?,? WHERE EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(proposalId,me.id,pendingPayload,moderation.hash,moderation.reason,moderation.layer||'deterministic',feeId)
   ]);
   pending=await env.DB.prepare('SELECT id FROM pending_moderation_items WHERE id=?').bind(proposalId).first();
   paidWithCoins=!!pending;
  }
 }
 if(!pending)return limitHit(env,me.id,'proposal',b.payWithCoins===true?402:429);
 await env.DB.prepare("INSERT INTO moderation_decisions(id,content_type,content_id,owner_id,decision,category,reason,layer,confidence) VALUES(?, 'proposal', ?, ?, 'review', ?, ?, ?, ?)").bind(decisionId,proposalId,me.id,moderation.category,moderation.reason,moderation.layer||'deterministic',moderation.confidence??1).run();
 return out({ok:true,status:'pending_review',reason:moderation.reason,paidWithCoins,costCoins:paidWithCoins?COIN_COST.proposal:0,coins:await walletBalance(env,me.id)},202);
}const plusActive=await plusIsActive(env,me.id),dayStart=angolaPeriodStart('day'),conversationId=uid();let inserted;if(plusActive){inserted=await env.DB.prepare('INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) VALUES(?,?,?,?,?,?,?,?) RETURNING id').bind(proposalId,listingId,me.id,listing.owner_id,message,price,listing.currency||'AOA',Number.isInteger(b.deliveryDays)?Math.max(1,Math.min(365,b.deliveryDays)):null).first()}else{inserted=await env.DB.prepare('INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type=\'proposal\' AND created_at>=?)<'+FREE_LIMITS.proposalsPerDay+' RETURNING id').bind(proposalId,listingId,me.id,listing.owner_id,message,price,listing.currency||'AOA',Number.isInteger(b.deliveryDays)?Math.max(1,Math.min(365,b.deliveryDays)):null,me.id,dayStart,me.id,dayStart).first()}let paidWithCoins=false;if(!inserted){if(b.payWithCoins!==true)return limitHit(env,me.id,'proposal');const feeId=uid(),cost=COIN_COST.proposal,delivery=Number.isInteger(b.deliveryDays)?Math.max(1,Math.min(365,b.deliveryDays)):null,paidAt=new Date().toISOString();await env.DB.batch([env.DB.prepare("INSERT INTO wallet_ledger(id,user_id,event_type,amount_coins,reference,idempotency_key,status) SELECT ?,?,'proposal_fee',?,?,?,'posted' WHERE (SELECT available_coins FROM wallets WHERE user_id=?)>=? AND ((SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?))>="+FREE_LIMITS.proposalsPerDay).bind(feeId,me.id,-cost,proposalId,'fee:proposal:'+proposalId,me.id,cost,me.id,dayStart,me.id,dayStart),env.DB.prepare("UPDATE wallets SET available_coins=available_coins-?,updated_at=? WHERE user_id=? AND EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(cost,paidAt,me.id,feeId),env.DB.prepare("INSERT INTO proposals(id,listing_id,sender_id,receiver_id,message,price_minor,currency,delivery_days) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM wallet_ledger WHERE id=?)").bind(proposalId,listingId,me.id,listing.owner_id,message,price,listing.currency||'AOA',delivery,feeId)]);inserted=await env.DB.prepare('SELECT id FROM proposals WHERE id=?').bind(proposalId).first();if(!inserted)return limitHit(env,me.id,'proposal',402);paidWithCoins=true}await saveModerationDecision(env,me.id,'proposal',proposalId,{...moderation,decision:'publish'});await incrementDailyAction(env,me.id,'proposal');await env.DB.prepare('INSERT INTO conversations(id,proposal_id,participant_a,participant_b) VALUES(?,?,?,?)').bind(conversationId,proposalId,me.id,listing.owner_id).run();await notice(env,listing.owner_id,'proposal','Nova proposta',`${me.name} enviou uma proposta para «${listing.title}».`,{proposalId,conversationId,url:'/?conversation='+encodeURIComponent(conversationId)});const usage=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM proposals WHERE sender_id=? AND created_at>=?)+(SELECT COUNT(*) FROM pending_moderation_items WHERE owner_id=? AND content_type='proposal' AND created_at>=?) n").bind(me.id,dayStart,me.id,dayStart).first();return out({proposalId,conversationId,ok:true,plusActive,applicationsToday:Number(usage?.n||0),paidWithCoins,costCoins:paidWithCoins?COIN_COST.proposal:0,coins:await walletBalance(env,me.id)},201)}
 const pr=p.match(/^\/api\/proposals\/([\w-]+)$/);if(pr&&m==='PATCH'){const b=await json(req),status=b.status,proposal=await env.DB.prepare('SELECT p.id,p.listing_id,p.sender_id,p.receiver_id,p.status,c.id conversation_id,l.kind listing_kind,l.owner_id listing_owner_id FROM proposals p JOIN listings l ON l.id=p.listing_id LEFT JOIN conversations c ON c.proposal_id=p.id WHERE p.id=?').bind(pr[1]).first();if(!proposal)return err('Proposta não encontrada.',404);if(!['accepted','rejected','completed'].includes(status))return err('Estado inválido.');const receiver=proposal.receiver_id===me.id,sender=proposal.sender_id===me.id;if(status==='accepted'||status==='rejected'){if(!receiver||proposal.status!=='sent')return err('Só quem publicou o anúncio pode aceitar ou recusar uma proposta enviada.',403)}else{const clientId=proposal.listing_kind==='job'?proposal.listing_owner_id:proposal.sender_id;if(!(receiver||sender)||me.id!==clientId||proposal.status!=='accepted')return err('Só o cliente pode confirmar a conclusão de um trabalho ou negócio aceite.',403)}await env.DB.prepare('UPDATE proposals SET status=?,updated_at=? WHERE id=?').bind(status,new Date().toISOString(),proposal.id).run();const recipient=receiver?proposal.sender_id:proposal.receiver_id;await notice(env,recipient,'proposal_status','Atualização da proposta',status==='accepted'?'A tua proposta foi aceite.':status==='rejected'?'A tua proposta foi recusada.':'A proposta foi marcada como concluída.',{proposalId:proposal.id,status,conversationId:proposal.conversation_id,url:proposal.conversation_id?'/?conversation='+encodeURIComponent(proposal.conversation_id):'/' });return out({ok:true,status})}
 const conversationRead=p.match(/^\/api\/conversations\/([\w-]+)\/(read|unread)$/);if(conversationRead&&m==='POST'){const cid=conversationRead[1],mode=conversationRead[2],conversation=await env.DB.prepare('SELECT id,participant_a,participant_b FROM conversations WHERE id=? AND (participant_a=? OR participant_b=?)').bind(cid,me.id,me.id).first();if(!conversation)return err('Conversa não encontrada.',404);const pairRows=await env.DB.prepare('SELECT id FROM conversations WHERE (participant_a=? AND participant_b=?) OR (participant_a=? AND participant_b=?)').bind(conversation.participant_a,conversation.participant_b,conversation.participant_b,conversation.participant_a).all(),pairIds=(pairRows.results||[]).map(x=>x.id);if(!pairIds.includes(cid))pairIds.push(cid);const phr=pairIds.map(()=>'?').join(',');if(mode==='read'){const nowRead=new Date().toISOString();await env.DB.prepare('UPDATE messages SET read_at=? WHERE conversation_id IN ('+phr+') AND sender_id<>? AND read_at IS NULL').bind(nowRead,...pairIds,me.id).run();await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND kind='message' AND read_at IS NULL AND json_extract(data_json,'$.conversationId') IN ("+phr+')').bind(nowRead,me.id,...pairIds).run()}else{const latest=await env.DB.prepare('SELECT id,conversation_id FROM messages WHERE conversation_id IN ('+phr+') AND sender_id<>? ORDER BY created_at DESC LIMIT 1').bind(...pairIds,me.id).first();if(!latest)return err('Não há mensagens recebidas para marcar como não lida.',409);await env.DB.prepare('UPDATE messages SET read_at=NULL WHERE id=? AND conversation_id=?').bind(latest.id,latest.conversation_id).run()}return out({ok:true})}
 if(p==='/api/conversations/direct'&&m==='POST'){const b=await json(req),target=clean(b.userId,80);if(!/^[\w-]{1,80}$/.test(target)||target===me.id)return err('Perfil inválido.',400);const person=await env.DB.prepare("SELECT u.id FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=? AND u.status='active' AND u.deletion_requested_at IS NULL AND p.public_profile=1").bind(target).first();if(!person)return err('Perfil não encontrado ou privado.',404);const blocked=await env.DB.prepare('SELECT 1 ok FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(me.id,target,target,me.id).first();if(blocked)return err('Não é possível enviar mensagem a este perfil.',403);let c=await env.DB.prepare('SELECT id FROM conversations WHERE (participant_a=? AND participant_b=?) OR (participant_a=? AND participant_b=?) ORDER BY created_at ASC LIMIT 1').bind(me.id,target,target,me.id).first();if(!c){const id=uid();await env.DB.prepare('INSERT INTO conversations(id,proposal_id,participant_a,participant_b) VALUES(?,NULL,?,?)').bind(id,me.id,target).run();c={id}}return out({conversationId:c.id})}
 if(p==='/api/conversations'&&m==='GET'){const r=await env.DB.prepare('SELECT * FROM (SELECT c.id,c.proposal_id,c.created_at,CASE WHEN c.participant_a=? THEN c.participant_b ELSE c.participant_a END other_user_id,u.name other_user_name,CASE WHEN (pr.avatar_key IS NOT NULL OR pr.gender IS NOT NULL) THEN \'/api/avatars/\'||u.id ELSE NULL END other_user_avatar,p.listing_id,l.title listing_title,l.kind listing_kind,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) last_message,(SELECT created_at FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) last_message_at,(SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>? AND m.read_at IS NULL) unread_count,(SELECT a.last_active_at FROM user_activity a WHERE a.user_id=u.id) other_last_active_at FROM conversations c JOIN users u ON u.id=CASE WHEN c.participant_a=? THEN c.participant_b ELSE c.participant_a END LEFT JOIN profiles pr ON pr.user_id=u.id LEFT JOIN proposals p ON p.id=c.proposal_id LEFT JOIN listings l ON l.id=p.listing_id WHERE (c.participant_a=? OR c.participant_b=?) AND u.status=\'active\' AND u.deletion_requested_at IS NULL) ORDER BY COALESCE(last_message_at,created_at) DESC').bind(me.id,me.id,me.id,me.id,me.id).all();const groups=new Map();for(const row of r.results||[]){const g=groups.get(row.other_user_id);if(!g){groups.set(row.other_user_id,{...row,unread_count:Number(row.unread_count||0)});continue}g.unread_count+=Number(row.unread_count||0);if(row.last_message_at&&(!g.last_message_at||row.last_message_at>g.last_message_at)){g.last_message=row.last_message;g.last_message_at=row.last_message_at}if(!g.listing_title&&row.listing_title){g.listing_id=row.listing_id;g.listing_title=row.listing_title;g.listing_kind=row.listing_kind}}return out({conversations:[...groups.values()].sort((x,y)=>String(y.last_message_at||y.created_at).localeCompare(String(x.last_message_at||x.created_at)))})}
 const chatPhoto=p.match(/^\/api\/conversations\/([\w-]+)\/photos(?:\/([\w-]+))?$/);if(chatPhoto){const cid=chatPhoto[1],pid=chatPhoto[2],c=await env.DB.prepare('SELECT participant_a,participant_b FROM conversations WHERE id=? AND (participant_a=? OR participant_b=?)').bind(cid,me.id,me.id).first();if(!c)return err('Conversa não encontrada.',404);
 if(m==='GET'&&pid&&u.searchParams.has('link')){const exp=Date.now()+36e5;return out({url:'/api/chat-files/'+cid+'/'+pid+'?e='+exp+'&s='+await chatFileSign(env,cid+'/'+pid+'/'+exp)})}
 if(m==='GET'&&pid){const o=await env.MEDIA.get('chat/'+cid+'/'+pid);if(!o)return err('Ficheiro não encontrado.',404);return new Response(o.body,{headers:{'content-type':o.httpMetadata?.contentType||'application/octet-stream','cache-control':'private, max-age=86400','x-content-type-options':'nosniff'}})}
 if(m==='POST'&&!pid){const burst=await limitedUserAction(env,me.id);if(burst)return burst;const recipient=c.participant_a===me.id?c.participant_b:c.participant_a,blocked=await env.DB.prepare('SELECT 1 ok FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(me.id,recipient,recipient,me.id).first();if(blocked)return err('Não é possível enviar mensagens porque existe um bloqueio entre estas contas.',403);
  const file=(await req.formData()).get('file'),docTypes=/\.(pdf|docx?|xlsx?|pptx?|txt|csv|zip)$/i,isImage=['image/jpeg','image/png','image/webp'].includes(file?.type),isVideo=['video/mp4','video/webm','video/3gpp','video/quicktime'].includes(file?.type);
  if(!(file instanceof File)||file.size<1||file.size>25*1024*1024||!(isImage||isVideo||docTypes.test(file.name)))return err('Envia uma foto, um vídeo ou um documento (PDF, Word, Excel, PowerPoint, TXT, CSV ou ZIP) até 25 MB.');
  const bytes=await file.arrayBuffer();if(isImage||isVideo){const verdict=await (isImage?moderateImageWithAI:moderateVideoWithAI)(env,{bytes,contentType:file.type,context:'Ficheiro enviado numa conversa privada'});if(verdict.decision==='block')return err('Este ficheiro não pode ser enviado porque viola as regras de conteúdo.',422)}
  const id=uid(),name=String(file.name||'anexo').replace(/[\[\]:\r\n"\\\/]/g,'_').slice(-80);await env.MEDIA.put('chat/'+cid+'/'+id,bytes,{httpMetadata:{contentType:isImage||isVideo?file.type:'application/octet-stream',contentDisposition:(isImage||isVideo?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name)},customMetadata:{ownerId:me.id}});
  await env.DB.prepare('INSERT INTO messages(id,conversation_id,sender_id,body) VALUES(?,?,?,?)').bind(id,cid,me.id,isImage?'[foto:'+id+']':isVideo?'[video:'+id+']':'[ficheiro:'+id+':'+name+']').run();await notice(env,recipient,'message',me.name,isImage?'📷 Enviou uma foto':isVideo?'🎥 Enviou um vídeo':'📎 Enviou um ficheiro',{conversationId:cid,senderId:me.id,url:'/?conversation='+encodeURIComponent(cid)});return out({id,ok:true},201)}
 return err('Método não permitido.',405)}
 const cm=p.match(/^\/api\/conversations\/([\w-]+)\/messages$/);if(cm){const cid=cm[1],c=await env.DB.prepare("SELECT id,participant_a,participant_b FROM conversations WHERE id=? AND (participant_a=? OR participant_b=?) AND EXISTS (SELECT 1 FROM users u WHERE u.id=CASE WHEN participant_a=? THEN participant_b ELSE participant_a END AND u.status='active' AND u.deletion_requested_at IS NULL)").bind(cid,me.id,me.id,me.id).first();if(!c)return err('Conversa não encontrada.',404);if(m==='GET'){const pair=await env.DB.prepare('SELECT id FROM conversations WHERE (participant_a=? AND participant_b=?) OR (participant_a=? AND participant_b=?)').bind(c.participant_a,c.participant_b,c.participant_b,c.participant_a).all(),ids=(pair.results||[]).map(x=>x.id);if(!ids.includes(cid))ids.push(cid);const ph=ids.map(()=>'?').join(','),nowIso=new Date().toISOString();await env.DB.prepare('UPDATE messages SET read_at=? WHERE conversation_id IN ('+ph+') AND sender_id<>? AND read_at IS NULL').bind(nowIso,...ids,me.id).run();await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND kind='message' AND read_at IS NULL AND json_extract(data_json,'$.conversationId') IN ("+ph+')').bind(nowIso,me.id,...ids).run();const r=await env.DB.prepare('SELECT * FROM (SELECT id,conversation_id,sender_id,body,read_at,created_at FROM messages WHERE conversation_id IN ('+ph+') ORDER BY created_at DESC LIMIT 200) ORDER BY created_at ASC').bind(...ids).all();return out({messages:r.results})}if(m==='POST'){const burst=await limitedUserAction(env,me.id);if(burst)return burst;const b=await json(req),body=clean(b.body,4000);if(!body)return err('Escreve uma mensagem.');const dupMsg=await env.DB.prepare('SELECT id FROM messages WHERE conversation_id=? AND sender_id=? AND body=? AND created_at>=? LIMIT 1').bind(cid,me.id,body,new Date(Date.now()-8000).toISOString()).first();if(dupMsg)return out({id:dupMsg.id,ok:true,replayed:true},201);const recipient=c.participant_a===me.id?c.participant_b:c.participant_a,blocked=await env.DB.prepare('SELECT 1 ok FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(me.id,recipient,recipient,me.id).first();if(blocked)return err('Não é possível enviar mensagens porque existe um bloqueio entre estas contas.',403);const moderation=await moderateTextWithAI(env,me.id,'message',body),id=uid();if(moderation.decision==='block'){const decisionId=await saveModerationDecision(env,me.id,'message',id,{...moderation,decision:'block'});await notice(env,me.id,'moderation','Mensagem não enviada',moderation.reason,{decisionId,appealAvailable:true,url:'/moderation-appeals'});return out({error:moderation.reason,decisionId,appealAvailable:true,appealUrl:'/moderation-appeals'},422)}if(moderation.decision==='review'){const decisionId=uid();await env.DB.batch([env.DB.prepare("INSERT INTO pending_moderation_items(id,owner_id,content_type,content_json,content_hash,decision,reason,layer) VALUES(?,?,'message',?,?,'review',?,?)").bind(id,me.id,JSON.stringify({conversationId:cid,recipientId:recipient,body}),moderation.hash,moderation.reason,moderation.layer||'deterministic'),env.DB.prepare("INSERT INTO moderation_decisions(id,content_type,content_id,owner_id,decision,category,reason,layer,confidence) VALUES(?, 'message', ?, ?, 'review', ?, ?, ?, ?)").bind(decisionId,id,me.id,moderation.category,moderation.reason,moderation.layer||'deterministic',moderation.confidence??1)]);return out({ok:true,status:'pending_review',reason:moderation.reason},202)}await env.DB.prepare('INSERT INTO messages(id,conversation_id,sender_id,body) VALUES(?,?,?,?)').bind(id,cid,me.id,body).run();await notice(env,recipient,'message',me.name,body.replace(/\s+/g,' ').trim().slice(0,140)+(body.replace(/\s+/g,' ').trim().length>140?'…':''),{conversationId:cid,senderId:me.id,url:'/?conversation='+encodeURIComponent(cid)});await saveModerationDecision(env,me.id,'message',id,{...moderation,decision:'publish'});return out({id,ok:true},201)}}
 if(p==='/api/notifications'&&m==='GET'){const [r,n]=await Promise.all([env.DB.prepare('SELECT id,kind,title,body,data_json,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(me.id).all(),env.DB.prepare('SELECT COUNT(*) count FROM notifications WHERE user_id=? AND read_at IS NULL').bind(me.id).first()]);return out({notifications:r.results,unreadCount:n.count})}
 const nr=p.match(/^\/api\/notifications\/([\w-]+)\/read$/);if(nr&&m==='POST'){await env.DB.prepare('UPDATE notifications SET read_at=? WHERE id=? AND user_id=?').bind(new Date().toISOString(),nr[1],me.id).run();return out({ok:true})}
 return err('Rota não encontrada.',404)
}
async function broadcastPost(env,authorId,listingId,title,kind,country='AO',workMode='onsite'){
 // Duas consultas para todos os destinatários; o envio é feito em lotes pelo PushDispatcher.
 const body=`${title} · ${kind==='job'?'Trabalho':kind==='product'?'Produto':'Serviço'}`.slice(0,500),data=JSON.stringify({url:'/',listingId}),now=new Date().toISOString();
 const who="FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id<>? AND u.status='active' AND u.deletion_requested_at IS NULL AND (?='remote' OR COALESCE(p.country,'AO')=?)";
 await env.DB.batch([
  env.DB.prepare("INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json) SELECT 'nl-'||?||'-'||u.id,u.id,'post','Nova oportunidade no AquiPay',?,? "+who).bind(listingId,body,data,authorId,workMode,country),
  env.DB.prepare("INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) SELECT 'nl-'||?||'-'||u.id,u.id,'post','Nova oportunidade no AquiPay',?,?,0,? "+who+" AND (EXISTS(SELECT 1 FROM fcm_tokens f WHERE f.user_id=u.id) OR EXISTS(SELECT 1 FROM push_subscriptions s WHERE s.user_id=u.id))").bind(listingId,body,data,now,authorId,workMode,country)
 ]);
 await kickPush(env);
}
const kickPush=env=>env.PUSH.get(env.PUSH.idFromName('main')).fetch('https://push/kick');
export class PushDispatcher{
 constructor(state,env){this.state=state;this.env=env}
 async fetch(req){if(new URL(req.url).pathname==='/growth')await this.state.storage.put('offset',0);await this.state.storage.setAlarm(Date.now());return new Response('ok')}
 async alarm(){const offset=await this.state.storage.get('offset');if(offset!==undefined){if(await runGrowthNotifications(this.env,new Date(),offset)){await this.state.storage.put('offset',offset+1);await this.state.storage.setAlarm(Date.now()+500)}else{await this.state.storage.delete('offset');await kickPush(this.env)}return}if(await drainPendingPushes(this.env)>=4)await this.state.storage.setAlarm(Date.now()+1000)}
}
async function queueNotice(env,userId,kind,title,body,data={},id=null){const nid=id||uid(),d=JSON.stringify(data),r=await env.DB.prepare('INSERT OR IGNORE INTO notifications(id,user_id,kind,title,body,data_json) VALUES(?,?,?,?,?,?)').bind(nid,userId,kind,title.slice(0,100),body.slice(0,500),d).run();if(Number(r?.meta?.changes||0))await env.DB.prepare('INSERT OR IGNORE INTO pending_pushes(notification_id,user_id,kind,title,body,data_json,attempts,created_at) VALUES(?,?,?,?,?,?,0,?)').bind(nid,userId,kind,title.slice(0,100),body.slice(0,500),d,new Date().toISOString()).run()}
async function runGrowthNotifications(env,now=new Date(),offset=0){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Luanda',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',weekday:'short',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 if(Number(parts.hour)<9)return;
 const localDate=parts.year+'-'+parts.month+'-'+parts.day;
 const shiftDate=(date,offset)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)};
 const users=await env.DB.prepare("SELECT u.id,u.name,u.created_at,COALESCE(u.account_type,'personal') account_type,COALESCE((SELECT a.last_active_at FROM user_activity a WHERE a.user_id=u.id),(SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id=u.id),u.created_at) last_active_at,p.bio,p.city,p.professions_json,p.skills_json,p.portfolio_json,p.avatar_key FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id IN (SELECT id FROM users WHERE status='active' AND deletion_requested_at IS NULL ORDER BY id LIMIT 1 OFFSET ?)").bind(offset).all();
 for(const user of users.results||[]){
  const lastActiveMs=Date.parse(user.last_active_at||user.created_at||now.toISOString()),inactive=Number.isFinite(lastActiveMs)&&now.getTime()-lastActiveMs>=48*3600000;
  let campaign=await env.DB.prepare('SELECT started_at,last_sent_at,day_index,completed_at FROM reactivation_campaigns WHERE user_id=?').bind(user.id).first();
  if(!inactive){if(campaign&&!campaign.completed_at)await env.DB.prepare('UPDATE reactivation_campaigns SET completed_at=? WHERE user_id=? AND completed_at IS NULL').bind(now.toISOString(),user.id).run();await env.DB.prepare("DELETE FROM pending_pushes WHERE user_id=? AND kind='reactivation'").bind(user.id).run();}
  else{
   const nowIso=now.toISOString(),campaignExpired=!campaign||now.getTime()-Date.parse(campaign.started_at)>=7*86400000;
   if(campaignExpired){campaign={started_at:nowIso,last_sent_at:null,day_index:0,completed_at:null};await env.DB.prepare('INSERT INTO reactivation_campaigns(user_id,started_at,last_sent_at,day_index,completed_at) VALUES(?,?,NULL,0,NULL) ON CONFLICT(user_id) DO UPDATE SET started_at=excluded.started_at,last_sent_at=NULL,day_index=0,completed_at=NULL').bind(user.id,nowIso).run();}
   const day=Number(campaign.day_index||0),lastSent=Date.parse(campaign.last_sent_at||'');
   if(!campaign.completed_at&&day<3&&(!Number.isFinite(lastSent)||now.getTime()-lastSent>=20*3600000)){
    const business=String(user.account_type||'personal')==='business';
    const messages=business?[
     ['A tua empresa continua no AquiPay','Há novas pessoas e oportunidades por descobrir. Entra, acompanha as tuas publicações e vê os perfis profissionais.'],
     ['Não deixes candidaturas por analisar','Volta ao AquiPay para acompanhar propostas, rever perfis e manter as tuas vagas atualizadas.'],
     ['Uma boa oportunidade começa com presença','Revê os requisitos das tuas vagas e mantém a tua empresa visível para quem procura trabalho.']
    ]:[
     ['Ainda estás por aqui?','Não deixes as oportunidades passar. Entra no AquiPay e descobre novas propostas, serviços e vagas.'],
     ['À procura de emprego?','Atualiza as tuas competências e o teu portefólio. Um perfil completo ajuda as empresas a conhecer melhor o teu trabalho.'],
     ['Não percas as novidades','Procura novas vagas, apresenta propostas e acompanha oportunidades que podem ajudar-te a avançar.']
    ];
    const [title,body]=messages[Math.min(day,2)],key='reactivation:'+user.id+':'+campaign.started_at+':'+day;
    await queueNotice(env,user.id,'reactivation',title,body,{url:'/',campaignDay:day+1},await digest(key));
    await env.DB.prepare('UPDATE reactivation_campaigns SET last_sent_at=?,day_index=?,completed_at=? WHERE user_id=?').bind(nowIso,day+1,day===2?nowIso:null,user.id).run();
   }
  }
  const pref=await env.DB.prepare('SELECT weekly_reports,daily_tips,business_followups,plan_offers FROM growth_preferences WHERE user_id=?').bind(user.id).first();
  const enabled=(key)=>!pref||pref[key]!==0;
  if(parts.weekday==='Mon'&&enabled('weekly_reports')){
   const weekStart=shiftDate(localDate,-7),previousStart=shiftDate(localDate,-14),weekEnd=localDate;
   const startIso=new Date(weekStart+'T00:00:00+01:00').toISOString(),endIso=new Date(weekEnd+'T00:00:00+01:00').toISOString(),previousIso=new Date(previousStart+'T00:00:00+01:00').toISOString();
   const [currentViews,previousViews,currentProposals,previousProposals,sent,followers,progressed]=await Promise.all([
    env.DB.prepare('SELECT COUNT(*) views,COUNT(DISTINCT viewer_user_id) visitors FROM profile_views WHERE profile_user_id=? AND view_date>=? AND view_date<?').bind(user.id,weekStart,weekEnd).first(),
    env.DB.prepare('SELECT COUNT(*) views,COUNT(DISTINCT viewer_user_id) visitors FROM profile_views WHERE profile_user_id=? AND view_date>=? AND view_date<?').bind(user.id,previousStart,weekStart).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE receiver_id=? AND created_at>=? AND created_at<?").bind(user.id,startIso,endIso).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE receiver_id=? AND created_at>=? AND created_at<?").bind(user.id,previousIso,startIso).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE sender_id=? AND created_at>=? AND created_at<?").bind(user.id,startIso,endIso).first(),
    env.DB.prepare('SELECT COUNT(*) n FROM user_follows WHERE followed_id=?').bind(user.id).first(),
    env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE receiver_id=? AND status IN ('accepted','completed') AND updated_at>=? AND updated_at<?").bind(user.id,startIso,endIso).first()
   ]);
   const views=Number(currentViews?.views||0),visitors=Number(currentViews?.visitors||0),received=Number(currentProposals?.n||0),sentCount=Number(sent?.n||0),advanced=Number(progressed?.n||0),prevViews=Number(previousViews?.views||0),prevReceived=Number(previousProposals?.n||0);
   const body='Últimos 7 dias: '+views+' visualizações, '+visitors+' visitantes identificados, '+received+' propostas recebidas, '+sentCount+' enviadas e '+advanced+' negociações aceites/concluídas. Semana anterior: '+prevViews+' visualizações e '+prevReceived+' propostas. Seguidores atuais: '+Number(followers?.n||0)+'.';
   const key='weekly-report:'+user.id+':'+weekStart,id=await digest(key),already=await env.DB.prepare('SELECT 1 ok FROM growth_dispatches WHERE dispatch_key=?').bind(key).first();
   if(!already){await env.DB.prepare('INSERT OR IGNORE INTO growth_dispatches(dispatch_key,user_id,kind,created_at) VALUES(?,?,?,?)').bind(key,user.id,'weekly_report',now.toISOString()).run();await queueNotice(env,user.id,'weekly_report','O teu relatório semanal',body,{url:'/',periodStart:weekStart,periodEnd:weekEnd,metrics:{views,visitors,proposalsReceived:received,proposalsSent:sentCount,advanced,followers:Number(followers?.n||0),previousViews:prevViews,previousProposals:prevReceived}},id);}
  }
  const tipsEnabled=enabled('daily_tips'),followupsEnabled=enabled('business_followups'),plansEnabled=enabled('plan_offers');if(!tipsEnabled&&!followupsEnabled&&!plansEnabled)continue;
  const tipKey='daily-tip:'+user.id+':'+localDate,tipSent=await env.DB.prepare('SELECT 1 ok FROM growth_dispatches WHERE dispatch_key=?').bind(tipKey).first();if(tipSent)continue;
  let tip=null,kind='daily_tip';
  const professions=(()=>{try{return JSON.parse(user.professions_json||'[]')}catch{return[]}})(),skills=(()=>{try{return JSON.parse(user.skills_json||'[]')}catch{return[]}})(),portfolio=(()=>{try{return JSON.parse(user.portfolio_json||'[]')}catch{return[]}})();
  const [activeListings,inbound,outbound,views,plus]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) n FROM listings WHERE owner_id=? AND status='active'").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE receiver_id=? AND status='sent' AND created_at<datetime('now','-24 hours')").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) n FROM proposals WHERE sender_id=? AND status='sent' AND created_at<datetime('now','-48 hours')").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) n FROM profile_views WHERE profile_user_id=? AND view_date>=?").bind(user.id,shiftDate(localDate,-30)).first(),
   plusIsActive(env,user.id)
  ]);
  if(tipsEnabled&&(!String(user.bio||'').trim()||!String(user.city||'').trim()||!professions.length||!skills.length)){tip={title:'Completa o teu perfil profissional',body:'Uma biografia clara, profissões e competências ajudam os clientes a perceber o que sabes fazer. Atualiza estas secções no teu perfil.',url:'/'};}
  else if(followupsEnabled&&Number(inbound?.n||0)>0){kind='business_followup';tip={title:'Tens propostas por responder',body:'Há propostas à tua espera. Analisa o preço, o prazo e as condições e responde, mesmo que decidas recusar.',url:'/'};}
  else if(followupsEnabled&&Number(outbound?.n||0)>0){kind='business_followup';tip={title:'Acompanha as tuas propostas',body:'Algumas propostas que enviaste continuam sem resposta. Consulta a conversa e envia um seguimento educado, sem insistir em excesso.',url:'/'};}
  else if(tipsEnabled&&Number(activeListings?.n||0)===0){tip={title:'Mostra o teu trabalho no AquiPay',body:'Ainda não tens anúncios ativos. Publica um serviço, projeto ou oportunidade com descrição, preço e condições bem definidos.',url:'/'};}
  else if(tipsEnabled&&!portfolio.length){tip={title:'Dá provas do teu trabalho',body:'Adiciona exemplos reais ao teu portefólio. Fotografias, projectos e resultados ajudam os clientes a avaliar a tua experiência.',url:'/'};}
  else if(tipsEnabled&&Number(views?.n||0)>=5&&Number(inbound?.n||0)===0){tip={title:'Transforma visitas em contactos',body:'O teu perfil está a receber visitas. Revê os títulos, exemplos do portefólio, preços e chamadas para ação dos teus anúncios.',url:'/'};}
  else if(!plus&&enabled('plan_offers')){
   const recent=await env.DB.prepare("SELECT 1 ok FROM notifications WHERE user_id=? AND kind='plan_offer' AND created_at>=datetime('now','-14 days') LIMIT 1").bind(user.id).first();
   if(!recent){kind='plan_offer';tip={title:'Conhece as vantagens do AquiPay Plus',body:`O plano gratuito tem limites de ${FREE_LIMITS.listingsPerMonth} anúncios por mês e ${FREE_LIMITS.proposalsPerDay} propostas por dia. O Plus remove esses limites. Consulta os detalhes e o preço antes de decidir.`,url:'/'};}
  }
  if(tip){const cooldownDays=kind==='plan_offer'?14:7,recentTip=await env.DB.prepare("SELECT 1 ok FROM growth_dispatches WHERE user_id=? AND kind=? AND created_at>=datetime('now',?) LIMIT 1").bind(user.id,kind,'-'+cooldownDays+' days').first();if(!recentTip){await env.DB.prepare('INSERT OR IGNORE INTO growth_dispatches(dispatch_key,user_id,kind,created_at) VALUES(?,?,?,?)').bind(tipKey,user.id,kind,now.toISOString()).run();await queueNotice(env,user.id,kind,tip.title,tip.body,{url:tip.url},await digest(tipKey));}}
 }
 return (users.results||[]).length;
}
async function runSubscriptionNotifications(env,now=new Date()){
 const nowMs=now.getTime(),nowIso=now.toISOString();
 const rows=await env.DB.prepare("SELECT user_id,product_id,expires_at FROM user_subscriptions WHERE status='active'").all();
 for(const row of rows.results||[]){
  const expiryMs=Date.parse(row.expires_at);
  if(!Number.isFinite(expiryMs))continue;
  const planName=row.product_id==='apay_start'?'Start':'Plus';
  const baseKey='subscription:'+row.user_id+':'+row.expires_at;
  let suffix='',title='',body='';
  if(expiryMs<=nowMs){
   suffix='expired';title=`O teu plano ${planName} terminou`;body='O período da tua subscrição terminou. Consulta os planos disponíveis para voltar a utilizar as vantagens.';
  }else if(expiryMs-nowMs<=86400000){
   suffix='expires-1d';title=`O teu plano ${planName} termina em breve`;body='A tua subscrição termina nas próximas 24 horas. Consulta o estado do plano para evitar interrupções.';
  }else if(expiryMs-nowMs<=259200000){
   suffix='expires-3d';title=`O teu plano ${planName} está quase a terminar`;body='A tua subscrição termina nos próximos 3 dias. Consulta as opções disponíveis para manter as vantagens.';
  }else continue;
  const dispatchKey=baseKey+':'+suffix;
  const sent=await env.DB.prepare('SELECT 1 ok FROM growth_dispatches WHERE dispatch_key=?').bind(dispatchKey).first();
  if(!sent){
   await notice(env,row.user_id,'plan',title,body,{url:'/'},await digest(dispatchKey));
   await env.DB.prepare('INSERT OR IGNORE INTO growth_dispatches(dispatch_key,user_id,kind,created_at) VALUES(?,?,?,?)').bind(dispatchKey,row.user_id,'plan',nowIso).run();
  }
  if(suffix==='expired')await env.DB.prepare("UPDATE user_subscriptions SET status='expired',updated_at=? WHERE user_id=? AND status='active' AND expires_at=?").bind(nowIso,row.user_id,row.expires_at).run();
 }
}
async function purgeExpiredAccounts(env){
 const now=new Date().toISOString(),due=await env.DB.prepare("SELECT id FROM users WHERE status='active' AND deletion_due_at IS NOT NULL AND deletion_due_at<=? ORDER BY deletion_due_at LIMIT 25").bind(now).all();
 for(const row of due.results||[]){
  const id=row.id;
  try{
   const [docsResult,listingsResult,portfolioResult,profile]=await Promise.all([
    env.DB.prepare('SELECT object_key FROM documents WHERE user_id=?').bind(id).all(),
    env.DB.prepare('SELECT id,media_json FROM listings WHERE owner_id=?').bind(id).all(),
    env.DB.prepare('SELECT object_key FROM portfolio_items WHERE user_id=?').bind(id).all(),
    env.DB.prepare('SELECT avatar_key,resume_key,intro_video_key FROM profiles WHERE user_id=?').bind(id).first()
   ]);
   const docs=docsResult.results||[],listings=listingsResult.results||[],listingKeys=[];
   for(const listing of listings){try{const media=JSON.parse(listing.media_json||'[]');for(const item of media)if(typeof item?.key==='string'&&item.key.startsWith('listings/'+listing.id+'/'))listingKeys.push(item.key)}catch(e){console.error('account listing media metadata',id,listing.id,e)}}
   const portfolioKeys=(portfolioResult.results||[]).map(x=>x.object_key);
   const chatKeys=((await env.DB.prepare("SELECT id,conversation_id FROM messages WHERE sender_id=? AND (body LIKE '[foto:%' OR body LIKE '[video:%' OR body LIKE '[ficheiro:%')").bind(id).all()).results||[]).map(x=>'chat/'+x.conversation_id+'/'+x.id);
    const keys=[...new Set([...docs.map(x=>x.object_key),...listingKeys,...portfolioKeys,profile?.avatar_key,profile?.resume_key,profile?.intro_video_key,...chatKeys].filter(Boolean))];
   if(keys.length&&!env.MEDIA)continue;
   let failed=false;
   if(env.MEDIA){for(const key of keys){try{await env.MEDIA.delete(key)}catch(e){failed=true;console.error('account media purge',id,e)}}}
   if(failed)continue;
    for(const v of (await env.DB.prepare("SELECT session_id FROM identity_verifications WHERE user_id=? AND session_id LIKE 'manual-%'").bind(id).all()).results||[])await env.MEDIA.delete(['front','back','selfie'].map(x=>`identity/${v.session_id}/${x}`));
   await env.DB.batch([
    env.DB.prepare('DELETE FROM messages WHERE sender_id=? OR conversation_id IN (SELECT id FROM conversations WHERE participant_a=? OR participant_b=?)').bind(id,id,id),
    env.DB.prepare('DELETE FROM conversations WHERE participant_a=? OR participant_b=?').bind(id,id),
    env.DB.prepare("DELETE FROM reports WHERE (target_type='user' AND target_id=?) OR (target_type='listing' AND target_id IN (SELECT id FROM listings WHERE owner_id=?))").bind(id,id),
    env.DB.prepare('DELETE FROM proposals WHERE sender_id=? OR receiver_id=? OR listing_id IN (SELECT id FROM listings WHERE owner_id=?)').bind(id,id,id),
    env.DB.prepare('DELETE FROM listings WHERE owner_id=?').bind(id),
    env.DB.prepare('DELETE FROM wallet_ledger WHERE user_id=?').bind(id),
    env.DB.prepare('DELETE FROM user_preferences WHERE user_id=?').bind(id),
    env.DB.prepare('DELETE FROM profile_views WHERE profile_user_id=? OR viewer_user_id=?').bind(id,id),
    env.DB.prepare('DELETE FROM security_events WHERE user_id=?').bind(id),
    env.DB.prepare('DELETE FROM users WHERE id=? AND deletion_due_at IS NOT NULL AND deletion_due_at<=?').bind(id,now)
   ]);
  }catch(e){console.error('account purge failed',id,e)}
 }
}
let peopleCache={at:0,rows:[]};
export default {async fetch(req,env,ctx){const origin=req.headers.get('origin'),path=new URL(req.url).pathname,isMcp=path==='/mcp',isOAuth=path.startsWith('/oauth/')||path.startsWith('/.well-known/'),allowedList=[env.APP_ORIGIN,...String(env.EXTRA_ORIGINS||'').split(','),...((isMcp||isOAuth)?['https://chatgpt.com','https://claude.ai','https://claude.com','https://platform.openai.com']:[])].map(x=>x.trim()).filter(Boolean),allowed=allowedList.includes(origin)?origin:(env.APP_ORIGIN||''),cors=origin===allowed?{'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,content-type,mcp-protocol-version,last-event-id','access-control-expose-headers':'WWW-Authenticate,MCP-Protocol-Version,Mcp-Session-Id','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS','access-control-max-age':'86400','vary':'Origin'}:{};if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});if(origin&&origin!==allowed)return err('Origem não autorizada.',403);try{const oauthResponse=await handleOAuthRequest(req,env);if(oauthResponse){const oh=new Headers(oauthResponse.headers);for(const[k,v]of Object.entries(cors))oh.set(k,v);return new Response(oauthResponse.body,{status:oauthResponse.status,headers:oh})}if(new URL(req.url).pathname==="/mcp"){const mcpResponse=await handleAquiPayMcp(req,env),mcpHeaders=new Headers(mcpResponse.headers);for(const[k,v]of Object.entries(cors))mcpHeaders.set(k,v);return new Response(mcpResponse.body,{status:mcpResponse.status,headers:mcpHeaders});}const r=await api(req,env,ctx),h=new Headers(r.headers);for(const[k,v]of Object.entries(cors))h.set(k,v);h.set('x-content-type-options','nosniff');return r.webSocket?new Response(null,{status:101,webSocket:r.webSocket,headers:h}):new Response(r.body,{status:r.status,headers:h})}catch(e){console.error('Aquipay API',e);const busy=/D1.*limit|exceeded/i.test(String(e?.message));const x=busy?err('O AquiPay está com muitos pedidos agora. Tenta novamente mais tarde.',503):err(e.message==='too_large'?'Pedido demasiado grande.':e instanceof SyntaxError?'JSON inválido.':'Erro interno. Tenta novamente.',e.message==='too_large'?413:500),xh=new Headers(x.headers);for(const[k,v]of Object.entries(cors))xh.set(k,v);return new Response(x.body,{status:x.status,headers:xh})}},async scheduled(controller,env){await ensureProfileInsights(env);const now=new Date().toISOString();await loadFxRates(env).catch(e=>console.error('AquiPay FX cron',e?.message));await hireCron(env).catch(e=>console.error('AquiPay hire cron',e?.message));await communityCron(env,(id,t,b)=>pushTo(env,id,'community',t,b)).catch(e=>console.error('AquiPay community cron',e?.message));await referralCron(env).catch(e=>console.error('AquiPay referral cron',e?.message));await closeExpiredAuctions(env).catch(e=>console.error('AquiPay auction expiry',e?.message));await kickPush(env);if(new Date(now).getUTCMinutes()===0){await env.PUSH.get(env.PUSH.idFromName('growth')).fetch('https://push/growth');await runSubscriptionNotifications(env,new Date(now));}await env.DB.prepare("DELETE FROM profile_views WHERE view_date<date('now','-365 days')").run();await env.DB.prepare("DELETE FROM security_events WHERE created_at<datetime('now','-365 days')").run();await env.DB.prepare('DELETE FROM auth_challenges WHERE expires_at<?').bind(now).run();await env.DB.prepare('DELETE FROM call_tickets WHERE expires_at<?').bind(now).run();await env.DB.prepare('DELETE FROM oauth_codes WHERE expires_at<?').bind(now).run();await env.DB.prepare('DELETE FROM oauth_tokens WHERE refresh_expires_at<? OR (revoked_at IS NOT NULL AND revoked_at<?)').bind(now,new Date(Date.now()-60*86400000).toISOString()).run();await purgeExpiredAccounts(env)}};
