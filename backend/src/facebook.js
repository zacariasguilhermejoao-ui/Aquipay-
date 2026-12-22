// Entrar com o Facebook: o browser faz o OAuth e só o servidor vê o App Secret.
const te=new TextEncoder();
const b64=u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const sha=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(s)));
const key=async env=>crypto.subtle.importKey('raw',await sha('aq-facebook:'+env.FACEBOOK_APP_SECRET),'AES-GCM',false,['encrypt','decrypt']);
async function seal(env,type,data){const iv=crypto.getRandomValues(new Uint8Array(12)),c=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(env),te.encode(JSON.stringify({...data,type,exp:Date.now()+6e5})));return b64(iv)+'.'+b64(new Uint8Array(c))}
async function open(env,type,token){try{const [iv,c]=String(token).split('.'),d=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await key(env),unb64(c))));return d.type===type&&d.exp>Date.now()?d:null}catch{return null}}
const table=env=>env.DB.prepare('CREATE TABLE IF NOT EXISTS facebook_identities (fb_id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL)').run();
const callback=req=>new URL(req.url).origin+'/api/auth/facebook/callback';
const redirect=(env,params)=>new Response(null,{status:302,headers:{location:env.APP_ORIGIN+'/facebook-retorno.html#'+new URLSearchParams(params),'cache-control':'no-store'}});
// Só devolve o bilhete a quem tem o segredo criado no início (mesmo telemóvel ou browser).
async function ticketFrom(env,b){const t=await open(env,'ticket',b.ticket);return t&&b64(await sha(String(b.verifier||'')))===t.challenge?t:null}

export async function facebookAuth(req,env,d){
  const url=new URL(req.url),step=url.pathname.split('/').pop();
  if(!env.FACEBOOK_APP_ID||!env.FACEBOOK_APP_SECRET)return d.err('O início de sessão com Facebook ainda não está configurado.',503);

  if(step==='start'&&req.method==='POST'){
    const rl=await d.limited(req,env,'facebook',20,900);if(rl)return rl;
    const b=await d.json(req,8000);
    if(!/^[\w-]{43}$/.test(b.challenge||''))return d.err('Pedido inválido.',400);
    let reg=null;
    if(b.mode==='register'){
      if(b.ageConfirmed!==true||b.termsAccepted!==true||b.termsVersion!==d.termsVersion)return d.err('Confirma que tens 18 anos ou mais e aceita a versão atual dos documentos.',400);
      const human=await d.verifyHuman(req,env,b.turnstileToken);
      if(!human.ok)return d.err('A verificação de segurança expirou ou não foi concluída. Confirma novamente.',403);
      reg={accountType:b.accountType==='business'?'business':'personal'};
    }
    const state=await seal(env,'state',{challenge:b.challenge,app:!!b.app,reg});
    return d.out({url:'https://www.facebook.com/dialog/oauth?'+new URLSearchParams({client_id:env.FACEBOOK_APP_ID,redirect_uri:callback(req),state,scope:'email,public_profile',response_type:'code'})});
  }

  if(step==='callback'&&req.method==='GET'){
    const s=await open(env,'state',url.searchParams.get('state'));
    if(!s)return redirect(env,{erro:'expirado'});
    const app=s.app?'1':'0',code=url.searchParams.get('code');
    if(!code)return redirect(env,{app,erro:'cancelado'});
    try{
      const t=await (await fetch('https://graph.facebook.com/oauth/access_token?'+new URLSearchParams({client_id:env.FACEBOOK_APP_ID,client_secret:env.FACEBOOK_APP_SECRET,redirect_uri:callback(req),code}))).json();
      if(!t.access_token)return redirect(env,{app,erro:'falhou'});
      const mac=await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',te.encode(env.FACEBOOK_APP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']),te.encode(t.access_token));
      const proof=[...new Uint8Array(mac)].map(x=>x.toString(16).padStart(2,'0')).join('');
      const me=await (await fetch('https://graph.facebook.com/me?'+new URLSearchParams({fields:'id,name,email',access_token:t.access_token,appsecret_proof:proof}))).json();
      if(!me.id)return redirect(env,{app,erro:'falhou'});
      const ticket=await seal(env,'ticket',{challenge:s.challenge,reg:s.reg,fb:String(me.id),name:String(me.name||''),email:String(me.email||'').toLowerCase()});
      return redirect(env,{app,fb:ticket});
    }catch{return redirect(env,{app,erro:'falhou'})}
  }

  if(step==='finish'&&req.method==='POST'){
    const t=await ticketFrom(env,await d.json(req,8000));
    if(!t)return d.err('O pedido expirou. Toca outra vez em Continuar com o Facebook.',401);
    await table(env);
    const cols='u.id,u.name,u.email,u.status,u.deletion_requested_at,u.deletion_due_at,u.account_type,u.active_profile_type,u.totp_enabled';
    let u=await env.DB.prepare(`SELECT ${cols} FROM facebook_identities f JOIN users u ON u.id=f.user_id WHERE f.fb_id=?`).bind(t.fb).first(),created=false;
    if(!u){
      if(!t.email)return d.err('A tua conta Facebook não partilhou um email. Cria a conta com email ou usa o Google.',403);
      // Nunca juntar contas só pelo email: a pessoa tem de entrar primeiro da forma habitual.
      if(await env.DB.prepare('SELECT 1 x FROM users WHERE email=?').bind(t.email).first())return d.out({error:'Já existe uma conta com este email. Entra com a palavra-passe ou o Google para ligar o Facebook.',needsLink:true},409);
      if(!t.reg)return d.err('Ainda não tens conta. Toca em Criar conta e depois em Continuar com o Facebook.',404);
      u=await d.createUser(env,t.name,t.email,t.reg.accountType);created=true;
      await env.DB.prepare('INSERT INTO facebook_identities(fb_id,user_id,created_at) VALUES(?,?,?)').bind(t.fb,u.id,new Date().toISOString()).run();
    }
    if(u.status!=='active')return d.err('Conta indisponível.',403);
    if(u.totp_enabled)return d.challenge(u.id,env);
    return d.out({user:{id:u.id,name:u.name,email:u.email,accountType:u.account_type||'personal',activeProfileType:u.active_profile_type||'personal',deletionRequestedAt:u.deletion_requested_at||null,deletionDueAt:u.deletion_due_at||null},...await d.session(u.id,env)},created?201:200);
  }
  return d.err('Não encontrado.',404);
}

export async function facebookLink(req,env,me,d){
  if(!env.FACEBOOK_APP_SECRET)return d.err('Indisponível.',503);
  const t=await ticketFrom(env,await d.json(req,8000));
  if(!t||t.email!==String(me.email||'').toLowerCase())return d.err('Não foi possível ligar o Facebook a esta conta.',403);
  await table(env);
  await env.DB.prepare('INSERT OR IGNORE INTO facebook_identities(fb_id,user_id,created_at) VALUES(?,?,?)').bind(t.fb,me.id,new Date().toISOString()).run();
  return d.out({ok:true});
}
