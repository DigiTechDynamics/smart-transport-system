/**
 * AuthContext.js
 * ==============
 * Global authentication state via React Context.
 * Wraps the entire app. Persists tokens in localStorage.
 *
 * Provides:
 *   user        — current user object (null if not logged in)
 *   login()     — authenticate and store tokens
 *   logout()    — clear session
 *   isLoading   — true during initial token validation
 *   isAuthenticated — boolean shortcut
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user,      setUser]      = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // On mount: restore session from localStorage
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('access_token');
      const stored = localStorage.getItem('user');
      if (token && stored) {
        try {
          setUser(JSON.parse(stored));
          // Validate token by fetching fresh profile
          const { data } = await authAPI.getMe();
          setUser(data);
          localStorage.setItem('user', JSON.stringify(data));
        } catch {
          clearSession();
        }
      }
      setIsLoading(false);
    };
    restoreSession();
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const { data } = await authAPI.login({ email, password });
    const { access, refresh, user: u } = data;
    localStorage.setItem('access_token',  access);
    localStorage.setItem('refresh_token', refresh);
    localStorage.setItem('user', JSON.stringify(u));
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try { await authAPI.logout(); } catch {}
    clearSession();
  }, []);

  const clearSession = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const updateUser = useCallback((updates) => {
    setUser(prev => {
      const updated = { ...prev, ...updates };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const value = {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    logout,
    updateUser,
    // Role helpers
    isSuperAdmin:  user?.role === 'SUPERADMIN',
    isAdmin:       user?.role === 'ADMIN',
    isConductor:   user?.role === 'CONDUCTOR',
    isPassenger:   user?.role === 'PASSENGER',
    isStaff:       ['SUPERADMIN','ADMIN','CONDUCTOR'].includes(user?.role),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};

export default AuthContext;
