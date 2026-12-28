import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let initialized = false;
let currentIsDark = true;
let lastRootBackAt = 0;

function readSavedThemeIsDark(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem('conan_ui_theme_v1') !== 'light';
  } catch {
    return true;
  }
}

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
    // In Capacitor StatusBar, Style.Dark renders light icons for dark backgrounds.
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: isDark ? '#06070b' : '#f6f7f9' });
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

function showExitHintToast(): void {
  const existing = document.getElementById('conan-back-exit-hint');
  if (existing) {
    existing.remove();
  }
  const toast = document.createElement('div');
  toast.id = 'conan-back-exit-hint';
  toast.setAttribute('role', 'status');
  toast.textContent = 'Press back again to exit CONAN AI';
  toast.style.cssText =
    'position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 76px);left:50%;transform:translateX(-50%);z-index:9999;padding:9px 16px;border-radius:9999px;background:rgba(15,18,26,0.96);color:#f3f5f8;border:1px solid rgba(255,255,255,0.14);font-size:12px;font-weight:500;box-shadow:0 10px 28px rgba(0,0,0,0.45);pointer-events:none;white-space:nowrap;';
  document.body.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 1900);
}

export async function initCapacitorBridge(): Promise<void> {
  if (initialized || typeof window === 'undefined' || !isCapacitorNative()) {
    return;
  }
  initialized = true;
  currentIsDark = readSavedThemeIsDark();

  const platform = Capacitor.getPlatform();
  if (platform === 'android') {
    document.documentElement.dataset.conanPlatform = 'native-android';
    document.documentElement.classList.add('conan-native-android');
  }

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
      // 1. Close open modal/dialog first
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

      // 2. Close mobile conversation drawer if open
      if (window.innerWidth < 1024) {
        const openDrawer = document.querySelector(
          'aside[aria-label="Conversation sidebar"][aria-hidden="false"]',
        );
        if (openDrawer) {
          const closeDrawerBtn = openDrawer.querySelector<HTMLButtonElement>(
            'button[aria-label="Close sidebar"]',
          );
          if (closeDrawerBtn) {
            closeDrawerBtn.click();
            return;
          }
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          return;
        }
      }

      // 2b. Let the dedicated native Android shell step back from sub-views or non-home tabs
      const androidBackEvent = new CustomEvent('conan:android-back', { cancelable: true });
      window.dispatchEvent(androidBackEvent);
      if (androidBackEvent.defaultPrevented) {
        return;
      }

      const path = window.location.pathname || '/';
      const isRootScreen = path === '/' || path === '/chat' || path === '/auth';

      // 3. Return from secondary views before considering exit
      if (!isRootScreen) {
        if (canGoBack || window.history.length > 1) {
          window.history.back();
        } else {
          window.history.replaceState(null, '', '/chat');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        return;
      }

      // 4. Double-back confirmation on root app screens prevents accidental exits
      const now = Date.now();
      if (now - lastRootBackAt < 2000) {
        void CapApp.exitApp();
        return;
      }
      lastRootBackAt = now;
      triggerHaptic('light');
      showExitHintToast();
    });
  } catch {
    // Ignore listener registration errors in non-native environments
  }
}
