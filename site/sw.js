const V='apay-official-interfaces-v195',SHELL=['./','index.html','app.css','lojas.css','lojas.js','sheet-kit.js','icone-avaliar-contorno.svg','icone-emprego.svg','./icone-notificacao.svg','./icone-mensagem.svg','estrela-dourada.svg','nova-interface-auth.html','nova-interface-recuperar-passe.html','nova-interface-rede-profissional.html','nova-interface-menu-conta.html','nova-interface-acessibilidade.html','nova-interface-enviar-proposta.html','nova-interface-caixa-presentes.html','nova-interface-definicoes.html','nova-interface-moedas-plano.html','nova-interface-mensagens.html','nova-interface-relatorio-desempenho.html','nova-interface-modal-acoes-publicacao.html','nova-interface-limite.html','nova-interface-avaliacao-gratis.html','nova-interface-novo-anuncio.html','boot-guard.js','abertura-logo.svg','abertura-isab.png','i18n.js','legal.js','app.js','recarga.js','compras.js','./facebook-login.js','./qr.js','./convites.js','./contratacoes.js','./post-detail.js','./facebook-logo.png','provinces.json','native-push.bundle.js','native-google.bundle.js','native-contacts.bundle.js','native-review.bundle.js','delete-account.html','manifest.json','brand-mark.svg','avatar-padrao.svg','assets/icon/aquipay-icon.png','app-icon.svg','icon-192.png','icon-512.png','favicon.ico','favicon-32.png','favicon-192.png','apple-touch-icon.png','selo-plano-free.svg','selo-plano-plus.svg','selo-plano-start.svg','presente-animado.svg','oferta_gratuita_presente-v3 (1).svg','selo-verificado.svg','doc-viewer.js','pdf.bundle.js','pdf.worker.bundle.js','assets/tela-de-anuncios.png','assets/tela-de-contrato.png','assets/tela-de-proposta.png'];
// A Cloudflare redireciona "pagina.html" para "pagina". O navegador recusa abrir uma página a partir de uma
// resposta redirecionada guardada em cache (ecrã cinzento de erro), por isso guardamos sempre uma cópia limpa.
const clean=async r=>r&&r.redirected?new Response(await r.blob(),{status:r.status,statusText:r.statusText,headers:r.headers}):r;
const precache=async c=>Promise.all(SHELL.map(async url=>{const r=await fetch(url,{cache:'reload'});if(!r.ok)throw new Error('precache '+url);await c.put(url,await clean(r))}));
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(precache).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  // Responde logo com a cópia local e atualiza-a em segundo plano.
  const reqUrl=new URL(e.request.url);
  if(e.request.mode==='navigate'&&reqUrl.pathname==='/'&&!reqUrl.search){e.respondWith(fetch(e.request).catch(()=>caches.match('index.html').then(clean)));return}
  const page=e.request.mode==='navigate',net=fetch(e.request).then(r=>{if(r.ok&&!new URL(e.request.url).search){const c=r.clone();caches.open(V).then(async x=>x.put(e.request,await clean(c)))}return r});
  e.waitUntil(net.catch(()=>{}));
  e.respondWith(caches.match(e.request,{ignoreSearch:!page}).then(hit=>hit?clean(hit):net.catch(()=>caches.match('index.html').then(clean))));
});
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch(_){}
  e.waitUntil(self.registration.showNotification(d.title||'AquiPay',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.callId?('call-'+d.callId):d.conversationId?('chat-'+d.conversationId):undefined,renotify:!!(d.callId||d.conversationId),data:{url:d.url||'./',callId:d.callId||'',callType:d.callType||'',conversationId:d.conversationId||''}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(clients.matchAll({type:'window'}).then(async w=>{const data=e.notification.data||{},url=data.callId?('/?call='+encodeURIComponent(data.callId)):data.conversationId?('/?conversation='+encodeURIComponent(data.conversationId)):(data.url||'./');if(w.length){if(data.callId||data.conversationId)await w[0].navigate(url);return w[0].focus()}return clients.openWindow(url)}));
});