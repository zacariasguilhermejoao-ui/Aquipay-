# web-only

Ecrãs que existem **apenas no site (navegador)** e nunca na app Android.

Esta pasta fica fora de `site/` de propósito: o APK (`webDir: site`) e o pacote de
atualização ao vivo (`scripts/build-ota.sh`) só levam o que está em `site/`.
O workflow `deploy-site.yml` copia estes ficheiros para `site/` **depois** de criar o
pacote OTA e imediatamente antes de publicar no Cloudflare.

- `entrada.html` / `entrada.js` – tela de entrada em `https://aquipay.isabstudio.dev/`.
  O botão "Continue na web" leva a `/entrar` (a app normal: login ou início).
  O Worker (`site/worker.js`) só mostra esta tela em `/` sem parâmetros; links
  partilhados (`/?post=`, `/?profile=`) e documentos legais seguem direto.
