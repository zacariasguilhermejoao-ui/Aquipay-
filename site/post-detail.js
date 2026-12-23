// Tocar num anúncio abre o ecrã completo.
(()=>{
const sec=(title,body)=>body?`<section class="pd-sec"><h3>${title}</h3>${body}</section>`:'';
const facts=list=>`<div class="pd-facts">${list.filter(x=>x[0]).map(([v,l])=>`<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>`;
const lines=t=>String(t||'').split(/\n+/).map(x=>x.replace(/^[\s•*-]+/,'').trim()).filter(Boolean);
const cache={};

function author(v){
  const o=U(v.ownerId)||{id:v.ownerId,nome:'Utilizador'},r=cache[v.ownerId]||{};
  const count=r.ratingCount??Number(v.ownerRatingCount||0),avg=Number(r.ratingAvg??v.ownerRatingAvg??0),full=Math.round(avg);
  const rating=count?`<span class="pd-stars">${'★'.repeat(full)}<i>${'★'.repeat(5-full)}</i></span> <b>${avg.toFixed(1)}</b> <small>(${count} avaliações)</small>`:'<small>Sem classificações</small>';
  const since=r.memberSince?new Date(r.memberSince).toLocaleDateString(LOCALES[LANG]||'pt-PT',{month:'long',year:'numeric'}):'';
  return `<button type="button" class="pd-author" data-a="openAuthor" data-id="${esc(v.ownerId)}">${av(o,52)}<span><b>${esc(o.nome)}</b><small>${esc([r.profession,r.city].filter(Boolean).join(' · '))}</small></span><em>Ver perfil ›</em></button><p class="pd-rating">${rating}</p>${facts([[r.verified?'Verificada':'','Identidade'],[r.completed,'Negócios concluídos'],[since,'Membro desde'],[esc(r.city||''),'Localização']])}`;
}

function view(){
  const v=S.vagas.find(x=>x.id===S.postId);
  if(!v)return `<main class="main pd-page">${bar('Anúncio')}<p class="pd-sec">Este anúncio já não está disponível.</p></main>`;
  const d=v.jobDetails||{},mine=S.me.id===v.ownerId,done=S.cands.some(c=>c.vagaId===v.id&&c.userId===S.me.id);
  const place=[v.local,v.province].filter(Boolean).join(', ');
  const mode=v.workMode==='remote'?'Remoto':v.workMode==='hybrid'?'Híbrido':'Presencial';
  const date=Number(v.at)?new Date(v.at).toLocaleDateString(LOCALES[LANG]||'pt-PT',{day:'numeric',month:'long'}):'';
  const salary=formatSalary(v),reqs=lines(d.requirements),skills=String(d.skills||'').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
  return `<main class="main pd-page">${bar('Anúncio')}
<section class="pd-sec pd-head"><h2>${esc(v.titulo)}</h2><small>${[date&&'Publicado em '+date,esc(place),'Propostas: '+Number(v.proposalCount||0)].filter(Boolean).join(' · ')}</small></section>
${sec('Detalhes',facts([[salary?'':v.preco?kz(v.preco,v.currency||'AOA'):'A combinar','Orçamento'],[T(TIPO[v.tipo]),'Tipo'],[mode,'Modalidade'],[esc(d.applicationDeadline||''),'Candidaturas até'],[esc(d.schedule||''),'Horário']])+(salary||'')+(formatContract(v)||''))}
${sec('Descrição',v.desc?`<p class="pd-text">${esc(v.desc)}</p>`:'')}
${v.fotos?.length?`<section class="pd-sec">${pics(v.fotos,v.id)}</section>`:''}
${sec('Requisitos',reqs.length?`<ul>${reqs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'')}
${sec('Responsabilidades',d.responsibilities?`<p class="pd-text">${esc(d.responsibilities)}</p>`:'')}
${sec('Competências',skills.length?`<div class="pd-chips">${skills.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:'')}
${sec('Sobre quem publicou',`<div id="pdAuthor">${author(v)}</div>`)}
${mine?'':`<div class="pd-bar"><button class="btn" data-a="apply" data-id="${esc(v.id)}" ${done?'disabled':''}>${done?'Proposta enviada':'Enviar proposta'}</button></div>`}</main>`;
}
views.postdetail=view;

async function loadAuthor(v){
  if(cache[v.ownerId]||!S.me?.apiToken)return;
  try{cache[v.ownerId]=await api('/api/perfil-resumo/'+encodeURIComponent(v.ownerId))}catch{return}
  const box=document.getElementById('pdAuthor');if(box&&S.v==='postdetail'&&S.postId===v.id)box.innerHTML=author(v);
}

addEventListener('click',e=>{
  const card=e.target.closest?.('.job-card');
  if(!card||e.target.closest('a,button,label,input,video,[data-a]'))return;
  const id=card.querySelector('.post-more')?.dataset.id,v=S.vagas.find(x=>x.id===id);
  if(!v||v.auction)return;
  S.postId=id;go('postdetail');scrollTo(0,0);loadAuthor(v);
});
})();
