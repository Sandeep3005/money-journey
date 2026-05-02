/**
 * JourneySetup — Screen 3 of the 4-screen flow (D-20, WIZ-04).
 *
 * Accessible to authenticated users. Dashboard is locked until at least
 * one journey is saved here (D-21, enforced by /dashboard loader).
 * Shows sidebar nav with journey list and a form for entering journey/component data.
 * Implemented in Plan 05.
 */
export default function JourneySetup() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">Journey Setup</h1>
        <p className="text-muted-foreground">Plan 05 — Coming soon</p>
      </div>
    </div>
  );
}
