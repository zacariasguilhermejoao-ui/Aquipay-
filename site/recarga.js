(()=>{
const END=Date.parse('2027-01-02T22:59:59Z');let data=null,owner='',busy=false;
const h=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const logged=()=>typeof S!=='undefined'&&S.me&&S.me.apiToken;
async function load(){if(busy||!logged())return;busy=true;owner=S.me.id;try{data=await api('/api/recharge')}catch{data=null}busy=false;paint()}
function paint(){
  const row=document.querySelector('.home-offer-row'),old=document.getElementById('aqRecharge');
  if(!row||!data||(Date.now()>END&&!data.pending)){old?.remove();return}
  if(old)return;
  row.insertAdjacentHTML('afterend',`<section id="aqRecharge" style="margin:6px 0 10px;padding:14px 16px 12px;border-block:1px solid var(--line,#E6EAF0)">
  <div style="display:flex;align-items:center;gap:12px"><img src="presente-animado.svg" alt="" style="width:88px;height:88px;margin:-18px -12px -18px -14px">
  <div style="flex:1;min-width:0"><b style="display:block;font-size:15.5px;white-space:nowrap">Recarga de 500 Kz</b><span style="display:block;margin-top:2px;font-size:13px;color:#64748B;white-space:nowrap">Para 10 novos membros</span></div>
  <button id="aqRcOpen" style="border:0;border-radius:999px;background:#0052FF;color:#fff;flex:none;font-family:inherit;font-weight:600;font-size:13.5px;padding:9px 16px">${data.open&&!data.joined?'Participar':'Ver'}</button></div>
  <div style="height:4px;border-radius:4px;background:#E9EEF5;margin:12px 0 7px"><div style="height:4px;border-radius:4px;background:#0052FF;width:${data.sent/data.total*100}%"></div></div>
  <div style="display:flex;justify-content:space-between;font-size:12px;color:#64748B"><span>${data.sent} de ${data.total} entregues</span><span>${data.open?'Termina a 2 de janeiro':'Encerrada'}</span></div></section>`);
  document.getElementById('aqRcOpen').onclick=async()=>{await load();open()};
}
function open(){
  if(!data)return;document.getElementById('aqRcPage')?.remove();
  const s=data.steps,mark=ok=>ok?'✓':'○',line='padding:12px 0;border-bottom:1px solid #E6EAF0;display:flex;gap:10px;align-items:center';
  const form=data.received?'<p><b>Já recebeste a tua recarga.</b></p>':data.joined?'<p><b>Estás a participar.</b> Avisamos-te se fores escolhido.</p>':!data.open?'<p>A campanha está encerrada.</p>':!s.isNew?'<p>Esta campanha é só para contas novas.</p>':`
  <div style="${line}">${mark(s.photo)} Pôr foto no perfil</div><div style="${line}">${mark(s.post)} Publicar um anúncio, produto ou vaga</div>
  <input id="rcPhone" type="tel" inputmode="numeric" placeholder="Telefone (9XX XXX XXX)">
  <select id="rcOp"><option>Unitel</option><option>Africell</option></select>
  <label style="display:flex;gap:8px;margin:12px 0"><input id="rcOk" type="checkbox" style="width:auto">Aceito as regras e que o meu primeiro nome apareça na lista se receber.</label>
  <p><small>Regras: conta criada durante a campanha, foto e publicação verdadeira. A equipa escolhe até 10 participantes. Uma recarga por pessoa e por número.</small></p>
  <button class="btn" id="rcJoin" style="width:100%">Participar</button>`;
  const winners=data.winners.map(w=>`<div style="${line}"><span style="flex:1"><b>${h(w.name)}</b><br><small>${w.phone} · ${new Date(w.date).toLocaleDateString('pt-PT')}</small></span><b>500 Kz</b></div>`).join('')||'<p><small>Ainda ninguém recebeu.</small></p>';
  const admin=data.pending?`<h3>Por enviar (administrador)</h3>`+(data.pending.map(x=>`<div style="${line}"><span style="flex:1"><b>${h(x.name)}</b><br><small>${h(x.phone)} · ${h(x.operator)} · ${x.photo?'com':'sem'} foto · ${x.posts} publicações</small></span><button class="btn" data-send="${h(x.id)}" data-who="${h(x.name)}">Enviado</button></div>`).join('')||'<p><small>Sem participantes por enviar.</small></p>'):'';
  document.body.insertAdjacentHTML('beforeend',`<div id="aqRcPage" style="position:fixed;inset:0;z-index:9999;overflow:auto;background:var(--bg,#fff);padding:calc(14px + env(safe-area-inset-top,0px)) 18px 40px">
  <style>#aqRcPage h2{margin:6px 0 16px}#aqRcPage h3{margin:28px 0 8px}#aqRcPage input[type=tel],#aqRcPage select{display:block;width:100%;height:50px;margin:10px 0;padding:0 14px;border:1px solid #D8DEE8;border-radius:10px;background:#fff;color:#0F172A;font:16px inherit}#rcJoin,#aqRcPage [data-send]{border:0;border-radius:10px;background:#0052FF!important;color:#fff!important}#rcJoin{height:50px;margin-top:8px}#aqRcPage [data-send]{padding:9px 14px}</style><button id="rcBack" style="border:0;background:none;font-size:26px;color:inherit">‹</button><h2>Recarga de 500 Kz</h2>${form}<p id="rcErr" role="alert" style="color:#B91C1C"></p>${admin}<h3>Quem já recebeu</h3>${winners}</div>`);
  const $i=id=>document.getElementById(id),err=e=>{$i('rcErr').textContent=e.message};
  $i('rcBack').onclick=()=>$i('aqRcPage').remove();
  const post=async(path,body,btn)=>{btn.disabled=true;try{await api(path,{method:'POST',body:JSON.stringify(body)});document.getElementById('aqRecharge')?.remove();await load();open()}catch(e){btn.disabled=false;err(e)}};
  if($i('rcJoin'))$i('rcJoin').onclick=e=>post('/api/recharge/join',{phone:$i('rcPhone').value,operator:$i('rcOp').value,consent:$i('rcOk').checked},e.target);
  document.querySelectorAll('#aqRcPage [data-send]').forEach(b=>b.onclick=()=>{
    // segundo toque confirma, para não notificar por engano
    if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Confirmar';return}
    post('/api/admin/recharge/send',{userId:b.dataset.send},b)});
}
new MutationObserver(()=>{if(logged()&&S.me.id!==owner)load();else if(!logged()){owner='';data=null}paint()}).observe(document.body,{childList:true,subtree:true});
})();
