import { useCallback, useEffect, useState } from 'react';
import { syncNativeStatusBarTheme } from '../lib/capacitorBridge';

export type ConanUiThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'conan_ui_theme_v1';
let themeTransitionTimer: number | null = null;

export function readStoredUiTheme(): ConanUiThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors in private browsing
  }
  return 'dark';
}

export function applyUiThemeToDocument(mode: ConanUiThemeMode, animate = false): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (animate) {
    root.classList.add('conan-theme-switching');
    if (themeTransitionTimer !== null) window.clearTimeout(themeTransitionTimer);
    themeTransitionTimer = window.setTimeout(() => {
      root.classList.remove('conan-theme-switching');
      themeTransitionTimer = null;
    }, 220);
  }
  if (mode === 'dark') {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#090a0d' : '#f6f7f9');
  }
  void syncNativeStatusBarTheme(mode === 'dark');
}

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ConanUiThemeMode>(() => {
    const initial = readStoredUiTheme();
    applyUiThemeToDocument(initial, false);
    return initial;
  });

  useEffect(() => {
    applyUiThemeToDocument(themeMode, false);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [themeMode]);

  const setThemeMode = useCallback((next: ConanUiThemeMode) => {
    applyUiThemeToDocument(next, true);
    setThemeModeState(next);
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      applyUiThemeToDocument(next, true);
      return next;
    });
  }, []);

  return {
    themeMode,
    isDark: themeMode === 'dark',
    setThemeMode,
    toggleThemeMode,
  };
}
