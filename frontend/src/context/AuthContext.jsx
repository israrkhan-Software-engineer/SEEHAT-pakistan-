import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('seehat_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const storedToken = localStorage.getItem('seehat_token');
      if (storedToken) {
        try {
          const res = await api.get('/auth/me');
          if (res.data.success) {
            setUser(res.data.user);
          }
        } catch (err) {
          console.error('Failed to verify session:', err);
          localStorage.removeItem('seehat_token');
          localStorage.removeItem('seehat_user');
          setToken(null);
          setUser(null);
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  const login = async (identifier, password, expectedRole = null, otp = '') => {
    const payload = { identifier, password };
    if (expectedRole) payload.expectedRole = expectedRole;
    if (otp && otp.trim()) payload.otp = otp.trim();

    const res = await api.post('/auth/login', payload);
    if (res.data.success && res.data.token) {
      const { token: jwtToken, user: userData } = res.data;
      localStorage.setItem('seehat_token', jwtToken);
      localStorage.setItem('seehat_user', JSON.stringify(userData));
      setToken(jwtToken);
      setUser(userData);
      return { success: true, user: userData };
    }
    return res.data;
  };

  const verifyTwoFactorSetup = async (setupToken, otp) => {
    const res = await api.post('/auth/2fa/verify-setup', { setupToken, otp });
    if (res.data.success && res.data.token) {
      const { token: jwtToken, user: userData } = res.data;
      localStorage.setItem('seehat_token', jwtToken);
      localStorage.setItem('seehat_user', JSON.stringify(userData));
      setToken(jwtToken);
      setUser(userData);
      return { success: true, user: userData };
    }
    return res.data;
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('seehat_user', JSON.stringify(updatedUser));
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (e) {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('seehat_token');
      localStorage.removeItem('seehat_user');
      setToken(null);
      setUser(null);
      window.location.href = '/';
    }
  };

  const hasPermission = (permission) => {
    if (!user || !user.permissions) return false;
    return user.permissions.includes('*') || user.permissions.includes(permission);
  };

  const hasAnyPermission = (permissionsArray) => {
    if (!permissionsArray || permissionsArray.length === 0) return true;
    if (!user || !user.permissions) return false;
    if (user.permissions.includes('*')) return true;
    return permissionsArray.some((p) => user.permissions.includes(p));
  };

  const hasAllPermissions = (permissionsArray) => {
    if (!permissionsArray || permissionsArray.length === 0) return true;
    if (!user || !user.permissions) return false;
    if (user.permissions.includes('*')) return true;
    return permissionsArray.every((p) => user.permissions.includes(p));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: !!token && !!user,
        login,
        verifyTwoFactorSetup,
        updateUser,
        logout,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
