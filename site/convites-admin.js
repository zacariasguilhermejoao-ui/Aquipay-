// Painel de administração: levantamentos do Convida e ganha.
(()=>{
TABS.push(['levantamentos','Levantamentos','reports','Pedidos por pagar e já pagos.']);
const box=document.createElement('section');box.id='levantamentos';box.className='hidden';$('media').after(box);
const s=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),STATUS={review:['Em análise','amber'],paid:['Pago','green'],rejected:['Recusado','red'],cancelled:['Cancelado','']};
const f=(k,v)=>`<div><dt>${k}</dt><dd>${s(v)}</dd></div>`;
async function load(){
  try{
    const d=await call('/api/admin/convites');
    box.innerHTML=`<article class="card"><div class="card-b"><b>Comissões à espera: US$ ${(d.pending.total/100).toFixed(2)}</b><p>Liberta um mês só depois de a Google te pagar.</p><input class="input" type="month" id="cvMonth"><button class="btn ghost" data-ad="release">Libertar até este mês</button></div></article><article class="card"><div class="card-b"><b>Fundo dos prémios de contratação</b><p>Quanto a Google te pagou no mês passado, em kwanzas. 20% vão para prémios deste mês; sem fundo, o prémio é 1 anúncio extra.</p><input class="input" type="number" min="0" id="hrFund"><button class="btn ghost" data-ad="fund">Guardar</button></div></article>`+(d.items.map(w=>`<article class="card" data-w="${w.id}"><div class="card-h"><div class="who"><b>${s(w.name)}</b><small>${w.reference} · ${new Date(w.createdAt).toLocaleString('pt-PT')}</small></div><span class="chip ${STATUS[w.status][1]}">${STATUS[w.status][0]}</span></div><div class="card-b"><h2>${w.kz.toLocaleString('pt-PT')} Kz</h2><small>US$ ${(w.amount/100).toFixed(2)} · retenção ${w.taxBps/100}%</small><dl class="fields">${f('Método',w.method==='mcx'?'Multicaixa Express':'IBAN')}${f('Destino',w.destination)}${f('Titular',w.holder)}${f('Email',w.email)}${f('Identidade',w.verified?'Verificada':'Não verificada')}${f('Convidados que pagaram',w.payers)}${f('Reembolsos',w.refunds)}${w.transferRef?f('Referência da transferência',w.transferRef):''}</dl>
${w.status==='review'?`<button class="btn ghost" data-ad="copy" data-text="${s(w.destination+' · '+w.kz+' Kz')}">Copiar número e valor</button><label><b>Comprovativo (foto ou PDF, até 5 MB)</b><input class="input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" data-proof></label>${w.hasProof?'<small>Comprovativo anexado ✓</small>':''}<input class="input" data-ref placeholder="Referência da transferência, ou motivo da recusa"><button class="btn ok" data-ad="pagar" ${w.hasProof?'':'disabled'}>Marcar como pago</button><button class="btn danger-ghost" data-ad="recusar">Recusar</button>`:''}${w.hasProof?'<button class="btn ghost" data-ad="view">Ver comprovativo</button>':''}</div></article>`).join('')||'<div class="empty">Sem pedidos.</div>');
  }catch(e){box.textContent=e.message}
}
$('refreshBtn').addEventListener('click',()=>{if(activeTab==='levantamentos')setTimeout(load,1500)});
box.addEventListener('change',async e=>{
  if(!e.target.matches('[data-proof]')||!e.target.files[0])return;
  const fd=new FormData();fd.set('file',e.target.files[0]);
  const r=await fetch(API+`/api/admin/convites/${e.target.closest('[data-w]').dataset.w}/comprovativo`,{method:'POST',headers:{authorization:'Bearer '+token},body:fd});
  if(!r.ok)return toast((await r.json().catch(()=>({}))).error||'Falhou o envio',true);
  toast('Comprovativo anexado');load();
});
box.addEventListener('click',async e=>{
  const b=e.target.closest('[data-ad]');if(!b)return;
  const card=b.closest('[data-w]'),act=b.dataset.ad,base=card&&`/api/admin/convites/${card.dataset.w}`;
  try{
    if(act==='copy'){await navigator.clipboard.writeText(b.dataset.text);return toast('Copiado')}
    if(act==='view'){const r=await fetch(API+base+'/comprovativo',{headers:{authorization:'Bearer '+token}});if(!r.ok)throw Error('Não foi possível abrir.');return window.open(URL.createObjectURL(await r.blob()),'_blank')}
    if(act==='fund'){const r=await call('/api/admin/premios/fundo',{method:'POST',body:JSON.stringify({received:Number($('hrFund').value)})});return toast('Fundo deste mês: '+r.fund+' Kz')}
    if(act==='release'){const month=$('cvMonth').value;if(!month||!confirm('A Google já te pagou até '+month+'?'))return;await call('/api/admin/convites/libertar',{method:'POST',body:JSON.stringify({month})})}
    else{if(act==='pagar'&&!confirm('Já fizeste a transferência?'))return;await call(base+'/'+act,{method:'POST',body:JSON.stringify({text:card.querySelector('[data-ref]').value})})}
    toast('Feito');load();
  }catch(x){toast(x.message,true)}
});
const base=window.selectTab;
window.selectTab=id=>{base(id);if(id==='levantamentos')load()};
buildNav();
})();
