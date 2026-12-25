// Quem já tem conta tem de aceitar a versão atual antes de continuar.
(()=>{
let checked='',busy=false;
async function check(){
  const token=S.me?.apiToken;
  if(!token){document.getElementById('termsGate')?.remove();checked='';return}
  if(busy||token===checked)return;busy=true;
  try{const t=await api('/api/terms/status');checked=token;if(!t.accepted)show(t.version)}catch{}finally{busy=false}
}
function show(version){
  if(document.getElementById('termsGate'))return;
  const d=document.createElement('div');d.id='termsGate';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
  d.style.cssText='position:fixed;inset:0;z-index:99999;background:#fff;color:#0f172a;overflow:auto;padding:calc(2rem + env(safe-area-inset-top,0px)) 1.4rem 2rem';
  d.innerHTML='<div style="max-width:440px;margin:auto"><img src="brand-mark.svg" alt="AquiPay" style="width:64px;margin-bottom:1.4rem"><h2 style="margin:0 0 .7rem;font-size:1.45rem;line-height:1.25">Atualização dos nossos termos</h2><p style="margin:0 0 1.2rem;line-height:1.55;color:#475569">Atualizámos os Termos de Uso e a Política de Privacidade para incluir os programas Convida e ganha e Prémio por contratação. Para continuares a usar o AquiPay, revê e aceita os documentos.</p><a href="/termos" target="_blank" rel="noopener" style="display:flex;justify-content:space-between;padding:.85rem 0;border-bottom:1px solid #e2e5e9;color:#0f172a;text-decoration:none;font-weight:600"><span>Termos de Uso</span><span style="color:#94a3b8">›</span></a><a href="/privacidade" target="_blank" rel="noopener" style="display:flex;justify-content:space-between;padding:.85rem 0;border-bottom:1px solid #e2e5e9;color:#0f172a;text-decoration:none;font-weight:600"><span>Política de Privacidade</span><span style="color:#94a3b8">›</span></a><a href="/politica-conteudo" target="_blank" rel="noopener" style="display:flex;justify-content:space-between;padding:.85rem 0;border-bottom:1px solid #e2e5e9;color:#0f172a;text-decoration:none;font-weight:600"><span>Política de Conteúdo</span><span style="color:#94a3b8">›</span></a><label style="display:flex;gap:.7rem;margin:1.4rem 0 1rem;line-height:1.45;font-size:.92rem"><input type="checkbox" id="tgCheck" style="width:20px;height:20px;flex:none;accent-color:#0160fc"><span>Tenho pelo menos 18 anos e aceito os documentos acima.</span></label><p id="tgError" role="alert" style="color:#c62828;margin:0 0 .6rem;font-size:.9rem"></p><button id="tgAccept" class="btn" style="width:100%;background:#0160fc;border-color:#0160fc;color:#fff;box-shadow:none">Aceitar e continuar</button><button id="tgOut" type="button" style="display:block;margin:1rem auto 0;background:none;border:0;color:#64748b;font:inherit;font-weight:600">Terminar sessão</button></div>';
  document.body.appendChild(d);
  const error=m=>d.querySelector('#tgError').textContent=m;
  d.querySelector('#tgAccept').onclick=async()=>{
    if(!d.querySelector('#tgCheck').checked)return error('Para continuar, confirma a aceitação.');
    try{await api('/api/terms/accept',{method:'POST',body:JSON.stringify({ageConfirmed:true,termsAccepted:true,termsVersion:version})});d.remove()}catch(e){error(e.message||'Não foi possível guardar. Tenta novamente.')}
  };
  d.querySelector('#tgOut').onclick=()=>{d.remove();checked='';A.logout()};
}
setInterval(check,2000);
})();
