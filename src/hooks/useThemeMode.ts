import { useCallback, useEffect, useState } from 'react';

export type ConanUiThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'conan_ui_theme_v1';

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

export function applyUiThemeToDocument(mode: ConanUiThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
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
}

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ConanUiThemeMode>(() => {
    const initial = readStoredUiTheme();
    applyUiThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyUiThemeToDocument(themeMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [themeMode]);

  const setThemeMode = useCallback((next: ConanUiThemeMode) => {
    setThemeModeState(next);
  }, []);

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return {
    themeMode,
    isDark: themeMode === 'dark',
    setThemeMode,
    toggleThemeMode,
  };
}
