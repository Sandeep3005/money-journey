/**
 * React Router v7 configuration for Money Journey.
 *
 * Three redirect gates (D-20, D-21, WIZ-01):
 *
 *   Gate 1 — /setup: First-run only (AUTH-01, WIZ-01)
 *     - If setupComplete === true: redirect to /login
 *     - If setupComplete === false: show ContributorSetup
 *
 *   Gate 2 — /login: Every session (AUTH-03, D-18)
 *     - If user is logged in: redirect to /journeys
 *     - If setup not complete: redirect to /setup
 *
 *   Gate 3 — /dashboard: Locked until journeys exist (D-21)
 *     - If no journeys saved: redirect to /journeys
 *     - Only authenticated users can reach protected routes
 *
 * RESEARCH.md P-09: Loaders run outside the React tree — they cannot access React Context.
 * All auth checks in loaders use authStore (module-level singleton), not useAuth().
 * RESEARCH.md P-01: Using react-router-dom v7 with createBrowserRouter (Data Router API).
 */
import { createBrowserRouter, redirect, Outlet } from 'react-router-dom';
import { authStore } from '../store/authStore';
import ContributorSetup from '../pages/ContributorSetup';
import PinLogin from '../pages/PinLogin';
import JourneySetup from '../pages/JourneySetup';
import Dashboard from '../pages/Dashboard';
import NotFound from '../pages/NotFound';

/** Setup status response from GET /api/setup/status */
interface SetupStatus {
  setupComplete: boolean;
  hasJourneys: boolean;
}

/**
 * Fetch the current setup status from the server.
 * Called in every loader to ensure redirects reflect actual DB state.
 */
async function getSetupStatus(): Promise<SetupStatus> {
  const res = await fetch('/api/setup/status');
  if (!res.ok) throw new Error('Failed to fetch setup status');
  return res.json() as Promise<SetupStatus>;
}

/** Root layout — wraps all authenticated pages (replaced with nav layout in Plan 06) */
function AppLayout() {
  return <Outlet />;
}

export const router = createBrowserRouter([
  // ── Root redirect ─────────────────────────────────────────────────────────
  // Navigate to / → check state → redirect to appropriate screen
  {
    path: '/',
    loader: async () => {
      const { setupComplete } = await getSetupStatus();
      if (!setupComplete) return redirect('/setup');
      if (!authStore.isLoggedIn()) return redirect('/login');
      return redirect('/journeys');
    },
    element: <AppLayout />,
  },

  // ── First-run setup (Gate 1) ──────────────────────────────────────────────
  // AUTH-01, WIZ-01: shown only if setup not complete
  {
    path: '/setup',
    loader: async () => {
      const { setupComplete } = await getSetupStatus();
      // Already set up — skip setup screen
      if (setupComplete) return redirect('/login');
      return null;
    },
    element: <ContributorSetup />,
  },

  // ── PIN Login (Gate 2) ────────────────────────────────────────────────────
  // AUTH-03: shown every session; redirect if already logged in or not set up
  {
    path: '/login',
    loader: async () => {
      const { setupComplete } = await getSetupStatus();
      // Must complete setup before logging in
      if (!setupComplete) return redirect('/setup');
      // Already logged in — skip login screen
      if (authStore.isLoggedIn()) return redirect('/journeys');
      return null;
    },
    element: <PinLogin />,
  },

  // ── Protected layout (Gates 1 + 2 apply to all children) ─────────────────
  // All authenticated routes live here; loader enforces both gates
  {
    path: '/',
    loader: async () => {
      const { setupComplete } = await getSetupStatus();
      // Unauthenticated flows redirect before reaching protected routes
      if (!setupComplete) return redirect('/setup');
      if (!authStore.isLoggedIn()) return redirect('/login');
      return null;
    },
    element: <AppLayout />,
    children: [
      // ── Journey Setup / Management (WIZ-04, JRNY-01) ───────────────────
      // Accessible to all authenticated users; role enforcement is inside the component (D-22)
      {
        path: 'journeys',
        element: <JourneySetup />,
      },
      {
        path: 'journeys/:id',
        element: <JourneySetup />,
      },

      // ── Dashboard (Gate 3) ──────────────────────────────────────────────
      // D-21: dashboard locked until at least one journey saved
      {
        path: 'dashboard',
        loader: async () => {
          const { hasJourneys } = await getSetupStatus();
          // No journeys yet — stay on journey setup screen
          if (!hasJourneys) return redirect('/journeys');
          return null;
        },
        element: <Dashboard />,
      },
    ],
  },

  // ── 404 ───────────────────────────────────────────────────────────────────
  {
    path: '*',
    element: <NotFound />,
  },
]);
