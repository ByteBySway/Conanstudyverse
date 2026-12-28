import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export type ConanPlatformKind = 'native-android' | 'mobile-browser' | 'desktop-browser';

export interface ConanPlatformInfo {
  kind: ConanPlatformKind;
  isNativeAndroid: boolean;
  isNativeApp: boolean;
  isMobileBrowser: boolean;
  isDesktopBrowser: boolean;
  isMobileViewport: boolean;
}

const MOBILE_VIEWPORT_BREAKPOINT_PX = 768;

/**
 * Returns true when running inside a native Capacitor shell (Android or iOS).
 */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns true strictly when running inside the native Capacitor Android APK.
 */
export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < MOBILE_VIEWPORT_BREAKPOINT_PX;
}

function detectMobileBrowserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/.test(ua);
}

/**
 * Classifies the runtime into native Android APK, mobile web browser, or desktop browser.
 */
export function getPlatformKind(): ConanPlatformKind {
  if (isNativeAndroidApp()) {
    return 'native-android';
  }
  if (detectMobileBrowserAgent() || detectMobileViewport()) {
    return 'mobile-browser';
  }
  return 'desktop-browser';
}

export function getPlatformInfo(): ConanPlatformInfo {
  const nativeAndroid = isNativeAndroidApp();
  const nativeAny = isNativeApp();
  const kind = getPlatformKind();
  const isMobileViewport = detectMobileViewport();

  return {
    kind,
    isNativeAndroid: nativeAndroid,
    isNativeApp: nativeAny,
    isMobileBrowser: kind === 'mobile-browser',
    isDesktopBrowser: kind === 'desktop-browser',
    isMobileViewport,
  };
}

/**
 * Reactive platform detection hook that updates viewport classification cleanly on resize.
 */
export function usePlatform(): ConanPlatformInfo {
  const [info, setInfo] = useState<ConanPlatformInfo>(() => getPlatformInfo());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      const next = getPlatformInfo();
      setInfo((prev) =>
        prev.kind === next.kind &&
        prev.isNativeAndroid === next.isNativeAndroid &&
        prev.isNativeApp === next.isNativeApp &&
        prev.isMobileViewport === next.isMobileViewport
          ? prev
          : next,
      );
    };
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  return info;
}
