import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;
let currentIsDark = true;

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function triggerHaptic(kind: 'light' | 'medium' | 'success' = 'light'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    if (kind === 'success') {
      navigator.vibrate([10, 28, 16]);
    } else if (kind === 'medium') {
      navigator.vibrate(14);
    } else {
      navigator.vibrate(8);
    }
  } catch {
    // Ignore on browsers/devices blocking vibration
  }
}

export async function syncNativeStatusBarTheme(isDark: boolean): Promise<void> {
  currentIsDark = isDark;
  if (typeof window === 'undefined' || !isCapacitorNative()) {
    return;
  }
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: isDark ? '#090a0d' : '#f6f7f9' });
  } catch {
    // Ignore on platforms/versions that do not support StatusBar styling
  }
}

function handleSafeDeepLink(rawUrl: string): void {
  if (!rawUrl || typeof window === 'undefined') return;
  try {
    const parsed = new URL(rawUrl);
    const isAllowedWeb =
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'conanstudy.co.in' || parsed.hostname === 'www.conanstudy.co.in');
    const isAllowedCustom = parsed.protocol === 'in.co.conanstudy.app:';
    if (!isAllowedWeb && !isAllowedCustom) {
      return;
    }
    const targetPath = isAllowedCustom
      ? `/${parsed.hostname}${parsed.pathname}`.replace(/\/+/g, '/')
      : parsed.pathname || '/';
    const safePath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    if (window.location.pathname !== safePath) {
      window.history.pushState({}, '', `${safePath}${parsed.search}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  } catch {
    // Ignore malformed external URLs
  }
}

export async function initCapacitorBridge(): Promise<void> {
  if (initialized || typeof window === 'undefined' || !isCapacitorNative()) {
    return;
  }
  initialized = true;

  await syncNativeStatusBarTheme(currentIsDark);

  try {
    await SplashScreen.hide();
  } catch {
    // Auto-hide handles fallback
  }

  try {
    await CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        window.dispatchEvent(new CustomEvent('conan:app-resume'));
      }
    });
  } catch {
    // Ignore listener registration errors
  }

  try {
    await CapApp.addListener('appUrlOpen', ({ url }) => {
      handleSafeDeepLink(url);
    });
  } catch {
    // Ignore listener registration errors
  }

  try {
    await CapApp.addListener('backButton', ({ canGoBack }) => {
      // If a modal/dialog is open with an explicit close button, prefer closing it first
      const openDialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      if (openDialog) {
        const closeBtn = openDialog.querySelector<HTMLButtonElement>(
          'button[aria-label*="Close" i], button[aria-label*="close" i], button[data-close-modal="true"]',
        );
        if (closeBtn) {
          closeBtn.click();
          return;
        }
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return;
      }

      if (canGoBack || window.history.length > 1) {
        if (window.location.pathname !== '/' && window.location.pathname !== '/chat') {
          window.history.back();
          return;
        }
        if (canGoBack && window.location.pathname !== '/') {
          window.history.back();
          return;
        }
      }

      void CapApp.exitApp();
    });
  } catch {
    // Ignore listener registration errors in non-native environments
  }
}
