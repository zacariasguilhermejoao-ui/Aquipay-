(()=>{const p=new URLSearchParams(location.hash.slice(1));
if(p.get('app')==='1'){const q=new URLSearchParams();['fb','erro'].forEach(k=>p.get(k)&&q.set(k,p.get(k)));const a=document.getElementById('voltar');a.href='intent://open?'+q+'#Intent;scheme=atpay;package=com.aquipay.isabstudio;end';a.style.display='inline-block';return}
if(p.get('fb'))location.replace('/#'+new URLSearchParams({fb:p.get('fb')}));
else location.replace('/#'+new URLSearchParams({fb:'',erro:p.get('erro')||'falhou'}))})();
