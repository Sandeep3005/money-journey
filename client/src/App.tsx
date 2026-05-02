/**
 * App — root component of the Money Journey SPA.
 *
 * Provider hierarchy (outermost first):
 *   QueryClientProvider — TanStack React Query for server state (D-12)
 *   AuthProvider        — in-memory session context (D-18)
 *   RouterProvider      — React Router v7 with loader-based redirect gates (D-11, D-20)
 *
 * QueryClient config:
 *   staleTime: 5 minutes — data only changes on explicit user mutation (D-06).
 *   This prevents excessive refetches for a local app where data changes rarely.
 */
import { RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/AuthContext';
import { router } from './routes/router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes — data only changes on explicit mutation (D-06)
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
