import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aquipay.isabstudio',
  appName: '@Pay',
  webDir: 'site',
  backgroundColor: '#F5F6F7',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false } },
    SplashScreen: {
      // O splash nativo mostra o logótipo @Pay logo ao tocar no ícone e só sai
      // quando a página web já desenhou o seu próprio ecrã de carregamento (ver site/boot-guard.js).
      launchShowDuration: 0,
      launchAutoHide: false,
      launchFadeOutDuration: 0,
      backgroundColor: '#F5F6F7',
      showSpinner: false,
      androidScaleType: 'CENTER',
      androidSplashResourceName: 'splash'
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    }
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    backgroundColor: '#F5F6F7',
    webContentsDebuggingEnabled: false
  }
};

export default config;
