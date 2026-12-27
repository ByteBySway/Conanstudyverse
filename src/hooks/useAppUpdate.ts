import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_APP_VERSION_CODE,
  DEFAULT_APP_VERSION_NAME,
  dismissOptionalUpdate,
  fetchLatestAndroidRelease,
  getInstalledAppInfo,
  isUpdateDismissed,
  type AndroidReleaseMetadata,
  type InstalledAppInfo,
} from '../lib/appRelease';

const INITIAL_APP_INFO: InstalledAppInfo = {
  packageName: 'in.co.conanstudy.app',
  versionName: DEFAULT_APP_VERSION_NAME,
  versionCode: DEFAULT_APP_VERSION_CODE,
  signingCertSha256: '',
  isNativeAndroid: false,
};

export function useAppUpdate(options?: { autoCheck?: boolean }) {
  const autoCheck = options?.autoCheck ?? true;

  const [installed, setInstalled] = useState<InstalledAppInfo>(INITIAL_APP_INFO);
  const [latestRelease, setLatestRelease] = useState<AndroidReleaseMetadata | null>(null);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const checkForUpdates = useCallback(async (manual = false) => {
    setChecking(true);
    try {
      const [info, release] = await Promise.all([
        getInstalledAppInfo(),
        fetchLatestAndroidRelease(),
      ]);
      setInstalled(info);
      setLatestRelease(release);
      setLastCheckedAt(Date.now());
      if (release) {
        if (release.mandatory) {
          setDismissed(false);
        } else if (manual) {
          setDismissed(false);
        } else {
          setDismissed(isUpdateDismissed(release.versionCode));
        }
      }
      return { info, release };
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!autoCheck) return;
    void checkForUpdates(false);

    const handleResume = () => {
      void checkForUpdates(false);
    };
    window.addEventListener('conan:app-resume', handleResume);
    return () => window.removeEventListener('conan:app-resume', handleResume);
  }, [autoCheck, checkForUpdates]);

  const updateAvailable = Boolean(
    latestRelease &&
      latestRelease.apkAvailable &&
      latestRelease.versionCode > installed.versionCode,
  );

  const shouldShowPrompt = Boolean(
    updateAvailable &&
      latestRelease &&
      (latestRelease.mandatory || !dismissed),
  );

  const dismissPrompt = useCallback(() => {
    if (!latestRelease || latestRelease.mandatory) return;
    dismissOptionalUpdate(latestRelease.versionCode);
    setDismissed(true);
  }, [latestRelease]);

  return {
    installed,
    latestRelease,
    checking,
    lastCheckedAt,
    updateAvailable,
    shouldShowPrompt,
    checkForUpdates,
    dismissPrompt,
  };
}
