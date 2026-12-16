import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getProfile,
  getStoredName,
  getStoredPhone,
  getStoredId,
  getStoredSessionId,
  login as apiLogin,
  logout as apiLogout,
} from '../api/authApi.js';
import { tokenStore } from '../api/apiClient.js';

const AuthContext = createContext(null);

const isAdminRole = (role) => String(role || '').trim().toLowerCase() === 'admin';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);

  // Start in 'loading' when tokens exist so Admin/User shells never render before server verification
  const [status, setStatus] = useState(() => {
    const accessToken = tokenStore.getAccessToken();
    return accessToken ? 'loading' : 'guest';
  });

  const loadSession = useCallback(async () => {
    const accessToken = tokenStore.getAccessToken();
    const sessionId = tokenStore.getSessionId();
    if (!accessToken) {
      if (sessionId) {
        tokenStore.clearTokens();
      }
      setStatus('guest');
      setUser(null);
      return;
    }

    try {
      const profile = await getProfile();
      const verifiedRole = profile?.role || '';
      const verifiedSessionId = profile?.sessionId || sessionId || '';

      if (!verifiedRole) {
        tokenStore.clearTokens();
        setStatus('guest');
        setUser(null);
        return;
      }

      if (verifiedSessionId && verifiedSessionId !== sessionId) {
        localStorage.setItem('sessionId', verifiedSessionId);
      }

      // Synchronize local display metadata strictly from server-verified profile
      localStorage.setItem('userRole', verifiedRole);
      if (profile?.username) localStorage.setItem('userName', profile.username);
      if (profile?.phone) localStorage.setItem('userPhone', profile.phone);
      if (profile?.id) localStorage.setItem('userId', String(profile.id));

      setUser({
        id: profile?.id || (getStoredId() ? Number(getStoredId()) : null),
        name: profile?.username || getStoredName(),
        phone: profile?.phone || getStoredPhone(),
        role: verifiedRole,
        sessionId: verifiedSessionId,
      });
      setStatus('authed');
    } catch {
      tokenStore.clearTokens();
      setStatus('guest');
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSession();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSession]);

  // Listen for session invalidation or cross-tab localStorage tampering/logout
  useEffect(() => {
    const handleInvalidated = () => {
      setUser(null);
      setStatus('guest');
    };

    const handleStorage = (e) => {
      if (['accessToken', 'refreshToken', 'sessionId', 'userRole', 'userId'].includes(e.key)) {
        loadSession();
      }
    };

    window.addEventListener('dk-auth-invalidated', handleInvalidated);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('dk-auth-invalidated', handleInvalidated);
      window.removeEventListener('storage', handleStorage);
    };
  }, [loadSession]);

  const login = async (phone, password) => {
    const apiUser = await apiLogin(phone, password);
    const verifiedRole = apiUser?.role || '';
    const verifiedSessionId = apiUser?.sessionId || getStoredSessionId();
    const loggedInUser = {
      id: apiUser?.id || (getStoredId() ? Number(getStoredId()) : null),
      name: apiUser?.username || getStoredName(),
      phone: apiUser?.phone || getStoredPhone(),
      role: verifiedRole,
      sessionId: verifiedSessionId,
    };
    setUser(loggedInUser);
    setStatus('authed');
    return loggedInUser;
  };

  const logout = async () => {
    await apiLogout();
    setUser(null);
    setStatus('guest');
  };

  const value = useMemo(() => ({ user, status, login, logout, reload: loadSession, isAdminRole }), [user, status, loadSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
