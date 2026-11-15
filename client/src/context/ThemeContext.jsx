import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
export const useTheme = () => useContext(ThemeContext);

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(() => localStorage.getItem('taskora-theme') || 'system');
  const [resolved, setResolved] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');

  useEffect(() => {
    const apply = () => {
      const next = preference === 'system' ? (systemDark() ? 'dark' : 'light') : preference;
      document.documentElement.setAttribute('data-theme', next);
      setResolved(next);
    };
    apply();
    if (preference !== 'system') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [preference]);

  const setPreference = useCallback((p) => {
    localStorage.setItem('taskora-theme', p);
    setPreferenceState(p);
  }, []);
  const toggle = useCallback(() => setPreference(resolved === 'dark' ? 'light' : 'dark'), [resolved, setPreference]);

  const value = useMemo(() => ({ preference, resolved, setPreference, toggle }), [preference, resolved, setPreference, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
