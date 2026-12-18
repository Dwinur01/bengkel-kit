import { createContext } from 'react';
import type { AuthUser, LoginInput, Theme } from '@bengkelkit/shared';

export interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  updateThemePreference: (theme: Theme) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
