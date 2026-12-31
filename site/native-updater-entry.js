import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { AppUpdate, AppUpdateAvailability, FlexibleUpdateInstallStatus } from '@capawesome/capacitor-app-update';

/* Confirma ao sistema OTA que esta versão da página arrancou bem. */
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

/*
 * Atualizações da Google Play (APK/AAB nativo).
 * Separado do CapacitorUpdater: não altera nem substitui as atualizações OTA/Cloudflare.
 * Em browser, iOS, instalações fora da Play Store ou erros do Play Core, não apresenta UI.
 */
(async function () {
  try {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

    let checking = false;
    let updateRequestStarted = false;
    let readyNoticeShown = false;

    function showUpdateReady() {
      if (readyNoticeShown || document.getElementById('aquipay-play-update-ready')) return;
      readyNoticeShown = true;

      const notice = document.createElement('div');
      notice.id = 'aquipay-play-update-ready';
      notice.setAttribute('role', 'alertdialog');
      notice.setAttribute('aria-live', 'polite');
      notice.setAttribute('aria-label', 'Atualização pronta');
      notice.style.cssText = [
        'position:fixed',
        'left:16px',
        'right:16px',
        'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
        'z-index:2147483647',
        'display:flex',
        'align-items:center',
        'justify-content:space-between',
        'gap:16px',
        'padding:16px',
        'border:1px solid #e5e7eb',
        'border-radius:16px',
        'background:#ffffff',
        'color:#111827',
        'box-shadow:0 8px 32px rgba(0,0,0,.18)',
        'font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
      ].join(';');

      const title = document.createElement('strong');
      title.textContent = 'Atualização pronta';
      title.style.cssText = 'font-size:15px;font-weight:700;line-height:1.3';

      const restart = document.createElement('button');
      restart.type = 'button';
      restart.textContent = 'Reiniciar';
      restart.style.cssText = [
        'flex:0 0 auto',
        'min-height:42px',
        'padding:0 18px',
        'border:0',
        'border-radius:10px',
        'background:#111827',
        'color:#ffffff',
        'font-size:14px',
        'font-weight:700',
        'cursor:pointer'
      ].join(';');

      restart.addEventListener('click', async function () {
        restart.disabled = true;
        restart.textContent = 'A reiniciar…';
        try {
          await AppUpdate.completeFlexibleUpdate();
        } catch (error) {
          // Falha silenciosa: a app continua utilizável sem bloquear o utilizador.
          notice.remove();
          readyNoticeShown = false;
        }
      });

      notice.appendChild(title);
      notice.appendChild(restart);
      document.body.appendChild(notice);
    }

    async function checkForPlayUpdate() {
      if (checking || readyNoticeShown) return;
      checking = true;
      try {
        const info = await AppUpdate.getAppUpdateInfo();

        // O estado DOWNLOADED também é verificado no arranque, caso a app
        // tenha sido fechada depois de a transferência terminar.
        if (info.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
          showUpdateReady();
          return;
        }

        if (
          info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE &&
          info.flexibleUpdateAllowed &&
          !updateRequestStarted
        ) {
          updateRequestStarted = true;
          await AppUpdate.startFlexibleUpdate();
        }
      } catch (error) {
        // Play Store indisponível, instalação externa ou erro: não mostrar avisos.
      } finally {
        checking = false;
      }
    }

    try {
      await AppUpdate.addListener('onFlexibleUpdateStateChange', function (state) {
        if (state && state.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
          showUpdateReady();
        }
      });
    } catch (error) {
      // A verificação de disponibilidade ainda pode funcionar sem listener.
    }

    await checkForPlayUpdate();
  } catch (error) {
    // Nunca impedir o arranque normal da aplicação.
  }
})();
