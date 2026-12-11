async function hashText(text){
 const bytes=new TextEncoder().encode(text),digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
function normalizeModerationText(value){
 const swaps={'0':'o','1':'i','2':'z','3':'e','4':'a','5':'s','6':'g','7':'t','8':'b','9':'g'};
 return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[0-9]/g,c=>swaps[c]).replace(/[^a-z0-9]/g,'');
}
async function deterministicTextCheck(env,userId,contentType,text){
 const raw=String(text||'').slice(0,12000),normalized=normalizeModerationText(raw),legacyHash=await hashText(normalized),hash=await hashText(String(userId||'')+':'+normalized);
 const safeContext=normalized.includes('apostanaformacao');
 const defaults=[
  ['gambling','phrase','casadeapostas','block'],['gambling','phrase','apostasesportivas','block'],['gambling','phrase','palpitesesportivos','block'],['gambling','phrase','cassino','block'],['gambling','phrase','casino','block'],['gambling','phrase','betano','block'],['gambling','phrase','bet365','block'],['gambling','phrase','1xbet','block'],['gambling','phrase','odds','review'],['gambling','phrase','tipster','block'],
  ['adult','phrase','pornografia','block'],['adult','phrase','conteudoadulto','block'],['adult','phrase','onlyfans','block'],['adult','phrase','prostituicao','block'],['adult','phrase','servicossexuais','block'],['adult','phrase','nudezsexual','block'],
  ['fraud','phrase','lucrogarantido','block'],['fraud','phrase','rendagarantida','block'],['fraud','phrase','dinheirofacil','review'],['fraud','phrase','taxadeinscricao','block'],['fraud','phrase','pagueantesparaconseguirtrabalho','block'],['fraud','phrase','piramidefinanceira','block'],
  ['drugs','phrase','cocaina','block'],['drugs','phrase','heroina','block'],['drugs','phrase','metanfetamina','block'],['drugs','phrase','vendailegaldecannabis','block'],
  ['weapons','phrase','vendailegaldearmas','block'],['weapons','phrase','municoesilegais','block'],
  ['alcohol_tobacco','phrase','vapes','block'],['alcohol_tobacco','phrase','cigarrosparavenda','block'],['alcohol_tobacco','phrase','tabaco','review']
 ];
 const rules=await env.DB.prepare("SELECT category,rule_type,pattern,decision FROM moderation_rule_entries WHERE active=1").all().catch(()=>({results:[]}));
 const entries=[...defaults,...(rules.results||[]).map(x=>[x.category,x.rule_type,x.rule_type==='domain'?(String(x.pattern||'').toLowerCase().startsWith('www.')?String(x.pattern||'').toLowerCase().slice(4):String(x.pattern||'').toLowerCase()):normalizeModerationText(x.pattern),x.decision])];
 let found=null;
 for(const [category,type,pattern,decision] of entries){
  if(!pattern)continue;
  if(type==='domain')continue;
  else{
   if(category==='gambling'&&safeContext&&pattern==='aposta')continue;
   if(normalized.includes(pattern)){if(!found||decision==='block')found={category,decision,reason:'O texto contém uma expressão associada a uma categoria não permitida.'}}
  }
 }
 const urlText=raw.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'');const urls=[...urlText.matchAll(/(?:https?:\/\/|www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s<>"']*)?/gi)].map(m=>m[0].replace(/[),.;!?]+$/,''));
 let unknownLink=false,blockedLink=false;
 const allowedDomains=['linkedin.com','facebook.com','instagram.com','youtube.com','youtu.be','github.com','behance.net','dribbble.com','tiktok.com','x.com','twitter.com','google.com','microsoft.com','isabstudio.dev','aquipay.isabstudio.dev'];
 for(const link of urls){
  try{
   const lowerLink=link.toLowerCase(),urlForParse=lowerLink.startsWith('http://')||lowerLink.startsWith('https://')?link:'https://'+link,u=new URL(urlForParse),rawHost=u.hostname.toLowerCase(),host=rawHost.startsWith('www.')?rawHost.slice(4):rawHost;
   const domainRule=entries.find(([category,type,pattern,decision])=>type==='domain'&&decision==='block'&&(host===pattern||host.endsWith('.'+pattern)));
   if(domainRule){blockedLink=true;found={category:domainRule[0],decision:'block',reason:'O link aponta para um domínio proibido.'};}
   else if(!allowedDomains.some(d=>host===d||host.endsWith('.'+d)))unknownLink=true;
  }catch{unknownLink=true}
 }
 if(blockedLink)found=found||{category:'other',decision:'block',reason:'O link aponta para um domínio proibido.'};
 else if(!found&&unknownLink&&contentType!=='message')found={category:'external_link',decision:'review',reason:'O link externo ainda não está na lista de domínios conhecidos e precisa de revisão.'};
 if(contentType==='listing'&&/(https?:\/\/|\bwww\.)[^\s]+|\b[a-z0-9-]+\.(com|net|org|ao|co|io|me|ly|app|dev|info|biz|link|site|online|shop|store|xyz|pt|br|gg)\b/i.test(urlText))found={category:'external_link',decision:'block',reason:'Não são permitidos links. Remove o link e tenta novamente.'};
 const duplicate=await env.DB.prepare('SELECT 1 found FROM moderation_content_hashes WHERE owner_id=? AND (content_hash=? OR content_hash=?) LIMIT 1').bind(userId,hash,legacyHash).first();
 if(duplicate&&!found)found={category:'spam',decision:'review',reason:'Este texto é muito semelhante a uma publicação anterior da tua conta.'};
 return {decision:found?.decision||'publish',category:found?.category||'other',reason:found?.reason||'Sem correspondências nos filtros determinísticos.',hash};
}
async function saveModerationDecision(env,userId,contentType,contentId,result){
 const decisionId=crypto.randomUUID();
 await env.DB.batch([
  env.DB.prepare('INSERT INTO moderation_decisions(id,content_type,content_id,owner_id,decision,category,reason,layer,confidence) VALUES(?,?,?,?,?,?,?,?,?)').bind(decisionId,contentType,contentId,userId,result.decision,result.category,result.reason,result.layer||'deterministic',Number.isFinite(result.confidence)?result.confidence:1),
  ...(result.decision==='publish'?[env.DB.prepare('INSERT OR IGNORE INTO moderation_content_hashes(content_hash,owner_id,content_type,content_id) VALUES(?,?,?,?)').bind(result.hash,userId,contentType,contentId)]:[])
 ]);
 return decisionId;
}
export function isAllowedTurnstileHostname(hostname){return new Set(['aquipay.isabstudio.dev','api.aquipay.isabstudio.dev','localhost']).has(String(hostname||'').toLowerCase())}
// Capacitor Android serves local app assets from https://localhost (androidScheme: https).
// This origin selects the native UX path only; authenticated rate limits and daily caps still apply.
const NATIVE_APP_ORIGINS = new Set(['https://localhost','http://localhost','capacitor://localhost']);
export function requiresTurnstile(req){
 const origin=String(req?.headers?.get('origin')||'').trim().toLowerCase();
 return !NATIVE_APP_ORIGINS.has(origin);
}
export { normalizeModerationText, deterministicTextCheck, saveModerationDecision };
