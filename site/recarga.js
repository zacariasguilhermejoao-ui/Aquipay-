(()=>{
const END=Date.parse('2027-01-02T22:59:59Z');let data=null,owner='',busy=false;
const h=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const logged=()=>typeof S!=='undefined'&&S.me&&S.me.apiToken;
async function load(){if(busy||!logged())return;busy=true;owner=S.me.id;try{data=await api('/api/recharge')}catch{data=null}busy=false;paint();flyer()}
const hideKey=()=>'aquipay.rc.hide.'+owner;
function hidden(){try{const v=localStorage.getItem(hideKey());return v==='sempre'||v===new Date().toDateString()}catch{return window.aqRcHidden===owner}}
function paint(){
  const row=document.querySelector('.home-offer-row'),old=document.getElementById('aqRecharge');
  if(!row||!data||(Date.now()>END&&!data.pending)){old?.remove();return}
  if(hidden()){old?.remove();return}
  if(old)return;
  row.insertAdjacentHTML('afterend',`<section id="aqRecharge" style="position:relative;margin:6px 0 10px;padding:14px 16px 12px;border-block:1px solid var(--line,#E6EAF0)">
  <button id="aqRcX" aria-label="Remover aviso" style="position:absolute;top:4px;right:6px;width:32px;height:32px;border:0;background:none;color:#64748B;font-size:22px;line-height:1">×</button>
  <div style="display:flex;align-items:center;gap:10px;padding-top:14px"><img src="presente-animado.svg" alt="" style="width:72px;height:72px;flex:none;margin:-12px -10px -12px -12px">
  <div style="flex:1;min-width:0"><b style="display:block;font-size:15.5px;white-space:nowrap">1 GB de internet</b><span style="display:block;margin-top:2px;font-size:13px;color:#64748B;white-space:nowrap">Para 10 novos membros</span></div>
  <button id="aqRcOpen" style="border:0;border-radius:999px;background:#0052FF;color:#fff;flex:none;font-family:inherit;font-weight:600;font-size:13px;padding:9px 13px">${data.open&&!data.joined?'Participar':'Ver'}</button></div>
  <div style="height:4px;border-radius:4px;background:#E9EEF5;margin:12px 0 7px"><div style="height:4px;border-radius:4px;background:#0052FF;width:${data.sent/data.total*100}%"></div></div>
  <div style="display:flex;justify-content:space-between;font-size:12px;color:#64748B"><span>${data.sent} de ${data.total} entregues</span><span>${data.open?'Termina a 2 de janeiro':'Encerrada'}</span></div></section>`);
  document.getElementById('aqRcX').onclick=()=>{try{localStorage.setItem(hideKey(),data.pending?new Date().toDateString():'sempre')}catch{}window.aqRcHidden=owner;document.getElementById('aqRecharge')?.remove()};
  document.getElementById('aqRcOpen').onclick=async()=>{await load();open()};
}
function open(){
  if(!data)return;document.getElementById('aqRcPage')?.remove();
  const s=data.steps,mark=ok=>ok?'✓':'○',line='padding:12px 0;border-bottom:1px solid #E6EAF0;display:flex;gap:10px;align-items:center';
  const form=data.received?'<p><b>Já recebeste a tua internet.</b></p>':data.joined?'<p><b>Estás a participar.</b> Avisamos-te se fores escolhido.</p>':!data.open?'<p>A campanha está encerrada.</p>':!s.isNew?'<p>Esta campanha é só para contas novas.</p>':`
  <div style="${line}">${mark(s.photo)} Pôr foto no perfil</div><div style="${line}">${mark(s.post)} Publicar um anúncio, produto ou vaga</div>
  <input id="rcPhone" type="tel" inputmode="numeric" placeholder="Telefone (9XX XXX XXX)">
  <select id="rcOp"><option>Unitel</option><option>Africell</option></select>
  <label style="display:flex;gap:8px;margin:12px 0"><input id="rcOk" type="checkbox" style="width:auto">Aceito as regras e que o meu primeiro nome apareça na lista se receber.</label>
  <p><small>Regras: conta criada durante a campanha, foto e publicação verdadeira. A equipa escolhe até 10 participantes. Uma oferta por pessoa e por número.</small></p>
  <button class="btn" id="rcJoin" style="width:100%">Participar</button>`;
  const winners=data.winners.map(w=>`<div style="${line}"><span style="flex:1"><b>${h(w.name)}</b><br><small>${w.phone} · ${new Date(w.date).toLocaleDateString('pt-PT')}</small></span><b>1 GB</b></div>`).join('')||'<p><small>Ainda ninguém recebeu.</small></p>';
  const admin=data.pending?`<h3>Por enviar (administrador)</h3>`+(data.pending.map(x=>`<div style="${line}"><span style="flex:1"><b>${h(x.name)}</b><br><small>${h(x.phone)} · ${h(x.operator)} · ${x.photo?'com':'sem'} foto · ${x.posts} publicações</small></span><button class="btn" data-send="${h(x.id)}" data-who="${h(x.name)}">Enviado</button></div>`).join('')||'<p><small>Sem participantes por enviar.</small></p>'):'';
  document.body.insertAdjacentHTML('beforeend',`<div id="aqRcPage" style="position:fixed;inset:0;z-index:9999;overflow:auto;background:var(--bg,#fff);padding:calc(14px + env(safe-area-inset-top,0px)) 18px 40px">
  <style>#aqRcPage h2{margin:6px 0 16px}#aqRcPage h3{margin:28px 0 8px}#aqRcPage input[type=tel],#aqRcPage select{display:block;width:100%;height:50px;margin:10px 0;padding:0 14px;border:1px solid #D8DEE8;border-radius:10px;background:#fff;color:#0F172A;font-family:inherit;font-size:16px}#rcJoin,#aqRcPage [data-send]{border:0;border-radius:10px;background:#0052FF!important;color:#fff!important}#rcJoin{height:50px;margin-top:8px}#aqRcPage [data-send]{padding:9px 14px}</style><button class="btn ic" id="rcBack" aria-label="Voltar">${ic('chevronLeft')}</button><h2>1 GB de internet</h2>${form}<p id="rcErr" role="alert" style="color:#B91C1C"></p>${admin}<h3>Quem já recebeu</h3>${winners}</div>`);
  const $i=id=>document.getElementById(id),err=e=>{$i('rcErr').textContent=e.message};
  $i('rcBack').onclick=()=>$i('aqRcPage').remove();
  const post=async(path,body,btn)=>{btn.disabled=true;try{await api(path,{method:'POST',body:JSON.stringify(body)});document.getElementById('aqRecharge')?.remove();await load();open()}catch(e){btn.disabled=false;err(e)}};
  if($i('rcJoin'))$i('rcJoin').onclick=e=>post('/api/recharge/join',{phone:$i('rcPhone').value,operator:$i('rcOp').value,consent:$i('rcOk').checked},e.target);
  document.querySelectorAll('#aqRcPage [data-send]').forEach(b=>b.onclick=()=>{
    // segundo toque confirma, para não notificar por engano
    if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Confirmar';return}
    post('/api/admin/recharge/send',{userId:b.dataset.send},b)});
}
function flyer(){
  if(!data||document.getElementById('aqFlyer')||!document.querySelector('.home-offer-row'))return;
  if(!(data.pending||(data.open&&!data.joined&&data.steps.isNew)))return;
  const key='aquipay.flyer.'+owner,day=new Date().toDateString();
  try{if(localStorage.getItem(key)===day)return;localStorage.setItem(key,day)}catch{if(window.aqFlyerSeen)return;window.aqFlyerSeen=1}
  document.body.insertAdjacentHTML('beforeend',`<div id="aqFlyer" role="dialog" aria-modal="true" aria-label="Hora de bumbar" style="position:fixed;inset:0;z-index:9998;background:rgba(7,18,51,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px">
  <button id="flyX" aria-label="Fechar" style="align-self:flex-end;width:40px;height:40px;flex:none;border:0;border-radius:50%;background:#fff;color:#0A1B4D;font-size:24px">×</button>
  <img src="campanha-flyer.jpg" alt="Hora de bumbar: habilita-te a 1 GB de internet Unitel ou Africell. Até 2 de janeiro." style="max-width:min(100%,420px);max-height:calc(100% - 118px);min-height:0;border-radius:16px">
  <button id="flyGo" style="width:100%;max-width:420px;height:52px;flex:none;border:0;border-radius:6px;background:linear-gradient(180deg,#FFE38A,#FFC53D 55%,#E5A11A);color:#0A1B4D;font-family:inherit;font-weight:800;font-size:17px;box-shadow:inset 0 1px 0 #fff8,0 8px 22px #0006;margin-top:4px">Participar</button></div>`);
  const close=()=>document.getElementById('aqFlyer').remove();
  document.getElementById('flyX').onclick=close;
  document.getElementById('flyGo').onclick=()=>{close();open()};
}
new MutationObserver(()=>{if(logged()&&S.me.id!==owner)load();else if(!logged()){owner='';data=null}paint()}).observe(document.body,{childList:true,subtree:true});
})();
