/**
 * Dashboard — Screen 4 of the 4-screen flow (D-20, D-21).
 *
 * Unlocked only after at least one journey is saved (route guard in router.tsx).
 * Shows journey summary cards with progress and nominee flags.
 * Accessible to all authenticated roles (AUTH-06).
 * Implemented in Plan 06.
 */
export default function Dashboard() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">Dashboard</h1>
        <p className="text-muted-foreground">Plan 06 — Coming soon</p>
      </div>
    </div>
  );
}
