/**
 * ContributorSetup — Screen 1 of the 4-screen flow (D-20, WIZ-01).
 *
 * Shown on first run only (when setupComplete === false).
 * Captures contributor names, roles, and PINs.
 * Implemented in Plan 05.
 */
export default function ContributorSetup() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">Contributor Setup</h1>
        <p className="text-muted-foreground">Plan 05 — Coming soon</p>
      </div>
    </div>
  );
}
