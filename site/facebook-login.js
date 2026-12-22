// Continuar com o Facebook (site e app).
(()=>{
const KEY='aq_fb',load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}},save=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch{}};
const b64=u=>btoa(String.fromCharCode(...u)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const say=m=>{if(document.getElementById('novaAuthFrame'))notifyNovaAuth({loading:false,error:m});else toast(m)};
const post=async(path,body,token)=>{const r=await fetch(CFG.apiBase+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {ok:r.ok,data:await r.json().catch(()=>({}))}};

async function start(d){
  const verifier=b64(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  save({verifier});notifyNovaAuth({loading:true,error:''});
  const {ok,data}=await post('/api/auth/facebook/start',{...d,challenge,app:isNativeApp()});
  if(!ok||!data.url)return say(data.error||'Não foi possível abrir o Facebook.');
  notifyNovaAuth({loading:false});location.href=data.url;
}

let used='';
async function back(params){
  const ticket=params.get('fb'),erro=params.get('erro'),{verifier}=load();
  if(erro)return say(erro==='cancelado'?'Cancelaste a entrada com o Facebook.':'Não foi possível entrar com o Facebook. Tenta novamente.');
  if(!ticket||!verifier||ticket===used)return;used=ticket;
  const {ok,data}=await post('/api/auth/facebook/finish',{ticket,verifier});
  if(data.needsLink){save({verifier,link:ticket});return say(data.error)}
  if(!ok)return say(data.error||'Não foi possível entrar com o Facebook.');
  save({});
  if(data.requiresTwoFactor){S.authChallenge=data.challengeId;S.authGoogle=true;render();return}
  await completeCloudLogin(data,true);
}
// O ecrã de entrada pode ainda estar a carregar quando voltamos do Facebook.
function resume(params,n=0){if(!S.me&&!document.getElementById('novaAuthFrame')&&n<20)return setTimeout(()=>resume(params,n+1),250);setTimeout(()=>back(params).catch(e=>say(e.message)),300)}
function fromUrl(raw){try{const u=new URL(raw);if(u.protocol==='atpay:')resume(u.searchParams);else if(u.pathname.startsWith('/facebook-retorno'))resume(new URLSearchParams(u.hash.slice(1)))}catch{}}

addEventListener('message',e=>{if(e.origin!==location.origin||e.data?.source!=='atpay-auth-ui'||e.data.name!=='aquipay:auth-facebook'||e.source!==document.getElementById('novaAuthFrame')?.contentWindow)return;start(e.data.detail||{}).catch(x=>say(x.message))});
addEventListener('aquipay:deeplink',e=>fromUrl(e.detail?.url));
const App=window.Capacitor?.Plugins?.App;
if(App){App.addListener('appUrlOpen',e=>fromUrl(e.url));App.getLaunchUrl?.().then(r=>r?.url&&fromUrl(r.url)).catch(()=>{})}

// Ligar o Facebook a uma conta que já existia, depois de entrar da forma habitual.
const complete=window.completeCloudLogin;
window.completeCloudLogin=async function(cloud,...rest){const {link,verifier}=load();if(link&&cloud?.token){await post('/api/auth/facebook/link',{ticket:link,verifier},cloud.token).catch(()=>{});save({})}return complete.call(this,cloud,...rest)};

if(location.hash.startsWith('#fb=')){const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname);resume(p)}
})();
