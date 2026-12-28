/* Arranque na app Android: o único splash é o nativo (logo AquiPay + ISAB Group), que fica visível
   até a app estar pronta. A página web não desenha uma segunda abertura: mantém só o fundo cinza,
   igual ao do splash, para nunca aparecer branco nem repetir a tela. */
(function(){
  try{
    var C=window.Capacitor;
    if(!C||!((C.isNativePlatform&&C.isNativePlatform())||(C.getPlatform&&C.getPlatform()==='android')))return;
    document.documentElement.style.background='#f5f6f7';
    window.aquipayBoot={cls:'boot-screen abertura-apk',html:''};
    var st=document.createElement('style');
    st.textContent='.boot-screen.abertura-apk{background:#f5f6f7;padding:0}';
    document.head.appendChild(st);
    var boot=document.querySelector('.boot-screen');
    if(boot){boot.className=window.aquipayBoot.cls;boot.innerHTML='';}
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
    var h=document.createElement('strong');h.textContent='Não foi possível iniciar o AquiPay';
    var p=document.createElement('span');p.style.cssText='font-size:13px;opacity:.7;max-width:320px;word-break:break-word';
    p.textContent=lastError||'O arranque demorou demasiado. Verifica a ligação à internet.';
    var b=document.createElement('button');b.textContent='Tentar novamente';
    b.style.cssText='padding:12px 22px;border:0;border-radius:999px;background:#111;color:#fff;font-size:15px';
    b.onclick=function(){location.reload()};
    box.appendChild(h);box.appendChild(p);box.appendChild(b);boot.appendChild(box);
  },15000);
})();

/* Fecha o splash nativo só quando a app já está pronta e desenhada, isto é, quando o ecrã de arranque
   (.boot-screen) desaparece do #app. Rede de segurança: se isso nunca acontecer, fecha ao fim de 11 s. */
(function(){
  var done=false,obs=null;
  function hide(){
    if(done)return;done=true;
    try{if(obs)obs.disconnect()}catch(e){}
    try{
      var C=window.Capacitor;if(!C)return;
      var P=C.Plugins&&C.Plugins.SplashScreen;
      if(P&&P.hide)P.hide({fadeOutDuration:0}).catch(function(){});
      else if(C.nativePromise)C.nativePromise('SplashScreen','hide',{fadeOutDuration:0}).catch(function(){});
    }catch(e){}
  }
  function afterPaint(){requestAnimationFrame(function(){requestAnimationFrame(hide)})}
  function check(){if(!done&&!document.querySelector('.boot-screen'))afterPaint()}
  try{
    var app=document.getElementById('app');
    if(app&&window.MutationObserver){obs=new MutationObserver(check);obs.observe(app,{childList:true,subtree:true})}
  }catch(e){}
  setTimeout(hide,11000);
})();
