import type { AuthUser } from '../contexts/AuthContext';

/**
 * Module-level auth store — accessible by React Router loaders (outside React tree).
 *
 * React Router loaders run outside the React component tree and cannot access React Context
 * (RESEARCH.md P-09). This module-level singleton allows loaders to check auth state
 * without React Context.
 *
 * D-18: Session is in-memory only — ends when the browser tab is closed.
 * This store is never persisted to localStorage, sessionStorage, or cookies.
 */
let _user: AuthUser | null = null;

export const authStore = {
  /** Get the currently logged-in user (null if not logged in) */
  getUser: (): AuthUser | null => _user,

  /** Set the current user — called by AuthContext on login/logout */
  setUser: (user: AuthUser | null): void => {
    _user = user;
  },

  /** Check if a user is currently logged in */
  isLoggedIn: (): boolean => _user !== null,

  /** Check if the current user is an admin (AUTH-05: admin role enforcement) */
  isAdmin: (): boolean => _user?.role === 'admin',
};
