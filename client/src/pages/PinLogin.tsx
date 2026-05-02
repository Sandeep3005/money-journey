/**
 * PinLogin — Screen 2 of the 4-screen flow (D-20, AUTH-03).
 *
 * Shown every session (when setupComplete === true but no user in authStore).
 * User selects their name from a dropdown and enters their 6-letter PIN.
 * Implemented in Plan 05.
 */
export default function PinLogin() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">PIN Login</h1>
        <p className="text-muted-foreground">Plan 05 — Coming soon</p>
      </div>
    </div>
  );
}
