import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.session();
      setUser(result.user);
      setError('');
    } catch (requestError) {
      if (requestError.status === 401) {
        setUser(null);
        setError('');
      } else {
        setError(requestError.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = useCallback(async (email, password) => {
    setError('');
    try {
      const result = await api.login(email, password);
      setUser(result.user);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
      setUser(null);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, error, signIn, signOut, refresh }),
    [user, loading, error, signIn, signOut, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
