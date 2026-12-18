import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthUser, LoginInput, Theme } from '@bengkelkit/shared';
import { getMeApi, loginApi, logoutApi, updateMeApi } from '../api/auth';
import { configureApiClient, refreshAccessToken } from '../api/client';
import { AuthContext } from './auth-context';
import { useTheme } from './useTheme';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const accessTokenRef = useRef<string | null>(null);
  const { setTheme } = useTheme();

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setUser(null);
  }, []);

  useEffect(() => {
    configureApiClient({
      getAccessToken: () => accessTokenRef.current,
      onTokenRefreshed: (token) => {
        accessTokenRef.current = token;
      },
      onAuthFailure: clearSession,
    });
  }, [clearSession]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      try {
        const token = await refreshAccessToken();
        if (!token) {
          return;
        }
        accessTokenRef.current = token;
        const me = await getMeApi();
        if (!cancelled) {
          setUser(me);
          setTheme(me.theme);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, [clearSession, setTheme]);

  const login = useCallback(
    async (input: LoginInput) => {
      const result = await loginApi(input);
      accessTokenRef.current = result.accessToken;
      setUser(result.user);
      setTheme(result.user.theme);
      return result.user;
    },
    [setTheme],
  );

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updateThemePreference = useCallback(
    async (nextTheme: Theme) => {
      setTheme(nextTheme);
      if (user) {
        try {
          const updated = await updateMeApi({ theme: nextTheme });
          setUser(updated);
        } catch {
          // Abaikan galat sinkronisasi tema agar UX tetap responsif
        }
      }
    },
    [setTheme, user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: user !== null,
        login,
        logout,
        updateThemePreference,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
