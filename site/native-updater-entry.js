import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

/* Confirma ao sistema de atualizações que esta versão da página arrancou bem.
   Só avisa depois de o ecrã de carregamento desaparecer. Se isso nunca acontecer,
   a app volta automaticamente à versão anterior. */
(function () {
  try {
    if (!Capacitor.isNativePlatform()) return;
    var done = false, tries = 0;
    function ready() {
      if (done) return;
      done = true;
      CapacitorUpdater.notifyAppReady().catch(function () {});
    }
    function check() {
      if (done) return;
      tries++;
      if (document.readyState !== 'loading' && !document.querySelector('.boot-screen')) return ready();
      if (tries < 36) setTimeout(check, 500);
    }
    check();
  } catch (e) {}
})();
