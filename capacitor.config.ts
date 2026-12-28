import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aquipay.isabstudio',
  appName: 'AquiPay',
  webDir: 'site',
  backgroundColor: '#F5F6F7',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    // Atualizações ao vivo a partir do nosso servidor (Cloudflare), sem serviços de terceiros.
    // Só a parte web (pasta site/). Se a página nova não arrancar em 20 s,
    // a app volta sozinha à versão anterior. Compras e planos não são tocados.
    CapacitorUpdater: { autoUpdate: true, appReadyTimeout: 20000, updateUrl: 'https://aquipay.isabstudio.dev/ota/update', statsUrl: '' },
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false } },
    SplashScreen: {
      // O splash nativo mostra o logótipo AquiPay e "de ISAB Group" logo ao tocar no ícone e só sai
      // quando a página web já desenhou o seu próprio ecrã de carregamento (ver site/boot-guard.js).
      launchShowDuration: 0,
      launchAutoHide: false,
      launchFadeOutDuration: 0,
      backgroundColor: '#F5F6F7',
      showSpinner: false,
      androidScaleType: 'FIT_XY',
      androidSplashResourceName: 'splash'
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: '#F5F6F7',
      style: 'LIGHT'
    }
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    // Android 15+ desenha a app por baixo da barra de estado: a margem nativa evita cortes no topo e no teclado.
    adjustMarginsForEdgeToEdge: 'auto',
    backgroundColor: '#F5F6F7',
    webContentsDebuggingEnabled: false
  }
};

export default config;
