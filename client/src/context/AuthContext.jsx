import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/index.js';
import { setCsrfToken, setUnauthorizedHandler } from '../services/api.js';
import { StartupLoader } from '../components/UiverseLoader.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const minimumDisplay = new Promise((resolve) => setTimeout(resolve, 3000));
    Promise.all([
      authService
        .me()
        .then((d) => alive && setUser(d.user))
        .catch(() => alive && setUser(null)),
      minimumDisplay,
    ]).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { setCsrfToken(''); setUser(null); });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (body) => { const d = await authService.login(body); setUser(d.user); return d.user; }, []);
  const register = useCallback(async (body) => { const d = await authService.register(body); setUser(d.user); return d.user; }, []);
  const logout = useCallback(async () => {
    try { await authService.logout(); } finally { setUser(null); }
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, setUser }), [user, loading, login, register, logout]);
  if (loading) return <StartupLoader />;
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
