import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'rush_defis_theme_v1';
export const THEME_UPDATE_EVENT = 'rush-defis-theme-update';

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  dark: '#0a0c0f',
  light: '#f6f4ef',
};

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system';
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadThemePreference(): ThemePreference {
  const storage = getStorage();
  if (!storage) return 'dark';
  try {
    const raw = storage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'dark' || pref === 'light') {
    return pref;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }
  return 'dark';
}

export function applyTheme(pref: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(pref);

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (root) {
      root.classList.remove('dark', 'light');
      root.classList.add(resolved);
      if (root.style) {
        root.style.colorScheme = resolved;
      }
    }

    if (typeof document.querySelector === 'function') {
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta) {
        themeColorMeta.setAttribute('content', THEME_COLORS[resolved]);
      }
    }
  }

  return resolved;
}

export function setThemePreference(pref: ThemePreference): ResolvedTheme {
  const normalized: ThemePreference = isThemePreference(pref) ? pref : 'dark';
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Stockage indisponible ou quota plein : appliquer malgré tout en mémoire
    }
  }

  const resolved = applyTheme(normalized);

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(THEME_UPDATE_EVENT, {
          detail: { preference: normalized, resolved },
        }),
      );
    } catch {
      // Environnement sans CustomEvent complet : ignorer silencieusement
    }
  }

  return resolved;
}

export function useTheme(): {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
} {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => loadThemePreference());
  const [resolved, setResolved] = useState<ResolvedTheme>(() =>
    resolveTheme(loadThemePreference()),
  );

  useEffect(() => {
    setResolved(applyTheme(preference));

    if (
      preference !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleSystemChange = () => {
      setResolved(applyTheme('system'));
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemChange);
      return () => {
        mediaQuery.removeEventListener('change', handleSystemChange);
      };
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleSystemChange);
      return () => {
        mediaQuery.removeListener(handleSystemChange);
      };
    }

    return undefined;
  }, [preference]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }

    const syncFromStorage = () => {
      const nextPref = loadThemePreference();
      setPreferenceState(nextPref);
      setResolved(applyTheme(nextPref));
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
      syncFromStorage();
    };

    window.addEventListener(THEME_UPDATE_EVENT, syncFromStorage);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(THEME_UPDATE_EVENT, syncFromStorage);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setPreference = useCallback((pref: ThemePreference) => {
    const nextResolved = setThemePreference(pref);
    setPreferenceState(pref);
    setResolved(nextResolved);
  }, []);

  const toggleTheme = useCallback(() => {
    const currentResolved = resolveTheme(loadThemePreference());
    const nextPref: ThemePreference = currentResolved === 'dark' ? 'light' : 'dark';
    setPreference(nextPref);
  }, [setPreference]);

  return {
    preference,
    resolved,
    setPreference,
    toggleTheme,
  };
}
