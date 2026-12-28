/// <reference types="@capacitor-firebase/authentication" />

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.co.conanstudy.app',
  appName: 'CONAN AI',
  webDir: 'dist',
  backgroundColor: '#06070b',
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
      '*.googleapis.com',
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
    backgroundColor: '#06070b',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#06070b',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      overlaysWebView: true,
      backgroundColor: '#06070b',
      style: 'DARK',
    },
  },
};

export default config;
