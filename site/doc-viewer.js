/* Pré-visualização de documentos dentro da app (PDF, imagem, vídeo) com capa. */
(()=>{
const files=new Map(),covers=new Map();let lib,box;
const css=document.createElement('style');
css.textContent='.doc-card{display:flex;align-items:center;gap:.75rem;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer}.doc-cover{flex:none;width:3.6rem;height:4.8rem;border-radius:.4rem;background:#eef0f2 center top/cover no-repeat;border:1px solid #dde1e6;display:grid;place-items:center;font-size:.65rem;font-weight:700;color:#656b73}.doc-view{position:fixed;inset:0;z-index:9999;background:#202327;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}.doc-view header{display:flex;gap:.6rem;align-items:center;padding:.6rem .8rem;color:#fff}.doc-view header b{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.doc-view header button{min-width:2.6rem;height:2.6rem;border:0;border-radius:.6rem;background:#3a3f46;color:#fff;font-size:1.2rem}.doc-body{flex:1;overflow:auto;text-align:center}.doc-body canvas,.doc-body img,.doc-body video{display:block;width:100%;height:auto;margin:0 auto .5rem;background:#fff}.doc-body p{color:#fff;padding:2rem}';
document.head.append(css);
const load=path=>{if(!files.has(path)){const t=S?.me?.apiToken;const p=fetch(CFG.apiBase+path,{headers:t?{authorization:'Bearer '+t}:{}}).then(r=>{if(!r.ok)throw new Error(r.status);return r.blob()});p.catch(()=>files.delete(path));files.set(path,p)}return files.get(path)};
const pdf=async blob=>{if(!lib){lib=await import('./pdf.bundle.js');lib.GlobalWorkerOptions.workerSrc='pdf.worker.bundle.js'}return lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise};
const draw=async(doc,n,width)=>{const page=await doc.getPage(n),v=page.getViewport({scale:width/page.getViewport({scale:1}).width}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await page.render({canvasContext:c.getContext('2d'),viewport:v}).promise;return c};
let queue=Promise.resolve();
function cover(el){
 el.dataset.ready='1';const {doc:path,type}=el.dataset,i=document.createElement('span');i.className='doc-cover';i.textContent=type==='application/pdf'?'PDF':type.startsWith('video')?'▶':'IMG';
 el.querySelector(':scope>svg')?.remove();el.prepend(i);
 const set=url=>{i.style.backgroundImage=`url(${url})`;i.textContent=''};
 if(covers.has(path))return set(covers.get(path));
 if(type.startsWith('video'))return;
 queue=queue.then(async()=>{const b=await load(path);let url;if(type==='application/pdf'){const d=await pdf(b);url=(await draw(d,1,220)).toDataURL('image/jpeg',.75);d.loadingTask.destroy()}else url=URL.createObjectURL(b);covers.set(path,url);set(url)}).catch(e=>console.warn('capa',e));
}
const close=()=>{box?.remove();box=null};
async function open(el){
 close();const {doc:path,type,name}=el.dataset,view=box=document.createElement('div');view.className='doc-view';
 view.innerHTML='<header><button aria-label="Fechar">✕</button><b></b><button aria-label="Diminuir">−</button><button aria-label="Aumentar">+</button></header><div class="doc-body"><p>A abrir…</p></div>';
 view.querySelector('b').textContent=name;document.body.append(view);
 const body=view.querySelector('.doc-body'),[x,less,more]=view.querySelectorAll('button');let zoom=1;
 const apply=()=>body.querySelectorAll('canvas,img,video').forEach(n=>n.style.width=zoom*100+'%');
 x.onclick=close;less.onclick=()=>{zoom=Math.max(1,zoom-.5);apply()};more.onclick=()=>{zoom=Math.min(3,zoom+.5);apply()};
 try{
  const b=await load(path);if(box!==view)return;body.textContent='';
  if(type==='application/pdf'){const d=await pdf(b),w=Math.min(1400,body.clientWidth*Math.min(2,devicePixelRatio));for(let n=1;n<=Math.min(d.numPages,30)&&box===view;n++){body.append(await draw(d,n,w));apply()}d.loadingTask.destroy()}
  else{const m=document.createElement(type.startsWith('video')?'video':'img');m.controls=true;m.src=URL.createObjectURL(b);body.append(m)}
 }catch(e){console.warn('documento',e);body.innerHTML='<p>Não foi possível abrir este documento. Verifica a ligação e tenta novamente.</p>'}
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-doc]');if(!el)return;e.preventDefault();e.stopPropagation();open(el)},true);
addEventListener('aquipay:backbutton',e=>{if(box){e.stopImmediatePropagation();close()}});
addEventListener('keydown',e=>{if(e.key==='Escape'&&box)close()});
const scan=()=>document.querySelectorAll('[data-doc]:not([data-ready])').forEach(cover);
new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});
})();
