import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import useAuth from '../hooks/useAuth.js';
import { apiRequest } from '../services/apiClient.js';

const ThemeContext = createContext(null);

const THEME_KEY = 'portfolioBuilder:themePreference:v1';

const readStoredTheme = () => {
  if (typeof window === 'undefined') return '';
  try {
    const v = String(window.localStorage.getItem(THEME_KEY) || '').trim().toLowerCase();
    return v === 'dark' || v === 'light' ? v : '';
  } catch {
    return '';
  }
};

const writeStoredTheme = (theme) => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch (e) {
    void e;
  }
};

const applyThemeToBody = (theme) => {
  if (typeof document === 'undefined') return;
  const body = document.body;
  if (!body) return;
  if (theme === 'dark') body.classList.add('dark-mode');
  else body.classList.remove('dark-mode');
};

export function ThemeProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const [theme, setTheme] = useState(() => readStoredTheme() || 'light');
  const lastSyncKey = useRef('');

  useEffect(() => {
    applyThemeToBody(theme);
    writeStoredTheme(theme);
  }, [theme]);

  const syncFromDb = useCallback(async () => {
    try {
      const me = await apiRequest('/api/users/me', { method: 'GET' }, { auth: true });
      const next = String(me?.themePreference || '').trim().toLowerCase();
      if (next === 'dark' || next === 'light') setTheme(next);
    } catch (e) {
      void e;
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const key = `${user.id}`;
    if (lastSyncKey.current === key) return;
    lastSyncKey.current = key;
    const stored = readStoredTheme();
    if (stored === 'dark' || stored === 'light') {
      setTheme(stored);
    }
    syncFromDb();
  }, [isAuthenticated, syncFromDb, user?.id]);

  const setThemeAndPersist = useCallback(async (nextTheme) => {
    const next = String(nextTheme || '').trim().toLowerCase();
    if (next !== 'dark' && next !== 'light') return;
    setTheme(next);
    writeStoredTheme(next);
    applyThemeToBody(next);
    if (!isAuthenticated) return;
    try {
      await apiRequest(
        '/api/users/me',
        { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ themePreference: next }) },
        { auth: true }
      );
    } catch (e) {
      void e;
    }
  }, [isAuthenticated]);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setThemeAndPersist(next);
  }, [setThemeAndPersist, theme]);

  const value = useMemo(
    () => ({
      theme,
      setTheme: setThemeAndPersist,
      toggleTheme,
    }),
    [setThemeAndPersist, theme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

