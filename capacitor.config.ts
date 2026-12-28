import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.co.conanstudy.app',
  appName: 'CONAN AI',
  webDir: 'dist',
  backgroundColor: '#05070E',
  server: {
    // Load the live HTTPS production backend/app so Firebase Auth, Firestore,
    // Gemini API, Explainer Studio video rendering, and UPI payment verification
    // work seamlessly with zero server secrets embedded in the APK.
    url: 'https://conanstudy.co.in',
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: [
      'conanstudy.co.in',
      '*.conanstudy.co.in',
      '*.firebaseapp.com',
      '*.google.com',
      '*.googleapis.com',
      'accounts.google.com',
      '*.razorpay.com',
    ],
  },
  android: {
    allowMixedContent: false,
    // Keep false so Android WebView uses Chromium's native ThreadedInputConnection.
    // Setting captureInput: true swaps in BaseInputConnection(this, false), breaking
    // visible typing, backspace, paste, password/email EditorInfo, and IME compositing.
    captureInput: false,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#05070E',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#05070E',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      overlaysWebView: true,
      backgroundColor: '#05070E',
      style: 'DARK',
    },
  },
};

export default config;
