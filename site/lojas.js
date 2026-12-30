(()=>{
const ICON='<svg viewBox="0 0 24 24" width="26" height="26" fill="#5f6673" aria-hidden="true"><path d="M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z"/></svg>';
let count=0,tab='products',mine=null,last=0,box=null,current=null;
const e=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const src=(t,id)=>CFG.apiBase+'/api/store-media/'+t+'/'+id;
const money=p=>new Intl.NumberFormat('pt-AO',{style:'currency',currency:p.currency}).format(p.price_minor/100);
const logo=s=>s.has_logo?src('logo',s.id):'avatar-padrao.svg';
function paint(){const b=document.querySelector('[data-lojas]');if(!b)return;b.querySelector('.notification-badge')?.remove();if(count)b.insertAdjacentHTML('beforeend',`<span class="notification-badge badge">${count>99?'99+':count}</span>`)}
async function refresh(){if(!S.me?.apiToken||Date.now()-last<60000)return;last=Date.now();try{count=(await api('/api/stores/badge')).count;paint()}catch{}}
function inject(){const j=document.querySelector('header.top [data-a="jobs"]');if(!j||j.parentNode.querySelector('[data-lojas]'))return;const b=j.cloneNode();delete b.dataset.a;b.dataset.lojas='1';b.setAttribute('aria-label','Lojas');b.innerHTML='<img class="top-action-icon" src="topo/lojas.svg" alt="">';j.before(b);paint();refresh()}
const head=(title,action='')=>`<div class="lj-h"><button class="lj-x" data-l="${current?'home':'close'}" aria-label="Fechar">×</button><span>${e(title)}</span>${action}</div>`;
const top=(type,id)=>`<button class="lj-flag" data-l="report" data-type="${type}" data-id="${id}">⚑ Denunciar</button>`;
const grid=list=>list.length?`<div class="lj-grid">${list.map(p=>`<button data-l="product" data-id="${p.id}"><img loading="lazy" src="${src('product',p.id)}" alt=""><span>${e(p.name)}</span><b>${money(p)}</b><small>${e(p.store_name)}</small></button>`).join('')}</div>`:'<p class="lj-empty">Ainda não há produtos.</p>';
let shown=[];
async function show(fn){try{await fn()}catch(x){toast(x.message)}}
async function home(q=''){
 current=null;const d=await api(`/api/stores${tab==='products'?'/products':''}?q=${encodeURIComponent(q)}`);if(!box)return;mine=d.mine;shown=d.products||[];
 box.innerHTML=head('Lojas',`<button class="lj-link" data-l="${mine?'store':'new'}" data-id="${mine||''}">${mine?'A minha loja':'Criar loja'}</button>`)+`<div class="lj-pad"><input class="lj-in" type="search" placeholder="Procurar ${tab==='products'?'produtos':'lojas'}" value="${e(q)}"></div><div class="lj-tabs">${[['products','Produtos'],['stores','Lojas']].map(([k,n])=>`<button class="${tab===k?'on':''}" data-l="tab" data-id="${k}">${n}</button>`).join('')}</div>`+(tab==='products'?grid(shown):d.stores.map(s=>`<button class="lj-row" data-l="store" data-id="${s.id}"><img src="${logo(s)}" alt=""><span><b>${e(s.name)}</b><br><small>${e(s.category)} · ${e(s.province)} · ${s.products||'Nova'}${s.products?' produtos':''}</small></span></button>`).join('')||'<p class="lj-empty">Ainda não há lojas.</p>');
 box.querySelector('input').onchange=x=>show(()=>home(x.target.value));
}
async function store(id){
 const d=await api('/api/stores/'+id);if(!box)return;const s=d.store;current=d;shown=d.products;
 box.innerHTML=head(s.name,d.isOwner?'':top('store',s.id))+(s.has_cover?`<img class="lj-cover" src="${src('cover',s.id)}" alt="">`:'')+`<div class="lj-row"><img src="${logo(s)}" alt=""><span><b>${e(s.name)}</b><br><small>${e(s.category)} · ${e(s.province)} · ${d.followers} seguidores</small></span></div><p class="lj-pad">${e(s.description)}</p><div class="lj-btns">${d.isOwner?'<button class="lj-btn" data-l="add">Adicionar produto</button>':`<button class="lj-btn" data-l="follow">${d.following?'A seguir':'Seguir'}</button><button class="lj-btn" data-l="msg" data-id="${s.owner_id}">Mensagem</button>`}</div>`+grid(shown);
}
function product(id){
 const p=shown.find(x=>x.id===id);if(!p)return;const own=mine===p.store_id||(current?.isOwner&&current.store.id===p.store_id),inStore=current?.store.id===p.store_id;
 box.innerHTML=`<div class="lj-h"><button class="lj-x" data-l="${current?'store':'home'}" data-id="${p.store_id}" aria-label="Fechar">×</button><span>${e(p.name)}</span>${own?'':top('store_product',p.id)}</div><img class="lj-big" src="${src('product',p.id)}" alt=""><div class="lj-pad"><h2>${money(p)}</h2><p>${e(p.description)}</p></div><div class="lj-btns">${own&&inStore?`<button class="lj-btn" data-l="del" data-id="${p.id}">Eliminar produto</button>`:`<button class="lj-btn" data-l="store" data-id="${p.store_id}">Ver loja</button>`}</div>`;
}
function report(type,id){
 box.innerHTML=`<div class="lj-h"><button class="lj-x" data-l="${current?'store':'home'}" data-id="${current?.store.id||''}" aria-label="Fechar">×</button><span>Denunciar</span></div>`+[['fraud','Burla ou fraude'],['illegal_goods','Produto ilegal'],['adult','Conteúdo adulto'],['gambling','Apostas'],['child_safety','Segurança infantil'],['spam','Spam'],['harassment_hate','Ódio ou assédio'],['other','Outro motivo']].map(([k,n])=>`<button class="lj-row" data-l="send" data-id="${id}" data-type="${type}" data-reason="${k}">${n}</button>`).join('');
}
function form(isProduct){
 const field=(n,t,extra='')=>`<label>${t}<input class="lj-in" name="${n}" ${extra}></label>`,file=(n,t,extra='')=>field(n,t,'type="file" accept="image/jpeg,image/png,image/webp" '+extra);
 box.innerHTML=`<div class="lj-h"><button class="lj-x" data-l="${isProduct?'store':'home'}" data-id="${current?.store.id||''}" aria-label="Fechar">×</button><span>${isProduct?'Adicionar produto':'Criar loja'}</span></div><form class="lj-pad">${isProduct?file('image','Foto','required')+field('name','Nome do produto','required maxlength="80"')+field('price','Preço','type="number" min="1" step="0.01" required')+'<label>Moeda<select class="lj-in" name="currency"><option value="AOA">Kwanza</option><option value="USD">Dólar</option><option value="EUR">Euro</option></select></label>':file('logo','Logo')+file('cover','Capa')+field('name','Nome da loja','required maxlength="80"')+field('category','Categoria','required maxlength="80"')+field('province','Província','required maxlength="80"')}<label>Descrição<textarea class="lj-in" name="description" rows="3" maxlength="1000"></textarea></label><div class="lj-btns"><button class="lj-btn">${isProduct?'Publicar produto':'Criar loja'}</button></div></form>`;
 box.querySelector('form').onsubmit=async x=>{
  x.preventDefault();const btn=x.target.querySelector('.lj-btn');btn.disabled=true;
  try{
   const data=new FormData(x.target);
   for(const [k,f] of [...data])if(f instanceof File&&f.size)data.set(k,await shrink(f),'foto.jpg');
   const r=await api(isProduct?'/api/stores/mine/products':'/api/stores',{method:'POST',body:data});
   await store(isProduct?current.store.id:r.id);
  }catch(err){toast(err.message);btn.disabled=false}
 };
}
async function shrink(file){const img=await createImageBitmap(file),k=Math.min(1,1280/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.82))}
const close=()=>{box?.remove();box=null;current=null};
function open(){if(box)return;box=document.createElement('div');box.id='lojas';box.innerHTML=head('Lojas')+'<div class="sk-in" role="status" aria-label="A carregar">'+frameSkeleton('rede')+'</div>';document.body.append(box);tab='products';count=0;paint();api('/api/stores/seen',{method:'POST'}).catch(()=>{});show(home)}
document.addEventListener('click',ev=>{
 if(ev.target.closest('[data-lojas]'))return open();
 const b=ev.target.closest('#lojas [data-l]');if(!b)return;const {l,id}=b.dataset;
 if(l==='close')close();
 else if(l==='home')show(home);
 else if(l==='tab'){tab=id;show(home)}
 else if(l==='store')show(()=>store(id));
 else if(l==='product')product(id);
 else if(l==='new')form(false);
 else if(l==='report')report(b.dataset.type,id);
 else if(l==='send')show(async()=>{await api('/api/stores/report',{method:'POST',body:JSON.stringify({type:b.dataset.type,id,reason:b.dataset.reason})});toast('Denúncia enviada.');await (current?store(current.store.id):home())});
 else if(l==='add')show(async()=>{const {left}=await api('/api/stores/quota');if(left===0)return toast('Já usaste as 3 publicações deste mês. Vê os planos Start e Plus.');form(true);if(left)box.querySelector('form').insertAdjacentHTML('afterbegin',`<p><small>Este mês podes publicar mais ${left} (anúncios e produtos contam juntos).</small></p>`)});
 else if(l==='follow')show(async()=>{await api(`/api/stores/${current.store.id}/follow`,{method:current.following?'DELETE':'POST'});await store(current.store.id)});
 else if(l==='msg')show(async()=>{const r=await api('/api/conversations/direct',{method:'POST',body:JSON.stringify({userId:id})});close();await A.openConversationById(r.conversationId)});
 else if(l==='del'&&!b.dataset.sure){b.dataset.sure=1;b.textContent='Toca outra vez para eliminar'}
 else if(l==='del')show(async()=>{await api('/api/stores/mine/products/'+id,{method:'DELETE'});await store(current.store.id)});
});
new MutationObserver(inject).observe(document.getElementById('app'),{childList:true,subtree:true});
setInterval(refresh,60000);inject();
})();
