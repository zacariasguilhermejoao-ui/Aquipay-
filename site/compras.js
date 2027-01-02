(()=>{
let data=null,owner='',busy=false,failedAt=0,timer=0,view='';
const h=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),$i=id=>document.getElementById(id);
const kz=n=>Number(n).toLocaleString('pt-PT'),logged=()=>typeof S!=='undefined'&&S.me&&S.me.apiToken;
const send=(path,method,body)=>api(path,{method,body:JSON.stringify(body||{})});
const lens='<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 21H5.5a1.5 1.5 0 0 1-1.5-1.6L5 8h13l.3 3.5M8.5 8V7a3 3 0 0 1 6 0v1"/><circle cx="16.5" cy="16.5" r="3.5"/><path d="M19 19l2.5 2.5"/></svg>';
document.head.insertAdjacentHTML('beforeend',`<style>
#aqNav{position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fff;border-top:1px solid #E2E8F0;height:calc(42px + env(safe-area-inset-bottom,0px))}
body.aq-nav{padding-bottom:56px}
#aqFab{position:absolute;left:50%;transform:translateX(-50%);top:-20px;width:44px;height:44px;border-radius:50%;border:3px solid #fff;display:grid;place-items:center;padding:0;background:linear-gradient(90deg,#38BDF8,#2563EB);box-shadow:0 3px 9px #0f172a33}#aqFab svg{width:21px;height:21px}
#aqNav small{position:absolute;left:0;right:0;top:26px;text-align:center;font-size:11px;line-height:13px;font-weight:600;color:#64748B}
#aqBar{position:absolute;left:0;right:0;bottom:calc(100% + 22px);background:#071233;color:#fff;padding:8px 14px;display:flex;align-items:center;gap:10px;font-size:13px}#aqBar div{flex:1}
#aqBuy{position:fixed;inset:0;z-index:9990;overflow:auto;background:#fff;color:#0F172A;padding:env(safe-area-inset-top,0px) 18px 30px}
#aqBuy.dark{background:#071233;color:#fff}#aqBuy header.top{margin:0 -18px}#aqBuy.dark header.top{background:#071233;border-color:#ffffff14}#aqBuy.dark header.top h2{color:#fff}#aqBuy.dark header button{background:transparent}#aqBuy.dark header button,#aqBuy.dark header button *{color:#fff!important;stroke:#fff!important;opacity:1!important;filter:none!important}
#aqBuy label{display:block;font-size:12.5px;font-weight:600;margin:16px 0 7px}#aqBuy input,#aqBuy select,#aqBuy textarea{width:100%;box-sizing:border-box;border:1px solid #D5DCE7;border-radius:8px;padding:14px;font-family:inherit;font-size:16px;background:#fff;color:#0F172A}
.aqb{display:block;width:100%;height:52px;margin-top:20px;border:0;border-radius:8px;background:#0052FF;color:#fff;font-family:inherit;font-weight:700;font-size:15px}.aqb.sec{background:#8883;color:inherit}
.aqrow{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:14px 0;border-bottom:1px solid #8883}.aqrow button{border:0;border-radius:8px;background:#0052FF;color:#fff;padding:10px 14px;font-weight:700}
.aqradar{width:250px;height:250px;margin:16px auto 26px;border-radius:50%;position:relative;display:grid;place-items:center;background:repeating-radial-gradient(circle,#0000 0 40px,#3B6BD655 41px 42px)}
.aqradar i{position:absolute;inset:0;border-radius:50%;background:conic-gradient(#2F7BFF99,#0000 80deg);transform:scaleX(-1);animation:aqspin 2.4s linear infinite}.aqradar b{width:54px;height:54px;border-radius:50%;background:#0052FF;border:3px solid #fff;display:grid;place-items:center}
.aqradar em{position:absolute;width:34px;height:34px;border-radius:50%;background:#fff;color:#0052FF;font-style:normal;font-weight:700;display:grid;place-items:center}.aqstep{display:flex;gap:12px;align-items:center;padding:8px 0;font-size:14px}.aqstep s{width:18px;height:18px;border-radius:50%;background:#22C55E;color:#06240f;text-decoration:none;display:grid;place-items:center;font-size:11px}.aqstep s.wait{background:none;border:2px solid #ffffff30;border-top-color:#5C9BFF;box-sizing:border-box;animation:aqspin 1s linear infinite}
#aqBuy .aqf{margin-top:8px}#aqBuy label.f{display:block;margin:0;padding:14px 0 12px;border-bottom:1px solid #E6EAF0}#aqBuy label.f>span{display:block;font-size:12.5px;font-weight:600;color:#64748B;margin-bottom:2px}#aqBuy label.f i{font-style:normal;font-weight:400}
#aqBuy label.f input,#aqBuy label.f select,#aqBuy label.f textarea{border:0!important;border-radius:0;padding:6px 0;background:transparent;font-size:17px;resize:none}
#aqBuy .money{display:flex;align-items:center;gap:8px}#aqBuy .money input{font-size:30px!important;font-weight:800}#aqBuy .money em{font-style:normal;font-weight:700;color:#64748B}
#aqBuy .geo{display:flex;align-items:center;gap:8px;border:0;background:none;color:#0052FF;font-family:inherit;font-weight:600;font-size:14px;padding:12px 0 2px}#aqBuy #aqGeoMsg{display:block;color:#64748B;min-height:4px}
#aqBuy .sell{display:flex;align-items:center;justify-content:space-between;width:100%;margin:18px 0 90px;padding:14px;border:1px solid #E6EAF0;border-radius:8px;background:#fff;color:#0F172A;text-align:left;font:inherit}#aqBuy .sell small{display:block;color:#64748B}#aqBuy .sell em{font-style:normal;font-weight:700;color:#0052FF}
#aqBuy .aqfoot{position:fixed;left:0;right:0;bottom:0;padding:10px 18px calc(12px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1px solid #E6EAF0}#aqBuy .aqfoot .aqb{margin:0}
@keyframes aqspin{from{transform:rotate(0)}to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.aqradar i{animation:none}}</style>`);
async function load(force){if(busy||!logged()||(!force&&Date.now()-failedAt<60000))return;busy=true;const me=S.me.id;try{const d=await api('/api/buy');if(me===S.me?.id){data=d;owner=me;failedAt=0}}catch{failedAt=Date.now()}busy=false;nav()}
// só no ecrã principal: com o menu ou outro ecrã por cima, o botão esconde-se
function homeVisible(){
  const row=document.querySelector('.home-offer-row');if(!row)return false;
  const r=row.getBoundingClientRect(),el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return !!el&&row.contains(el);
}
setInterval(()=>{if(!document.hidden)nav()},400);
function nav(){
  const home=logged()&&homeVisible();let n=$i('aqNav');
  if(!home){n?.remove();document.body.classList.remove('aq-nav');return}
  if(!n){document.body.insertAdjacentHTML('beforeend','<nav id="aqNav"></nav>');n=$i('aqNav');document.body.classList.add('aq-nav')}
  const r=data?.mine,html=(r?`<div id="aqBar"><div><b>A procurar ${h(r.product)}</b><br>${r.offers.length} propostas recebidas</div><button class="aqb" id="aqSee" style="width:auto;height:38px;margin:0;padding:0 16px">Ver</button></div>`:'')+`<button id="aqFab" aria-label="Procurar Vendedor">${lens}</button><small>Procurar Vendedor</small>`;
  if(n.dataset.html===html)return;n.dataset.html=html;n.innerHTML=html;
  $i('aqFab').onclick=()=>start();if(r)$i('aqSee').onclick=()=>offers();
}
function page(name,title,html,dark){
  view=name;$i('aqBuy')?.remove();
  document.body.insertAdjacentHTML('beforeend',`<div id="aqBuy" class="${dark?'dark':''}" role="dialog" aria-modal="true" aria-label="${h(title)}"><header class="top"><button class="btn ic" id="aqBack" aria-label="Voltar">${ic('chevronLeft')}</button><h2>${h(title)}</h2><span style="width:2.5rem"></span></header>${html}<p id="aqErr" role="alert" style="color:#DC2626"></p></div>`);
  $i('aqBack').onclick=shut;
}
function shut(){view='';$i('aqBuy')?.remove();nav()}
const run=async(btn,fn)=>{btn.disabled=true;try{await fn(false)}catch(e){btn.disabled=false;if(e.code==='limit_reached'||e.code==='insufficient_coins'){const d=e.data||{};if(d.balance!=null&&S.me)S.me.coins=Number(d.balance);await openLimitScreen(d.kind,{max:d.max,cost:d.costCoins,retry:()=>run(btn,()=>fn(true))});return}if($i('aqErr'))$i('aqErr').textContent=e.message}};
window.aqBuyClose=()=>{if($i('aqBuy'))shut()};
const options=sel=>'<option value="">Escolher província</option>'+data.provinces.map(p=>`<option${p===sel?' selected':''}>${h(p)}</option>`).join('');
function chooseProvince(after){
  page('province','A minha província',`<h2>De onde queres receber pedidos?</h2><p>Só recebes pedidos de compra desta província.</p><select id="aqProv">${options(data.province)}</select><button class="aqb" id="aqSave">Guardar</button><button class="aqb sec" id="aqLater">Agora não</button>`);
  $i('aqLater').onclick=shut;
  $i('aqSave').onclick=e=>run(e.target,async()=>{await send('/api/buy/province','PUT',{province:$i('aqProv').value});await load();after?after():shut()});
}
const note=t=>{if($i('aqGeoMsg'))$i('aqGeoMsg').textContent=t};
function locate(){
  if(!navigator.geolocation)return note('Este telemóvel não permite obter a localização.');
  note('A obter a tua localização…');
  navigator.geolocation.getCurrentPosition(async pos=>{
    try{
      const x=await send('/api/buy/location','PUT',{lat:pos.coords.latitude,lng:pos.coords.longitude});
      if(!x.province)return note('A tua localização está fora de Angola. Escolhe a província.');
      data.province=x.province;if($i('aqW'))$i('aqW').value=x.province;
      note('Localização: '+x.province+'. Se não for, escolhe outra.');
    }catch{note('Não foi possível confirmar a localização.')}
  },()=>note('Sem acesso à localização. Escolhe a província.'),{enableHighAccuracy:false,timeout:15000,maximumAge:6e5});
}
function firstLocate(){const k='aquipay.gps.'+owner;try{if(localStorage.getItem(k))return;localStorage.setItem(k,'1')}catch{return}locate()}
async function start(){
  await load(true);
  if(!data){page('form','Quero comprar','<p style="margin-top:24px">Não foi possível ligar ao servidor. Confirma a internet e tenta outra vez.</p><button class="aqb" id="aqRetry">Tentar outra vez</button>');$i('aqRetry').onclick=start;return}if(data.mine)return searching();
  page('form','Quero comprar',`<div class="aqf"><label class="f"><span>Produto</span><input id="aqP" maxlength="80" autocomplete="off" placeholder="O que queres comprar?"></label>
  <label class="f"><span>O teu preço</span><div class="money"><input id="aqV" inputmode="numeric" autocomplete="off" placeholder="0"><em>Kz</em></div></label>
  <label class="f"><span>Onde procurar</span><select id="aqW">${options(data.province).replace('</option>','</option><option>Toda Angola</option>')}</select></label>
  <button type="button" class="geo" id="aqGeo"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><span>Usar a minha localização</span></button><small id="aqGeoMsg" role="status"></small>
  <label class="f"><span>Detalhes <i>opcional</i></span><textarea id="aqD" rows="2" maxlength="300" placeholder="Cor, tamanho, estado"></textarea></label></div>
  <button type="button" class="sell" id="aqSell"><span><b>Pedidos para vender</b><small>Vê o que outros querem comprar</small></span><em>${data.incoming.length}</em></button>
  <div class="aqfoot"><button class="aqb" id="aqGo">Procurar Vendedor</button></div>`);
  $i('aqV').oninput=e=>{const n=e.target.value.replace(/\D/g,'').slice(0,10);e.target.value=n?Number(n).toLocaleString('pt-PT'):''};
  $i('aqGo').onclick=e=>run(e.target,async payWithCoins=>{await send('/api/buy','POST',{payWithCoins,product:$i('aqP').value,price:Number($i('aqV').value.replace(/\D/g,'')),province:$i('aqW').value,details:$i('aqD').value});await load();searching()});
  $i('aqSell').onclick=incoming;$i('aqGeo').onclick=locate;firstLocate();
}
const left=r=>{const s=Math.max(0,Math.ceil((Date.parse(r.expires_at)-Date.now())/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
function expired(r){
  const n=r.offers.length;
  page('expired','Tempo terminado',`<h2>${n?'A procura terminou':'Ninguém respondeu a tempo'}</h2><p>${h(r.product)} · ${kz(r.price)} Kz</p>${n?'<p>As conversas com quem respondeu continuam nas tuas Mensagens.</p>':''}<button class="aqb" id="aqAgain">Procurar de novo</button>`);
  $i('aqAgain').onclick=async()=>{await start();if($i('aqP')){$i('aqP').value=r.product;$i('aqV').value=r.price;$i('aqW').value=r.province;$i('aqD').value=r.details||''}};
}
setInterval(async()=>{
  const r=data?.mine;if(!r||!logged())return;
  if($i('aqLeft'))$i('aqLeft').textContent=left(r);
  if(Date.parse(r.expires_at)<=Date.now()){data.mine=null;nav();if(view==='search'||view==='offers')expired(r);await load()}
},1000);
function searching(){
  const r=data?.mine;if(!r)return start();const n=r.offers.length;
  page('search','A procurar vendedor',`<div class="aqradar"><i></i><b>${lens}</b>${r.offers.slice(0,4).map((o,k)=>`<em style="${['right:28px;bottom:58px','left:30px;bottom:84px','left:42px;top:38px','right:36px;top:52px'][k]}">${h(String(o.name).charAt(0))}</em>`).join('')}</div><h2>${n?n+(n>1?' vendedores responderam':' vendedor respondeu'):'À espera de respostas'}</h2><p>${h(r.product)} · ${kz(r.price)} Kz<br>${r.notified?`${r.notified} pessoas avisadas em ${h(r.province==='Toda Angola'?'Angola':r.province)}.`:`Ainda não há vendedores registados em ${h(r.province)}. Cancela e escolhe "Toda Angola".`}<br>Podes sair: a procura continua.</p><p>Tempo restante: <b id="aqLeft" style="font-size:22px">${left(r)}</b></p><div class="aqstep"><s>✓</s>Pedido enviado</div><div class="aqstep">${r.notified?`<s>✓</s>Vendedores de ${h(r.province)} avisados`:`<s class="wait"></s>Sem vendedores avisados`}</div><div class="aqstep"><s class="wait"></s>À espera de respostas</div>${n?`<button class="aqb" id="aqOffers">Ver ${n} proposta${n>1?'s':''}</button>`:''}<button class="aqb sec" id="aqCancel">Cancelar procura</button>`,true);
  if(n)$i('aqOffers').onclick=offers;$i('aqCancel').onclick=e=>close(e.target,r.id);
}
const close=(btn,id)=>run(btn,async()=>{await send(`/api/buy/requests/${id}/close`,'POST');await load();shut()});
const chat=id=>{shut();A.openConversationById(id)};
function offers(){
  const r=data?.mine;if(!r)return start();
  page('offers','Propostas recebidas',`<h2>${h(r.product)}</h2><p>O teu preço: ${kz(r.price)} Kz</p>${r.offers.map(o=>`<div class="aqrow"><div><b>${h(o.name)}</b><br>${kz(o.price)} Kz · ${h(o.state)}<br><small>${h(o.message)}</small></div><button data-chat="${h(o.conversation_id)}">Conversar</button></div>`).join('')||'<p>Ainda sem propostas.</p>'}<p><small>Vê o produto antes de pagar.</small></p><button class="aqb" id="aqDone">Fechar pedido</button>`);
  document.querySelectorAll('#aqBuy [data-chat]').forEach(b=>b.onclick=()=>chat(b.dataset.chat));$i('aqDone').onclick=e=>close(e.target,r.id);
}
function incoming(){
  if(!data.province)return chooseProvince(incoming);
  page('incoming','Pedidos para vender',`<p>Pedidos em ${h(data.province)}</p>${data.incoming.map(r=>`<div class="aqrow"><div><b>${h(r.product)}</b><br>${kz(r.price)} Kz</div><button data-req="${h(r.id)}">Ver</button></div>`).join('')||'<p>Sem pedidos de momento.</p>'}<button class="aqb sec" id="aqChange">Mudar de província</button>`);
  document.querySelectorAll('#aqBuy [data-req]').forEach(b=>b.onclick=()=>request(b.dataset.req));$i('aqChange').onclick=()=>chooseProvince(incoming);
}
async function request(id){
  page('request','Pedido de compra','<p>A carregar…</p>');
  let d;try{d=await api('/api/buy/requests/'+encodeURIComponent(id))}catch(e){$i('aqErr').textContent=e.message;return}
  const r=d.request,o=d.offer;
  page('request','Pedido de compra',`<div class="pf-offer"><h2>${h(r.product)}</h2><p>${h(r.province)}${r.details?' · '+h(r.details):''}</p><div>O comprador quer pagar<b>${kz(r.price)} Kz</b></div></div>${o?'<p>Já respondeste a este pedido.</p><div class="pf-foot"><button class="pf-btn" id="aqChat">Conversar</button></div>':r.open?`<div class="pf-sec">A tua proposta</div><label class="pf-f">O teu preço<div class="pf-money"><em>Kz</em><input id="aqV" inputmode="numeric" value="${kz(r.price)}"></div></label><div class="pf-f">Estado do produto<div class="pf-seg" id="aqS"><label><input type="radio" name="st" value="Usado" checked>Usado</label><label><input type="radio" name="st" value="Novo">Novo</label></div></div><label class="pf-f">Mensagem<small>opcional</small><textarea id="aqM" maxlength="200" placeholder="Ex.: Tenho com caixa e carregador"></textarea></label>${d.replies&&d.replies.max!==null?`<p><small>Respostas de hoje: ${d.replies.used} de ${d.replies.max}</small></p>`:''}<div class="pf-space"></div><div class="pf-foot"><button class="pf-btn" id="aqHave">Eu tenho</button></div>`:'<p>Este pedido já foi fechado.</p>'}`);
  if($i('aqV'))$i('aqV').oninput=e=>{const n=e.target.value.replace(/\D/g,'').slice(0,10);e.target.value=n?Number(n).toLocaleString('pt-PT'):''};
  if(o)$i('aqChat').onclick=()=>chat(o.conversation_id);
  if($i('aqHave'))$i('aqHave').onclick=e=>run(e.target,async payWithCoins=>{const x=await send(`/api/buy/requests/${r.id}/offer`,'POST',{payWithCoins,price:Number($i('aqV').value.replace(/\D/g,'')),state:document.querySelector('#aqS input:checked').value,message:$i('aqM').value});chat(x.conversationId)});
}
window.aqBuyOpen=async id=>{if(!logged()){linked=id;return}await load(true);if(!data)return;if(id==='mine'){data.mine?offers():start()}else request(id)};
let linked=new URLSearchParams(location.search).get('buy'),queued=false;
new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(async()=>{queued=false;
  if(!logged()){data=null;owner='';$i('aqBuy')?.remove();view='';nav();return}
  if(S.me.id!==owner&&!busy){data=null;await load();if(linked&&data){const id=linked;linked=null;window.aqBuyOpen(id)}}else{nav()}
})}).observe(document.body,{childList:true,subtree:true});
timer=setInterval(async()=>{if(document.hidden||!logged()||!(data?.mine))return;const before=data.mine.offers.length;await load();if(data?.mine&&data.mine.offers.length!==before&&view==='search')searching()},10000);
})();
