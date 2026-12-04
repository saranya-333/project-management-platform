"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  authApi,
  clearStoredSession,
  getStoredToken,
  getStoredUser,
  setStoredSession,
  setUnauthorizedHandler,
} from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const router = useRouter();
  const [user, setUserState] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(
    (redirectToLogin = true) => {
      clearStoredSession();
      setToken(null);
      setUserState(null);
      if (redirectToLogin) {
        router.replace("/login");
      }
    },
    [router]
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearStoredSession();
      setToken(null);
      setUserState(null);
      router.replace("/login");
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [router]);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const storedToken = getStoredToken();
      const storedUser = getStoredUser();

      if (!storedToken) {
        if (active) {
          setLoading(false);
        }
        return;
      }

      if (active) {
        setToken(storedToken);
        if (storedUser) setUserState(storedUser);
      }

      try {
        const currentUser = await authApi.me();
        if (active) {
          setUserState(currentUser);
          setStoredSession(storedToken, currentUser);
        }
      } catch {
        if (active) {
          clearStoredSession();
          setToken(null);
          setUserState(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    const data = await authApi.login({ email, password });
    setStoredSession(data.access_token, data.user);
    setToken(data.access_token);
    setUserState(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (fullName, email, password) => {
    const data = await authApi.register({
      full_name: fullName,
      email,
      password,
    });
    setStoredSession(data.access_token, data.user);
    setToken(data.access_token);
    setUserState(data.user);
    return data.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const currentUser = await authApi.me();
    const currentToken = getStoredToken();
    setUserState(currentUser);
    if (currentToken) {
      setStoredSession(currentToken, currentUser);
    }
    return currentUser;
  }, []);

  const updateUserLocal = useCallback((updatedUser) => {
    setUserState(updatedUser);
    const currentToken = getStoredToken();
    if (currentToken) {
      setStoredSession(currentToken, updatedUser);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      logout,
      refreshUser,
      setUser: updateUserLocal,
    }),
    [user, token, loading, login, register, logout, refreshUser, updateUserLocal]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
