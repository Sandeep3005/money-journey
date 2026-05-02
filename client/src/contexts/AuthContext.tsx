import { createContext, useContext, useState, ReactNode } from 'react';
import { authStore } from '../store/authStore';
import { setApiUserId } from '../lib/api';

/**
 * The currently logged-in contributor.
 * Exported so authStore.ts can import the type without circular deps.
 *
 * D-18: This lives in React state — never in localStorage/sessionStorage/cookies.
 * Session ends when the browser tab is closed.
 */
export interface AuthUser {
  id: number;
  name: string;
  role: 'admin' | 'contributor';
}

interface AuthContextValue {
  /** The currently logged-in user, or null if not authenticated */
  user: AuthUser | null;
  /** Log in a contributor — syncs to authStore (for loaders) and apiFetch (for headers) */
  login: (user: AuthUser) => void;
  /** Log out — clears all in-memory auth state */
  logout: () => void;
  /** True when a user is logged in */
  isAuthenticated: boolean;
  /** True when the logged-in user is an admin (AUTH-05, D-22) */
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * AuthProvider wraps the app and provides in-memory authentication state.
 *
 * Login/logout syncs to two module-level stores:
 *   1. authStore — read by React Router loaders (outside React tree, RESEARCH.md P-09)
 *   2. setApiUserId — read by apiFetch to inject x-session-user-id header (AUTH-04)
 *
 * This three-way sync ensures all parts of the app (React components, router loaders,
 * API calls) share the same auth state.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  const login = (newUser: AuthUser) => {
    setUser(newUser);
    // Sync to module-level stores so loaders and apiFetch can access user
    authStore.setUser(newUser);
    setApiUserId(newUser.id);
  };

  const logout = () => {
    setUser(null);
    // Clear module-level stores so loaders redirect to /login on next navigation
    authStore.setUser(null);
    setApiUserId(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        logout,
        isAuthenticated: user !== null,
        isAdmin: user?.role === 'admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * useAuth — access authentication state in any component.
 *
 * Throws if called outside AuthProvider (which should never happen in practice
 * since the router wraps all pages in AuthProvider via App.tsx).
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
