// Convida e ganha.
(()=>{
let data=null,error='',one=null,method='mcx',rates=null;
const KEY='aq_convite',store=v=>{try{v===undefined?0:v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}},saved=()=>{try{return localStorage.getItem(KEY)}catch{return ''}};
const usd=c=>'US$ '+(c/100).toLocaleString('pt-PT',{minimumFractionDigits:2,maximumFractionDigits:2});
const kzs=n=>Math.round(n).toLocaleString('pt-PT')+' Kz';
const local=c=>{const cur=S.me?.currency||'AOA',r=cur==='AOA'?data?.fx:rates?.[cur];return r&&cur!=='USD'?'≈ '+Math.round(c/100*r).toLocaleString('pt-PT')+' '+(cur==='AOA'?'Kz':cur):''};
const sec=(t,b)=>`<section class="cv-sec">${t?`<h3>${t}</h3>`:''}${b}</section>`;
const kv=(k,v)=>`<div class="cv-kv"><span>${k}</span><b>${v}</b></div>`;
const date=(d,time)=>d?new Date(d).toLocaleString('pt-PT',{day:'numeric',month:'long',...(time?{hour:'2-digit',minute:'2-digit'}:{}),timeZone:'Africa/Luanda'}):'';
const STATUS={review:'Em análise',paid:'Pago',rejected:'Recusado',cancelled:'Cancelado'};
const page=(title,body)=>`<main class="main cv-page">${bar(title)}${error?`<p class="cv-error" role="alert">${esc(error)}</p>`:''}${body}</main>`;
const link=()=>SHARE_ORIGIN+'/?convite='+data.code;

function home(){
  if(!data)return page('Convida e ganha',error?'<div class="cv-sec"><button class="btn" data-cv="reload">Tentar novamente</button></div>':'<div class="sk-in" role="status" aria-label="A carregar">'+frameSkeleton('moedas')+'</div>');
  const open=data.withdrawals.find(w=>w.status==='review');
  return page('Convida e ganha',`<section class="cv-sec cv-big"><small>Saldo disponível</small><strong>${usd(data.balance)}</strong><b>${local(data.balance)}</b><small>Pendente: ${usd(data.pending)} ${local(data.pending)}</small>
<button class="btn cv-main" data-cv="${open?'see':'new'}" data-id="${open?.id||''}" ${!open&&data.balance<data.min?'disabled':''}>${open?'Ver pedido em análise':'Pedir levantamento'}</button><small>Mínimo US$ 5 · IBAN ou Multicaixa Express</small></section>
${sec('Ganha 20% das compras',`<p>Partilha o teu link. Ganhas sobre as moedas e os planos que o teu convidado pagar durante 3 meses, depois de descontada a taxa da Google Play.</p><div class="cv-link">${esc(link())}</div><button class="btn cv-main" data-cv="share">Partilhar convite</button><button class="btn cv-alt" data-cv="copy">Copiar link</button>`)}
${data.invited?'':sec('Tens um código de convite?','<input id="cvCode" class="cv-input" maxlength="7" placeholder="Código"><button class="btn cv-alt" data-cv="apply">Aplicar código</button>')}
${sec(`Os meus convidados (${data.friends.length})`,data.friends.map(f=>`<div class="cv-kv"><span><b>${esc(f.name)}</b><small>${f.until?'Até '+date(f.until):'Ainda sem compras'}</small></span><b>${usd(f.earned)}</b></div>`).join('')||'<small>Ainda não convidaste ninguém.</small>')}
${sec('Levantamentos',data.withdrawals.map(w=>`<button class="cv-kv cv-row" data-cv="see" data-id="${w.id}"><span><b>${kzs(w.kz)}</b><small>${date(w.createdAt)}</small></span><b>${STATUS[w.status]} ›</b></button>`).join('')||'<small>Ainda não fizeste nenhum levantamento.</small>')}`);
}
function form(){
  if(!data)return home();
  return page('Levantar',`<section class="cv-sec cv-big"><small>Saldo disponível</small><strong>${usd(data.balance)}</strong><b>${local(data.balance)}</b></section>
${sec('Quanto queres levantar? (US$)',`<input id="cvAmount" class="cv-input" type="number" inputmode="decimal" step="0.01" min="5" value="${(data.balance/100).toFixed(2)}"><small>Recebes em kwanzas (AOA)</small>`)}
${sec('Como queres receber?',`<div class="seg"><button class="seg-btn ${method==='mcx'?'on':''}" data-cv="method" data-id="mcx">Multicaixa Express</button><button class="seg-btn ${method==='iban'?'on':''}" data-cv="method" data-id="iban">IBAN</button></div><input id="cvDest" class="cv-input" placeholder="${method==='mcx'?'9XX XXX XXX':'AO06 ...'}"><input id="cvHolder" class="cv-input" placeholder="Nome do titular" value="${esc(S.me.nome||'')}">`)}
${sec('Resumo','<div id="cvSum"></div>')}<div class="cv-sec"><button class="btn cv-main" data-cv="send">Confirmar pedido</button></div>`);
}
function summary(){
  const box=document.getElementById('cvSum');if(!box)return;
  const c=Math.round(Number(document.getElementById('cvAmount').value)*100)||0,gross=Math.round(c/100*data.fx),tax=Math.round(gross*data.taxBps/10000);
  box.innerHTML=kv('Valor',usd(c))+kv('Câmbio de hoje','1 US$ = '+data.fx.toLocaleString('pt-PT',{maximumFractionDigits:2})+' Kz')+kv('Valor convertido',kzs(gross))+kv('Retenção de imposto '+(data.taxBps/100).toLocaleString('pt-PT')+'%','− '+kzs(tax))+kv('Recebes',kzs(gross-tax));
}
function detail(){
  const w=one;if(!w)return page('Transacção','<div class="sk-in" role="status" aria-label="A carregar">'+frameSkeleton('enviar-proposta')+'</div>');
  const step=(t,d,on)=>`<li class="${on?'on':''}"><b>${t}</b><small>${d}</small></li>`;
  const end=w.status==='rejected'?step('Recusado',esc(w.reason||''),1):w.status==='cancelled'?step('Cancelado','O valor voltou ao teu saldo',1):step('Pago',w.paidAt?date(w.paidAt,1):'A aguardar',w.status==='paid');
  return page('Transacção',`<section class="cv-sec cv-big"><small>Levantamento</small><strong>${kzs(w.kz)}</strong><b>${usd(w.amount)}</b></section>
${sec('Estado',`<ol class="cv-steps">${step('Pedido enviado',date(w.createdAt,1),1)}${step('Em análise','Revisão manual',1)}${end}</ol>`)}
${sec('Detalhes',kv('Referência',w.reference)+kv('Método',w.method==='mcx'?'Multicaixa Express':'IBAN')+kv('Destino',w.destination)+kv('Titular',esc(w.holder))+kv('Câmbio','1 US$ = '+w.fx.toLocaleString('pt-PT',{maximumFractionDigits:2})+' Kz')+kv('Retenção',(w.taxBps/100).toLocaleString('pt-PT')+'%')+kv('A receber',kzs(w.kz)))}
<div class="cv-sec">${w.status==='paid'?`<button class="btn cv-main" data-cv="proof">Ver comprovativo</button><button class="btn cv-alt" data-cv="receipt">Partilhar comprovativo</button>`:''}${w.status==='review'?'<button class="btn cv-alt" data-cv="cancel">Cancelar pedido</button>':''}<button class="btn cv-alt" data-cv="help">Preciso de ajuda</button></div>`);
}
const dl=d=>`<button class="cv-link-btn" data-cv="download" data-id="${d}">Baixar comprovativo</button>`;
let more=true;
function wallet(){
  if(!data)return page('Carteira',error?'<div class="cv-sec"><button class="btn" data-cv="reload">Tentar novamente</button></div>':'<div class="sk-in" role="status" aria-label="A carregar">'+frameSkeleton('moedas')+'</div>');
  const open=data.withdrawals.find(w=>w.status==='review');
  const line=(a,b,c,d='')=>`<div class="cv-kv"><span><b>${a}</b><small>${b}</small>${d}</span><b>${c}</b></div>`;
  return page('Carteira',`<section class="cv-sec cv-big"><small>Disponível para levantar</small><strong>${usd(data.balance)}</strong><b>${local(data.balance)}</b><small>Pendente: ${usd(data.pending)} · mínimo US$ 5</small>
<button class="btn cv-main" data-cv="${open?'see':'new'}" data-id="${open?.id||''}" ${!open&&data.balance<data.min?'disabled':''}>${open?'Ver pedido em análise':'Pedir levantamento'}</button></section>
${sec('Levantamentos',(data.withdrawals.map(w=>`<div class="cv-item"><button class="cv-kv cv-row" data-cv="see" data-id="${w.id}"><span><b>${kzs(w.kz)}</b><small>${date(w.createdAt)}</small></span><b>${STATUS[w.status]} ›</b></button>${w.status==='paid'&&w.hasProof?dl(w.id):''}</div>`).join('')||'<small>Ainda não fizeste nenhum levantamento.</small>')+(more&&data.withdrawals.length>=20?'<button class="btn cv-alt" data-cv="older">Ver mais antigos</button>':''))}
${sec('Recompensas',(data.rewards||[]).map(r=>line(r.hire?'Prémio de contratação':'Recompensa de convite',date(r.createdAt)+' · '+(r.status==='pending'?'pendente':'disponível'),'+ '+usd(r.amount))).join('')||'<small>Ainda não tens recompensas.</small>')}`);
}
views.carteira=wallet;views.convites=home;views.levantar=form;views.levantamento=detail;
const mine=()=>['carteira','convites','levantar','levantamento'].includes(S.v);
const show=()=>{if(mine()){render();summary()}};
async function load(){error='';try{data=await api('/api/convites');if((S.me.currency||'AOA')!=='AOA'&&!rates)rates=(await api('/api/fx')).rates}catch(e){error=e.message}show()}
async function see(id){one=null;error='';go('levantamento');try{one=await api('/api/convites/levantamento/'+id)}catch(e){error=e.message}show()}
A.openWallet=()=>{data=null;more=true;error='';go('carteira');load()};
A.openConvites=()=>{data=null;error='';go('convites');load()};

addEventListener('input',e=>{if(e.target.id==='cvAmount')summary()});
addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-cv]');if(!b||b.disabled)return;
  const act=b.dataset.cv,val=i=>document.getElementById(i)?.value||'';
  try{
    error='';
    if(act==='reload')return load();
    if(act==='new'){go('levantar');return summary()}
    if(act==='method'){const keep=[val('cvAmount'),val('cvHolder')];method=b.dataset.id;render();document.getElementById('cvAmount').value=keep[0];document.getElementById('cvHolder').value=keep[1];return summary()}
    if(act==='see')return see(b.dataset.id);
    if(act==='download'){b.disabled=true;const r=await api(`/api/convites/levantamento/${b.dataset.id}/ligacao`,{method:'POST'});location.href=r.url+'&baixar=1';b.disabled=false;return}
    if(act==='older'){b.disabled=true;const r=await api('/api/convites/historico?antes='+encodeURIComponent(data.withdrawals.at(-1).createdAt));data.withdrawals.push(...r.withdrawals);more=r.withdrawals.length>=20;return show()}
    if(act==='copy'){await navigator.clipboard.writeText(link());return toast('Link copiado')}
    if(act==='share'){if(navigator.share)return navigator.share({title:'AquiPay',url:link()}).catch(()=>{});await navigator.clipboard.writeText(link());return toast('Link copiado')}
    if(act==='help')return toast('Fala connosco pelo Suporte e indica a referência '+one.reference);
    b.disabled=true;
    if(act==='apply'){await api('/api/convites/aplicar',{method:'POST',body:JSON.stringify({code:val('cvCode')})});toast('Código aplicado');return load()}
    if(act==='send'){const r=await api('/api/convites/levantar',{method:'POST',body:JSON.stringify({amount:Math.round(Number(val('cvAmount'))*100),method,destination:val('cvDest'),holder:val('cvHolder')})});await load();return see(r.id)}
    if(act==='cancel'){await api(`/api/convites/levantamento/${one.id}/cancelar`,{method:'POST'});await load();return see(one.id)}
    if(act==='proof'||act==='receipt'){const r=await api(`/api/convites/levantamento/${one.id}/ligacao`,{method:'POST'});location.href=r.url+(act==='receipt'?'&tipo=aquipay':'');b.disabled=false}
  }catch(x){b.disabled=false;toast(x.message||'Não foi possível concluir.')}
});

// Convite recebido por link: guarda o código e aplica-o depois do registo.
function fromUrl(raw){try{const c=new URL(raw,location.href).searchParams.get('convite');if(c&&/^[A-Z2-9]{7}$/i.test(c))store(c)}catch{}}
async function applyPending(){const code=saved();if(!code||!S.me?.apiToken)return;try{await api('/api/convites/aplicar',{method:'POST',body:JSON.stringify({code})});store('')}catch(e){if(/próprio|contas novas|não encontrado/.test(e.message))store('')}}
fromUrl(location.href);
addEventListener('aquipay:deeplink',e=>fromUrl(e.detail?.url));
const complete=window.completeCloudLogin;
window.completeCloudLogin=async function(...args){const r=await complete.apply(this,args);applyPending();return r};
setTimeout(applyPending,4000);
})();
