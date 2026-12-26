// Contratações: confirmação dos dois lados e prémio.
(()=>{
let data=null,error='';
const date=d=>new Date(d).toLocaleDateString('pt-PT',{day:'numeric',month:'long'});
function state(i){
  if(i.reward==='cash')return 'Prémio de 1 000 Kz no teu saldo';
  if(i.reward==='ad')return 'Ganhaste 1 anúncio extra';
  if(i.reward==='cancelled')return 'Cancelada';
  if(i.reward==='none')return 'Sem prémio';
  if(i.readyAt)return 'Confirmada pelos dois. O prémio sai 7 dias depois de '+date(i.readyAt);
  return (i.owner?i.ownerAt:i.workerAt)?'A aguardar a outra pessoa':'Falta a tua confirmação';
}
function view(){
  let body;
  if(!data)body=error?`<p class="cv-sec">${esc(error)}</p>`:'<div class="sk-in" role="status" aria-label="A carregar">'+frameSkeleton('moedas')+'</div>';
  else body=`<section class="cv-sec"><p>Só contam vagas de emprego e trabalhos rápidos de quem está a contratar. Quem publicou ganha depois de os dois confirmarem.</p><small>Prémios este mês: ${data.month} de ${data.max}</small>${data.verified?'':'<small>Verifica a tua identidade no perfil para o prémio contar.</small>'}</section>`+
    (data.items.map(i=>{const done=i.owner?i.ownerAt:i.workerAt;return `<section class="cv-sec"><h3>${esc(i.title)}</h3><p>${esc(i.name)} · ${i.owner?'contratado por ti':'contratou-te'}</p><small>${!i.owner&&i.reward?(i.reward==='cancelled'?'Cancelada':'Contratação confirmada'):state(i)}</small>${i.reward?'':`${done?'':`<button class="btn cv-main" data-hr="confirmar" data-id="${i.id}">${i.owner?'Confirmo que contratei':'Confirmo que fui contratado'}</button>`}<button class="btn cv-alt" data-hr="cancelar" data-id="${i.id}">Afinal não aconteceu</button>`}</section>`}).join('')||'<p class="cv-sec">Ainda não tens contratações para confirmar.</p>')+
    '<div class="cv-sec"><button class="btn cv-alt" data-hr="saldo">Ver saldo e levantar</button></div>';
  return `<main class="main cv-page">${bar('Contratações')}${body}</main>`;
}
views.contratacoes=view;
async function load(){error='';try{data=await api('/api/contratacoes')}catch(e){error=e.message}if(S.v==='contratacoes')render()}
A.openHires=()=>{data=null;go('contratacoes');load()};
addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-hr]');if(!b||b.disabled)return;
  if(b.dataset.hr==='saldo')return A.openConvites();
  if(b.dataset.hr==='cancelar'&&!confirm('Cancelar esta contratação? Não haverá prémio.'))return;
  b.disabled=true;
  try{await api(`/api/contratacoes/${b.dataset.id}/${b.dataset.hr}`,{method:'POST'});await load()}catch(x){b.disabled=false;toast(x.message)}
});
})();
