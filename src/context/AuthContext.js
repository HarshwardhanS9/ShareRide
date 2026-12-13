import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import api, { STORAGE_KEY, getStoredUser } from '../utils/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(true);

  const login = useCallback((userData) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  }, []);

  /** Merge fresh profile fields (name, verification status...) while keeping the token. */
  const updateUser = useCallback((fields) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...fields, token: prev.token };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // On first load, confirm the stored token is still valid and refresh role/verification state.
  // The UI renders from localStorage immediately; this only corrects it if something changed
  // (token expired, account blocked, DL verified by an admin...).
  useEffect(() => {
    const stored = getStoredUser();
    if (!stored?.token) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/profile')
      .then((r) => updateUser(r.data))
      .catch(() => {}) // 401/403 handled by the auth:expired listener below
      .finally(() => setLoading(false));
  }, [updateUser]);

  useEffect(() => {
    const onExpired = (e) => {
      logout();
      toast.info(e.detail || 'Your session has ended - please log in again');
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, [logout]);

  const value = useMemo(() => ({ user, login, logout, updateUser, loading }), [user, login, logout, updateUser, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
