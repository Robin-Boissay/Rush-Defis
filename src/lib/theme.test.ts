import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme,
  loadThemePreference,
  resolveTheme,
  setThemePreference,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  THEME_UPDATE_EVENT,
} from './theme';

interface MockEnvironment {
  store: Map<string, string>;
  classes: Set<string>;
  style: { colorScheme: string };
  metaContent: string | null;
  dispatchedEvents: Array<{ type: string; detail?: unknown }>;
  setPrefersLight: (matches: boolean) => void;
  removeMeta: () => void;
}

function installThemeBrowserMocks(initialPrefersLight = false): MockEnvironment {
  const store = new Map<string, string>();
  const classes = new Set<string>(['dark']);
  const style = { colorScheme: 'dark' };
  const dispatchedEvents: Array<{ type: string; detail?: unknown }> = [];
  let prefersLight = initialPrefersLight;
  let hasMeta = true;
  let metaContent: string | null = THEME_COLORS.dark;

  const storageMock: Storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: storageMock,
    configurable: true,
    writable: true,
  });

  const metaMock = {
    setAttribute: (name: string, value: string) => {
      if (name === 'content') {
        metaContent = value;
      }
    },
    getAttribute: (name: string) => (name === 'content' ? metaContent : null),
  };

  const documentMock = {
    documentElement: {
      classList: {
        add: (...tokens: string[]) => {
          for (const token of tokens) classes.add(token);
        },
        remove: (...tokens: string[]) => {
          for (const token of tokens) classes.delete(token);
        },
        contains: (token: string) => classes.has(token),
      },
      style,
    },
    querySelector: (selector: string) => {
      if (selector === 'meta[name="theme-color"]' && hasMeta) {
        return metaMock;
      }
      return null;
    },
  };

  Object.defineProperty(globalThis, 'document', {
    value: documentMock,
    configurable: true,
    writable: true,
  });

  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const windowMock = {
    matchMedia: (query: string) => ({
      matches: query === '(prefers-color-scheme: light)' ? prefersLight : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    dispatchEvent: (event: Event & { detail?: unknown }) => {
      dispatchedEvents.push({ type: event.type, detail: event.detail });
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of set) {
          if (typeof fn === 'function') fn(event);
          else fn.handleEvent(event);
        }
      }
      return true;
    },
    addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      listeners.get(type)?.delete(fn);
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: windowMock,
    configurable: true,
    writable: true,
  });

  if (typeof globalThis.CustomEvent === 'undefined') {
    class MockCustomEvent<T = unknown> {
      type: string;
      detail?: T;
      constructor(type: string, init?: { detail?: T }) {
        this.type = type;
        this.detail = init?.detail;
      }
    }
    Object.defineProperty(globalThis, 'CustomEvent', {
      value: MockCustomEvent,
      configurable: true,
      writable: true,
    });
  }

  return {
    store,
    classes,
    style,
    get metaContent() {
      return metaContent;
    },
    dispatchedEvents,
    setPrefersLight: (matches: boolean) => {
      prefersLight = matches;
    },
    removeMeta: () => {
      hasMeta = false;
    },
  };
}

describe('theme', () => {
  let env: MockEnvironment;

  beforeEach(() => {
    env = installThemeBrowserMocks(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadThemePreference', () => {
    it('retourne "dark" par défaut lorsqu’aucune préférence n’est enregistrée', () => {
      expect(loadThemePreference()).toBe('dark');
    });

    it('retourne la préférence stockée lorsqu’elle est valide', () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
      expect(loadThemePreference()).toBe('light');

      localStorage.setItem(THEME_STORAGE_KEY, 'system');
      expect(loadThemePreference()).toBe('system');

      localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      expect(loadThemePreference()).toBe('dark');
    });

    it('retombe sur "dark" si la valeur stockée est invalide ou si localStorage lève une erreur', () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'solarized');
      expect(loadThemePreference()).toBe('dark');

      vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      expect(loadThemePreference()).toBe('dark');
    });
  });

  describe('resolveTheme', () => {
    it('résout directement "dark" et "light"', () => {
      env.setPrefersLight(true);
      expect(resolveTheme('dark')).toBe('dark');

      env.setPrefersLight(false);
      expect(resolveTheme('light')).toBe('light');
    });

    it('suit prefers-color-scheme lorsque la préférence est "system"', () => {
      env.setPrefersLight(false);
      expect(resolveTheme('system')).toBe('dark');

      env.setPrefersLight(true);
      expect(resolveTheme('system')).toBe('light');
    });

    it('retombe sur "dark" en mode "system" si matchMedia est indisponible', () => {
      Object.defineProperty(globalThis, 'window', {
        value: {},
        configurable: true,
        writable: true,
      });
      expect(resolveTheme('system')).toBe('dark');
    });
  });

  describe('applyTheme', () => {
    it('applique le thème Plein Soleil sur <html> et met à jour theme-color et colorScheme', () => {
      const resolved = applyTheme('light');

      expect(resolved).toBe('light');
      expect(env.classes.has('light')).toBe(true);
      expect(env.classes.has('dark')).toBe(false);
      expect(env.style.colorScheme).toBe('light');
      expect(env.metaContent).toBe('#f6f4ef');
    });

    it('applique le thème Nocturne sur <html> et restaure theme-color et colorScheme', () => {
      applyTheme('light');
      const resolved = applyTheme('dark');

      expect(resolved).toBe('dark');
      expect(env.classes.has('dark')).toBe(true);
      expect(env.classes.has('light')).toBe(false);
      expect(env.style.colorScheme).toBe('dark');
      expect(env.metaContent).toBe('#0a0c0f');
    });

    it('applique la résolution système et tolère l’absence de balise meta theme-color', () => {
      env.setPrefersLight(true);
      env.removeMeta();

      const resolved = applyTheme('system');
      expect(resolved).toBe('light');
      expect(env.classes.has('light')).toBe(true);
      expect(env.style.colorScheme).toBe('light');
    });
  });

  describe('setThemePreference', () => {
    it('persiste la préférence, applique le thème et émet rush-defis-theme-update', () => {
      const resolved = setThemePreference('light');

      expect(resolved).toBe('light');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
      expect(loadThemePreference()).toBe('light');
      expect(env.classes.has('light')).toBe(true);
      expect(env.metaContent).toBe('#f6f4ef');

      expect(env.dispatchedEvents).toHaveLength(1);
      expect(env.dispatchedEvents[0]).toEqual({
        type: THEME_UPDATE_EVENT,
        detail: { preference: 'light', resolved: 'light' },
      });
    });

    it('persiste "system" et émet la valeur résolue correspondante', () => {
      env.setPrefersLight(true);
      const resolved = setThemePreference('system');

      expect(resolved).toBe('light');
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
      expect(env.dispatchedEvents[0]).toEqual({
        type: THEME_UPDATE_EVENT,
        detail: { preference: 'system', resolved: 'light' },
      });
    });
  });
});
