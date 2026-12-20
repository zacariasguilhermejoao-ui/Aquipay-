/* Tela de abertura: só na app Android. No site (navegador) continua o ecrã de carregamento normal.
   Fica disponível em window.aquipayBoot para o app.js usar sempre que refizer o ecrã de arranque
   (antes o render() apagava esta abertura e deixava só o círculo a girar). */
(function(){
  try{
    var C=window.Capacitor;
    if(!C||!((C.isNativePlatform&&C.isNativePlatform())||(C.getPlatform&&C.getPlatform()==='android')))return;
    var st=document.createElement('style');
    st.textContent='.boot-screen.abertura-apk{background:#f5f6f7;gap:0;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px);position:relative}'+
      '.abertura-apk .abertura-logo{width:min(34vw,120px);height:auto;max-height:none;display:block}'+
      '.abertura-apk .abertura-empresa{position:absolute;left:0;right:0;bottom:calc(28px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;align-items:center;gap:8px}'+
      '.abertura-apk .abertura-empresa span{font-size:17px;color:#8a8d91;letter-spacing:.02em}'+
      '.abertura-apk .abertura-empresa img{width:92px;height:auto;display:block}';
    document.head.appendChild(st);
    document.documentElement.style.background='#f5f6f7';
    var html='<img class="abertura-logo" src="abertura-logo.svg" alt="AquiPay"><div class="abertura-empresa"><span>de</span><img src="abertura-isab.png" alt="ISAB Group"></div>';
    window.aquipayBoot={cls:'boot-screen abertura-apk',html:html};
    var boot=document.querySelector('.boot-screen');
    if(!boot)return;
    boot.className=window.aquipayBoot.cls;
    boot.innerHTML=html;
  }catch(e){}
})();

/* Rede de segurança do arranque: se o app não sair do ecrã de carregamento, mostra o erro e um botão para tentar de novo. */
(function(){
  var lastError='';
  window.addEventListener('error',function(e){lastError=(e&&e.message?e.message:'Erro desconhecido')+(e&&e.filename?' ('+String(e.filename).split('/').pop()+':'+(e.lineno||0)+')':'')});
  window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;lastError=r&&r.message?r.message:String(r||'')});
  setTimeout(function(){
    var boot=document.querySelector('.boot-screen');
    if(!boot)return;
    boot.textContent='';
    var box=document.createElement('div');
    box.style.cssText='display:flex;flex-direction:column;align-items:center;gap:14px;padding:24px;text-align:center;font-family:system-ui,sans-serif;color:#222';
    var h=document.createElement('strong');h.textContent='Não foi possível iniciar o @Pay';
    var p=document.createElement('span');p.style.cssText='font-size:13px;opacity:.7;max-width:320px;word-break:break-word';
    p.textContent=lastError||'O arranque demorou demasiado. Verifica a ligação à internet.';
    var b=document.createElement('button');b.textContent='Tentar novamente';
    b.style.cssText='padding:12px 22px;border:0;border-radius:999px;background:#111;color:#fff;font-size:15px';
    b.onclick=function(){location.reload()};
    box.appendChild(h);box.appendChild(p);box.appendChild(b);boot.appendChild(box);
  },15000);
})();

/* Fecha o splash nativo (logótipo) só depois de o ecrã de carregamento web estar pintado, para não haver ecrãs vazios pelo meio. */
(function(){
  var done=false;
  function hide(){
    if(done)return;done=true;
    try{
      var C=window.Capacitor;if(!C)return;
      var P=C.Plugins&&C.Plugins.SplashScreen;
      if(P&&P.hide)P.hide({fadeOutDuration:0}).catch(function(){});
      else if(C.nativePromise)C.nativePromise('SplashScreen','hide',{fadeOutDuration:0}).catch(function(){});
    }catch(e){}
  }
  function afterPaint(){requestAnimationFrame(function(){requestAnimationFrame(hide)})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',afterPaint);else afterPaint();
  setTimeout(hide,4000);
})();
