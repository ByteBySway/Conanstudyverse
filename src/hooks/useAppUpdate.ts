import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchLatestAppRelease,
  getInstalledAppInfo,
  type AppReleaseInfo,
  type InstalledAppInfo,
} from '../lib/appRelease';
import { isNativeAndroidApp } from '../lib/platform';

const DISMISS_STORAGE_KEY = 'conan_dismissed_update_v1';

export interface UseAppUpdateOptions {
  autoCheck?: boolean;
}

export interface UseAppUpdateState {
  installed: InstalledAppInfo;
  latestRelease: AppReleaseInfo | null;
  checking: boolean;
  updateAvailable: boolean;
  shouldShowPrompt: boolean;
  checkForUpdates: (force?: boolean) => Promise<void>;
  dismissPrompt: () => void;
}

function readDismissedVersionCode(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function useAppUpdate(options: UseAppUpdateOptions = {}): UseAppUpdateState {
  const { autoCheck = false } = options;

  const [installed, setInstalled] = useState<InstalledAppInfo>(() => ({
    packageName: 'in.co.conanstudy.app',
    versionName: '1.1.1',
    versionCode: 3,
    signingCertSha256: '',
    isNativeAndroid: isNativeAndroidApp(),
  }));
  const [latestRelease, setLatestRelease] = useState<AppReleaseInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [dismissedCode, setDismissedCode] = useState<number>(() => readDismissedVersionCode());
  const lastCheckedAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  const checkForUpdates = useCallback(async (force = false) => {
    if (inFlightRef.current) return;
    const now = Date.now();
    if (!force && lastCheckedAtRef.current > 0 && now - lastCheckedAtRef.current < 60_000) {
      return;
    }
    inFlightRef.current = true;
    setChecking(true);
    try {
      const [appInfo, release] = await Promise.all([
        getInstalledAppInfo(),
        fetchLatestAppRelease(),
      ]);
      setInstalled(appInfo);
      setLatestRelease(release);
      lastCheckedAtRef.current = Date.now();
    } finally {
      inFlightRef.current = false;
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!autoCheck) return;
    void checkForUpdates(false);
  }, [autoCheck, checkForUpdates]);

  const updateAvailable = Boolean(
    latestRelease &&
      latestRelease.apkAvailable &&
      latestRelease.versionCode > installed.versionCode,
  );

  const shouldShowPrompt = Boolean(
    updateAvailable &&
      latestRelease &&
      (latestRelease.mandatory || latestRelease.versionCode > dismissedCode),
  );

  const dismissPrompt = useCallback(() => {
    if (!latestRelease || latestRelease.mandatory) return;
    setDismissedCode(latestRelease.versionCode);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(latestRelease.versionCode));
    } catch {
      // Ignore storage failures
    }
  }, [latestRelease]);

  return {
    installed,
    latestRelease,
    checking,
    updateAvailable,
    shouldShowPrompt,
    checkForUpdates,
    dismissPrompt,
  };
}
