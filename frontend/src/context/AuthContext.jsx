import { createContext, useCallback, useEffect, useState } from 'react';
import {
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from '../services/api';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setRestaurant(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      clearSession();
      setIsLoading(false);
      return null;
    }

    try {
      const data = await authService.getMe();
      setUser(data.user);
      setRestaurant(data.restaurant || null);
      return data;
    } catch {
      clearSession();
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    setStoredToken(data.token);
    setUser(data.user);
    setRestaurant(data.restaurant || null);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authService.register(payload);
    setStoredToken(data.token);
    setUser(data.user);
    setRestaurant(data.restaurant || null);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authService.logout();
      }
    } catch {
      // Ignore network error during logout; always clear client session
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        restaurant,
        setRestaurant,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
